/* copymarkdown.js — copy a selection from a document as Markdown.
   The browser would flatten the selection to plain text; we intercept the
   copy event, serialize the selection's HTML back to Markdown, and put that
   on the clipboard (text/plain), keeping the rendered HTML for rich targets.
   Hand-rolled (no dependency) and deliberately conservative: unknown elements
   pass their children through, so surprises degrade to readable text. */

function initCopyMarkdown() {
  document.addEventListener("copy", (e) => {
    const body = $("#docBody");
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!body.contains(range.commonAncestorContainer)) return; // not a doc selection
    const md = tidyMarkdown(nodesToMarkdown(range.cloneContents().childNodes));
    if (!md) return;
    e.preventDefault();
    if (e.clipboardData) {
      e.clipboardData.setData("text/plain", md);
      const tmp = document.createElement("div");
      tmp.appendChild(range.cloneContents());
      e.clipboardData.setData("text/html", tmp.innerHTML);
    }
  });
}

function nodesToMarkdown(nodes) {
  let out = "";
  for (const node of nodes) out += nodeToMarkdown(node);
  return out;
}

function nodeToMarkdown(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent.replace(/\s+/g, " ");
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";

  const tag = node.tagName.toLowerCase();
  const kids = () => nodesToMarkdown(node.childNodes);

  switch (tag) {
    case "h1": case "h2": case "h3": case "h4": case "h5": case "h6":
      return "\n\n" + "#".repeat(+tag[1]) + " " +
             kids().replace(/\s+/g, " ").trim() + "\n\n";
    case "p":
      return "\n\n" + kids() + "\n\n";
    case "br":
      return "  \n";
    case "hr":
      return "\n\n---\n\n";
    case "strong": case "b": {
      const t = kids();
      return t.trim() ? "**" + t + "**" : t;
    }
    case "em": case "i": {
      const t = kids();
      return t.trim() ? "*" + t + "*" : t;
    }
    case "del": case "s": {
      const t = kids();
      return t.trim() ? "~~" + t + "~~" : t;
    }
    case "code": // inline code; fenced blocks are handled by <pre>
      return "`" + node.textContent + "`";
    case "pre": {
      const code = node.querySelector("code") || node;
      const text = code.textContent.replace(/\n+$/, "");
      return "\n\n```" + detectLanguage(code) + "\n" + text + "\n```\n\n";
    }
    case "a": {
      const href = node.getAttribute("href");
      const text = kids();
      return href ? "[" + text + "](" + href + ")" : text;
    }
    case "img":
      return "![" + (node.getAttribute("alt") || "") + "](" +
             (node.getAttribute("src") || "") + ")";
    case "ul": case "ol":
      return "\n\n" + listToMarkdown(node, tag === "ol", 0) + "\n\n";
    case "blockquote": {
      const inner = kids().trim();
      return "\n\n" + inner.split("\n").map((l) => (l ? "> " + l : ">")).join("\n") + "\n\n";
    }
    case "table":
      return "\n\n" + tableToMarkdown(node) + "\n\n";
    default:
      // Divs, spans, and anything unexpected: pass children through.
      return kids();
  }
}

// Codehilite may tag the language on the <code>, the <pre>, or the wrapper.
function detectLanguage(codeEl) {
  let el = codeEl;
  for (let i = 0; i < 3 && el; i++) {
    const m = el.className && String(el.className).match(/(?:language|lang)-(\S+)/);
    if (m) return m[1];
    el = el.parentElement;
  }
  return "";
}

function listToMarkdown(list, ordered, depth) {
  const lines = [];
  let index = 1;
  for (const li of Array.from(list.children)) {
    if (li.tagName.toLowerCase() !== "li") continue;
    const indent = "  ".repeat(depth);
    const marker = ordered ? index++ + "." : "-";
    let inline = "";
    let nested = "";
    for (const child of Array.from(li.childNodes)) {
      const t = child.nodeType === Node.ELEMENT_NODE
        ? child.tagName.toLowerCase() : null;
      if (t === "ul" || t === "ol") nested += listToMarkdown(child, t === "ol", depth + 1);
      else if (t === "p") inline += nodesToMarkdown(Array.from(child.childNodes));
      else inline += nodeToMarkdown(child);
    }
    inline = inline.replace(/\s+/g, " ").trim();
    lines.push(indent + marker + " " + inline);
    if (nested) lines.push(nested.replace(/\n+$/, ""));
  }
  return lines.join("\n");
}

function tableToMarkdown(table) {
  const rows = [];
  for (const tr of Array.from(table.querySelectorAll("tr"))) {
    const cells = Array.from(tr.children)
      .filter((c) => c.tagName === "TH" || c.tagName === "TD")
      .map((c) => nodesToMarkdown(Array.from(c.childNodes))
        .replace(/\s+/g, " ").trim().replace(/\|/g, "\\|"));
    if (cells.length) rows.push(cells);
  }
  if (rows.length === 0) return "";
  const width = Math.max(...rows.map((r) => r.length));
  for (const r of rows) while (r.length < width) r.push("");
  const out = ["| " + rows[0].join(" | ") + " |",
               "| " + rows[0].map(() => "---").join(" | ") + " |"];
  for (const r of rows.slice(1)) out.push("| " + r.join(" | ") + " |");
  return out.join("\n");
}

// Normalize blank lines: collapse runs of blank lines to one and drop stray
// whitespace-only lines (an artifact of whitespace between block elements) —
// but never touch the insides of fenced code blocks.
function tidyMarkdown(md) {
  const out = [];
  let inCode = false;
  for (const line of md.split("\n")) {
    if (line.trim().startsWith("```")) { inCode = !inCode; out.push(line); continue; }
    out.push(!inCode && line.trim() === "" ? "" : line);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}