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

## Up next

- [ ] Full-text content search (backend `search_content` ready; needs UI)
- [ ] Table of contents for long documents
- [ ] Sort by modified time + show mtime in the sidebar
      (backend + `scanRoot` already capture mtimes; needs sort toggle + display)
- [ ] Right-click context menu on sidebar files and tabs — **Open in Finder**
      (new `reveal_in_finder` backend via `NSWorkspace` select/reveal; may need
      main-thread scheduling like `add_roots`), **Copy full path**, and **Copy
      relative path** (both reuse `copy_path`; relative = path under its root).
      This subsumes the earlier standalone copy-path idea. Needs a positioned
      HTML menu (native context menus aren't reachable from web content).
- [ ] In-document link handling — internal `.md` links open in the viewer,
      external `http(s)` links open in the browser
      (backend `open_external` ready; needs click interception)
- [ ] Tabs: disambiguate same-named files — when two open tabs share a filename
      (e.g. several `index.md`), extend those tabs' labels with parent-directory
      segments until unique (e.g. `domain/index.md`); non-colliding tabs stay as
      bare names, full path stays in the tooltip
- [ ] Tabs: hide the tab bar when only one document is open — show it only from
      the second open tab onward (a single document reads as a plain view)
- [ ] Search: multi-token path matching — a file matches when every
      whitespace-separated token appears in its path (case-insensitive), so
      "961 ticket" finds `…/sek-961-research/ticket.md`. Distinct from the
      full-text content search above, which searches file *contents*.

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