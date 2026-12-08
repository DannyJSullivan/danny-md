/* tabs.js — the tab bar and the lifecycle of open documents.
   openFile() is the entry point used by the sidebar and search modules. */

function openFile(path) {
  if (!tabs.includes(path)) tabs.push(path);
  activePath = path;
  renderTabs();
  renderDoc(path);
  persistTabs();
  renderSidebar();
}

function activateTab(path) {
  if (path === activePath) return;
  activePath = path;
  renderTabs();
  renderDoc(path);
  persistTabs();
  renderSidebar();
}

function closeTab(path) {
  const idx = tabs.indexOf(path);
  if (idx === -1) return;
  tabs.splice(idx, 1);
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

function renderTabs() {
  const bar = $("#tabbar");
  bar.innerHTML = "";
  if (tabs.length === 0) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  for (const path of tabs) {
    const tab = document.createElement("div");
    tab.className = "tab" + (path === activePath ? " active" : "");
    tab.draggable = true;
    const label = document.createElement("span");
    label.className = "tab-label";
    label.textContent = path.split("/").pop();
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

function showPlaceholder() {
  activePath = null;
  $("#doc").hidden = true;
  $("#placeholder").hidden = false;
  renderTabs();
  renderSidebar();
}

function persistTabs() {
  api.set_setting("tabs", tabs);
  api.set_setting("active_path", activePath);
}