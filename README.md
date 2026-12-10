# danny-md

A lightweight, read-only Markdown viewer for macOS.

Browse folders of Markdown notes in a native window — no editing, no Electron,
no hundreds-of-megabytes download. It runs on the WebView that's already on
your Mac.

<!-- Screenshot: a Cmd+Shift+4 capture of the app (sidebar + a rendered note)
     belongs here — drop it in as docs/screenshot.png and uncomment:
     ![danny-md screenshot](docs/screenshot.png) -->

## Why danny-md?

Most Markdown viewers are Electron apps: a bundled Chromium, a large install,
and a long tail of rendering edge cases. danny-md takes the opposite approach —
a thin Python layer over the system WKWebView via
[pywebview](https://pywebview.flowlab.com/). It's a few megabytes, starts
instantly, and renders with the same engine as Safari.

It's deliberately **read-only**: there's no editor, so there are no save
conflicts, encoding surprises, or risk of corrupting your notes. It's built for
*reading* — moving quickly through folders of Markdown, especially agent coding
workflows (handoffs, plans, research notes) made of many interlinked documents.

## Features

- **Native folder picker** — add one or more folders as "roots"
- **Folder tree** — collapsible subfolders and root sections
- **Stays current** — new, edited, and deleted files show up in the tree the
  moment they change on disk
- **Live filter** — filter files by path, with matches grouped by directory
- **Quick open (⌘P)** — search every file with the same matcher as the sidebar
  filter; open it with an empty query to jump back into recent files
- **Drag to reorder** roots; the order is remembered
- **Resizable sidebar**; the width is remembered
- **Dark mode** — follows your system appearance
- **Syntax highlighting** for fenced code blocks
- **Wide layout** — a subtle "Wide" toggle in the document's top-right corner
  spreads the content column (tables, code) across larger screens; remembered
- **Adjustable font size** — ⌘+ / ⌘− zooms the document (50–200%), ⌘0 resets;
  remembered
- **Keeps your place** — switching tabs remembers each document's scroll
  position
- **Read-only**, by design

## Requirements

- macOS
- Python 3.10

## Install

```bash
git clone https://github.com/DannyJSullivan/danny-md.git
cd danny-md
python3.10 -m venv .venv
source .venv/bin/activate
pip install pywebview markdown pygments watchdog
```

## Run

```bash
python app.py
```

Click **＋** to add a folder, then click any file to open it. Press `/` to jump
to the filter box.

## Command line

`app.py` accepts files and folders as arguments:

```bash
python app.py note.md           # open a Markdown file
python app.py note.md#section   # open and scroll to a heading
python app.py some/folder       # add a folder as a root
python app.py a.md b.md docs/   # mix both — the last file ends up active
```

The `#section` suffix jumps to a heading — it matches the heading's anchor slug
(`## Getting Started` → `#getting-started`) or its text, case-insensitively.
Handy when an agent points you at a specific section.

A file that isn't under an existing root gets its parent folder added as a
root automatically, so it shows up in the tree.

There's also a `danny-md` wrapper script in the repo root. Symlink it onto
your PATH to launch from anywhere — handy for scripts and agent workflows
(Claude Code and the like):

```bash
ln -s /path/to/danny-md/danny-md /usr/local/bin/danny-md
danny-md note.md
```

If the viewer is already running, the file opens as a tab in that window
instead of launching a second one — handy for repeated calls from a script or
an agent. With no instance running, it launches normally.

## macOS app bundle

`make-app.sh` wraps the repo in a minimal `danny-md.app` — no PyInstaller, just
an Info.plist, a launcher, and an icon — so you can pin it to your Dock:

```bash
./make-app.sh --install     # build, then copy to ~/Applications
```

Drag `~/Applications/danny-md.app` onto your Dock once; the pin survives code
changes. The icon is `assets/icon.svg`, regenerated with macOS built-ins
(`sips` + `iconutil`).

## Configuration

Roots and UI preferences live in `~/.config/mdview/config.json`, written
atomically. (The `mdview` directory name is a leftover from the project's
earlier working title.)

## How it works

- **Backend** — a single `app.py` exposes an `Api` class to the frontend over
  pywebview's JS bridge. Rendering uses Python-Markdown, with Pygments for code
  highlighting.
- **Frontend** — a single-page vanilla HTML/CSS/JS app in `ui/`, split into
  small modules. No build step, no npm.

## Project notes

- [ROADMAP.md](ROADMAP.md) — what's shipped, what's next, and the design
  constraints to preserve
- [HANDOFF.md](HANDOFF.md) — architecture details and implementation notes