"use strict";

// Keep this file in sync with JK YouTube; each package is installed independently.
function startLanguage(spanish) {
  const launcherId = "djcfkocpgemefcpggkbdpdclbegblcme";
  const input = document.querySelector("#language");
  const source = document.querySelector("#language-source");
  const status = document.querySelector("#language-status");
  const argumentsByElement = new WeakMap();
  let language = "en";
  let followsLauncher = false;
  let loading = true;
  let saving = false;
  let revision = 0;

  function t(key, values = {}) {
    const template = language === "es" ? (spanish[key] ?? key) : key;
    return template.replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match);
  }

  function text(element, key, values) {
    element.dataset.message = key;
    argumentsByElement.set(element, values);
    element.textContent = t(key, values);
  }

  function apply(next) {
    language = next;
    document.documentElement.lang = next;
    for (const element of document.querySelectorAll("[data-message]")) {
      element.textContent = t(element.dataset.message, argumentsByElement.get(element));
    }
    for (const element of document.querySelectorAll("[data-tooltip]")) {
      element.title = t(element.dataset.tooltip);
    }
    if (input) {
      input.value = next;
      input.disabled = loading || saving || followsLauncher;
      source.hidden = !followsLauncher;
    }
  }

  async function refresh() {
    const request = ++revision;
    const [local, launcher] = await Promise.all([
      chrome.storage.local.get({ language: "en" }).catch(() => null),
      chrome.runtime.id === launcherId ? null : chrome.runtime.sendMessage(launcherId, { type: "jk:get-language" }).catch(() => null),
    ]);
    if (request !== revision) return;

    followsLauncher = chrome.runtime.id === launcherId || launcher?.language === "en" || launcher?.language === "es";
    loading = !followsLauncher && !local;
    const selected = launcher?.language ?? local?.language;
    apply(selected === "es" ? "es" : "en");
    if (status && loading) text(status, "Could not load the language setting.");
    else if (status?.dataset.message === "Could not load the language setting.") text(status, "");
  }

  input?.addEventListener("change", async () => {
    const selected = input.value;
    if (input.disabled || (selected !== "en" && selected !== "es")) return;
    saving = true;
    input.disabled = true;
    text(status, "");
    try {
      await chrome.storage.local.set({ language: selected });
    } catch {
      text(status, "Could not save the language setting.");
    } finally {
      saving = false;
      await refresh();
    }
  });

  chrome.runtime.onMessageExternal.addListener((message, sender, respond) => {
    if (sender.id !== launcherId || message?.type !== "jk:language-changed") return;
    refresh();
    respond({ ok: true });
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.language && !saving) refresh();
  });
  window.addEventListener("focus", refresh);
  refresh();
  return { t, text };
}
