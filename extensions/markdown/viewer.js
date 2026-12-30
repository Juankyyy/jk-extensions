"use strict";

async function startMarkdownViewer(fileUrl) {
  const original = document.body.firstElementChild;
  if (!/\.(?:md|markdown)$/i.test(fileUrl.pathname) ||
      !/^text\/(?:plain|(?:x-)?markdown)$/.test(document.contentType) ||
      original?.tagName !== "PRE" || document.body.childElementCount !== 1) return;

  history.scrollRestoration = "manual";
  const documentUrl = new URL(fileUrl);
  documentUrl.search = "";
  documentUrl.hash = "";
  const previewPositionKey = `readingPosition:preview:${documentUrl.href}`;
  const sourcePositionKey = `readingPosition:source:${documentUrl.href}`;
  const savedPositions = chrome.storage.local.get({
    rememberReadingPosition: true,
    [previewPositionKey]: null,
    [sourcePositionKey]: null,
  }).catch(() => ({ rememberReadingPosition: false }));

  let text = original.textContent.replace(/\r\n?/g, "\n");
  const [folder, name] = fileUrl.pathname.split("/").slice(-2).map((segment) => {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  });
  const shortPath = folder ? `${folder}/${name}` : name;

  document.body.classList.add("jk-markdown");
  document.body.innerHTML = `
    <header class="jk-toolbar jk-reader-toolbar">
      <div class="jk-toolbar-inner">
        <strong>JK Markdown</strong>
        <span id="file-name"></span>
        <div class="jk-controls">
          <button id="refresh" type="button" data-message="Refresh">Refresh</button>
          <button id="toggle-view" type="button" data-message="Source" disabled>Source</button>
          <label class="jk-theme">
            <span data-message="Theme">Theme</span>
            <select id="theme">
              <option value="system" data-message="System">System</option>
              <option value="light" data-message="Light">Light</option>
              <option value="dark" data-message="Dark">Dark</option>
            </select>
          </label>
        </div>
      </div>
    </header>
    <main class="jk-main jk-reader">
      <p id="viewer-status" class="jk-status" role="status" hidden></p>
      <p id="refresh-status" class="jk-status" role="status" data-message="Could not read the file. Auto-refresh will retry." hidden>Could not read the file. Auto-refresh will retry.</p>
      <div class="jk-reader-layout">
        <nav id="contents" class="jk-contents" aria-labelledby="contents-heading" hidden>
          <h2 id="contents-heading" data-message="Contents">Contents</h2>
          <p id="contents-empty" data-message="No headings in this document." hidden>No headings in this document.</p>
          <ol id="contents-list"></ol>
        </nav>
        <article id="preview" class="markdown-body jk-document" hidden></article>
        <pre id="source" class="jk-source jk-document" hidden></pre>
      </div>
    </main>`;

  const language = startLanguage(markdownSpanish);
  const fileLabel = document.getElementById("file-name");
  const refresh = document.getElementById("refresh");
  const toggle = document.getElementById("toggle-view");
  const contents = document.getElementById("contents");
  const contentsList = document.getElementById("contents-list");
  const contentsEmpty = document.getElementById("contents-empty");
  const status = document.getElementById("viewer-status");
  const refreshStatus = document.getElementById("refresh-status");
  const preview = document.getElementById("preview");
  const raw = document.getElementById("source");
  const theme = document.getElementById("theme");
  const renderError = "Could not render the preview. The source is still available.";
  let sourceSelected = false;
  let contentsEntries = [];
  let currentLink;
  let anchorPosition;
  let contentsFrame = 0;
  let followPreviewAnchor = true;
  let pendingPreviewRestore;
  let lastScrollY;
  let rememberPosition;
  let saveTimer;
  let pendingPositions = {};
  const readingPositions = {};

  function notify(message) {
    language.text(status, message);
    status.hidden = false;
  }

  function changeView(source) {
    raw.hidden = !source;
    preview.hidden = source;
    contents.hidden = source;
    language.text(toggle, source ? "Preview" : "Source");
    scheduleCurrentSection();
  }

  function readingPositionKey() {
    return raw.hidden ? previewPositionKey : sourcePositionKey;
  }

  function rememberReadingPosition() {
    const { scrollY } = window;
    if (pendingPreviewRestore || scrollY === lastScrollY) return;
    lastScrollY = scrollY;
    const key = readingPositionKey();
    readingPositions[key] = scrollY;
    if (!rememberPosition) return;
    pendingPositions[key] = scrollY;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveReadingPositions, 500);
  }

  function saveReadingPositions() {
    clearTimeout(saveTimer);
    if (!Object.keys(pendingPositions).length) return;
    const positions = pendingPositions;
    pendingPositions = {};
    chrome.storage.local.set(positions).catch(() => {});
  }

  function finishReading() {
    rememberReadingPosition();
    saveReadingPositions();
  }

  function restoreReadingPosition() {
    const key = readingPositionKey();
    let anchored = false;
    if (key === previewPositionKey && followPreviewAnchor) {
      followPreviewAnchor = false;
      anchored = scrollToAnchor() === true;
    }
    const offset = readingPositions[key] ?? 0;
    if (!anchored) window.scrollTo(0, offset);
    lastScrollY = window.scrollY;
    if (anchored) readingPositions[key] = lastScrollY;
    // An image without reserved space can make the initial layout too short.
    if (key === previewPositionKey && (anchored || lastScrollY < offset) &&
        Array.from(preview.querySelectorAll("img")).some((image) => !image.complete)) {
      pendingPreviewRestore = anchored ? "anchor" : "position";
    }
  }

  function cancelPreviewRestore() {
    pendingPreviewRestore = undefined;
  }

  function retryPreviewRestore() {
    if (!pendingPreviewRestore) return;
    followPreviewAnchor = pendingPreviewRestore === "anchor";
    cancelPreviewRestore();
    restoreReadingPosition();
  }

  function updateContents() {
    const headings = Array.from(preview.querySelectorAll("h1, h2, h3, h4, h5, h6"));
    currentLink = undefined;
    anchorPosition = undefined;
    contentsEntries = headings.map((heading) => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      const anchor = heading.querySelector(":scope > .heading-anchor");
      const label = heading.cloneNode(true);
      label.querySelector(":scope > .heading-anchor")?.remove();
      const level = document.createElement("span");
      level.className = "jk-visually-hidden";
      language.text(level, "Heading level {level}: ", { level: heading.tagName.slice(1) });
      link.append(level, document.createTextNode(
        label.textContent.trim() || Array.from(label.querySelectorAll("img[alt]"), (image) => image.alt).filter(Boolean).join(" ") || "#",
      ));
      link.setAttribute("href", anchor.hash || "#");
      item.className = `jk-contents-level-${heading.tagName.slice(1)}`;
      item.append(link);
      return { heading, item, link };
    });
    contentsList.replaceChildren(...contentsEntries.map(({ item }) => item));
    contentsEmpty.hidden = contentsEntries.length > 0;
  }

  function setCurrentSection(link) {
    if (link === currentLink) return;
    currentLink?.removeAttribute("aria-current");
    currentLink = link;
    if (!link) return;
    link.setAttribute("aria-current", "location");
    if (contents.scrollHeight <= contents.clientHeight) return;
    const bounds = contents.getBoundingClientRect();
    const row = link.getBoundingClientRect();
    if (row.top < bounds.top) contents.scrollTop += row.top - bounds.top - 8;
    else if (row.bottom > bounds.bottom) contents.scrollTop += row.bottom - bounds.bottom + 8;
  }

  function scheduleCurrentSection() {
    if (contentsFrame || contents.hidden || !contentsEntries.length) return;
    contentsFrame = requestAnimationFrame(() => {
      contentsFrame = 0;
      if (contents.hidden) return;
      const page = document.scrollingElement;
      if (anchorPosition?.scrollTop === page.scrollTop &&
          isVisibleHeading(anchorPosition.entry.heading) &&
          Math.abs(anchorPosition.entry.heading.getBoundingClientRect().top - anchorPosition.headingTop) < 1) {
        setCurrentSection(anchorPosition.entry.link);
        return;
      }
      anchorPosition = undefined;
      const atEnd = page.scrollTop > 0 && page.scrollTop + page.clientHeight >= page.scrollHeight - 2;
      let firstVisible;
      let active;
      for (const { heading, link } of contentsEntries) {
        if (!isVisibleHeading(heading)) continue;
        const { top } = heading.getBoundingClientRect();
        if (top < page.clientHeight) firstVisible ??= link;
        if (top <= (atEnd ? page.clientHeight : 96)) active = link;
      }
      setCurrentSection(active ?? firstVisible);
    });
  }

  function isVisibleHeading(heading) {
    for (let closed = heading.closest("details:not([open])"); closed;
      closed = closed.parentElement?.closest("details:not([open])")) {
      if (!closed.querySelector(":scope > summary")?.contains(heading)) return false;
    }
    return true;
  }

  function renderDocument() {
    raw.textContent = text;
    try {
      preview.replaceChildren(renderMarkdown(text, fileUrl, language));
      updateContents();
      toggle.disabled = false;
      if (status.dataset.message === renderError) {
        language.text(status, "");
        status.hidden = true;
      }
      changeView(sourceSelected);
    } catch {
      preview.replaceChildren();
      toggle.disabled = true;
      notify(renderError);
      changeView(true);
    }
  }

  function scrollToAnchor() {
    if (preview.hidden || !location.hash) return;
    let anchor;
    try {
      anchor = decodeURIComponent(location.hash.slice(1));
    } catch {
      return;
    }
    const name = markdownAnchorPrefix + anchor;
    const heading = document.getElementById(name);
    const target = heading && preview.contains(heading) ? heading :
      Array.from(preview.querySelectorAll("a[name]")).find((link) => link.name === name);
    if (!target) return;
    for (let parent = target.parentElement; parent !== preview; parent = parent.parentElement) {
      if (parent.matches("details")) parent.open = true;
    }
    target.scrollIntoView({ block: "start" });
    const entry = contentsEntries.find(({ heading }) => heading === target);
    anchorPosition = entry ? {
      entry,
      scrollTop: document.scrollingElement.scrollTop,
      headingTop: entry.heading.getBoundingClientRect().top,
    } : undefined;
    scheduleCurrentSection();
    return true;
  }

  function applyTheme(value) {
    theme.value = value === "dark" || value === "light" ? value : "system";
    document.body.dataset.theme = theme.value;
  }

  theme.disabled = true;
  chrome.storage.local.get({ theme: "system" }).then(({ theme: value }) => {
    applyTheme(value);
  }).catch(() => {}).finally(() => { theme.disabled = false; });
  theme.addEventListener("change", async () => {
    applyTheme(theme.value);
    try {
      await chrome.storage.local.set({ theme: theme.value });
    } catch {
      notify("Could not save the theme.");
    }
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.theme) applyTheme(changes.theme.newValue);
    if (changes.rememberReadingPosition) {
      rememberPosition = changes.rememberReadingPosition.newValue !== false;
      if (!rememberPosition) {
        clearTimeout(saveTimer);
        pendingPositions = {};
        if (pendingPreviewRestore === "position") {
          cancelPreviewRestore();
          lastScrollY = window.scrollY;
          readingPositions[previewPositionKey] = lastScrollY;
        }
      }
    }
  });

  refresh.addEventListener("click", () => location.reload());
  fileLabel.textContent = shortPath;
  fileLabel.title = shortPath;
  document.title = shortPath;

  const saved = await savedPositions;
  rememberPosition ??= saved.rememberReadingPosition !== false;
  if (rememberPosition) {
    for (const key of [previewPositionKey, sourcePositionKey]) {
      const offset = saved[key];
      if (Number.isFinite(offset) && offset >= 0) readingPositions[key] = offset;
    }
  }
  renderDocument();
  restoreReadingPosition();

  toggle.addEventListener("click", () => {
    cancelPreviewRestore();
    rememberReadingPosition();
    sourceSelected = !sourceSelected;
    changeView(sourceSelected);
    restoreReadingPosition();
  });
  window.addEventListener("hashchange", () => {
    cancelPreviewRestore();
    if (preview.hidden) followPreviewAnchor = true;
    else if (scrollToAnchor()) rememberReadingPosition();
  });
  window.addEventListener("scroll", scheduleCurrentSection, { passive: true });
  window.addEventListener("scroll", rememberReadingPosition, { passive: true });
  window.addEventListener("pagehide", finishReading);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) finishReading();
  });
  window.addEventListener("wheel", cancelPreviewRestore, { passive: true });
  window.addEventListener("pointerdown", cancelPreviewRestore, { passive: true });
  window.addEventListener("keydown", cancelPreviewRestore);
  window.addEventListener("resize", scheduleCurrentSection);
  preview.addEventListener("load", retryPreviewRestore, true);
  preview.addEventListener("error", retryPreviewRestore, true);
  preview.addEventListener("toggle", scheduleCurrentSection, true);
  new ResizeObserver(scheduleCurrentSection).observe(preview);
  function followSameAnchor(event) {
    const link = event.target.closest("a[href^='#']");
    if (link && link.hash === location.hash && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      cancelPreviewRestore();
      scrollToAnchor();
    }
  }
  preview.addEventListener("click", followSameAnchor);
  contentsList.addEventListener("click", followSameAnchor);

  watchMarkdown((source) => {
    const nextText = source.replace(/\r\n?/g, "\n");
    if (nextText === text) return;
    rememberReadingPosition();
    const { scrollX, scrollY } = window;
    const wasSource = preview.hidden;
    text = nextText;
    renderDocument();
    if (wasSource !== preview.hidden) {
      cancelPreviewRestore();
      restoreReadingPosition();
    } else if (pendingPreviewRestore) {
      retryPreviewRestore();
    } else {
      window.scrollTo(scrollX, scrollY);
      rememberReadingPosition();
    }
  }, (failed) => { refreshStatus.hidden = !failed; });
}

if (location.protocol === "file:") startMarkdownViewer(new URL(location.href));
