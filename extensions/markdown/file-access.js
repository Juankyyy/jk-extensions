"use strict";

const language = startLanguage(markdownSpanish);
const fileAccessRequired = document.getElementById("file-access-required");
const fileAccessStatus = document.getElementById("file-access-status");

async function refreshFileAccess() {
  try {
    fileAccessRequired.hidden = await chrome.extension.isAllowedFileSchemeAccess();
  } catch {
    // Changing file access restarts the extension and can invalidate this tab.
    if (!chrome.runtime?.id) location.reload();
    else fileAccessRequired.hidden = false;
  }
}

document.getElementById("file-access-settings").addEventListener("click", async () => {
  try {
    await chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
  } catch {
    language.text(fileAccessStatus, "Open the browser’s extension manager to enable file access for JK Markdown.");
    fileAccessStatus.hidden = false;
  }
});

window.addEventListener("focus", refreshFileAccess);
refreshFileAccess();
