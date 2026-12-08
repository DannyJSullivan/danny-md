/* search.js — the live path-filter. (Full-text content search will be
   added here later.) */

function setFilter(text) {
  $("#filter").value = text;
  filterText = text;
  $("#clearBtn").hidden = !text.trim();
  if (!text.trim()) {
    // Search finished; forget search-mode collapse state.
    for (const root of roots) root.searchCollapsed = new Set();
  }
  renderSidebar();
}