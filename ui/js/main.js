/* main.js — entry point: wires events, boots the app, keeps folders fresh.
   Loaded last; depends on every other module. */

async function boot() {
  api = window.pywebview.api;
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

  $("#clearBtn").addEventListener("click", () => {
    setFilter("");
    $("#filter").focus();
  });
  $("#filter").addEventListener("input", (e) => setFilter(e.target.value));
  $("#filter").addEventListener("keydown", (e) => {
    if (e.key === "Enter") openFirstMatch();
    if (e.key === "Escape") setFilter("");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== $("#filter")) {
      e.preventDefault();
      $("#filter").focus();
    }
  });

  // Keep folders fresh as files change on disk.
  setInterval(async () => {
    await Promise.all(roots.map(scanRoot));
    renderSidebar();
  }, 10000);
}

window.addEventListener("pywebviewready", boot);