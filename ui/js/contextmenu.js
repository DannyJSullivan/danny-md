/* contextmenu.js — a positioned right-click menu for files (sidebar tree,
   tabs, and search results), plus a small toast for copy feedback. Native
   context menus aren't reachable from web content, so this is a lightweight
   HTML menu positioned at the cursor. */

let contextMenuPath = null; // the file the menu is currently targeting
let toastTimer = null;

function showContextMenu(clientX, clientY, path) {
  contextMenuPath = path;
  const menu = $("#contextMenu");
  menu.hidden = false;
  // Measure, then position, clamped so the menu stays inside the viewport.
  const rect = menu.getBoundingClientRect();
  const x = Math.min(clientX, window.innerWidth - rect.width - 4);
  const y = Math.min(clientY, window.innerHeight - rect.height - 4);
  menu.style.left = Math.max(4, x) + "px";
  menu.style.top = Math.max(4, y) + "px";
}

function hideContextMenu() {
  $("#contextMenu").hidden = true;
  contextMenuPath = null;
}

// A file's path relative to its root folder (e.g. "bench/m-910/plan.md").
function relativePath(path) {
  let best = null;
  for (const root of roots) {
    if (path.startsWith(root.path + "/") &&
        (best === null || root.path.length > best.length)) {
      best = root.path;
    }
  }
  return best ? path.slice(best.length + 1) : path;
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 1600);
}

async function runContextAction(action, path) {
  hideContextMenu();
  if (action === "finder") {
    const ok = await api.reveal_in_finder(path);
    if (!ok) showToast("Could not reveal in Finder");
  } else if (action === "copy-full") {
    const ok = await api.copy_path(path);
    showToast(ok ? "Copied full path" : "Copy failed");
  } else if (action === "copy-rel") {
    const ok = await api.copy_path(relativePath(path));
    showToast(ok ? "Copied relative path" : "Copy failed");
  }
}

function initContextMenu() {
  const menu = $("#contextMenu");
  for (const item of menu.querySelectorAll(".ctx-item")) {
    item.addEventListener("click", () => {
      if (contextMenuPath) runContextAction(item.dataset.action, contextMenuPath);
    });
  }
  // Dismiss on outside click, Escape, or scrolling anywhere.
  document.addEventListener("click", (e) => {
    if (!menu.hidden && !menu.contains(e.target)) hideContextMenu();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !menu.hidden) hideContextMenu();
  });
  document.addEventListener("scroll", hideContextMenu, true); // capture: catches every pane
}