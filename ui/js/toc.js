/* toc.js — table of contents for long documents. Built from the rendered
   document's headings (the backend's Markdown `toc` extension gives each
   heading a unique id). The panel appears only when a document has enough
   headings AND the content pane is wide enough to fit it beside the doc —
   a ResizeObserver re-checks on window resize / sidebar drag so it hides
   rather than squeezing the document when space is tight. */

const TOC_MIN_HEADINGS = 5;        // headings needed before a TOC is worthwhile
const TOC_MIN_CONTENT_WIDTH = 640; // px of content pane needed to show the TOC

let tocAvailable = false; // does the current document have a TOC worth showing?
let tocObserver = null;   // keeps visibility in sync with the pane width

function renderToc() {
  const toc = $("#toc");
  toc.innerHTML = "";
  tocAvailable = false;
  const doc = $("#doc");
  const body = $("#docBody");
  if (!doc.hidden && body) {
    const headings = Array.from(body.querySelectorAll("h1,h2,h3,h4,h5,h6"))
      .filter((h) => h.id);
    if (headings.length >= TOC_MIN_HEADINGS) {
      buildToc(toc, headings);
      tocAvailable = true;
    }
  }
  updateTocVisibility();
}

function buildToc(toc, headings) {
  const title = document.createElement("div");
  title.className = "toc-title";
  title.textContent = "Contents";
  toc.append(title);

  // Normalize indentation so the shallowest heading level sits flush left.
  const minLevel = Math.min(...headings.map((h) => +h.tagName[1]));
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
    toc.append(item);
  }
}

function updateTocVisibility() {
  const wideEnough = $("#content").offsetWidth >= TOC_MIN_CONTENT_WIDTH;
  $("#toc").hidden = !(tocAvailable && wideEnough);
}

function initToc() {
  // Re-check visibility whenever the content pane resizes.
  tocObserver = new ResizeObserver(() => updateTocVisibility());
  tocObserver.observe($("#content"));
}