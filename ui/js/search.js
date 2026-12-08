/* search.js — the live path-filter. Full-text content search lives in
   contentsearch.js; setFilter() routes to it when in "text" mode. */

function setFilter(text) {
  $("#filter").value = text;
  filterText = text;
  $("#clearBtn").hidden = !text.trim();
  if (searchMode === "text") {
    // Text mode drives the full-text content search instead of the tree.
    scheduleContentSearch(text);
    return;
  }
  if (!text.trim()) {
    // Search finished; forget search-mode collapse state.
    for (const root of roots) root.searchCollapsed = new Set();
  }
  renderSidebar();
}