/* state.js — shared state and small helpers. Loaded first; other modules
   rely on these globals, so keep this file at the top of the load order. */

const $ = (s) => document.querySelector(s);

let api = null;          // window.pywebview.api, set in boot()
let roots = [];          // [{path, name, exists, files:[], expanded:Set, collapsed, searchCollapsed:Set}]
let tabs = [];           // ordered list of open file paths (the tab bar)
let activePath = null;   // currently displayed file (absolute path)
let filterText = "";     // live filter/search query
let searchMode = "path"; // "path" = filter by file path; "text" = full-text content search
let sortMode = "name";   // "name" = alphabetical; "modified" = newest first, mtime shown
let focusedPath = null;  // path of the keyboard-focused tree row (folder or file)
let focusRegion = null;  // "filter" | "tree" | "toc" | null — region Tab cycles through
let dragRootPath = null; // root being drag-reordered, if any
let dragTabPath = null;  // tab being drag-reordered, if any
let recentFiles = [];    // recently opened file paths, most-recent-first (⌘P palette)

function esc(s) {
  const d = document.createElement("span");
  d.textContent = s;
  return d.innerHTML;
}

function rootName(p) {
  return p.split("/").filter(Boolean).pop() || p;
}