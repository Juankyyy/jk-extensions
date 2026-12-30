"use strict";

function mountMarkdownSettings() {
  const panel = document.getElementById("settings-panel");
  panel.innerHTML = `
    <header class="jk-settings-header">
      <h1 id="settings-heading" data-message="Settings">Settings</h1>
      <button id="close-settings" type="button" data-message="Close" autofocus hidden>Close</button>
    </header>
    <div class="jk-settings-body">
      <section class="jk-settings-group" aria-labelledby="settings-appearance">
        <h2 id="settings-appearance" data-message="Appearance">Appearance</h2>
        <div class="jk-setting-row">
          <label for="theme" data-message="Theme">Theme</label>
          <select id="theme" aria-describedby="theme-status" disabled>
            <option value="system" data-message="System">System</option>
            <option value="light" data-message="Light">Light</option>
            <option value="dark" data-message="Dark">Dark</option>
          </select>
        </div>
        <p id="theme-status" class="jk-setting-status" role="status" hidden></p>
        <label class="jk-setting-row jk-setting-toggle">
          <span>
            <span id="show-contents-label" data-message="Show table of contents">Show table of contents</span>
            <small id="show-contents-description" data-message="Show a navigable list of headings in the preview.">Show a navigable list of headings in the preview.</small>
          </span>
          <input id="show-contents" type="checkbox" aria-labelledby="show-contents-label" aria-describedby="show-contents-description show-contents-status" checked disabled>
        </label>
        <p id="show-contents-status" class="jk-setting-status" role="status" hidden></p>
        <label class="jk-setting-row jk-setting-toggle">
          <span>
            <span id="syntax-highlighting-label" data-message="Syntax highlighting">Syntax highlighting</span>
            <small id="syntax-highlighting-description" data-message="Color Markdown source and code blocks in supported languages.">Color Markdown source and code blocks in supported languages.</small>
          </span>
          <input id="syntax-highlighting" type="checkbox" aria-labelledby="syntax-highlighting-label" aria-describedby="syntax-highlighting-description syntax-highlighting-status" checked disabled>
        </label>
        <p id="syntax-highlighting-status" class="jk-setting-status" role="status" hidden></p>
      </section>
      <section class="jk-settings-group" aria-labelledby="settings-reading">
        <h2 id="settings-reading" data-message="Reading">Reading</h2>
        <label class="jk-setting-row jk-setting-toggle">
          <span>
            <span id="auto-refresh-label" data-message="Auto-refresh">Auto-refresh</span>
            <small id="auto-refresh-description" data-message="Update the preview when the file changes while its tab is visible.">Update the preview when the file changes while its tab is visible.</small>
          </span>
          <input id="auto-refresh" type="checkbox" aria-labelledby="auto-refresh-label" aria-describedby="auto-refresh-description auto-refresh-status" checked disabled>
        </label>
        <p id="auto-refresh-status" class="jk-setting-status" role="status" hidden></p>
        <label class="jk-setting-row jk-setting-toggle">
          <span>
            <span id="remember-reading-position-label" data-message="Remember reading position">Remember reading position</span>
            <small id="remember-reading-position-description" data-message="Resume where you left off when reopening a file. Positions are stored on this device.">Resume where you left off when reopening a file. Positions are stored on this device.</small>
          </span>
          <input id="remember-reading-position" type="checkbox" aria-labelledby="remember-reading-position-label" aria-describedby="remember-reading-position-description remember-reading-position-status" checked disabled>
        </label>
        <p id="remember-reading-position-status" class="jk-setting-status" role="status" hidden></p>
      </section>
      <section class="jk-settings-group" aria-labelledby="settings-language">
        <h2 id="settings-language" data-message="Language">Language</h2>
        <select id="language" aria-labelledby="settings-language" aria-describedby="language-source language-status" disabled>
          <option value="en">English</option>
          <option value="es">Español</option>
        </select>
        <p id="language-source" class="jk-setting-description" data-message="Language is managed by JK Launcher." hidden>Language is managed by JK Launcher.</p>
        <p id="language-status" class="jk-setting-status" role="status"></p>
      </section>
    </div>`;

  const opener = document.getElementById("open-settings");
  if (opener) {
    const close = document.getElementById("close-settings");
    close.hidden = false;
    close.addEventListener("click", () => panel.close());
    opener.addEventListener("click", () => panel.showModal());
    panel.addEventListener("close", () => opener.focus({ preventScroll: true }));
  }

  const language = startLanguage(markdownSpanish);
  bindMarkdownSetting(language, "theme", "theme", "system",
    "Could not load the theme.", "Could not save the theme.");
  bindMarkdownSetting(language, "show-contents", "showContents", true,
    "Could not load the table of contents setting.", "Could not save the table of contents setting.");
  bindMarkdownSetting(language, "syntax-highlighting", "syntaxHighlighting", true,
    "Could not load the syntax highlighting setting.", "Could not save the syntax highlighting setting.");
  bindMarkdownSetting(language, "auto-refresh", "autoRefresh", true,
    "Could not load the auto-refresh setting.", "Could not save the auto-refresh setting.");
  bindMarkdownSetting(language, "remember-reading-position", "rememberReadingPosition", true,
    "Could not load the reading position setting.", "Could not save the reading position setting.");
  return language;
}

function bindMarkdownSetting(language, id, key, defaultValue, loadError, saveError) {
  const input = document.getElementById(id);
  const status = document.getElementById(`${id}-status`);
  const isCheckbox = input.type === "checkbox";
  let savedValue;
  let revision = 0;

  function apply(value) {
    if (isCheckbox) {
      savedValue = value !== false;
      input.checked = savedValue;
    } else {
      savedValue = value === "dark" || value === "light" ? value : defaultValue;
      input.value = savedValue;
      document.body.dataset.theme = savedValue;
    }
  }

  function showStatus(message = "") {
    language.text(status, message);
    status.hidden = !message;
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes[key]) return;
    revision++;
    apply(changes[key].newValue);
  });

  chrome.storage.local.get({ [key]: defaultValue }).then((settings) => {
    if (!revision) apply(settings[key]);
    input.disabled = false;
  }).catch(() => showStatus(loadError));

  input.addEventListener("change", async () => {
    const value = isCheckbox ? input.checked : input.value;
    const request = revision;
    input.disabled = true;
    showStatus();
    try {
      await chrome.storage.local.set({ [key]: value });
      if (request === revision) apply(value);
    } catch {
      apply(savedValue);
      showStatus(saveError);
    } finally {
      input.disabled = false;
    }
  });
}

if (location.protocol === "chrome-extension:" && document.getElementById("settings-page")) mountMarkdownSettings();
