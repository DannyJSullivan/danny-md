/* quickopen.js — the ⌘P quick-open palette: fuzzy file search + recent files.
   Pure frontend — the full file list already lives in `roots[].files`.
   openFile() (tabs.js) is reused to actually open a result. */

// Palette state (module-local).
let paletteResults = [];      // current matches: [{path, score}]
let paletteSelected = 0;      // index of the highlighted result
let paletteQuery = "";        // current input text
let palettePrevFocus = null;  // element to hand focus back to when the palette closes

const RECENT_LIMIT = 30;      // how many recent files to remember
const RESULT_LIMIT = 60;      // max rows rendered per search

// Fuzzy score of `query` against `text` (case-insensitive). Returns a number
// (higher = better), or -1 when `query` isn't a subsequence of `text`. A
// contiguous substring match outscores a scattered subsequence match, because
// people usually type real fragments ("design", "sek-961", "spec.md").
function fuzzyScore(query, text) {
  if (!query) return 0;
  const q = query.toLowerCase();
  const t = text.toLowerCase();

  // Fast path: the query appears contiguously.
  const idx = t.indexOf(q);
  if (idx !== -1) {
    let score = 1000 - idx;                                   // earlier ranks higher
    if (idx === 0 || "/-_. \\".includes(t[idx - 1])) score += 120; // word-boundary start
    return score;
  }

  // Slow path: every query char appears in order, possibly scattered.
  let score = 0;
  let ti = 0;
  let prev = -2;
  for (const c of q) {
    const f = t.indexOf(c, ti);
    if (f === -1) return -1;                                  // not a subsequence
    if (f === prev + 1) score += 5;                           // consecutive run
    if (f === 0 || "/-_. \\".includes(t[f - 1])) score += 8;  // hit a word boundary
    score += 1;
    prev = f;
    ti = f + 1;
  }
  return score;
}

// Root-relative path for matching ("_flow/design.md"), so a root folder's own
// name doesn't pollute every match — "sek" shouldn't hit everything just
// because the roots are "sekond-*". Falls back to the raw path for files
// outside every root.
function relativePath(path) {
  for (const r of roots) {
    if (path.startsWith(r.path + "/")) return path.slice(r.path.length + 1);
  }
  return path;
}

// Rank every file against `query`. Basename matches outrank path-only matches
// (a hit on "design.md" beats a hit buried in a directory name). Returns the
// top RESULT_LIMIT results, best first.
function matchFiles(query) {
  const q = query.trim();
  const looseQ = q.toLowerCase().replace(/[-_.\s]/g, "");
  const seen = new Set();
  const out = [];
  for (const r of roots) {
    for (const path of r.files) {
      if (seen.has(path)) continue;
      seen.add(path);
      const rel = relativePath(path);
      const name = path.split("/").pop();
      const sb = fuzzyScore(q, name);
      let sp = fuzzyScore(q, rel);
      // Separator-insensitive fallback: "sek961" finds "sek-961", and
      // "feedbackapplydesign" finds "feedback_apply_design_principles". Scored
      // below a real substring match (1000+) but above a scattered subsequence.
      if (looseQ) {
        const idx = rel.toLowerCase().replace(/[-_.\s]/g, "").indexOf(looseQ);
        if (idx !== -1) sp = Math.max(sp, 500 - idx);
      }
      if (sb < 0 && sp < 0) continue;
      const score = (sb >= 0 ? sb + 10000 : 0) + (sp >= 0 ? sp : 0);
      out.push({ path, score });
    }
  }
  out.sort((a, b) => b.score - a.score || a.path.length - b.path.length);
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