/* main.js — entry point: wires events, boots the app, keeps folders fresh.
   Loaded last; depends on every other module. */

async function boot() {
  api = window.pywebview.api;
  const savedSort = await api.get_setting("sort_mode");
  if (savedSort === "modified") sortMode = "modified";
  updateSortToggle();
  applyHighlight();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyHighlight);

  const paths = await api.get_roots();
  roots = paths.map((p) => ({
    path: p, name: rootName(p), exists: true, files: [], mtimes: {},
    expanded: new Set(), collapsed: false, searchCollapsed: new Set(),
  }));
  renderSidebar();
  await Promise.all(roots.map(scanRoot));
  renderSidebar();

  $("#addBtn").addEventListener("click", addFolder);
  initResizer();
  initToc();
  initContextMenu();
  initLinks();

  $("#modePath").addEventListener("click", () => setSearchMode("path"));
  $("#modeText").addEventListener("click", () => setSearchMode("text"));
  $("#sortName").addEventListener("click", () => setSortMode("name"));
  $("#sortTime").addEventListener("click", () => setSortMode("modified"));
  $("#clearBtn").addEventListener("click", () => {
    setFilter("");
    $("#filter").focus();
  });
  $("#filter").addEventListener("input", (e) => setFilter(e.target.value));
  $("#filter").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      if (searchMode === "text") openFirstContentResult();
      else openFirstMatch();
    }
    if (e.key === "Escape") setFilter("");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== $("#filter")) {
      e.preventDefault();
      $("#filter").focus();
    }
  });

  // Restore the previous session's open tabs.
  const savedTabs = await api.get_setting("tabs");
  if (Array.isArray(savedTabs)) {
    tabs = savedTabs.filter((p) => typeof p === "string");
  }
  const savedActive = await api.get_setting("active_path");
  if (savedActive && tabs.includes(savedActive)) {
    activePath = savedActive;
  } else if (tabs.length > 0) {
    activePath = tabs[0];
  }
  renderTabs();
  if (activePath) {
    renderDoc(activePath);
    renderSidebar();
  }

  // Keep folders fresh as files change on disk.
  setInterval(async () => {
    await Promise.all(roots.map(scanRoot));
    renderSidebar();
  }, 10000);
}

window.addEventListener("pywebviewready", boot);