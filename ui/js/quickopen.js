/* quickopen.js — the ⌘P quick-open palette: file search + recent files.
   Pure frontend — the full file list already lives in `roots[].files`.
   Search reuses the sidebar filter's matcher (queryTokens + pathMatches in
   search.js) so ⌘P and the sidebar never disagree about what matches.
   openFile() (tabs.js) is reused to actually open a result. */

// Palette state (module-local).
let paletteResults = [];      // current matches: [{path, score}]
let paletteSelected = 0;      // index of the highlighted result
let paletteQuery = "";        // current input text
let palettePrevFocus = null;  // element to hand focus back to when the palette closes

const RECENT_LIMIT = 30;      // how many recent files to remember
const RESULT_LIMIT = 60;      // max rows rendered per search

// Rank every file against `query` using the SAME matching rule as the sidebar
// filter (search.js): split the query into whitespace-separated tokens, and a
// file matches when every token is a case-insensitive substring of its path.
// Ranking only orders that identical result set — files whose *name* contains
// the tokens float to the top, then shorter paths. Returns the top RESULT_LIMIT.
function matchFiles(query) {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return [];
  const seen = new Set();
  const out = [];
  for (const r of roots) {
    for (const path of r.files) {
      if (seen.has(path)) continue;
      seen.add(path);
      if (!pathMatches(path, tokens)) continue;
      const normName = normalizeForMatch(path.split("/").pop());
      let nameHits = 0;
      for (const t of tokens) {
        const nt = normalizeForMatch(t);
        if (nt && normName.includes(nt)) nameHits++;
      }
      out.push({ path, score: nameHits * 100000 - path.length });
    }
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, RESULT_LIMIT);
}

// Split a path into the display name + a root-relative directory, so a result
// row can show "design.md   sekond-plans/_flow" instead of a wall of absolute
// path. Files outside every root fall back to their raw parent directory.
function fileLocation(path) {
  const name = path.split("/").pop();
  for (const r of roots) {
    if (path.startsWith(r.path + "/")) {
      const rel = path.slice(r.path.length + 1);
      const slash = rel.lastIndexOf("/");
      return { name, dir: slash === -1 ? r.name : r.name + "/" + rel.slice(0, slash) };
    }
  }
  const slash = path.lastIndexOf("/");
  return { name, dir: slash === -1 ? "" : path.slice(0, slash) };
}

// Remember a file the user just opened. Most-recent-first, de-duped, capped.
// Called from openFile()/activateTab() in tabs.js.
function recordRecent(path) {
  const i = recentFiles.indexOf(path);
  if (i !== -1) recentFiles.splice(i, 1);
  recentFiles.unshift(path);
  if (recentFiles.length > RECENT_LIMIT) recentFiles.length = RECENT_LIMIT;
  api.set_setting("recent_files", recentFiles);
}

// ---------- palette open / close ----------

function openPalette() {
  const overlay = $("#quickOpen");
  if (!overlay.hidden) { $("#quickInput").focus(); return; } // already open — just refocus
  palettePrevFocus = document.activeElement;
  paletteQuery = "";
  $("#quickInput").value = "";
  overlay.hidden = false;
  const recents = recentFiles.map((p) => ({ path: p, score: 0 }));
  showResults(recents, recents.length ? "Recent" : "");
  $("#quickInput").focus();
}

function closePalette() {
  $("#quickOpen").hidden = true;
  if (palettePrevFocus && typeof palettePrevFocus.focus === "function") {
    palettePrevFocus.focus();
  }
  palettePrevFocus = null;
}

// ---------- rendering ----------

function showResults(results, headerLabel) {
  paletteResults = results;
  paletteSelected = 0;
  const list = $("#quickList");
  list.innerHTML = "";

  if (headerLabel) {
    const h = document.createElement("div");
    h.className = "qo-header";
    h.textContent = headerLabel;
    list.append(h);
  }
  if (results.length === 0) {
    const empty = document.createElement("div");
    empty.className = "qo-empty";
    empty.textContent = paletteQuery.trim() ? "No files match." : "No recent files yet — open one and it'll show up here.";
    list.append(empty);
    return;
  }

  results.forEach((r, i) => {
    const loc = fileLocation(r.path);
    const item = document.createElement("div");
    item.className = "qo-item" + (i === paletteSelected ? " selected" : "");
    item.dataset.index = i;
    const name = document.createElement("span");
    name.className = "qo-name";
    name.textContent = loc.name;
    const dir = document.createElement("span");
    dir.className = "qo-dir";
    dir.textContent = loc.dir;
    item.append(name, dir);
    item.addEventListener("click", () => { paletteSelected = i; openSelected(); });
    item.addEventListener("mousemove", () => {
      if (paletteSelected !== i) { paletteSelected = i; highlightSelected(); }
    });
    list.append(item);
  });
}

// Re-highlight without rebuilding the whole list (used by ↑/↓).
function highlightSelected() {
  const items = $("#quickList").querySelectorAll(".qo-item");
  items.forEach((el, i) => el.classList.toggle("selected", i === paletteSelected));
  const sel = items[paletteSelected];
  if (sel) sel.scrollIntoView({ block: "nearest" });
}

function paletteMove(delta) {
  if (paletteResults.length === 0) return;
  paletteSelected = (paletteSelected + delta + paletteResults.length) % paletteResults.length;
  highlightSelected();
}

function openSelected() {
  const r = paletteResults[paletteSelected];
  if (!r) return;
  closePalette();
  openFile(r.path);
}

// ---------- wiring ----------

function initQuickOpen() {
  const input = $("#quickInput");

  input.addEventListener("input", (e) => {
    paletteQuery = e.target.value;
    if (!paletteQuery.trim()) {
      const recents = recentFiles.map((p) => ({ path: p, score: 0 }));
      showResults(recents, recents.length ? "Recent" : "");
    } else {
      const results = matchFiles(paletteQuery);
      const label = results.length === 0 ? ""
        : results.length === 1 ? "1 file" : results.length + " files";
      showResults(results, label);
    }
  });

  // All palette keys are handled here; stopPropagation keeps the global
  // handler (region cycling, tree nav) from also acting on them.
  input.addEventListener("keydown", (e) => {
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); e.stopPropagation(); paletteMove(1); break;
      case "ArrowUp":   e.preventDefault(); e.stopPropagation(); paletteMove(-1); break;
      case "Enter":     e.preventDefault(); e.stopPropagation(); openSelected(); break;
      case "Escape":    e.preventDefault(); e.stopPropagation(); closePalette(); break;
      case "Tab":       e.preventDefault(); e.stopPropagation(); break; // stay in the palette
    }
  });

  // Clicking the dim backdrop (outside the dialog) closes the palette.
  $("#quickOpen").addEventListener("mousedown", (e) => {
    if (e.target.id === "quickOpen") closePalette();
  });
}