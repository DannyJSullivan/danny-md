/* toc.js — table of contents panel for documents that have headings. It sits
   on the LEFT of the document pane and can be collapsed to a slim strip. It is
   built from the rendered document's headings (the backend's Markdown `toc`
   extension gives each heading a unique id). The whole panel hides when the
   content pane is too narrow to fit it; a ResizeObserver re-checks on window
   resize / sidebar drag so it steps aside instead of squeezing the doc. */

const TOC_MIN_CONTENT_WIDTH = 640; // px of content pane needed to show the TOC

let tocAvailable = false; // does the current document have headings for a TOC?
let tocCollapsed = false; // user preference: collapse to a slim strip?
let tocObserver = null;

function renderToc() {
  const toc = $("#toc");
  toc.innerHTML = "";
  toc.classList.remove("collapsed");
  tocAvailable = false;

  const doc = $("#doc");
  const body = $("#docBody");
  if (!doc.hidden && body) {
    const headings = Array.from(body.querySelectorAll("h1,h2,h3,h4,h5,h6"))
      .filter((h) => h.id);
    if (headings.length > 0) {
      buildToc(toc, headings);
      tocAvailable = true;
    }
  }
  updateTocVisibility();
}

function buildToc(toc, headings) {
  if (tocCollapsed) {
    // Slim strip: an expand button plus a vertical "Contents" label.
    toc.classList.add("collapsed");
    const expand = document.createElement("button");
    expand.className = "toc-expand";
    expand.textContent = "\u00bb"; // »
    expand.title = "Expand contents";
    expand.onclick = () => setTocCollapsed(false);
    const label = document.createElement("div");
    label.className = "toc-vertical-label";
    label.textContent = "Contents";
    toc.append(expand, label);
    return;
  }

  // Expanded: a header (title + collapse button) followed by the heading list.
  const header = document.createElement("div");
  header.className = "toc-header";
  const title = document.createElement("span");
  title.className = "toc-title";
  title.textContent = "Contents";
  const collapse = document.createElement("button");
  collapse.className = "toc-collapse";
  collapse.textContent = "\u00ab"; // «
  collapse.title = "Collapse contents";
  collapse.onclick = () => setTocCollapsed(true);
  header.append(title, collapse);
  toc.append(header);

  // Normalize indentation so the shallowest heading level sits flush left.
  const minLevel = Math.min(...headings.map((h) => +h.tagName[1]));
  const list = document.createElement("div");
  list.className = "toc-list";
  for (const h of headings) {
    const level = +h.tagName[1];
    const item = document.createElement("a");
    item.className = "toc-item toc-l" + Math.min(level - minLevel, 5);
    item.href = "#" + h.id;
    item.textContent = h.textContent.trim() || "(untitled section)";
    item.title = item.textContent;
    item.onclick = (e) => {
      e.preventDefault();
      h.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    list.append(item);
  }
  toc.append(list);
}

function setTocCollapsed(collapsed) {
  tocCollapsed = collapsed;
  api.set_setting("toc_collapsed", collapsed);
  renderToc();
}

function updateTocVisibility() {
  const wideEnough = $("#content").offsetWidth >= TOC_MIN_CONTENT_WIDTH;
  $("#toc").hidden = !(tocAvailable && wideEnough);
}

function initToc() {
  api.get_setting("toc_collapsed").then((saved) => {
    tocCollapsed = saved === true || saved === "true";
    renderToc(); // re-render with the restored preference
  });
  // Re-check visibility whenever the content pane resizes.
  tocObserver = new ResizeObserver(() => updateTocVisibility());
  tocObserver.observe($("#content"));
}