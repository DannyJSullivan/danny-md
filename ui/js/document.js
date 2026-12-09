/* document.js — rendering a Markdown file into the content pane. The tab
   lifecycle (open/activate/close) lives in tabs.js; this module only draws. */

let renderSeq = 0; // guards against out-of-order async renders
let wideMode = false; // spread the doc wider (for tables etc.); persisted
let docScale = 1; // document font scale (⌘+ / ⌘− / ⌘0); persisted
let scrollMemory = new Map(); // path -> last scrollTop, so tabs keep your place
let displayedPath = null; // the path currently drawn in #doc
let pendingHeading = null; // heading anchor to scroll to after the next render

function applyWideMode() {
  $("#doc").classList.toggle("wide", wideMode);
  $("#wideToggle").classList.toggle("active", wideMode);
}

function setWideMode(on) {
  wideMode = on;
  applyWideMode();
  api.set_setting("wide_mode", on);
}

function initWideToggle() {
  $("#wideToggle").addEventListener("click", () => setWideMode(!wideMode));
}

// Font size scales the document by multiplying a 14px base (via the
// --doc-scale custom property); the em-based headings and inheriting text
// follow. Clamped to 50%-200%.
function applyFontSize() {
  $("#doc").style.setProperty("--doc-scale", String(docScale));
}

function adjustFontSize(delta) {
  docScale = Math.min(2, Math.max(0.5, Math.round((docScale + delta) * 10) / 10));
  applyFontSize();
  api.set_setting("doc_scale", docScale);
}

function resetFontSize() {
  docScale = 1;
  applyFontSize();
  api.set_setting("doc_scale", docScale);
}

// Scroll to a heading by its anchor slug or its text (case-insensitive); used
// by the CLI's `file.md#heading` form.
function scrollToHeading(anchor) {
  if (!anchor) return;
  const lower = anchor.toLowerCase();
  const heads = $("#docBody").querySelectorAll("h1,h2,h3,h4,h5,h6");
  let el = null;
  for (const h of heads) if (h.id === anchor) { el = h; break; }
  if (!el) for (const h of heads) if (h.id && h.id.toLowerCase() === lower) { el = h; break; }
  if (!el) for (const h of heads) if (h.textContent.trim().toLowerCase() === lower) { el = h; break; }
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function applyHighlight() {
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  $("#hl").textContent = await api.highlight_css(dark);
}

// Draw `path` into the document pane. Does not touch the tab bar.
async function renderDoc(path) {
  const seq = ++renderSeq;
  // Remember where the outgoing document was scrolled before replacing it.
  if (displayedPath) scrollMemory.set(displayedPath, $("#docScroll").scrollTop);
  expandAncestors(path);
  try {
    const res = await api.read_markdown(path);
    if (seq !== renderSeq) return; // a newer render superseded this one
    $("#docTitle").textContent = res.title;
    $("#docBody").innerHTML = res.error
      ? '<p class="error">Could not read file: ' + esc(res.error) + "</p>"
      : res.html;
  } catch (e) {
    if (seq !== renderSeq) return;
    // Surface bridge failures in the pane instead of failing silently.
    $("#docTitle").textContent = path.split("/").pop();
    $("#docBody").innerHTML =
      '<p class="error">Failed to open file: ' + esc(String(e)) + "</p>";
  }
  if (seq !== renderSeq) return;
  $("#doc").hidden = false;
  $("#placeholder").hidden = true;
  displayedPath = path;
  $("#docScroll").scrollTop = scrollMemory.get(path) || 0;
  renderToc();
  if (pendingHeading) {
    const h = pendingHeading;
    pendingHeading = null;
    scrollToHeading(h);
  }
}
