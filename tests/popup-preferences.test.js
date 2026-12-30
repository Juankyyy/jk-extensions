"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("launcher update controls appear in settings", () => {
  const html = fs.readFileSync("launcher/popup/popup.html", "utf8");
  assert.doesNotMatch(html, /Uso de recursos|administrador de tareas/i);
  const home = html.split('<section id="library"')[0];
  assert.doesNotMatch(home, /id="(?:launcher-update|check-updates)"/);
  assert.match(html, /id="settings"[\s\S]*id="launcher-update"[\s\S]*id="check-updates"/);
});

class Element {
  constructor() {
    this.listeners = {};
    this.attributes = {};
    this.dataset = {};
    this.children = [];
    this.hidden = false;
    this.open = false;
    this.textContent = "";
  }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  dispatch(name) { return this.listeners[name]?.({ currentTarget: this }); }
  getAttribute(name) { return this.attributes[name]; }
  setAttribute(name, value) { this.attributes[name] = value; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  get childElementCount() { return this.children.length; }
  get lastElementChild() { return this.children.at(-1); }
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
}

async function settle() {
  for (let i = 0; i < 5; i++) await new Promise(setImmediate);
}

async function setup({
  autoUpdates = true, language, failStorage = false, failWrite = false, initialPermission = false,
  denyPermission = false, catalog = [], installed = [], existingUrl, releases = []
} = {}) {
  const elements = new Map();
  const get = (selector) => {
    if (!elements.has(selector)) {
      const element = new Element();
      if (selector === "#auto-updates" || selector === "#language") element.disabled = true;
      elements.set(selector, element);
    }
    return elements.get(selector);
  };
  const tabs = ["home", "library", "store", "settings"].map((name) => {
    const tab = new Element();
    tab.attributes["aria-controls"] = name;
    get(`#${name}`).hidden = name !== "home";
    return tab;
  });
  tabs[3].dataset.message = "Settings";
  const navigation = get("nav");
  navigation.dataset.label = "Sections";
  let permission = initialPermission;
  const openedUrls = [];
  let requests = 0;
  let networkChecks = 0;
  let saved = {};
  const documentElement = { lang: "en" };
  const chrome = {
    runtime: { getURL: (path) => path, getManifest: () => ({ version: "0.1.0" }) },
    tabs: { create: async ({ url }) => { openedUrls.push(url); } },
    storage: { local: {
      get: async () => {
        if (failStorage) throw new Error("Storage unavailable");
        return { autoUpdates, language };
      },
      set: async (value) => {
        if (failWrite) {
          failWrite = false;
          throw new Error("Write failed");
        }
        saved = { ...saved, ...value };
      }
    } },
    permissions: {
      contains: async ({ permissions }) => permissions[0] === "management" || permission,
      request: async () => { requests++; permission = !denyPermission; return permission; },
      remove: async () => { permission = false; return true; }
    },
    management: { getAll: async () => installed },
    downloads: { search: async ({ url }) => url === existingUrl ? [{ id: 10, exists: true }] : [] }
  };
  const context = vm.createContext({
    chrome, URL, AbortController,
    document: {
      documentElement,
      querySelector: get,
      getElementById: (id) => get(`#${id}`),
      querySelectorAll(selector) {
        if (selector === '[role="tab"]') return tabs;
        if (selector === "[data-message]") return [tabs[3]];
        if (selector === "[data-label]") return [navigation];
        return [];
      },
      createElement: () => new Element()
    },
    fetch: async (url) => {
      if (url === "catalog.json") return { ok: true, json: async () => catalog };
      networkChecks++;
      return { ok: true, json: async () => releases };
    }
  });
  vm.runInContext(fs.readFileSync("launcher/popup/releases.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("launcher/popup/language.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("launcher/popup/popup.js", "utf8"), context);
  await settle();
  return { get, tabs, context, documentElement, openedUrls, networkChecks: () => networkChecks,
    requests: () => requests, saved: () => saved.autoUpdates, savedLanguage: () => saved.language };
}

test("Home opens active JK YouTube settings and lists JK Volume without an action", async () => {
  const catalog = require("../launcher/catalog.json");
  const installed = catalog.map(({ id }) => ({ id, enabled: true, optionsUrl: `chrome-extension://${id}/options.html` }));
  const app = await setup({ catalog, installed, autoUpdates: false, language: "es" });
  const volume = catalog.find(({ releaseName }) => releaseName === "volume");
  const youtube = catalog.find(({ releaseName }) => releaseName === "youtube-tweaks");
  const homeRow = (app, id) => app.get("#home-installed").children.find((row) => row.dataset.id === id);
  const volumeRow = homeRow(app, volume.id);
  const youtubeRow = homeRow(app, youtube.id);
  assert.equal(volumeRow.type, undefined);
  assert.equal(volumeRow.listeners.click, undefined);
  assert.equal(youtubeRow.type, "button");
  assert.equal(youtubeRow.getAttribute("aria-label"), "Abrir los ajustes de JK YouTube");
  assert.equal(youtubeRow.getAttribute("aria-describedby"), youtubeRow.lastElementChild.lastElementChild.id);
  await youtubeRow.dispatch("click");
  const installedYouTube = installed.find(({ id }) => id === youtube.id);
  assert.deepEqual(app.openedUrls, [installedYouTube.optionsUrl]);

  installedYouTube.enabled = false;
  const inactive = await setup({ catalog, installed, autoUpdates: false });
  const inactiveRow = homeRow(inactive, youtube.id);
  assert.equal(inactiveRow.listeners.click, undefined);
});

test("disabled automatic checks persist and manual checks still work", async () => {
  const app = await setup({ autoUpdates: false });
  assert.equal(app.networkChecks(), 0);
  assert.equal(app.get("#auto-updates").checked, false);
  app.get("#check-updates").dispatch("click");
  await settle();
  assert.equal(app.networkChecks(), 1);
  const input = app.get("#auto-updates");
  input.checked = true;
  await input.dispatch("change");
  assert.equal(app.saved(), true);
  input.checked = false;
  await input.dispatch("change");
  assert.equal(app.saved(), false);
  assert.equal(app.networkChecks(), 1);
});

test("automatic checks are enabled by default and fail closed if storage fails", async () => {
  const normal = await setup();
  assert.equal(normal.networkChecks(), 1);
  const failed = await setup({ failStorage: true });
  assert.equal(failed.networkChecks(), 0);
  assert.equal(failed.get("#auto-updates").disabled, true);
  assert.match(failed.get("#message").textContent, /settings/);
});

test("downloads permission is optional and requested only on approval", async () => {
  const app = await setup({ autoUpdates: false });
  app.tabs[1].dispatch("click");
  assert.equal(app.get("#downloads-dialog").open, false);
  app.tabs[2].dispatch("click");
  assert.equal(app.get("#downloads-dialog").open, false);
  assert.equal(app.requests(), 0);
  app.tabs[3].dispatch("click");
  app.get("#downloads-button").dispatch("click");
  assert.equal(app.get("#downloads-dialog").open, true);
  app.get("#downloads-dismiss").dispatch("click");
  assert.equal(app.get("#downloads-dialog").open, false);
  app.tabs[0].dispatch("click");
  app.tabs[3].dispatch("click");
  assert.equal(app.get("#downloads-dialog").open, false);
  app.get("#downloads-button").dispatch("click");
  assert.equal(app.get("#downloads-dialog").open, true);
  app.get("#downloads-allow").dispatch("click");
  await settle();
  assert.equal(app.requests(), 1);
  assert.match(app.get("#downloads-button").textContent, /Disable/);
  app.get("#downloads-button").dispatch("click");
  await settle();
  assert.match(app.get("#downloads-button").textContent, /Enable/);
});

test("a successful retry clears a storage error", async () => {
  const app = await setup({ autoUpdates: true, failWrite: true });
  const input = app.get("#auto-updates");
  input.checked = false;
  await input.dispatch("change");
  assert.equal(input.checked, true);
  assert.match(app.get("#message").textContent, /save/);
  input.checked = false;
  await input.dispatch("change");
  assert.equal(app.saved(), false);
  assert.equal(app.get("#message").textContent, "");
});

test("a manually dismissed dialog does not reopen automatically", async () => {
  const app = await setup({ autoUpdates: false, initialPermission: true });
  app.tabs[3].dispatch("click");
  app.get("#downloads-button").dispatch("click");
  await settle();
  app.get("#downloads-button").dispatch("click");
  app.get("#downloads-dismiss").dispatch("click");
  app.tabs[0].dispatch("click");
  app.tabs[3].dispatch("click");
  assert.equal(app.get("#downloads-dialog").open, false);
});

test("denied download permission leaves the store and library usable", async () => {
  const app = await setup({ autoUpdates: false, denyPermission: true });
  app.tabs[3].dispatch("click");
  app.get("#downloads-button").dispatch("click");
  app.get("#downloads-allow").dispatch("click");
  await settle();
  assert.equal(app.requests(), 1);
  app.tabs[2].dispatch("click");
  assert.equal(app.get("#store").hidden, false);
  app.tabs[1].dispatch("click");
  assert.equal(app.get("#library").hidden, false);
  assert.match(app.get("#message").textContent, /not granted/i);
  assert.match(app.get("#downloads-button").textContent, /Enable/);
});

test("download tracking appears only under launcher permissions", () => {
  const html = fs.readFileSync("launcher/popup/popup.html", "utf8");
  const beforeSettings = html.split('<section id="settings"')[0];
  assert.doesNotMatch(beforeSettings, /id="downloads-button"/);
  assert.match(html, /id="permissions-title"[\s\S]*id="downloads-button"/);
});

function findText(element, text) {
  if (element.textContent === text) return element;
  for (const child of element.children) {
    const found = findText(child, text);
    if (found) return found;
  }
}

test("the store distinguishes available, downloaded and installed extensions", async () => {
  const [entry] = require("../launcher/catalog.json");
  const defaults = { autoUpdates: false, catalog: [entry], initialPermission: true };
  const available = await setup(defaults);
  assert.ok(findText(available.get("#store-list"), "Download ZIP"));
  assert.ok(findText(available.get("#library-list"), "Browse store"));

  const downloaded = await setup({ ...defaults, existingUrl: entry.downloadUrl });
  const store = downloaded.get("#store-list");
  assert.ok(findText(store, "Ready to install."));
  assert.equal(findText(store, "Download ZIP"), undefined);
  assert.equal(findText(downloaded.get("#library-list"), "Browse store"), undefined);
  downloaded.tabs[2].dispatch("click");
  findText(store, "How to install").dispatch("click");
  assert.equal(downloaded.get("#installation").open, true);
  assert.equal(downloaded.get("#store").hidden, false);

  const installed = await setup({
    ...defaults, existingUrl: entry.downloadUrl, installed: [{ id: entry.id, enabled: false, version: entry.version }]
  });
  assert.ok(findText(installed.get("#home-installed"), "Inactive"));
  assert.ok(findText(installed.get("#store-list"), "Installed"));
  assert.ok(findText(installed.get("#store-list"), "View in My extensions"));
  assert.equal(findText(installed.get("#store-list"), "Download ZIP"), undefined);
  findText(installed.get("#library-list"), "Features").dispatch("click");
  assert.equal(installed.get("#features-dialog").open, true);
  assert.ok(findText(installed.get("#features-list"), entry.features[0]));
});

test("an unreleased extension is recognized locally and only enters the store once a ZIP is published", async () => {
  const entry = require("../launcher/catalog.json").find(({ releaseName }) => releaseName === "markdown");
  const defaults = { catalog: [entry], initialPermission: true };
  const unpacked = await setup({
    ...defaults, autoUpdates: false, installed: [{ id: entry.id, enabled: true, version: entry.version }]
  });
  assert.ok(findText(unpacked.get("#library-list"), entry.name));
  assert.equal(findText(unpacked.get("#store-list"), entry.name), undefined);

  const filename = `markdown-${entry.version}-chrome.zip`;
  const url = `https://github.com/Juankyyy/jk-extensions/releases/download/v1.0.0/${filename}`;
  const published = await setup({
    ...defaults,
    releases: [{
      tag_name: "v1.0.0", draft: false, prerelease: false,
      assets: [{ name: filename, state: "uploaded", browser_download_url: url }]
    }]
  });
  assert.equal(findText(published.get("#store-list"), "Download ZIP").href, url);
});

test("a newer ZIP is available in the library when only the older ZIP was downloaded", async () => {
  const [entry] = require("../launcher/catalog.json");
  const filename = `${entry.releaseName}-1.0.0-chrome.zip`;
  const latestUrl = `https://github.com/Juankyyy/jk-extensions/releases/download/v1.0.0/${filename}`;
  const defaults = {
    catalog: [entry], initialPermission: true,
    releases: [{
      tag_name: "v1.0.0", draft: false, prerelease: false,
      assets: [{ name: filename, state: "uploaded", browser_download_url: latestUrl }]
    }]
  };
  const older = await setup({ ...defaults, existingUrl: entry.downloadUrl });
  const store = older.get("#store-list");
  assert.ok(findText(store, "A newer ZIP is available: 1.0.0"));
  assert.ok(findText(store, "View in My extensions"));
  assert.equal(findText(store, "Download newer version"), undefined);
  assert.equal(findText(older.get("#library-list"), "Download newer version").href, latestUrl);

  const current = await setup({ ...defaults, existingUrl: latestUrl });
  assert.equal(findText(current.get("#library-list"), "Download newer version"), undefined);

  const unknownVersion = await setup({
    ...defaults, catalog: [{ ...entry, version: undefined }], existingUrl: entry.downloadUrl
  });
  assert.ok(findText(unknownVersion.get("#store-list"), "Latest published version: 1.0.0"));
  assert.equal(findText(unknownVersion.get("#library-list"), "Download published version").href, latestUrl);
});

test("changing the launcher language refreshes catalog text without checking the network", async () => {
  const catalog = require("../launcher/catalog.json");
  const app = await setup({ autoUpdates: false, catalog });
  const input = app.get("#language");
  const storeDescription = () => app.get("#store-list").children[0].children[1].textContent;
  assert.equal(input.value, "en");
  assert.equal(storeDescription(), catalog[0].description);
  assert.equal(app.tabs[3].textContent, "Settings");

  input.value = "es";
  await input.dispatch("change");
  assert.equal(app.documentElement.lang, "es");
  assert.equal(app.savedLanguage(), "es");
  assert.equal(storeDescription(), catalog[0].es.description);
  assert.equal(app.tabs[3].textContent, "Ajustes");
  assert.equal(app.get("nav").getAttribute("aria-label"), "Secciones");
  assert.equal(app.networkChecks(), 0);
  assert.equal(app.get("#downloads-status").textContent, "Desactivado");
  findText(app.get("#store-list"), "Funciones").dispatch("click");
  assert.equal(app.get("#features-dialog").open, true);
  assert.ok(findText(app.get("#features-heading"), `Funciones de ${catalog[0].name}`));
  assert.ok(findText(app.get("#features-list"), catalog[0].es.features[0]));

  const reopened = await setup({ autoUpdates: false, catalog, language: app.savedLanguage() });
  assert.equal(reopened.documentElement.lang, "es");
  reopened.get("#language").value = "en";
  await reopened.get("#language").dispatch("change");
  assert.equal(reopened.documentElement.lang, "en");
  assert.equal(reopened.savedLanguage(), "en");
});

test("a failed language write leaves the previous language in effect", async () => {
  const app = await setup({ autoUpdates: false, failWrite: true });
  const input = app.get("#language");
  input.value = "es";
  await input.dispatch("change");
  assert.equal(input.value, "en");
  assert.equal(app.documentElement.lang, "en");
  assert.match(app.get("#message").textContent, /Could not save the language setting/);
});
