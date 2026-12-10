#!/usr/bin/env python3
"""
danny-md — a lightweight, read-only Markdown viewer.

Lists .md files from folders you add and renders them in a native
macOS window (WKWebView via pywebview). No editing, no Electron.
"""

import json
import os
import socket
import subprocess
import sys
import threading
import webbrowser

import markdown
import webview
from pygments.formatters import HtmlFormatter
from watchdog.events import FileSystemEventHandler
from watchdog.observers import Observer

CONFIG_PATH = os.path.expanduser("~/.config/mdview/config.json")
HERE = os.path.dirname(os.path.abspath(__file__))


def load_config():
    try:
        with open(CONFIG_PATH) as f:
            cfg = json.load(f)
        if not isinstance(cfg, dict):
            return {"roots": []}
        # Preserve every key (settings, tabs, …); only normalize `roots`.
        cfg["roots"] = [r for r in cfg.get("roots", []) if isinstance(r, str)]
        return cfg
    except (OSError, ValueError):
        return {"roots": []}


def save_config(cfg):
    os.makedirs(os.path.dirname(CONFIG_PATH), exist_ok=True)
    tmp = CONFIG_PATH + ".tmp"
    with open(tmp, "w") as f:
        json.dump(cfg, f, indent=2)
    os.replace(tmp, CONFIG_PATH)


def walk_markdown(folder, max_files=5000):
    """Recursively list Markdown files under `folder`, skipping hidden dirs."""
    out = []
    for dirpath, dirnames, filenames in os.walk(folder):
        dirnames[:] = sorted(d for d in dirnames if not d.startswith("."))
        for name in sorted(filenames):
            if name.startswith("."):
                continue
            if name.lower().endswith((".md", ".markdown", ".mdown")):
                out.append(os.path.join(dirpath, name))
                if len(out) >= max_files:
                    return out
    return out


def match_snippet(line, q, width=160):
    """Preview of `line` that keeps the match (q, lowercase) in view.

    Short lines are returned whole. Longer ones are trimmed to a window
    centered on the first occurrence of q, with ellipses marking omitted
    text on either side.
    """
    s = line.strip()
    if len(s) <= width:
        return s
    idx = s.lower().find(q)
    if idx < 0:
        idx = 0
    start = max(0, idx - width // 2)
    end = min(len(s), start + width)
    if end - start < width and start > 0:
        start = end - width
    prefix = "\u2026" if start > 0 else ""
    suffix = "\u2026" if end < len(s) else ""
    return prefix + s[start:end] + suffix


_MD_EXTS = (".md", ".markdown", ".mdown")


class _MarkdownEventHandler(FileSystemEventHandler):
    """Forwards Markdown-file changes (only those) to the FileWatcher."""

    def __init__(self, watcher):
        self._watcher = watcher

    def on_any_event(self, event):
        # Check both ends of a move: editors and agents often write to a temp
        # file and rename it onto the target, so the .md name may show up as
        # either src_path or dest_path.
        for attr in ("src_path", "dest_path"):
            p = getattr(event, attr, None)
            if p and p.lower().endswith(_MD_EXTS):
                self._watcher.note_event(p)


class FileWatcher:
    """Watches the root folders with watchdog (macOS FSEvents) and asks the
    frontend to rescan a root when one of its Markdown files changes.

    Events are debounced: a burst of changes (an agent writing many files, or
    one save firing several FSEvents) collapses into refreshes at most every
    debounce seconds per root. Everything runs off the main thread;
    window.evaluate_js is main-thread-safe (see start_listener)."""

    def __init__(self, api, debounce=0.6):
        self._api = api
        self._debounce = debounce
        self._observer = None
        self._handler = None
        self._pending = set()
        self._lock = threading.Lock()
        self._timer = None

    def start(self):
        """Start watching every configured root. Called once, after load."""
        roots = [r for r in self._api.get_roots() if os.path.isdir(r)]
        if not roots:
            return
        self._handler = _MarkdownEventHandler(self)
        observer = Observer()
        for r in roots:
            observer.schedule(self._handler, r, recursive=True)
        observer.daemon = True
        observer.start()
        self._observer = observer

    def watch_root(self, path):
        """Begin watching a root that was added at runtime."""
        if self._observer is not None and os.path.isdir(path):
            self._observer.schedule(self._handler, path, recursive=True)

    def note_event(self, src_path):
        root = self._find_root(src_path)
        if root is None:
            return
        with self._lock:
            self._pending.add(root)
            if self._timer is None:
                self._timer = threading.Timer(self._debounce, self._flush)
                self._timer.daemon = True
                self._timer.start()

    def _flush(self):
        with self._lock:
            pending = sorted(self._pending)
            self._pending.clear()
            self._timer = None
        window = self._api.window
        if pending and window is not None:
            try:
                window.evaluate_js("onFilesChanged(%s)" % json.dumps(pending))
            except Exception:
                pass

    def _find_root(self, path):
        # FSEvents reports resolved paths (symlinks expanded — on macOS a
        # root under /var arrives as /private/var/...), while roots may be
        # stored unresolved. Compare realpaths, but return the original root
        # path, which is what the frontend's `roots` are keyed by.
        real_path = os.path.realpath(path)
        best = None
        best_len = -1
        for r in self._api.get_roots():
            real_r = os.path.realpath(r)
            if real_path.startswith(real_r + os.sep) and len(real_r) > best_len:
                best = r
                best_len = len(real_r)
        return best


class Api:
    """Exposed to JavaScript as window.pywebview.api"""

    def __init__(self):
        self.config = load_config()
        self.window = None
        self._lock = threading.Lock()
        self.watcher = FileWatcher(self)

    # ---------- folders ----------

    def get_roots(self):
        with self._lock:
            return list(self.config["roots"])

    def add_roots(self):
        """Open the native folder picker; returns newly added roots."""
        if self.window is None:
            return []
        # Let pywebview's Cocoa backend schedule the NSOpenPanel on the
        # main thread (this method is called on a JS-API worker thread).
        result = self.window.create_file_dialog(
            webview.FileDialog.FOLDER,
            directory=os.path.expanduser("~"),
            allow_multiple=True,
        )
        if not result:
            return []
        added = []
        with self._lock:
            for p in result:
                p = os.path.abspath(p)
                if os.path.isdir(p) and p not in self.config["roots"]:
                    self.config["roots"].append(p)
                    added.append(p)
            if added:
                save_config(self.config)
        for p in added:
            self.watcher.watch_root(p)
        return added

    def add_root(self, path):
        """Add one specific folder as a root (used by the CLI hand-off path,
        where there's no folder picker). Returns True if it was added."""
        if not isinstance(path, str) or not os.path.isdir(path):
            return False
        with self._lock:
            if path in self.config["roots"]:
                return False
            self.config["roots"].append(path)
            save_config(self.config)
        self.watcher.watch_root(path)
        return True

    def remove_root(self, path):
        with self._lock:
            if path in self.config["roots"]:
                self.config["roots"].remove(path)
                save_config(self.config)
        return True

    def save_root_order(self, paths):
        """Persist a new ordering of roots (from sidebar drag-and-drop)."""
        with self._lock:
            known = self.config["roots"]
            ordered = [p for p in paths if p in known]
            for p in known:  # safety: keep anything not mentioned
                if p not in ordered:
                    ordered.append(p)
            self.config["roots"] = ordered
            save_config(self.config)
        return True

    # ---------- ui settings ----------

    def get_setting(self, key, default=None):
        with self._lock:
            return self.config.get(key, default)

    def set_setting(self, key, value):
        with self._lock:
            self.config[key] = value
            save_config(self.config)
        return True

    def list_files(self, path):
        """Return {exists, files:[{path, mtime}]} for one root folder."""
        if not os.path.isdir(path):
            return {"exists": False, "files": []}
        files = []
        for p in walk_markdown(path):
            try:
                mtime = os.path.getmtime(p)
            except OSError:
                mtime = 0.0
            files.append({"path": p, "mtime": mtime})
        return {"exists": True, "files": files}

    # ---------- files ----------

    def read_markdown(self, path):
        try:
            with open(path, "r", encoding="utf-8", errors="replace") as f:
                text = f.read()
        except OSError as exc:
            return {"error": str(exc), "html": "", "title": os.path.basename(path)}

        html = markdown.markdown(
            text,
            extensions=["fenced_code", "codehilite", "tables", "toc", "sane_lists"],
            extension_configs={
                "codehilite": {"guess_lang": False, "css_class": "highlight"}
            },
        )
        return {
            "error": None,
            "html": html,
            "title": os.path.basename(path),
            "path": path,
        }

    def highlight_css(self, dark):
        style = "monokai" if dark else "default"
        return HtmlFormatter(style=style).get_style_defs(".highlight")

    # ---------- links & clipboard ----------

    def open_external(self, url):
        """Open an http(s) URL in the default browser. Returns True if opened."""
        if not isinstance(url, str) or not url.lower().startswith(("http://", "https://")):
            return False
        webbrowser.open(url)
        return True

    def copy_path(self, text):
        """Copy a string to the system clipboard (e.g. a note's file path)."""
        try:
            from AppKit import NSPasteboard

            pb = NSPasteboard.generalPasteboard()
            pb.clearContents()
            pb.setString_forType_(str(text), "public.utf8-plain-text")
            return True
        except Exception:
            return False

    def reveal_in_finder(self, path):
        """Reveal a file in Finder (selecting it). Returns True on success.

        Shells out to `open -R` via a subprocess so we never touch a GUI API
        off the main thread (the mistake that crashed the old NSOpenPanel
        folder picker).
        """
        if not isinstance(path, str) or not os.path.exists(path):
            return False
        try:
            subprocess.Popen(["open", "-R", path])
            return True
        except Exception:
            return False

    # ---------- full-text search ----------

    def search_content(self, query, max_files=200, max_lines_per_file=5):
        """Case-insensitive full-text search across all roots.

        Returns [{path, root, matches:[{line, text}]}], capped so the
        payload stays small. Only called on an explicit search trigger.
        """
        q = (query or "").strip().lower()
        if not q:
            return []
        results = []
        with self._lock:
            roots = list(self.config["roots"])
        for root in roots:
            if not os.path.isdir(root):
                continue
            for path in walk_markdown(root):
                try:
                    with open(path, "r", encoding="utf-8", errors="replace") as f:
                        lines = f.read().splitlines()
                except OSError:
                    continue
                matches = []
                for i, line in enumerate(lines, 1):
                    if q in line.lower():
                        matches.append({"line": i, "text": match_snippet(line, q)})
                        if len(matches) >= max_lines_per_file:
                            break
                if matches:
                    results.append({"path": path, "root": root, "matches": matches})
                    if len(results) >= max_files:
                        return results
        return results


def classify(argv):
    """Split command-line paths into (files, dirs, heading), resolved to
    absolute paths. A `file.md#anchor` argument opens the file and scrolls to
    that heading; `heading` is the anchor of the last file that carried one,
    else None. Non-existent paths are reported on stderr and skipped."""
    files, dirs, heading = [], [], None
    for arg in argv:
        path_part, sep, anchor = arg.partition("#")
        p = os.path.abspath(os.path.expanduser(path_part))
        if os.path.isdir(p):
            dirs.append(p)
        elif os.path.isfile(p):
            files.append(p)
            if sep and anchor:
                heading = anchor
        else:
            print(f"danny-md: no such path, skipping: {arg}", file=sys.stderr)
    return files, dirs, heading


def apply_launch_paths(cfg, argv):
    """Apply command-line paths to `cfg` (in place) before the window loads.

    Directories become roots; files open in tabs (the last one active). A file
    that isn't already under a root gets its parent folder added as a root so
    it's browsable in the tree. The frontend restores roots/tabs/active_path
    from the config on boot, so a fresh launch needs no separate IPC.
    """
    files, dirs, heading = classify(argv)
    for d in dirs:
        if d not in cfg["roots"]:
            cfg["roots"].append(d)

    tabs = cfg.get("tabs", [])
    if not isinstance(tabs, list):
        tabs = []
    for f in files:
        # Make the file browsable: add its parent as a root unless an existing
        # root already contains it.
        if not any(f.startswith(r + os.sep) for r in cfg["roots"]):
            parent = os.path.dirname(f)
            if parent and parent not in cfg["roots"]:
                cfg["roots"].append(parent)
        if f not in tabs:
            tabs.append(f)
    if files:
        cfg["tabs"] = tabs
        cfg["active_path"] = files[-1]
        cfg["pending_heading"] = heading
    return files, dirs


# ---------- instance reuse (one running window) ----------
# A `danny-md file.md` call hands its paths to an already-running instance over
# a local Unix socket instead of opening a second window. The listener calls
# the frontend's handleLaunch(); pywebview's evaluate_js is safe off the main
# thread (it schedules the JS via AppHelper.callAfter and waits on a semaphore).

def instance_socket_path():
    return os.path.join(os.path.dirname(CONFIG_PATH), "instance.sock")


def try_handoff(argv):
    """Send `argv` paths to a running instance. Returns True if handed off."""
    files, dirs, heading = classify(argv)
    if not files and not dirs:
        return False
    sock_path = instance_socket_path()
    if not os.path.exists(sock_path):
        return False
    try:
        s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        s.settimeout(3.0)
        s.connect(sock_path)
        s.sendall(json.dumps({"files": files, "dirs": dirs, "heading": heading}).encode())
        s.close()
        return True
    except OSError:
        return False


def start_listener(window):
    """Accept hand-offs from future CLI calls and open them in `window`."""
    sock_path = instance_socket_path()
    try:
        os.unlink(sock_path)  # clear a stale socket left by a previous instance
    except OSError:
        pass
    try:
        server = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        server.bind(sock_path)
        server.listen(8)
    except OSError as exc:
        print(f"danny-md: instance listener disabled ({exc})", file=sys.stderr)
        return

    def serve():
        while True:
            try:
                conn, _ = server.accept()
            except OSError:
                return
            try:
                data = conn.recv(1 << 16)
                conn.close()
                if data:
                    payload = json.loads(data.decode())
                    window.evaluate_js("handleLaunch(%s)" % json.dumps(payload))
            except (OSError, ValueError):
                pass

    threading.Thread(target=serve, daemon=True).start()


def main():
    argv = sys.argv[1:]
    if argv and try_handoff(argv):
        return  # a running instance will open these; don't launch a new window
    api = Api()
    if argv:
        apply_launch_paths(api.config, argv)
        save_config(api.config)
    window = webview.create_window(
        "danny-md",
        os.path.join(HERE, "ui", "index.html"),
        js_api=api,
        width=1180,
        height=780,
        min_size=(720, 420),
        text_select=True,
    )

    def on_loaded():
        api.window = window
        start_listener(window)
        api.watcher.start()

    window.events.loaded += on_loaded
    webview.start()


if __name__ == "__main__":
    main()
