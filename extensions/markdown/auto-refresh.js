"use strict";

function watchMarkdown(onUpdate, setReadError) {
  let enabled;
  let timer;
  let reading = false;
  let revision = 0;

  function schedule(delay = 1000) {
    clearTimeout(timer);
    if (enabled && !document.hidden && !reading) timer = setTimeout(check, delay);
  }

  async function check() {
    if (!enabled || document.hidden || reading) return;
    const request = revision;
    reading = true;
    let response;
    try {
      response = await chrome.runtime.sendMessage({
        type: "jk-markdown:read-file",
        encoding: document.characterSet,
      });
    } catch {
      // A file being saved can be unavailable temporarily.
    } finally {
      reading = false;
      schedule();
    }
    if (request !== revision || document.hidden) return;
    const readError = typeof response?.text !== "string";
    setReadError(readError);
    if (!readError) onUpdate(response.text);
  }

  function applySetting(value) {
    enabled = value !== false;
    revision++;
    if (!enabled) setReadError(false);
    schedule();
  }

  document.addEventListener("visibilitychange", () => {
    revision++;
    schedule(0);
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.autoRefresh) applySetting(changes.autoRefresh.newValue);
  });
  chrome.storage.local.get({ autoRefresh: true }).then(({ autoRefresh }) => {
    if (enabled === undefined) applySetting(autoRefresh);
  }).catch(() => {});
}
