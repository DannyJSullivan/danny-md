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

// Split a query into lowercase tokens (whitespace-separated). Empty input
// yields no tokens.
function queryTokens(query) {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

// Multi-token path match: a file matches when every token appears somewhere
// in its path (case-insensitive). So "961 ticket" matches
// "…/sek-961-research/ticket.md".
function pathMatches(path, tokens) {
  const lower = path.toLowerCase();
  return tokens.every((t) => lower.includes(t));
}