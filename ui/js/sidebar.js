/* sidebar.js — file-tree sidebar: scanning roots, rendering the tree,
   drag-to-reorder, collapse state, and the sidebar resizer. */

async function scanRoot(root) {
  const res = await api.list_files(root.path);
  root.exists = res.exists;
  // Backend returns [{path, mtime}]. Keep `files` as plain path strings so
  // the tree logic is unchanged, and keep mtimes separately for sorting.
  root.files = [];
  root.mtimes = {};
  for (const f of res.files) {
    if (typeof f === "string") {
      root.files.push(f);
    } else {
      root.files.push(f.path);
      root.mtimes[f.path] = f.mtime;
    }
  }
}

async function addFolder() {
  const added = await api.add_roots();
  for (const p of added) {
    roots.push({ path: p, name: rootName(p), exists: true, files: [], mtimes: {}, expanded: new Set(), collapsed: false, searchCollapsed: new Set() });
  }
  renderSidebar();
  await Promise.all(roots.map(scanRoot));
  renderSidebar();
}

function openFirstMatch() {
  const tokens = queryTokens(filterText);
  if (tokens.length === 0) return;
  for (const root of roots) {
    const hit = root.files.find((f) => pathMatches(f, tokens));
    if (hit) { openFile(hit); return; }
  }
}

function makeFileLink(root, file) {
  const a = document.createElement("a");
  a.href = "#";
  a.className = "file" + (file === activePath ? " active" : "");
  // Show just the file name; the tree position gives the context.
  // Full relative path stays available as the tooltip.
  a.textContent = file.split("/").pop();
  a.title = file.slice(root.path.length).replace(/^\/+/, "");
  a.onclick = (e) => { e.preventDefault(); openFile(file); };
  a.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, file);
  });
  return a;
}

function buildTree(files, rootPath) {
  const node = { dirs: new Map(), files: [] };
  for (const f of files) {
    const parts = f.slice(rootPath.length).replace(/^\/+/, "").split("/");
    let cur = node;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur.dirs.has(parts[i])) {
        cur.dirs.set(parts[i], { dirs: new Map(), files: [] });
      }
      cur = cur.dirs.get(parts[i]);
    }
    cur.files.push(f);
  }
  return node;
}

function renderTree(node, dirPath, root, ul, depth, matchSet, dirSet) {
  // Note: != null (loose) — callers in normal mode pass nothing (undefined).
  const searching = matchSet != null;
  const pad = 12 + depth * 14;
  for (const name of Array.from(node.dirs.keys()).sort()) {
    const child = node.dirs.get(name);
    const childPath = dirPath + "/" + name;
    if (searching && !dirSet.has(childPath)) continue;
    const open = searching
      ? !root.searchCollapsed.has(childPath)
      : root.expanded.has(childPath);
    const li = document.createElement("li");
    const row = document.createElement("a");
    row.href = "#";
    row.className = "folder";
    row.style.paddingLeft = pad + "px";
    row.textContent = (open ? "\u25be " : "\u25b8 ") + name;
    row.title = childPath;
    row.onclick = (e) => {
      e.preventDefault();
      const set = searching ? root.searchCollapsed : root.expanded;
      if (set.has(childPath)) set.delete(childPath);
      else set.add(childPath);
      renderSidebar();
    };
    row.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      showContextMenu(e.clientX, e.clientY, childPath);
    });
    li.append(row);
    if (open) {
      const sub = document.createElement("ul");
      renderTree(child, childPath, root, sub, depth + 1, matchSet, dirSet);
      li.append(sub);
    }
    ul.append(li);
  }
  for (const file of node.files.slice().sort()) {
    if (searching && !matchSet.has(file)) continue;
    const li = document.createElement("li");
    const a = makeFileLink(root, file);
    a.style.paddingLeft = pad + "px";
    li.append(a);
    ul.append(li);
  }
}

function expandAncestors(path) {
  for (const root of roots) {
    if (path.startsWith(root.path + "/")) {
      if (!root.expanded) root.expanded = new Set();
      let p = root.path;
      const parts = path.slice(root.path.length).replace(/^\/+/, "").split("/");
      parts.pop(); // drop filename
      for (const part of parts) {
        p += "/" + part;
        root.expanded.add(p);
      }
    }
  }
}

function renderSidebar() {
  // In "text" mode the sidebar shows full-text results instead of the tree.
  if (searchMode === "text") { renderContentSearch(); return; }
  const nav = $("#roots");
  nav.innerHTML = "";
  const q = filterText.trim().toLowerCase();
  const tokens = queryTokens(filterText);

  for (const root of roots) {
    const section = document.createElement("section");
    section.className = "root";

    const header = document.createElement("div");
    header.className = "root-header";
    const title = document.createElement("span");
    title.className = "root-name";
    title.textContent = (root.collapsed ? "\u25b8 " : "\u25be ") + root.name;
    title.title = root.path + " (drag to reorder)";
    title.draggable = true;
    title.onclick = () => { root.collapsed = !root.collapsed; renderSidebar(); };
    title.addEventListener("dragstart", (e) => {
      dragRootPath = root.path;
      e.dataTransfer.effectAllowed = "move";
      section.classList.add("dragging");
    });
    title.addEventListener("dragend", () => {
      dragRootPath = null;
      for (const s of nav.querySelectorAll(".root")) {
        s.classList.remove("dragging", "drop-before", "drop-after");
      }
    });
    section.addEventListener("dragover", (e) => {
      if (!dragRootPath || root.path === dragRootPath) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      const rect = section.getBoundingClientRect();
      const before = e.clientY < rect.top + rect.height / 2;
      section.classList.toggle("drop-before", before);
      section.classList.toggle("drop-after", !before);
    });
    section.addEventListener("dragleave", () => {
      section.classList.remove("drop-before", "drop-after");
    });
    section.addEventListener("drop", (e) => {
      e.preventDefault();
      section.classList.remove("drop-before", "drop-after");
      if (!dragRootPath || root.path === dragRootPath) return;
      const rect = section.getBoundingClientRect();
      const before = e.clientY < rect.top + rect.height / 2;
      const from = roots.findIndex((r) => r.path === dragRootPath);
      if (from === -1) return;
      const [moved] = roots.splice(from, 1);
      let idx = roots.findIndex((r) => r.path === root.path);
      if (!before) idx += 1;
      roots.splice(idx, 0, moved);
      api.save_root_order(roots.map((r) => r.path));
      renderSidebar();
    });

    const btns = document.createElement("span");
    btns.className = "root-actions";
    const refresh = document.createElement("button");
    refresh.textContent = "⟳";
    refresh.title = "Refresh";
    refresh.onclick = async () => { await scanRoot(root); renderSidebar(); };
    const remove = document.createElement("button");
    remove.textContent = "✕";
    remove.title = "Remove folder";
    remove.onclick = async () => {
      if (!confirm("Remove \u201C" + root.name + "\u201D from danny-md? (Files are not touched.)")) return;
      await api.remove_root(root.path);
      roots = roots.filter((r) => r !== root);
      renderSidebar();
    };
    btns.append(refresh, remove);
    header.append(title, btns);
    section.append(header);

    if (!root.exists) {
      const missing = document.createElement("div");
      missing.className = "missing";
      missing.textContent = "folder not found";
      section.append(missing);
    } else if (!root.collapsed) {
      const ul = document.createElement("ul");
      if (q) {
        // Search mode: grouped results. Only folders on the path to a
        // match are shown, containing only matching files. Folders can
        // be collapsed via search-specific state.
        if (!root.expanded) root.expanded = new Set();
        if (!root.searchCollapsed) root.searchCollapsed = new Set();
        const matchSet = new Set();
        const dirSet = new Set();
        for (const f of root.files) {
          if (pathMatches(f, tokens)) {
            matchSet.add(f);
            let p = root.path;
            const parts = f.slice(root.path.length).replace(/^\/+/, "").split("/");
            parts.pop(); // drop filename
            for (const part of parts) {
              p += "/" + part;
              dirSet.add(p);
            }
          }
        }
        if (matchSet.size === 0) {
          const li = document.createElement("li");
          li.className = "none";
          li.textContent = "no matches";
          ul.append(li);
        } else {
          renderTree(buildTree(root.files, root.path), root.path, root, ul, 0, matchSet, dirSet);
        }
      } else {
        // Folder tree; folders keep their own expand/collapse state.
        if (!root.expanded) root.expanded = new Set();
        renderTree(buildTree(root.files, root.path), root.path, root, ul, 0, null, null);
      }
      section.append(ul);
    }
    nav.append(section);
  }

  if (roots.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No folders yet. Click ＋ to add one.";
    nav.append(empty);
  }
}

// Below this width the topbar stacks the filter onto its own row (see the
// .narrow rules in sidebar.css) so the controls never overlap or get squeezed.
const SIDEBAR_NARROW = 240;

function initResizer() {
  const sidebar = $("#sidebar");
  const handle = $("#resizer");
  const applyWidth = (w) => {
    sidebar.style.width = w + "px";
    sidebar.style.minWidth = w + "px";
    sidebar.classList.toggle("narrow", w < SIDEBAR_NARROW);
  };
  api.get_setting("sidebar_width").then((saved) => {
    const w = parseInt(saved, 10);
    if (w >= 180 && w <= 600) applyWidth(w);
  });
  let dragging = false;
  handle.addEventListener("mousedown", (e) => {
    dragging = true;
    handle.classList.add("active");
    e.preventDefault();
  });
  document.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    applyWidth(Math.min(Math.max(e.clientX, 180), 600));
  });
  document.addEventListener("mouseup", () => {
    if (!dragging) return;
    dragging = false;
    handle.classList.remove("active");
    api.set_setting("sidebar_width", parseInt(sidebar.style.width, 10));
  });
}