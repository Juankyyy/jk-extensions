"use strict";

const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");
const launcherManifest = require("../launcher/manifest.json");
const catalog = require("../launcher/catalog.json");
const volumeEntry = catalog.find(({ releaseName }) => releaseName === "volume");
const youtubeEntry = catalog.find(({ releaseName }) => releaseName === "youtube-tweaks");
const translateEntry = catalog.find(({ releaseName }) => releaseName === "translate");

function extensionId(manifest) {
  const key = Buffer.from(manifest.key, "base64");
  return Array.from(createHash("sha256").update(key).digest().subarray(0, 16), (byte) =>
    String.fromCharCode(97 + (byte >> 4), 97 + (byte & 15))).join("");
}

const launcherId = extensionId(launcherManifest);
const read = (path) => readFileSync(path, "utf8");
const settle = () => new Promise(setImmediate);

function runLauncher() {
  const receivers = new Map();
  let getLanguage;
  let storageChanged;
  let language;
  vm.runInNewContext(read("launcher/legacy-language.js"), {
    chrome: {
      runtime: {
        onMessageExternal: { addListener(listener) { getLanguage = listener; } },
        async sendMessage(id, message) {
          const listener = receivers.get(id);
          if (!listener) throw new Error("No open extension page");
          listener(message, { id: launcherId }, () => {});
        },
      },
      storage: {
        local: { async get(defaults) { return { language: language ?? defaults.language }; } },
        onChanged: { addListener(listener) { storageChanged = listener; } },
      },
    },
  });
  return {
    receivers,
    getLanguage,
    change(next) {
      language = next;
      storageChanged({ language: { newValue: next } }, "local");
    },
  };
}

function makeElement(dataset = {}) {
  return {
    dataset,
    hidden: false,
    disabled: true,
    listeners: {},
    addEventListener(name, listener) { this.listeners[name] = listener; },
  };
}

function runExtension(entry, launcher) {
  const input = makeElement();
  const source = makeElement({ message: "Language is managed by JK Launcher." });
  const status = makeElement();
  const label = makeElement();
  const elements = [source, status, label];
  const documentElement = { lang: "en" };
  let local;
  let receive;
  let focus;
  let launcherActive = true;
  const options = { "#language": input, "#language-source": source, "#language-status": status };
  const context = vm.createContext({
    document: {
      documentElement,
      querySelector: (selector) => options[selector],
      querySelectorAll: (selector) => selector === "[data-message]"
        ? elements.filter((element) => element.dataset.message !== undefined)
        : [],
    },
    window: { addEventListener(_event, listener) { focus = listener; } },
    chrome: {
      runtime: {
        onMessageExternal: { addListener(listener) { receive = listener; } },
        sendMessage(id, message) {
          assert.equal(id, launcherId);
          if (!launcherActive) return Promise.reject(new Error("Launcher disabled"));
          return new Promise((resolve) => launcher.getLanguage(message, { id: entry.id }, resolve));
        },
      },
      storage: {
        local: {
          async get(defaults) { return { language: local ?? defaults.language }; },
          async set(settings) { local = settings.language; },
        },
        onChanged: { addListener() {} },
      },
    },
  });
  vm.runInContext(read(`extensions/${entry.releaseName}/language.js`), context);
  const ui = vm.runInContext(`startLanguage({ "Volume set to {level}.": "Volumen ajustado al {level}." })`, context);
  ui.text(label, "Volume set to {level}.", { level: "200%" });
  launcher.receivers.set(entry.id, receive);
  return {
    input, source, documentElement, label, receive,
    setLauncherActive(active) { launcherActive = active; focus(); },
  };
}

test("launcher language reaches open and newly opened extensions and preserves standalone preferences", async () => {
  const launcher = runLauncher();
  const volume = runExtension(volumeEntry, launcher);
  await settle();
  assert.equal(volume.documentElement.lang, "en");
  assert.equal(volume.input.disabled, true);
  assert.equal(volume.source.hidden, false);

  volume.setLauncherActive(false);
  await settle();
  assert.equal(volume.input.disabled, false);
  assert.equal(volume.source.hidden, true);
  volume.input.value = "es";
  await volume.input.listeners.change();
  assert.equal(volume.label.textContent, "Volumen ajustado al 200%.");

  volume.setLauncherActive(true);
  await settle();
  assert.equal(volume.documentElement.lang, "en");
  launcher.change("es");
  await settle();
  assert.equal(volume.documentElement.lang, "es");

  const youtube = runExtension(youtubeEntry, launcher);
  await settle();
  assert.equal(youtube.documentElement.lang, "es");

  launcher.change("en");
  await settle();
  assert.equal(volume.documentElement.lang, "en");
  assert.equal(youtube.documentElement.lang, "en");
  volume.setLauncherActive(false);
  await settle();
  assert.equal(volume.documentElement.lang, "es");
});

test("language messaging is restricted to the supported extensions and their launcher", async () => {
  for (const { releaseName, id } of catalog) {
    const manifest = require(`../extensions/${releaseName}/manifest.json`);
    assert.deepEqual(manifest.externally_connectable.ids, [launcherId]);
    assert.equal(extensionId(manifest), id);
  }
  assert.deepEqual([...launcherManifest.externally_connectable.ids].sort(), catalog.map(({ id }) => id).sort());

  const launcher = runLauncher();
  const volume = runExtension(volumeEntry, launcher);
  const translateLanguage = new Promise((resolve) => {
    assert.equal(launcher.getLanguage({ type: "jk:get-language" }, { id: translateEntry.id }, resolve), true);
  });
  assert.equal((await translateLanguage).language, "en");
  assert.equal(launcher.getLanguage({ type: "jk:get-language" }, { id: "unrelated" }, assert.fail), undefined);
  assert.equal(volume.receive({ type: "jk:language-changed" }, { id: "unrelated" }, assert.fail), undefined);
  await settle();
});
