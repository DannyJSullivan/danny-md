/* document.js — rendering a Markdown file into the content pane. The tab
   lifecycle (open/activate/close) lives in tabs.js; this module only draws. */

let renderSeq = 0; // guards against out-of-order async renders
let wideMode = false; // spread the doc wider (for tables etc.); persisted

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

async function applyHighlight() {
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  $("#hl").textContent = await api.highlight_css(dark);
}

// Draw `path` into the document pane. Does not touch the tab bar.
async function renderDoc(path) {
  const seq = ++renderSeq;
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
  $("#docScroll").scrollTop = 0;
  renderToc();
}
