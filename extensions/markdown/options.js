"use strict";

const language = startLanguage(markdownSpanish);
const autoRefreshInput = document.getElementById("auto-refresh");
const autoRefreshStatus = document.getElementById("auto-refresh-status");
let savedAutoRefresh;
let revision = 0;

function setAutoRefresh(value) {
  savedAutoRefresh = value !== false;
  autoRefreshInput.checked = savedAutoRefresh;
}

function showAutoRefreshStatus(message = "") {
  language.text(autoRefreshStatus, message);
  autoRefreshStatus.hidden = !message;
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.autoRefresh) return;
  revision++;
  setAutoRefresh(changes.autoRefresh.newValue);
});

chrome.storage.local.get({ autoRefresh: true }).then(({ autoRefresh }) => {
  if (!revision) setAutoRefresh(autoRefresh);
  autoRefreshInput.disabled = false;
}).catch(() => {
  showAutoRefreshStatus("Could not load the auto-refresh setting.");
});

autoRefreshInput.addEventListener("change", async () => {
  const autoRefresh = autoRefreshInput.checked;
  const request = revision;
  autoRefreshInput.disabled = true;
  showAutoRefreshStatus();
  try {
    await chrome.storage.local.set({ autoRefresh });
    if (request === revision) setAutoRefresh(autoRefresh);
  } catch {
    autoRefreshInput.checked = savedAutoRefresh;
    showAutoRefreshStatus("Could not save the auto-refresh setting.");
  } finally {
    autoRefreshInput.disabled = false;
  }
});
