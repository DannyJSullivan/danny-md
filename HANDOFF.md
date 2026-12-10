# danny-md — handoff

A lightweight, read-only Markdown viewer for macOS. Native window via
**pywebview** (system WKWebView — no bundled Chromium), rendered with
**Python-Markdown** + **Pygments**. Built for browsing folders of Markdown
notes — especially agent coding workflows (handoffs, plans, test notes).
**Read-only by design**: no editor, no Electron, no build step.

Working title: **danny-md** (repo + project + window title). The only remaining
trace of the old name is the config directory `~/.config/mdview/` — a harmless
leftover from the original working title, left as-is because changing it would
orphan any already-saved roots.

---

## How to run

```bash
cd /Users/dannysullivan/Documents/repos/danny-md
source .venv/bin/activate
python app.py
```

Deps: `pywebview`, `markdown`, `pygments` on Python 3.10. The `.venv` here is
already set up. If it ever goes missing:

```bash
/Library/Frameworks/Python.framework/Versions/3.10/bin/python3.10 -m venv .venv
source .venv/bin/activate
pip install pywebview markdown pygments
```

## Repo / source of truth

- GitHub: https://github.com/DannyJSullivan/danny-md (branch `main`)
- **This directory is the source of truth.** An older copy lives at
  `/Users/dannysullivan/mdview` — treat it as deprecated; don't edit it.
- Config (roots, UI state) lives outside the repo at
  `~/.config/mdview/config.json`, written atomically (tmp + `os.replace`).

---

## Architecture

### Backend — `app.py` (single file, keep it that way)

An `Api` class is exposed to JavaScript as `window.pywebview.api`. Methods:

| Method | Purpose |
|---|---|
| `get_roots` / `add_roots` / `remove_root` | manage configured root folders |
| `save_root_order` | persist sidebar drag-reorder of roots |
| `get_setting` / `set_setting` | generic key/value UI state (e.g. `sidebar_width`) |
| `list_files` | returns `{exists, files:[{path, mtime}]}` for one root |
| `read_markdown` | renders one file → `{error, html, title, path}` |
| `highlight_css` | Pygments CSS (monokai dark / default light) |
| `open_external` | open an http(s) URL in the default browser — **backend ready, UI not wired** |
| `copy_path` | copy a string to the clipboard (NSPasteboard) — **backend ready, UI not wired** |
| `search_content` | case-insensitive full-text search across roots — **backend ready, UI not wired** |

Helpers: `load_config` / `save_config` (atomic), `walk_markdown(folder,
max_files=5000)` (recursive, skips hidden dirs/files, matches
`.md/.markdown/.mdown`). `read_markdown` uses extensions
`["fenced_code", "codehilite", "tables", "toc", "sane_lists"]`; raw HTML in
Markdown renders as-is (acceptable — owner's own notes).

**Command-line launch + instance reuse:** `main()` reads `sys.argv`. If a
`danny-md …` call arrives while an instance is already running, `try_handoff`
connects to a local Unix socket (`~/.config/mdview/instance.sock`) and sends the
typed paths; the running instance's listener thread calls the frontend's
`handleLaunch()` (via `evaluate_js`, which is main-thread-safe through
`AppHelper.callAfter`) to open them — no second window. With no instance
running, `apply_launch_paths(cfg, argv)` writes the paths into the config
*before* the window loads (folders → roots, files → tabs, last one
`active_path`; orphan files get their parent rooted) and the frontend's
session-restore opens them. The listener starts from the window's `loaded`
event; `add_root` persists hand-added roots. The `danny-md` bash wrapper
resolves its own symlink and execs `.venv/bin/python app.py "$@"` (drop it on
PATH).

**macOS app bundle + icon:** `make-app.sh` assembles `build/danny-md.app` — a
minimal bundle (Info.plist, a launcher that bakes in this repo's path and execs
its `.venv` python + `app.py`, and `icon.icns`) — so the app can be pinned to
the Dock once and survive code changes (the launcher always runs the latest
code; the Dock keys off bundle ID + location, not code). `--install` copies it
to `~/Applications`. The icon is `assets/icon.svg` (a hand-drawn "d" + typeset
".md" on a teal squircle); the script rasterizes it with `sips` into a full
`.iconset` and packs it with `iconutil` — macOS built-ins only, no extra deps.
Rebuild only when the icon, bundle ID, or repo path changes — never for code
edits.

**Live refresh (watch mode):** `FileWatcher` (app.py) uses `watchdog` (macOS
FSEvents) to watch each root recursively. When a Markdown file is created,
deleted, modified, or renamed it batches events per root (debounced ~0.6s) and
calls the frontend's `onFilesChanged([roots])` via `evaluate_js` (safe from a
background thread) to rescan just the affected roots. Only `.md/.markdown/.mdown`
paths are watched, so the flood of json/jsonl agent artifacts under the roots
doesn't trigger constant rescans. `_find_root` compares `os.path.realpath`
(FSEvents reports resolved paths — macOS `/var` → `/private/var` — so a naive
`startswith` silently misses every event) but returns the original root path the
frontend keys on. Roots added at runtime are picked up via `watch_root()`. The
old 10s poll in main.js is now a 30s safety net.

### Frontend — `ui/` (modular, still no build step)

```
ui/
  index.html        shell only: structure + <link>/<script> tags
  css/
    base.css        theme vars, dark mode, reset, buttons, scrollbars, overlays (context menu, toast, ⌘P palette)
    sidebar.css     topbar, roots, folder/file rows, drag states
    content.css     tab bar + document pane + Markdown typography
  js/
    state.js          shared globals + helpers (esc, rootName)
    sidebar.js        scanRoot, tree, drag-reorder, collapse, resizer, onFilesChanged
    document.js       renderDoc (draws a file), wide-mode + font zoom, scroll memory, heading anchors, highlight CSS
    toc.js            table of contents (collapsible, resizable left panel)
    tabs.js           openFile + tab lifecycle (activate/close), tab bar
    search.js         live path filter (setFilter)
    contentsearch.js  full-text search (Text mode) + results rendering
    contextmenu.js    right-click menu (Open in Finder, Copy paths) + toast
    links.js          in-document link routing (.md → viewer, http → browser)
    copymarkdown.js   copy selection as Markdown (HTML→Markdown serializer)
    quickopen.js      ⌘P quick-open palette (reuses sidebar path search) + recent files
    main.js           boot, event wiring, focus-region cycling, keyboard shortcuts, polling, tab restore
```

Plain `<script>` tags (no ES modules, no bundler). **Load order matters** —
`index.html` loads them `state → sidebar → document → toc → tabs → search →
contentsearch → contextmenu → links → copymarkdown → quickopen → main`; `state.js` declares the shared globals (`api`, `roots`,
`tabs`, `activePath`, `filterText`, `searchMode`, `sortMode`, `focusedPath`, `focusRegion`, `dragRootPath`, `dragTabPath`, `recentFiles`)
the others rely on.

---

## Hard-won gotchas — read before changing anything

1. **Threading:** pywebview calls JS-API methods on a *background worker
   thread*, but AppKit UI must run on the *main thread*. Never instantiate
   `NSOpenPanel` (or any AppKit widget) directly inside an API method. Use
   `window.create_file_dialog(webview.FileDialog.FOLDER, ...)` — pywebview's
   Cocoa backend schedules it on the main thread and blocks the worker safely.
   (Direct `NSOpenPanel` from `add_roots` caused
   `NSWindow should only be instantiated on the main thread!`.)

2. **`localStorage` does not persist.** pywebview serves the page from a
   *random port* each launch, so the origin changes every time and localStorage
   is wiped. Persist UI state through `api.get_setting` / `set_setting`
   (config.json) instead. This is why `sidebar_width` lives in config.

3. **The `hidden` attribute needs `!important`.** `index.html` has
   `[hidden] { display: none !important; }`. Without it, page CSS that sets a
   `display` (e.g. `#placeholder { display: flex }`) out-specifies the UA
   `[hidden]` rule and the element never hides. This was a real bug (the
   "Add a folder" placeholder never disappeared, pushing the document below
   the fold).

4. **`list_files` returns objects, not strings.** It returns
   `[{path, mtime}]`. `scanRoot` normalizes this into `root.files` (plain path
   strings — all tree logic depends on this) plus a separate `root.mtimes`
   map (for the upcoming sort feature). If you change the backend shape,
   update `scanRoot`.

5. **`renderTree` uses `matchSet != null` (loose).** Normal-mode callers pass
   *nothing* (so `matchSet` is `undefined`), and search-mode passes a Set.
   `undefined != null` is `false`, so normal mode correctly skips the search
   branch. Don't "fix" this to `!== null` — it would break normal rendering
   (this exact bug blanked the sidebar once).

6. **Core premises to preserve:** read-only permanently; system WebView (not
   Electron); no npm/build tooling; Python 3.10 / macOS only / single user.

7. **The global keydown handler must not hijack the focus region for non-nav
   keys.** It runs *after* other keydown listeners (e.g. the `/` handler that
   focuses the filter), so if it set `focusRegion = "tree"` for every key it
   would immediately steal the region back from the filter. It only activates
   the tree region for actual tree-nav keys (`ArrowUp/Down`, `j/k`,
   `ArrowLeft/Right`, `h/l`, `Enter`) — see the `treeKeys` guard in `main.js`.
   Tab-cycling and the TOC region are handled in the same handler; the tree /
   TOC focus rings each gate on `focusRegion` so only one shows at a time.

8. **⌘W / ⌘Q (and ⌘ + lowercase x/c/v/a/z/w) never reach the web page.**
   pywebview's Cocoa backend intercepts these in `WebKitHost.keyDown:` before
   dispatching to JavaScript — ⌘W closes the *window* (`performClose:`) and ⌘Q
   quits. Holding Shift makes `event.characters()` uppercase, so ⌘⇧+letter
   combos slip past the interception and reach our keydown handler; that's why
   closing a tab is ⌘⇧W (not ⌘W) and reopening is ⌘⇧T. The default menus also
   claim ⌘H/⌘Q/⌘X/⌘C/⌘V/⌘A/⌃⌘F, so avoid those as key equivalents too.
   (⌘`=`/`+`/`-`/`0` are *not* intercepted — they reach JS, which is why the
   font-size zoom uses them.)

9. **CSS `zoom` does not scale text in this WKWebView.** The natural one-liner
   for the font-size zoom (⌘+/⌘−) — `zoom: 1.1` — leaves computed font-sizes
   and element heights untouched; it only distorts width
   (`getBoundingClientRect().width` *shrinks* by the zoom factor). Scale
   `font-size` instead: `#doc { font-size: calc(14px * var(--doc-scale, 1)) }`
   with em-based headings/code, and set `--doc-scale` from JS. Verify with
   `getComputedStyle(el).fontSize`, never with `zoom` or bounding rects.

10. **All modules share one global scope — top-level names must be unique
    across files.** These are plain `<script>` tags (no ES modules), so two
    files defining `function foo()` silently collide: whichever loads last wins
    and the other disappears. This actually happened — `quickopen.js` defined
    its own `relativePath`, shadowing `contextmenu.js`'s (loaded earlier) and
    quietly changing what "Copy Relative Path" copies. Before adding any
    top-level `function`/`const`, grep the other modules for that name.

---

## Current state

See **`ROADMAP.md`** for the backlog (Shipped / Up next / Later / design
constraints). In short:

**Shipped:** native folder picker; folder tree with collapsible subfolders and
roots; drag-to-reorder roots; live path filter with grouped, collapsible search
results; resizable sidebar; dark-mode scrollbars; no sidebar text selection;
bare file names (path on hover); modular frontend.

**The whole backend is wired to the UI** — full-text search (`search_content`),
clipboard (`copy_path`), external links (`open_external`), and mtime data
(sort-by-time) are all live. The per-root ⟳ refresh button is gone (watch mode
made it redundant); the root header now holds only the ✕ remove button.

**Backlog:** `ROADMAP.md` is the authoritative, current list. Remaining planned
phases: settings panel + open-in-editor (Zed) + TOC scrollspy, then a keymap
reference. The ⌘P palette and watch mode just shipped — see ROADMAP "Shipped".

---

## Verification pattern

The frontend runs inside pywebview, so it can't be tested with plain node.
The working approach used throughout development: a small Python probe that
creates the window, waits for `pywebviewready`, then drives the UI via
`window.evaluate_js(...)` from a background thread and prints the results.

```python
import threading, time, webview
import app as mdapp
api = mdapp.Api()
w = webview.create_window("t", mdapp.HERE + "/ui/index.html", js_api=api)
def probe():
    time.sleep(5)
    print(w.evaluate_js("document.querySelectorAll('a.file').length"))
    w.destroy()
threading.Thread(target=probe, daemon=True).start()
webview.start()
```

Real mouse events can't be simulated (no accessibility permission), so
click-driven behavior is verified via synthetic `.click()` / dispatched
events. JS modules pass `node --check` for syntax.