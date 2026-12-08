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