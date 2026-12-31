import { modules } from "./bundled-modules.js";
import { stopVolume } from "./modules/volume/service-worker.js";
import "./modules/markdown/service-worker.js";
import "./modules/translate/background.js";
import "./legacy-language.js";

let pending = Promise.resolve();

function enqueue(task) {
  const operation = pending.then(task);
  pending = operation.catch((error) => console.warn("Could not configure modules:", error));
  return operation;
}

async function configureScripts({ scripts }, enabled) {
  if (!scripts.length) return;
  const ids = scripts.map(({ id }) => id);
  const registered = new Set((await chrome.scripting.getRegisteredContentScripts({ ids })).map(({ id }) => id));
  if (!enabled) {
    if (registered.size) await chrome.scripting.unregisterContentScripts({ ids: [...registered] });
    return;
  }
  const existing = scripts.filter(({ id }) => registered.has(id));
  const missing = scripts.filter(({ id }) => !registered.has(id));
  if (existing.length) await chrome.scripting.updateContentScripts(existing);
  if (missing.length) await chrome.scripting.registerContentScripts(missing);
}

async function setModule(module, enabled) {
  const { stateKey, permissions } = module;
  if (enabled && permissions && !await chrome.permissions.contains(permissions)) return false;
  const wasEnabled = (await chrome.storage.local.get(stateKey))[stateKey] === true;
  try {
    await configureScripts(module, enabled);
    const save = () => chrome.storage.local.set({ [stateKey]: enabled });
    if (!enabled && module.id === "volume") await stopVolume(save);
    else await save();
  } catch (error) {
    await configureScripts(module, wasEnabled);
    throw error;
  }
  return true;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== "jk:set-module" || typeof message.enabled !== "boolean" ||
      sender.url?.split("#", 1)[0] !== chrome.runtime.getURL("popup/popup.html")) return;
  const module = modules.find(({ id }) => id === message.id);
  if (!module) return;
  enqueue(() => setModule(module, message.enabled)).then(
    (ok) => respond({ ok }),
    () => respond({ ok: false }),
  );
  return true;
});

chrome.runtime.onInstalled.addListener(() => {
  enqueue(async () => {
    const selected = await chrome.storage.local.get(modules.map(({ stateKey }) => stateKey));
    for (const module of modules) {
      const enabled = selected[module.stateKey] === true;
      if (enabled && module.permissions && !await chrome.permissions.contains(module.permissions)) {
        await setModule(module, false);
      } else {
        await configureScripts(module, enabled);
      }
    }
  });
});

chrome.permissions.onRemoved.addListener(() => {
  enqueue(async () => {
    const selected = await chrome.storage.local.get(modules.map(({ stateKey }) => stateKey));
    for (const module of modules) {
      if (selected[module.stateKey] === true && module.permissions &&
          !await chrome.permissions.contains(module.permissions)) {
        await setModule(module, false);
      }
    }
  });
});
