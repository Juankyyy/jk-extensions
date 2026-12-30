"use strict";

function startMarkdownViewer(fileUrl) {
  const original = document.body.firstElementChild;
  if (!/\.(?:md|markdown)$/i.test(fileUrl.pathname) ||
      !/^text\/(?:plain|(?:x-)?markdown)$/.test(document.contentType) ||
      original?.tagName !== "PRE" || document.body.childElementCount !== 1) return;

  const text = original.textContent;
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
    <header class="jk-toolbar">
      <div class="jk-toolbar-inner">
        <strong>JK Markdown</strong>
        <span id="file-name"></span>
        <div class="jk-controls">
          <button id="refresh" type="button" data-message="Refresh">Refresh</button>
          <button id="toggle-view" type="button" data-message="Source">Source</button>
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
    <main class="jk-main">
      <p id="viewer-status" class="jk-status" role="status" hidden></p>
      <article id="preview" class="markdown-body jk-document" hidden></article>
      <pre id="source" class="jk-source jk-document" hidden></pre>
    </main>`;

  const language = startLanguage(markdownSpanish);
  const fileLabel = document.getElementById("file-name");
  const refresh = document.getElementById("refresh");
  const toggle = document.getElementById("toggle-view");
  const status = document.getElementById("viewer-status");
  const preview = document.getElementById("preview");
  const raw = document.getElementById("source");
  const theme = document.getElementById("theme");

  function notify(message) {
    language.text(status, message);
    status.hidden = false;
  }

  function changeView(source) {
    raw.hidden = !source;
    preview.hidden = source;
    language.text(toggle, source ? "Preview" : "Source");
    if (!source) scrollToAnchor();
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
    if (area === "local" && changes.theme) applyTheme(changes.theme.newValue);
  });

  refresh.addEventListener("click", () => location.reload());
  toggle.addEventListener("click", () => changeView(raw.hidden));
  window.addEventListener("hashchange", scrollToAnchor);
  preview.addEventListener("click", (event) => {
    const link = event.target.closest("a[href^='#']");
    if (link && link.hash === location.hash && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      scrollToAnchor();
    }
  });

  fileLabel.textContent = shortPath;
  fileLabel.title = shortPath;
  document.title = shortPath;
  raw.textContent = text;
  try {
    preview.replaceChildren(renderMarkdown(text, fileUrl, language));
    changeView(false);
  } catch {
    toggle.disabled = true;
    notify("Could not render the preview. The source is still available.");
    changeView(true);
  }
}

if (location.protocol === "file:") startMarkdownViewer(new URL(location.href));
