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

## Up next

- [ ] Full keyboard navigation — **discuss the approach before building.**
      Open questions: single focused-row list navigation vs. shortcut-driven
      (arrows / j-k to move, Enter to open, h-l to collapse/expand); tab
      switching (⌘1-9 or ⌘[ / ⌘]); how focus coexists with the filter input
      (`/`) and the TOC; and a visible focus indicator distinct from hover.
- [ ] Preserve Markdown formatting when copying — selecting text in a document
      and copying should keep its Markdown (headings, bold, links, code)
      instead of flattening to plain text. Needs a copy-event intercept +
      HTML→Markdown conversion (likely a small vendored converter such as
      Turndown)

## Later / ideas

- **Split screen** — drag a tab to the window edge to view two notes side by
  side (and possibly other arrangements). The content pane currently renders a
  single document into one `#doc`; this needs it to host several simultaneous
  views with independent scroll. The tab drag-to-reorder work is the groundwork.
- `watchdog`-based instant refresh instead of the 10-second poll
- PyInstaller standalone `.app` bundle
- Port the frontend to Tauri (frontend is portable as-is; only the `Api`
  class would need a Rust port)

## Design constraints (preserve these)

- Read-only, permanently — avoids all save/encoding/data-loss surface
- System WebView, not Electron — that's the whole "lightweight" premise
- No npm/build tooling — stays hackable without a JS toolchain
- Python 3.10, macOS only, single user