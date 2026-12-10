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

// Lowercase and strip punctuation/whitespace so a query can omit separators:
// "sek961", "sek-961", and "sek_961" all normalize to the same thing, and
// "feedbackapplydesign" matches "feedback_apply_design_principles.md".
function normalizeForMatch(s) {
  return s.toLowerCase().replace(/[-_.\s]/g, "");
}

// Multi-token path match: a file matches when every token appears somewhere
// in its path. Matching ignores punctuation, so "961 ticket" matches
// "…/sek-961-research/ticket.md" and "sek961" matches "…/sek-961-…". A token
// that is pure punctuation (e.g. a stray "-") normalizes to empty and is
// ignored. Case-insensitive.
function pathMatches(path, tokens) {
  const normPath = normalizeForMatch(path);
  return tokens.every((t) => {
    const nt = normalizeForMatch(t);
    return !nt || normPath.includes(nt);
  });
}