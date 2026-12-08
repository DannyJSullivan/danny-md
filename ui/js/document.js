/* document.js — rendering a Markdown file into the content pane. */

async function applyHighlight() {
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  $("#hl").textContent = await api.highlight_css(dark);
}

async function openFile(path) {
  activePath = path;
  expandAncestors(path);
  try {
    const res = await api.read_markdown(path);
    $("#docTitle").textContent = res.title;
    $("#docBody").innerHTML = res.error
      ? '<p class="error">Could not read file: ' + esc(res.error) + "</p>"
      : res.html;
  } catch (e) {
    // Surface bridge failures in the pane instead of failing silently.
    $("#docTitle").textContent = path.split("/").pop();
    $("#docBody").innerHTML =
      '<p class="error">Failed to open file: ' + esc(String(e)) + "</p>";
  }
  $("#doc").hidden = false;
  $("#placeholder").hidden = true;
  $("#content").scrollTop = 0;
  renderSidebar();
}