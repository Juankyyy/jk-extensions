"use strict";

const language = startLanguage(markdownSpanish);
function bindCheckbox(id, key, loadError, saveError) {
  const input = document.getElementById(id);
  const status = document.getElementById(`${id}-status`);
  let savedValue;
  let revision = 0;

  function apply(value) {
    savedValue = value !== false;
    input.checked = savedValue;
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

  chrome.storage.local.get({ [key]: true }).then((settings) => {
    if (!revision) apply(settings[key]);
    input.disabled = false;
  }).catch(() => showStatus(loadError));

  input.addEventListener("change", async () => {
    const value = input.checked;
    const request = revision;
    input.disabled = true;
    showStatus();
    try {
      await chrome.storage.local.set({ [key]: value });
      if (request === revision) apply(value);
    } catch {
      input.checked = savedValue;
      showStatus(saveError);
    } finally {
      input.disabled = false;
    }
  });
}

bindCheckbox("auto-refresh", "autoRefresh",
  "Could not load the auto-refresh setting.", "Could not save the auto-refresh setting.");
bindCheckbox("remember-reading-position", "rememberReadingPosition",
  "Could not load the reading position setting.", "Could not save the reading position setting.");
