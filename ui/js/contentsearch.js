/* contentsearch.js — full-text search across file contents.
   Driven by the sidebar filter input when the mode toggle is set to "Text".
   The backend (api.search_content) walks every root and returns matching
   files with a few matching lines each. Results render in the sidebar in
   place of the file tree. */

// Mirrors the backend's default max_files cap in search_content().
const CONTENT_RESULT_CAP = 200;

let contentResults = [];      // latest results: [{path, root, matches:[{line, text}]}]
let contentSearching = false; // a search is pending or in flight
let contentDebounce = null;   // pending debounce timer
let contentSearchSeq = 0;     // guards against stale results arriving out of order

function setSearchMode(mode) {
  if (mode === searchMode) return;
  searchMode = mode;
  $("#modePath").classList.toggle("active", mode === "path");
  $("#modeText").classList.toggle("active", mode === "text");
  $("#sortbar").hidden = mode === "text"; // sorting only applies to the tree
  $("#filter").placeholder = mode === "text"
    ? "Search contents\u2026  ( / )"
    : "Filter files\u2026  ( / )";
  if (mode === "text") {
    // Carry any existing query over into the content search.
    if (filterText.trim()) scheduleContentSearch(filterText);
    else renderSidebar();
  } else {
    // Back to path filtering: drop content state, invalidate in-flight work.
    contentResults = [];
    contentSearching = false;
    contentSearchSeq++;
    clearTimeout(contentDebounce);
    renderSidebar();
  }
}

function scheduleContentSearch(text) {
  clearTimeout(contentDebounce);
  const q = text.trim();
  if (!q) {
    contentResults = [];
    contentSearching = false;
    contentSearchSeq++; // invalidate any in-flight search
    renderSidebar();
    return;
  }
  contentSearching = true;
  renderSidebar(); // show the "searching\u2026" state right away
  contentDebounce = setTimeout(() => runContentSearch(q), 250);
}

async function runContentSearch(q) {
  const seq = ++contentSearchSeq;
  contentSearching = true;
  let results = [];
  try {
    results = await api.search_content(q);
  } catch (e) {
    results = [];
  }
  if (seq !== contentSearchSeq) return; // a newer search superseded this one
  contentResults = Array.isArray(results) ? results : [];
  contentSearching = false;
  renderSidebar();
}

function openFirstContentResult() {
  if (contentResults.length > 0) openFile(contentResults[0].path);
}

// Wrap every case-insensitive occurrence of `query` in <mark>, escaping HTML.
function highlightMatch(text, query) {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  let out = "";
  let i = 0;
  while (i <= text.length) {
    const idx = t.indexOf(q, i);
    if (idx === -1) { out += esc(text.slice(i)); break; }
    out += esc(text.slice(i, idx));
    out += "<mark>" + esc(text.slice(idx, idx + q.length)) + "</mark>";
    i = idx + q.length;
  }
  return out;
}

function buildContentResult(res, query) {
  const wrap = document.createElement("div");
  wrap.className = "cs-result";
  const rel = res.path.slice(res.root.length).replace(/^\/+/, "");

  const file = document.createElement("a");
  file.href = "#";
  file.className = "cs-file" + (res.path === activePath ? " active" : "");
  file.title = res.path;
  const name = document.createElement("span");
  name.className = "cs-name";
  name.textContent = rel.split("/").pop();
  const pathEl = document.createElement("span");
  pathEl.className = "cs-path";
  pathEl.textContent = rel;
  file.append(name, pathEl);
  file.onclick = (e) => { e.preventDefault(); openFile(res.path); };
  file.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, res.path);
  });
  wrap.append(file);

  for (const m of res.matches) {
    const line = document.createElement("div");
    line.className = "cs-line";
    const lineno = document.createElement("span");
    lineno.className = "cs-lineno";
    lineno.textContent = m.line;
    const preview = document.createElement("span");
    preview.className = "cs-preview";
    preview.innerHTML = highlightMatch(m.text, query);
    line.append(lineno, preview);
    wrap.append(line);
  }
  return wrap;
}

function renderContentSearch() {
  const nav = $("#roots");
  nav.innerHTML = "";
  if (roots.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No folders yet. Click \uFF0B to add one.";
    nav.append(empty);
    return;
  }
  const q = filterText.trim();
  if (!q) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "Type to search inside files.";
    nav.append(empty);
    return;
  }
  if (contentSearching) {
    const searching = document.createElement("div");
    searching.className = "empty";
    searching.textContent = "Searching\u2026";
    nav.append(searching);
    return;
  }
  if (contentResults.length === 0) {
    const none = document.createElement("div");
    none.className = "none";
    none.textContent = "No matches.";
    nav.append(none);
    return;
  }
  const summary = document.createElement("div");
  summary.className = "cs-summary";
  const n = contentResults.length;
  const capped = n >= CONTENT_RESULT_CAP;
  summary.textContent = capped
    ? n + "+ files \u00b7 refine to narrow"
    : n + (n === 1 ? " file" : " files");
  nav.append(summary);
  for (const res of contentResults) {
    nav.append(buildContentResult(res, q));
  }
}