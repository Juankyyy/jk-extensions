"use strict";

const markdownAnchorPrefix = "user-content-";
const markdownAlerts = {
  NOTE: "Note",
  TIP: "Tip",
  IMPORTANT: "Important",
  WARNING: "Warning",
  CAUTION: "Caution",
};

function renderMarkdown(source, fileUrl, language) {
  const html = marked.parse(source, { gfm: true });
  const content = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      "a", "abbr", "b", "blockquote", "br", "caption", "code", "dd", "del",
      "details", "div", "dl", "dt", "em", "h1", "h2", "h3", "h4", "h5", "h6",
      "hr", "i", "img", "input", "ins", "kbd", "li", "ol", "p", "pre", "s",
      "samp", "span", "strong", "sub", "summary", "sup", "table", "tbody", "td",
      "th", "thead", "tr", "tt", "ul", "var",
    ],
    ALLOWED_ATTR: [
      "align", "alt", "checked", "class", "colspan", "disabled", "height", "href",
      "id", "name", "open", "rowspan", "src", "start", "title", "type", "valign", "width",
    ],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
    SANITIZE_NAMED_PROPS: true,
  });

  for (const element of content.querySelectorAll("[class]")) {
    const syntax = element.matches("pre > code") &&
      Array.from(element.classList).find((name) => /^language-[\w-]+$/.test(name));
    if (syntax) element.className = syntax;
    else element.removeAttribute("class");
  }

  for (const input of content.querySelectorAll("input")) {
    const task = input.closest("li");
    if (!task || input.type !== "checkbox") {
      input.remove();
      continue;
    }
    input.disabled = true;
    task.classList.add("task-list-item");
  }

  for (const link of content.querySelectorAll("a[href]")) {
    const href = link.getAttribute("href");
    if (href.startsWith("#")) continue;
    const url = markdownResourceUrl(href, fileUrl, true);
    if (!url) link.removeAttribute("href");
    else {
      link.href = url.href;
      if (url.protocol === "http:" || url.protocol === "https:") {
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }
    }
  }

  for (const image of content.querySelectorAll("img[src]")) {
    const url = markdownResourceUrl(image.getAttribute("src"), fileUrl, false);
    if (!url) image.removeAttribute("src");
    else {
      image.referrerPolicy = "no-referrer";
      image.loading = "lazy";
      image.src = url.href;
    }
  }

  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode;
    if (text.parentElement?.closest("code, pre")) continue;
    text.data = text.data.replace(/:([\w+-]+):/g, (match, alias) =>
      Object.hasOwn(markdownEmoji, alias) ? markdownEmoji[alias] : match);
  }

  for (const quote of content.children) {
    if (!quote.matches("blockquote")) continue;
    const text = quote.firstElementChild?.firstChild;
    if (text?.nodeType !== Node.TEXT_NODE) continue;
    const marker = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\n|$)/i.exec(text.data);
    if (!marker || (marker[0].endsWith("]") && text.nextSibling)) continue;
    const kind = marker[1].toUpperCase();
    text.data = text.data.slice(marker[0].length);
    const paragraph = text.parentElement;
    if (!paragraph.textContent && !paragraph.childElementCount) paragraph.remove();
    const title = document.createElement("p");
    title.className = "markdown-alert-title";
    language.text(title, markdownAlerts[kind]);
    quote.classList.add("markdown-alert", `markdown-alert-${kind.toLowerCase()}`);
    quote.prepend(title);
  }

  addMarkdownHeadingAnchors(content);
  return content;
}

function highlightMarkdownCode(content) {
  for (const code of content.querySelectorAll("pre > code[class]")) {
    const name = code.className.slice("language-".length).toLowerCase();
    if (Object.hasOwn(Prism.languages, name) && typeof Prism.languages[name] === "object") {
      Prism.highlightElement(code);
    }
  }
}

function highlightMarkdownSource(source, text) {
  function appendTokens(parent, tokens) {
    for (const token of tokens) {
      if (typeof token === "string") {
        parent.append(token);
        continue;
      }
      const span = document.createElement("span");
      span.className = ["token", token.type, token.alias].flat().filter(Boolean).join(" ");
      if (typeof token.content === "string") span.textContent = token.content;
      else appendTokens(span, token.content);
      parent.append(span);
    }
  }

  // Build from tokens so the source stays literal, including non-breaking spaces.
  const content = document.createDocumentFragment();
  appendTokens(content, Prism.tokenize(text, Prism.languages.markdown));
  source.replaceChildren(content);
}

function markdownResourceUrl(value, fileUrl, isLink) {
  // Reject control characters before the URL parser can silently normalize them.
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;
  const path = value.trim();
  if (!path) return null;
  try {
    const url = new URL(path, fileUrl);
    if (url.protocol === "https:" || url.protocol === "http:") return url;
    if (isLink && url.protocol === "mailto:") return url;
    if (url.protocol === "file:" && url.host === fileUrl.host &&
        !/^(?:[\\/]|[a-z][a-z0-9+.-]*:)/i.test(path)) return url;
  } catch {
    // Malformed references have no navigation or image source.
  }
  return null;
}

function addMarkdownHeadingAnchors(content) {
  const used = new Set();
  for (const element of content.querySelectorAll("[id], a[name]")) {
    if (element.id) used.add(element.id);
    if (element.matches("a[name]")) used.add(element.name);
  }

  for (const heading of content.querySelectorAll("h1, h2, h3, h4, h5, h6")) {
    const label = heading.textContent;
    const slug = label.toLowerCase()
      .replace(/[\uFE0E\uFE0F\u20E3]/g, "")
      .replace(/[^\p{L}\p{N}\p{M}_ -]/gu, "")
      .replaceAll(" ", "-") || "section";
    let anchor = heading.id.slice(markdownAnchorPrefix.length);
    if (!anchor) {
      anchor = slug;
      for (let index = 1; used.has(markdownAnchorPrefix + anchor); index++) anchor = `${slug}-${index}`;
      heading.id = markdownAnchorPrefix + anchor;
      used.add(heading.id);
    }
    const link = document.createElement("a");
    link.className = "heading-anchor";
    link.href = "#";
    link.hash = encodeURIComponent(anchor);
    link.setAttribute("aria-label", label || "#");
    link.textContent = "#";
    heading.prepend(link);
  }
}
