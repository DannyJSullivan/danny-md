# danny-md — roadmap & status

A lightweight, read-only Markdown viewer for macOS. Native window via
[pywebview](https://pywebview.flowlab.com/) (system WKWebView — no bundled
Chromium), rendered with Python-Markdown + Pygments. Built for browsing folders
of Markdown notes, especially agent coding workflows (handoffs, plans, test
notes). Read-only by design: no editor, no Electron, no build step.

Run it:

```bash
source .venv/bin/activate
python app.py
```

## Shipped

- Native folder picker (pywebview `FileDialog.FOLDER`, main-thread safe)
- Folder tree with collapsible subfolders and collapsible root sections
- Drag-to-reorder root folders (order persisted to config)
- Live path filter with grouped, collapsible search results
- Resizable sidebar (width persisted)
- Dark-mode-aware scrollbars; no accidental text selection in the sidebar
- Bare file names in the tree (full relative path on hover)
- Modular frontend — separate `css/` and `js/` files, still no build tooling
- Config in `~/.config/mdview/config.json` (roots + UI settings, atomic writes)
- Root action buttons (⟳ refresh / ✕ remove) stay side by side at narrow
  sidebar widths — the root name ellipsizes instead of squeezing them
- Tabs — open and switch between several notes; the tab bar and active file
  persist across restarts
- Tabs: same-named open files disambiguated on collision (labels gain parent
  directories); tab bar hidden until a second tab is open
- Full-text content search — "Path | Text" mode toggle; Text mode searches
  file contents, shows matching lines with the query highlighted, and opens
  results in tabs
- Multi-token path search — a file matches when every whitespace-separated
  token appears in its path, so "961 ticket" finds `…/sek-961-research/ticket.md`
- Table of contents — a collapsible, drag-resizable left-side panel for any
  document with headings; clicking an entry scrolls to that section, and it
  hides when the pane is too narrow to fit it beside the doc
- Right-click context menu on files and folders (tree, tabs, search results) —
  **Open in Finder**, **Copy full path**, **Copy relative path**, with a toast
  for copy feedback
- Responsive sidebar topbar — below 240px the filter stacks onto its own full
  width (Path/Text + add button drop to a second row) so the controls never
  overlap or get squeezed
- In-document link handling — internal `.md` links (relative paths resolved
  against the current file) open in the viewer, `http(s)` links open in the
  browser, and `#anchors` scroll; links never navigate the WebView
- Sort by modified time — a Name | Time toggle in a slim sort bar; Time mode
  sorts files newest-first (folders bubble by most recent activity) and shows
  each file's age ("4d", "16h"); the choice persists across restarts
- Full keyboard navigation — ↑/↓ (or j/k) move a focus ring through the tree,
  →/← (or h/l) expand/collapse folders, Enter opens; ⌘1-9 and ⌘[ / ⌘] switch
  tabs; `/` focuses the filter and Escape clears + blurs it
- Copy as Markdown — selecting text in a document and copying puts Markdown on
  the clipboard (headings, nested lists, code fences, tables, links, inline
  formatting) via a hand-rolled HTML→Markdown serializer; rendered HTML is kept
  for rich-text targets
- Region-based keyboard navigation — Tab cycles focus through the three content
  regions (filter → tree → TOC, skipping any that aren't available), arrows
  navigate within the focused region (defaulting to the tree), and the TOC gains
  keyboard navigation (arrows move, Enter scrolls to a section); ⌘←/⌘→ also
  switch document tabs alongside ⌘[/⌘], and ⌘⇧←/⌘⇧→ move the active tab
  (a keyboard stand-in for drag-reorder)
- Tab close/reopen — ⌘⇧W closes the active tab and ⌘⇧T reopens the last one
  closed (⌘W itself is reserved by pywebview for closing the window)
- Command-line launch — `danny-md note.md` (or `python app.py note.md`) opens a
  file directly; folders passed as args are added as roots, and a file outside
  existing roots gets its parent folder added automatically. A `danny-md`
  wrapper script is included for putting on PATH. If the viewer is already
  running, paths are handed to it over a local socket (opening as a tab in the
  existing window) rather than launching a second instance
- Wide layout — a "Wide" toggle in the document's top-right corner expands the
  content column (860px → 1500px) so tables and code spread across larger
  screens; the choice persists
- Scroll position memory — each document remembers where you scrolled to, so
  switching tabs and back keeps your place (in-memory, per session)
- Font-size zoom — ⌘+ / ⌘− scale the document's text (50–200% in 10% steps),
  ⌘0 resets; headings and code scale with it and the choice persists
- Heading anchors from the CLI — `danny-md note.md#section` opens the file and
  scrolls to that heading (matched by anchor slug or text, case-insensitive),
  over both the fresh-launch and running-instance paths
- macOS app bundle + custom icon — `make-app.sh` wraps the repo in a minimal
  `danny-md.app` (Info.plist + launcher + icon, no PyInstaller) that can be
  pinned to the Dock once and survives code changes; the icon is a custom
  "d.md" monogram (`assets/icon.svg` → `.icns` via built-in `sips`/`iconutil`)

## Up next

*(Planned for the next session — decisions are already made, so it's ready to
build. On deck in this order:)*

**Phase 1 — Quick-open palette + recent files (unified).** ⌘P opens a centered
palette: an empty query shows recent files, and typing fuzzy-matches every
filename / path (pure frontend — the file list is already in memory). Recent
files persist in config.

**Phase 2 — Watch mode.** `watchdog` (pip dep — confirmed) watches the roots via
macOS FSEvents so new/changed files appear instantly instead of waiting on the
10s poll. **Also drop the per-root `⟳` refresh button** (`sidebar.js`) once this
lands — auto-refresh makes it redundant.

**Phase 3 — Settings panel + open-in-editor + TOC scrollspy.** A modal settings
surface — the canonical home for app preferences: theme (3-state
system/light/dark), editor command, default font size, wide mode, and focus
mode. The Wide button stays as a quick shortcut. A new "open in editor"
context-menu item launches the configured editor. TOC scrollspy highlights the
current heading while scrolling; focus/typewriter mode keeps the reading line
centered.

**Phase 4 — Keymap reference (option A).** The settings panel lists every current
shortcut. Reference only — no remapping (a full keybinding editor was judged
overkill for a personal viewer; revisit if the need arises).

### Decisions locked in
- **Editor: Zed** — prefer a `zeditor` command, fall back to
  `/Applications/Zed.app/Contents/MacOS/cli` (its CLI isn't on PATH, so resolve
  at runtime).
- **Watch mode: `watchdog`** — one small pip dep, same category as
  markdown/pygments.
- **Keymaps: reference only (A)** — remapping deferred.
- **Settings: one modal panel** — existing quick toggles (Wide) stay as shortcuts.
- **Recent files + quick-open unified** in the ⌘P palette.
- **Watch mode ⇒ remove the `⟳` refresh button(s).**

## Later / ideas

- **Split screen** — drag a tab to the window edge to view two notes side by
  side (and possibly other arrangements). The content pane currently renders a
  single document into one `#doc`; this needs it to host several simultaneous
  views with independent scroll. The tab drag-to-reorder work is the groundwork.
- PyInstaller fully-standalone bundle (no repo dependency) — the lightweight
  `danny-md.app` wrapper already covers Dock pinning; this would let the app
  run without the repo present
- Port the frontend to Tauri (frontend is portable as-is; only the `Api`
  class would need a Rust port)

## Design constraints (preserve these)

- Read-only, permanently — avoids all save/encoding/data-loss surface
- System WebView, not Electron — that's the whole "lightweight" premise
- No npm/build tooling — stays hackable without a JS toolchain
- Python 3.10, macOS only, single user