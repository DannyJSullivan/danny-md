/* links.js — in-document link handling. Links in the rendered document are
   intercepted via event delegation on #docBody so they never navigate the
   WebView (which would replace the whole app): internal .md links open in the
   viewer, http(s) links open in the system browser, and #anchors scroll within
   the current document. */

// Resolve a link href against the current document's directory, collapsing "."
// and ".." segments. Returns an absolute, normalized path.
function resolveLinkHref(href) {
  const abs = activePath || "";
  const dir = abs.includes("/") ? abs.slice(0, abs.lastIndexOf("/")) : "";
  const p = href.startsWith("/") ? href : dir + "/" + href;
  const out = [];
  for (const part of p.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") { out.pop(); continue; }
    out.push(part);
  }
  return (p.startsWith("/") ? "/" : "") + out.join("/");
}

function initLinks() {
  $("#docBody").addEventListener("click", (e) => {
    const a = e.target.closest("a");
    if (!a) return;
    const href = a.getAttribute("href");
    if (!href) return;
    e.preventDefault(); // never let the WebView navigate away

    if (/^https?:\/\//i.test(href)) {
      api.open_external(href);
      return;
    }
    if (href.startsWith("#")) {
      const target = document.getElementById(decodeURIComponent(href.slice(1)));
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    // Internal file link: drop any #anchor, resolve, open if it's Markdown.
    const pathPart = href.split("#")[0];
    if (!pathPart) return; // pure anchor, handled above
    const resolved = resolveLinkHref(pathPart);
    if (/\.(md|markdown)$/i.test(resolved)) openFile(resolved);
    // Non-Markdown links are deliberately left as a no-op.
  });
}