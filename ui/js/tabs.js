/* tabs.js — the tab bar and the lifecycle of open documents.
   openFile() is the entry point used by the sidebar and search modules. */

let lastClosedTab = null; // last closed tab path, for ⌘⇧T (in-memory only)

function openFile(path) {
  if (!tabs.includes(path)) tabs.push(path);
  activePath = path;
  recordRecent(path);
  renderTabs();
  renderDoc(path);
  persistTabs();
  renderSidebar();
}

function activateTab(path) {
  if (path === activePath) return;
  activePath = path;
  recordRecent(path);
  renderTabs();
  renderDoc(path);
  persistTabs();
  renderSidebar();
}

// ⌘1-9 jump to a tab by position; ⌘[ / ⌘] step to the previous/next tab.
// dir is a number (1-9) or the strings "prev" / "next".
function tabShortcut(dir) {
  if (tabs.length === 0) return;
  const idx = tabs.indexOf(activePath);
  let next;
  if (dir === "next") next = tabs[Math.min(tabs.length - 1, idx + 1)];
  else if (dir === "prev") next = tabs[Math.max(0, idx - 1)];
  else if (dir >= 1 && dir <= 9) next = tabs[dir - 1];
  if (next) activateTab(next);
}

// ⌘⇧← / ⌘⇧→ move the active tab one position in the bar — the keyboard
// equivalent of drag-reorder. The tab stays active; no-op at either edge.
function moveTab(dir) {
  if (tabs.length < 2) return;
  const idx = tabs.indexOf(activePath);
  const next = idx + dir;
  if (idx === -1 || next < 0 || next >= tabs.length) return;
  const [moved] = tabs.splice(idx, 1);
  tabs.splice(next, 0, moved);
  persistTabs();
  renderTabs();
}

function closeTab(path) {
  const idx = tabs.indexOf(path);
  if (idx === -1) return;
  tabs.splice(idx, 1);
  lastClosedTab = path; // remember for ⌘⇧T
  if (activePath === path) {
    // Prefer the tab to the right, then the one to the left.
    activePath = tabs[idx] || tabs[idx - 1] || null;
  }
  persistTabs();
  renderTabs();
  if (activePath) {
    renderDoc(activePath);
    renderSidebar();
  } else {
    showPlaceholder();
  }
}

// ⌘⇧T — reopen the last closed tab (a safety net for accidental closes).
// In-memory only, single level; the tab returns at the end of the bar.
function reopenLastTab() {
  const path = lastClosedTab;
  if (!path) return;
  lastClosedTab = null;
  if (tabs.includes(path)) activateTab(path); // already open — just switch to it
  else openFile(path);
}

function renderTabs() {
  const bar = $("#tabbar");
  bar.innerHTML = "";
  // Show the bar only when there are 2+ tabs; a single document reads as a
  // plain view with no tab chrome.
  if (tabs.length < 2) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  const labels = computeTabLabels(tabs);
  for (let i = 0; i < tabs.length; i++) {
    const path = tabs[i];
    const tab = document.createElement("div");
    tab.className = "tab" + (path === activePath ? " active" : "");
    tab.draggable = true;
    const label = document.createElement("span");
    label.className = "tab-label";
    label.textContent = labels[i];
    label.title = path;
    label.onclick = () => activateTab(path);
    const close = document.createElement("button");
    close.className = "tab-close";
    close.textContent = "\u00d7";
    close.title = "Close";
    close.onclick = (e) => { e.stopPropagation(); closeTab(path); };
    tab.append(label, close);
    // Middle-click anywhere on the tab closes it (browser convention).
    tab.addEventListener("auxclick", (e) => {
      if (e.button === 1) { e.preventDefault(); closeTab(path); }
    });
    // Right-click opens the file context menu.
    tab.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      showContextMenu(e.clientX, e.clientY, path);
    });
    // Drag to reorder.
    tab.addEventListener("dragstart", (e) => {
      dragTabPath = path;
      e.dataTransfer.effectAllowed = "move";
      tab.classList.add("dragging");
    });
    tab.addEventListener("dragend", () => {
      dragTabPath = null;
      for (const t of bar.querySelectorAll(".tab")) {
        t.classList.remove("dragging", "drop-before", "drop-after");
      }
    });
    tab.addEventListener("dragover", (e) => {
      if (!dragTabPath || dragTabPath === path) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      const rect = tab.getBoundingClientRect();
      const before = e.clientX < rect.left + rect.width / 2;
      tab.classList.toggle("drop-before", before);
      tab.classList.toggle("drop-after", !before);
    });
    tab.addEventListener("dragleave", () => {
      tab.classList.remove("drop-before", "drop-after");
    });
    tab.addEventListener("drop", (e) => {
      e.preventDefault();
      tab.classList.remove("drop-before", "drop-after");
      if (!dragTabPath || dragTabPath === path) return;
      const rect = tab.getBoundingClientRect();
      const before = e.clientX < rect.left + rect.width / 2;
      const from = tabs.indexOf(dragTabPath);
      if (from === -1) return;
      const [moved] = tabs.splice(from, 1);
      let idx = tabs.indexOf(path);
      if (!before) idx += 1;
      tabs.splice(idx, 0, moved);
      persistTabs();
      renderTabs();
    });
    bar.append(tab);
  }
}

// Compute a display label for each tab path. Tabs show the bare filename;
// when two open tabs share a filename, those labels are extended with parent
// directory segments until unique (e.g. "domain/index.md"). The full path
// stays in each tab's tooltip.
function computeTabLabels(paths) {
  const segsList = paths.map((p) => p.split("/").filter((s) => s !== ""));
  let labels = segsList.map((segs) => [segs[segs.length - 1]]);
  let changed = true;
  while (changed) {
    changed = false;
    const count = {};
    for (const lab of labels) {
      const key = lab.join("/");
      count[key] = (count[key] || 0) + 1;
    }
    for (let i = 0; i < labels.length; i++) {
      if (count[labels[i].join("/")] > 1 && labels[i].length < segsList[i].length) {
        labels[i].unshift(segsList[i][segsList[i].length - 1 - labels[i].length]);
        changed = true;
      }
    }
  }
  return labels.map((lab) => lab.join("/"));
}

function showPlaceholder() {
  activePath = null;
  $("#doc").hidden = true;
  $("#placeholder").hidden = false;
  renderTabs();
  renderSidebar();
  renderToc();
}

function persistTabs() {
  api.set_setting("tabs", tabs);
  api.set_setting("active_path", activePath);
}