/* main.js — entry point: wires events, boots the app, keeps folders fresh.
   Loaded last; depends on every other module. */

// ---------- focus-region cycling (Tab) ----------
// Tab hops between the major areas — filter → tree → TOC — skipping whatever
// isn't available. Arrows then navigate the focused region (defaulting to the
// tree). Only one region's focus ring shows at a time (see applyTreeFocus /
// applyTocFocus, which both gate on focusRegion).

function availableRegions() {
  const regs = ["filter"]; // the filter is always available
  if (treeRows().length > 0) regs.push("tree");
  if (tocItems().length > 0) regs.push("toc");
  return regs;
}

function updateFocusRings() {
  applyTreeFocus();
  applyTocFocus();
}

function cycleRegion(dir) {
  const regs = availableRegions();
  if (regs.length === 0) return;
  const idx = regs.indexOf(focusRegion);
  let next;
  if (idx === -1) next = dir > 0 ? regs[0] : regs[regs.length - 1];
  else next = regs[(idx + dir + regs.length) % regs.length];
  setFocusRegion(next);
}

function setFocusRegion(region) {
  focusRegion = region;
  if (region === "filter") {
    $("#filter").focus();
  } else {
    if (document.activeElement === $("#filter")) $("#filter").blur();
    if (region === "tree") {
      const rows = treeRows();
      if (rows.length && !rows.some((r) => r.dataset.path === focusedPath)) {
        focusedPath = rows[0].dataset.path;
      }
    } else if (region === "toc") {
      const items = tocItems();
      if (items.length && !items.some((it) => it.getAttribute("href") === "#" + tocFocusId)) {
        tocFocusId = decodeURIComponent(items[0].getAttribute("href").slice(1));
      }
    }
  }
  updateFocusRings();
  scrollFocusedIntoView();
}

function scrollFocusedIntoView() {
  if (focusRegion === "tree") {
    const row = treeRows().find((r) => r.dataset.path === focusedPath);
    if (row) row.scrollIntoView({ block: "nearest" });
  } else if (focusRegion === "toc") {
    const item = tocItems().find((it) => it.getAttribute("href") === "#" + tocFocusId);
    if (item) item.scrollIntoView({ block: "nearest" });
  }
}

// Handle a hand-off from a `danny-md ...` CLI call that arrived while this
// instance was already running (see start_listener in app.py). Mirrors
// apply_launch_paths: folders become roots, files open in tabs (last one
// active), and a file outside all roots gets its parent folder added as a root.
async function handleLaunch(payload) {
  const dirs = (payload && payload.dirs) || [];
  const files = (payload && payload.files) || [];
  const heading = (payload && payload.heading) || null;
  for (const d of dirs) await addRootRuntime(d);
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const parent = f.substring(0, f.lastIndexOf("/"));
    if (parent && !roots.some((r) => f.startsWith(r.path + "/"))) {
      await addRootRuntime(parent);
    }
    if (i === files.length - 1 && heading) pendingHeading = heading;
    openFile(f);
  }
}

async function boot() {
  api = window.pywebview.api;
  const savedSort = await api.get_setting("sort_mode");
  if (savedSort === "modified") sortMode = "modified";
  updateSortToggle();
  wideMode = !!(await api.get_setting("wide_mode"));
  applyWideMode();
  docScale = Number(await api.get_setting("doc_scale")) || 1;
  applyFontSize();
  recentFiles = (await api.get_setting("recent_files")) || [];
  recentFiles = recentFiles.filter((p) => typeof p === "string");
  // A CLI `file.md#heading` launch leaves the anchor here; scroll to it once.
  pendingHeading = (await api.get_setting("pending_heading")) || null;
  if (pendingHeading) api.set_setting("pending_heading", null);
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
  initCopyMarkdown();
  initWideToggle();
  initQuickOpen();

  $("#modePath").addEventListener("click", () => setSearchMode("path"));
  $("#modeText").addEventListener("click", () => setSearchMode("text"));
  $("#sortName").addEventListener("click", () => setSortMode("name"));
  $("#sortTime").addEventListener("click", () => setSortMode("modified"));
  $("#clearBtn").addEventListener("click", () => {
    setFilter("");
    $("#filter").focus();
  });
  $("#filter").addEventListener("input", (e) => setFilter(e.target.value));
  // Track whether the filter holds focus so Tab cycles from the right place.
  $("#filter").addEventListener("focus", () => { focusRegion = "filter"; updateFocusRings(); });
  $("#filter").addEventListener("blur", () => {
    if (focusRegion === "filter") { focusRegion = null; updateFocusRings(); }
  });
  $("#filter").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      if (searchMode === "text") openFirstContentResult();
      else openFirstMatch();
    }
    if (e.key === "Escape") { setFilter(""); $("#filter").blur(); }
  });
  document.addEventListener("keydown", (e) => {
    const el = document.activeElement;
    const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
    if (e.key === "/" && !typing) {
      e.preventDefault();
      $("#filter").focus();
    }
  });

  // Keyboard navigation. Tab cycles focus regions (filter → tree → TOC);
  // arrows (or j/k) navigate the focused region, defaulting to the tree.
  // ⌘1-9 / ⌘[ / ⌘] / ⌘← / ⌘→ switch tabs; ⌘⇧← / ⌘⇧→ move the active tab;
  // ⌘⇧W closes the active tab and ⌘⇧T reopens the last one closed.
  document.addEventListener("keydown", (e) => {
    const inInput = e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA";

    if (e.key === "Tab" && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      cycleRegion(e.shiftKey ? -1 : 1);
      return;
    }
    if (e.metaKey || e.ctrlKey) {
      // Font size is a view preference, so it works even inside inputs.
      if (e.key === "=" || e.key === "+") { e.preventDefault(); adjustFontSize(0.1); return; }
      if (e.key === "-") { e.preventDefault(); adjustFontSize(-0.1); return; }
      if (e.key === "0") { e.preventDefault(); resetFontSize(); return; }
      if (e.key.toLowerCase() === "p") { e.preventDefault(); openPalette(); return; }
      if (inInput) return;
      if (e.shiftKey && e.key.toLowerCase() === "w") { e.preventDefault(); closeTab(activePath); return; }
      if (e.shiftKey && e.key.toLowerCase() === "t") { e.preventDefault(); reopenLastTab(); return; }
      if (e.key === "ArrowLeft" && e.shiftKey) { e.preventDefault(); moveTab(-1); return; }
      if (e.key === "ArrowRight" && e.shiftKey) { e.preventDefault(); moveTab(1); return; }
      if (e.key >= "1" && e.key <= "9") { e.preventDefault(); tabShortcut(+e.key); return; }
      if (e.key === "[") { e.preventDefault(); tabShortcut("prev"); return; }
      if (e.key === "]") { e.preventDefault(); tabShortcut("next"); return; }
      if (e.key === "ArrowLeft") { e.preventDefault(); tabShortcut("prev"); return; }
      if (e.key === "ArrowRight") { e.preventDefault(); tabShortcut("next"); return; }
      return; // other ⌘/ctrl combos aren't ours
    }
    if (inInput) return;

    if (focusRegion === "toc") {
      switch (e.key) {
        case "ArrowDown": case "j": e.preventDefault(); tocMove(1); break;
        case "ArrowUp": case "k": e.preventDefault(); tocMove(-1); break;
        case "Enter": tocOpen(); break;
      }
      return;
    }

    // Default region: the tree (arrows default to it, per design). Only actual
    // tree keys activate it, so other keys (e.g. "/") don't hijack the region.
    const treeKeys = ["ArrowDown", "j", "ArrowUp", "k", "ArrowRight", "l", "ArrowLeft", "h", "Enter"];
    if (!treeKeys.includes(e.key)) return;
    if (focusRegion !== "tree") { focusRegion = "tree"; updateFocusRings(); }
    switch (e.key) {
      case "ArrowDown": case "j": e.preventDefault(); moveTreeFocus(1); break;
      case "ArrowUp": case "k": e.preventDefault(); moveTreeFocus(-1); break;
      case "ArrowRight": case "l": e.preventDefault(); treeFolderAction("expand"); break;
      case "ArrowLeft": case "h": e.preventDefault(); treeFolderAction("collapse"); break;
      case "Enter": openFocused(); break;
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

  // Safety-net refresh. The backend's file watcher (watchdog/FSEvents in
  // app.py) pushes instant updates via onFilesChanged(); this slower poll only
  // catches anything it might miss (e.g. a whole folder renamed out from under
  // a root).
  setInterval(async () => {
    await Promise.all(roots.map(scanRoot));
    renderSidebar();
  }, 30000);
}

window.addEventListener("pywebviewready", boot);