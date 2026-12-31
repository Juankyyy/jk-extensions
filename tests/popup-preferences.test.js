"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const { getModules } = require("../scripts/stage-launcher.cjs");

class Element {
  constructor() {
    this.listeners = {};
    this.attributes = {};
    this.dataset = {};
    this.children = [];
  }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  dispatch(name, event) { return this.listeners[name]?.(event); }
  getAttribute(name) { return this.attributes[name]; }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; }
  focus() { this.focused = true; }
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatch("close"); }
  append(...children) { this.children.push(...children); }
  prepend(...children) { this.children.unshift(...children); }
  before(...siblings) { this.insertSiblings(0, siblings); }
  after(...siblings) { this.insertSiblings(1, siblings); }
  insertSiblings(offset, siblings) {
    const parent = this.parentElement;
    const children = parent.children.filter((child) => !siblings.includes(child));
    children.splice(children.indexOf(this) + offset, 0, ...siblings);
    parent.replaceChildren(...children);
  }
  contains(element) { return this === element || this.children.some((child) => child.contains(element)); }
  replaceChildren(...children) { this.children = children; }
}

test("module popups use the header logo to return to their launch section", async () => {
  const read = readFileSync("launcher/popup/module-popup.js", "utf8");
  async function mount(hash, settingsOnly, enabled) {
    const brand = new Element();
    const logo = new Element();
    const title = new Element();
    brand.append(logo, title);
    brand.querySelector = (selector) => selector === "img" ? logo : null;
    logo.replaceWith = (replacement) => brand.replaceChildren(replacement, title);
    const redirects = [];
    const context = {
      brand, settingsOnly,
      animatePopupArrival() {},
      navigatePopup: (url, direction) => redirects.push({ url, direction }),
      location: { hash, replace: (url) => redirects.push(url) },
      document: { head: new Element(), createElement: () => new Element(), createElementNS: () => new Element() },
      chrome: {
        runtime: { getURL: (path) => path },
        storage: {
          local: { get: async () => ({ "jkModule:translate": enabled, language: "es" }) },
          onChanged: { addListener() {} },
        },
      },
    };
    const opened = await vm.runInNewContext(
      `${read.replace(/^import .*\r?\n/gm, "").replace("export ", "")}\nmountModulePopup("translate", brand, { settingsOnly })`, context,
    );
    return { opened, brand, back: brand.children[0], logo, redirects };
  }
  const fromHome = await mount("#home", false, true);
  assert.equal(fromHome.opened, true);
  assert.equal(fromHome.back.href, "popup/popup.html");
  assert.equal(fromHome.back.attributes["aria-label"], "Volver a Inicio");
  assert.equal(fromHome.brand.children.length, 2);
  assert.equal(fromHome.back.children[0], fromHome.logo);
  assert.equal(fromHome.back.children[2].textContent, "Volver a Inicio");
  fromHome.back.dispatch("click", { button: 0, preventDefault() {} });
  fromHome.back.dispatch("click", { button: 0, ctrlKey: true, preventDefault: assert.fail });
  assert.deepEqual(fromHome.redirects, [{ url: "popup/popup.html", direction: "back" }]);
  const fromSettings = await mount("#settings", true, false);
  assert.equal(fromSettings.opened, true);
  assert.equal(fromSettings.back.href, "popup/popup.html#extensions");
  assert.equal(fromSettings.back.children[2].textContent, "Volver a Extensiones");
  const disabled = await mount("", false, false);
  assert.equal(disabled.opened, false);
  assert.deepEqual(disabled.redirects, ["popup/popup.html#extensions"]);
});

async function setup({ preferences = {}, denyPermission = false, rejectLayoutSave = false, checkLatest = async () => null, hash = "" } = {}) {
  const modules = getModules();
  const elements = new Map();
  const get = (selector) => {
    if (!elements.has(selector)) elements.set(selector, new Element());
    return elements.get(selector);
  };
  const tabs = ["home", "extensions", "settings"].map((name) => {
    const tab = get(`#${name}-tab`);
    tab.setAttribute("aria-controls", name);
    tab.setAttribute("aria-selected", String(name === "home"));
    get(`#${name}`).hidden = name !== "home";
    return tab;
  });
  const body = get("body");
  const classes = new Set();
  body.classList = { toggle: (name, on) => on ? classes.add(name) : classes.delete(name) };
  function mountChildren(parent, ...children) {
    parent.replaceChildren(...children);
    for (const child of children) child.parentElement = parent;
  }
  mountChildren(body, get(".header"), get(".tabs"), get("main"));
  mountChildren(get("#home"), get(".overview-section"), get("#home-shortcuts"));
  mountChildren(get(".overview-section"), get("#overview-heading"));
  mountChildren(get("#home-shortcuts"), get(".shortcuts-heading"), get("#shortcut-list"), get("#shortcut-editor"));
  const state = { ...preferences };
  const navigations = [];
  const openedTabs = [];
  let checks = 0;
  const listeners = [];
  get("#youtube-dialog").querySelector = get;
  const context = vm.createContext({
    modules, AbortSignal, fetch() {},
    animatePopupArrival() {},
    navigatePopup: async (url) => { navigations.push(url); },
    Releases: {
      ...require("../launcher/popup/releases.js"),
      async checkLatest(...args) {
        checks++;
        return checkLatest(...args);
      },
    },
    document: {
      body, documentElement: {}, querySelector: get,
      querySelectorAll: (selector) => selector === '[role="tab"]' ? tabs : [],
      getElementById: (id) => get(`#${id}`),
      createElement: () => new Element(),
      createElementNS: () => new Element(),
    },
    location: { hash, assign: (url) => navigations.push(url) },
    chrome: {
      runtime: {
        getManifest: () => ({ version: "0.3.0" }), getURL: (page) => page,
        async sendMessage({ type, id, enabled }) {
          assert.equal(type, "jk:set-module");
          await save({ [`jkModule:${id}`]: enabled });
          return { ok: true };
        },
      },
      storage: {
        local: {
          get(defaults, callback) {
            const values = { ...defaults, ...state };
            if (callback) callback(values);
            else return Promise.resolve(values);
          },
          async set(value, callback) {
            if (rejectLayoutSave && "invertPopupLayout" in value) throw new Error("Storage write rejected");
            await save(value);
            callback?.();
          },
        },
        onChanged: { addListener(listener) { listeners.push(listener); } },
      },
      tabs: { create: async ({ url }) => openedTabs.push(url) },
      permissions: { request: async () => !denyPermission },
    },
  });

  async function save(value) {
    Object.assign(state, value);
    const changes = Object.fromEntries(Object.entries(value).map(([key, newValue]) => [key, { newValue }]));
    for (const listener of listeners) listener(changes, "local");
  }

  const read = (file) => readFileSync(`launcher/popup/${file}`, "utf8");
  vm.runInContext(read("language.js"), context);
  vm.runInContext(readFileSync("extensions/youtube-tweaks/options/preferences.js", "utf8"), context);
  await vm.runInContext(`(async () => {${read("popup.js").replace(/^import .*\r?\n/gm, "")}})()`, context);
  return { get, state, classes, navigations, openedTabs, checks: () => checks };
}

const cards = (app, list) => app.get(`#${list}-list`).children.filter((element) => element.dataset.module);
const ids = (app, list) => cards(app, list).map((card) => card.dataset.module);
const toggle = (card) => card.children[0].children.find((element) => element.attributes.role === "switch");
const settings = (card) => card.children[0].children.find((element) => element.className === "module-settings");
const action = (card) => card.children.find((element) => element.className === "actions").children[0];

test("module switches start disabled and regroup cards without launch buttons", async () => {
  const app = await setup({ preferences: { autoUpdates: false, language: "es" } });
  assert.equal(app.get("#total-count").textContent, "4");
  assert.equal(app.get("#active-count").textContent, "0");
  assert.equal(app.get("#inactive-count").textContent, "4");
  assert.deepEqual(ids(app, "active"), []);
  assert.deepEqual(ids(app, "inactive"), ["markdown", "translate", "volume", "youtube-tweaks"]);
  const translate = toggle(cards(app, "inactive")[1]);
  assert.equal(translate.attributes["aria-label"], "Activar JK Translate");
  translate.checked = true;
  await translate.dispatch("change");
  assert.equal(app.state["jkModule:translate"], true);
  assert.deepEqual(ids(app, "active"), ["translate"]);
  const markdown = toggle(cards(app, "inactive")[0]);
  markdown.checked = true;
  await markdown.dispatch("change");
  assert.deepEqual(ids(app, "active"), ["markdown", "translate"]);
  assert.equal(app.get("#active-count").textContent, "2");
  assert.equal(app.get("#inactive-count").textContent, "2");
  for (const card of cards(app, "active")) {
    const actions = card.children.find((element) => element.className === "actions");
    assert.deepEqual(actions.children.map((button) => button.textContent), ["Funciones"]);
  }
  const disable = toggle(cards(app, "active")[1]);
  disable.checked = false;
  await disable.dispatch("change");
  assert.deepEqual(ids(app, "inactive"), ["translate", "volume", "youtube-tweaks"]);
  assert.equal(app.get("#active-count").textContent, "1");
  assert.equal(app.get("#inactive-count").textContent, "3");
});

test("keyboard navigation works across all three tabs", async () => {
  const app = await setup({ preferences: { autoUpdates: false } });
  assert.equal(app.get("#home").hidden, false);
  app.get("#home-tab").dispatch("keydown", { key: "ArrowRight", preventDefault() {} });
  assert.equal(app.get("#extensions").hidden, false);
  assert.equal(app.get("#extensions-tab").focused, true);
  app.get("#extensions-tab").dispatch("keydown", { key: "ArrowRight", preventDefault() {} });
  assert.equal(app.get("#settings").hidden, false);
  app.get("#settings-tab").dispatch("keydown", { key: "ArrowRight", preventDefault() {} });
  assert.equal(app.get("#home").hidden, false);

  const returned = await setup({ preferences: { autoUpdates: false }, hash: "#extensions" });
  assert.equal(returned.get("#extensions").hidden, false);
  assert.equal(returned.get("#home").hidden, true);
});

test("the popup layout is opt-in, saved, and reversible without changing shortcut order", async () => {
  const app = await setup({
    preferences: { autoUpdates: false, "jkModule:translate": true, "jkModule:volume": true, jkShortcutOrder: ["volume", "translate"] },
  });
  const { get, classes } = app;
  const layout = get("#invert-popup-layout");
  const assertLayout = ({ get, classes }, inverted) => {
    const header = get(".header"), tabs = get(".tabs"), main = get("main");
    const overview = get(".overview-section"), shortcuts = get("#home-shortcuts");
    const heading = get(".shortcuts-heading"), list = get("#shortcut-list");
    assert.equal(get("#invert-popup-layout").checked, inverted);
    assert.equal(classes.has("inverted-layout"), inverted);
    assert.deepEqual(get("body").children, inverted ? [main, tabs, header] : [header, tabs, main]);
    assert.deepEqual(get("#home").children, inverted ? [shortcuts, overview] : [overview, shortcuts]);
    assert.deepEqual(shortcuts.children.slice(0, 2), inverted ? [list, heading] : [heading, list]);
    assert.deepEqual(list.children.map((entry) => entry.children[0].dataset.control), ["volume-shortcut", "translate-shortcut"]);
  };
  assertLayout(app, false);
  assert.equal(layout.disabled, false);
  get("#settings-tab").dispatch("click");
  layout.checked = true;
  await layout.dispatch("change");
  assert.equal(app.state.invertPopupLayout, true);
  assert.equal(get("#settings").hidden, false);
  assertLayout(app, true);
  assertLayout(await setup({ preferences: app.state }), true);

  layout.checked = false;
  await layout.dispatch("change");
  assert.equal(app.state.invertPopupLayout, false);
  assertLayout(app, false);
});

test("a failed layout save leaves the applied layout and checkbox unchanged", async () => {
  const app = await setup({ preferences: { autoUpdates: false, invertPopupLayout: true }, rejectLayoutSave: true });
  const layout = app.get("#invert-popup-layout");
  layout.checked = false;
  await layout.dispatch("change");
  assert.equal(layout.checked, true);
  assert.equal(app.classes.has("inverted-layout"), true);
  assert.equal(layout.getAttribute("aria-disabled"), undefined);
  assert.equal(app.get("#message").textContent, "Could not save settings. Try again.");
});

test("the settings icons open inactive module settings without enabling the modules", async () => {
  const app = await setup({ preferences: { autoUpdates: false, language: "es" } });
  const [markdown, translate, volume, youtube] = cards(app, "inactive").map(settings);
  assert.equal(translate.attributes["aria-label"], "Ajustes de JK Translate");
  await translate.dispatch("click");
  assert.deepEqual(app.navigations, ["modules/translate/popup/popup.html#settings"]);
  await markdown.dispatch("click");
  await volume.dispatch("click");
  assert.deepEqual(app.openedTabs, ["modules/markdown/options.html", "modules/volume/options/options.html"]);
  await youtube.dispatch("click");
  assert.equal(app.get("#youtube-dialog").open, true);
  assert.equal(app.get("#open-channel-videos").checked, true);
  assert.deepEqual(ids(app, "active"), []);
});

test("the YouTube shortcut opens the same settings dialog and saves existing preferences", async () => {
  const app = await setup({ preferences: { autoUpdates: false, "jkModule:youtube-tweaks": true, fixMediaControls: false } });
  const shortcut = app.get("#shortcut-list").children[0].children[0];
  await shortcut.dispatch("click");
  const dialog = app.get("#youtube-dialog");
  assert.equal(dialog.open, true);
  assert.deepEqual(app.openedTabs, []);
  const media = app.get("#fix-media-controls");
  assert.equal(media.checked, false);
  media.checked = true;
  media.dispatch("change");
  assert.equal(app.state.fixMediaControls, true);
  dialog.close();
  assert.equal(app.get('[data-control="youtube-tweaks-shortcut"]').focused, true);
});

test("Home shortcuts show only active modules and open their tools directly", async () => {
  const app = await setup({ preferences: {
    autoUpdates: false, language: "es", "jkModule:markdown": true, "jkModule:translate": true,
  } });
  const shortcuts = () => app.get("#shortcut-list").children.map((item) => item.children[0]);
  assert.equal(app.get("#home-shortcuts").hidden, false);
  const names = ["JK Translate", "JK Markdown"];
  assert.deepEqual(shortcuts().map((button) => button.attributes["aria-label"]), names);
  assert.deepEqual(app.get("#shortcut-list").children.map((item) => item.children[1].textContent), names);
  await shortcuts()[0].dispatch("click");
  await shortcuts()[1].dispatch("click");
  assert.deepEqual(app.navigations, ["modules/translate/popup/popup.html#home"]);
  assert.deepEqual(app.openedTabs, ["modules/markdown/viewer.html"]);

  for (const id of ["translate", "markdown"]) {
    const control = toggle(cards(app, "active").find((card) => card.dataset.module === id));
    control.checked = false;
    await control.dispatch("change");
  }
  assert.deepEqual(shortcuts(), []);
  assert.equal(app.get("#home-shortcuts").hidden, true);
});

test("shortcut order changes by drag and keyboard and survives reopening", async () => {
  const app = await setup({ preferences: {
    autoUpdates: false, "jkModule:translate": true, "jkModule:markdown": true, "jkModule:volume": true,
  } });
  const edit = app.get("#edit-shortcuts");
  edit.dispatch("click");
  assert.equal(edit.attributes["aria-expanded"], "true");
  assert.equal(app.get("#shortcut-list").hidden, true);
  const rows = () => app.get("#shortcut-rows").children;
  const names = () => rows().map((row) => row.children[2].textContent);
  assert.deepEqual(names(), ["JK Translate", "JK Markdown", "JK Volume"]);
  const [translate, , volume] = rows();
  const event = { target: translate, dataTransfer: { setData() {} }, preventDefault() {} };
  translate.dispatch("dragstart", event);
  volume.dispatch("dragover", event);
  assert.equal(volume.dataset.drop, "after");
  await volume.dispatch("drop", event);
  assert.deepEqual(names(), ["JK Markdown", "JK Volume", "JK Translate"]);
  await rows()[2].children[0].dispatch("keydown", { key: "ArrowUp", preventDefault() {} });
  assert.deepEqual(names(), ["JK Markdown", "JK Translate", "JK Volume"]);
  assert.equal(app.get("#shortcut-status").textContent, "JK Translate moved to position 2.");
  const reopened = await setup({ preferences: app.state });
  assert.deepEqual(reopened.get("#shortcut-list").children.map((item) => item.children[0].attributes["aria-label"]),
    ["JK Markdown", "JK Translate", "JK Volume"]);
});

test("hidden shortcuts stay in the editor, retain their module state and can all be restored", async () => {
  const app = await setup({ preferences: {
    autoUpdates: false, language: "es", "jkModule:translate": true, "jkModule:volume": true,
  } });
  app.get("#edit-shortcuts").dispatch("click");
  const rows = () => app.get("#shortcut-rows").children;
  const eye = (index) => rows()[index].children[3];
  const eyePath = () => eye(0).children[0].children[0].attributes.d;
  assert.equal(eye(0).attributes["aria-label"], "Ocultar acceso de JK Translate");
  const visibleEye = eyePath();
  await eye(0).dispatch("click");
  assert.match(rows()[0].className, /shortcut-row-hidden/);
  assert.equal(eye(0).attributes["aria-label"], "Mostrar acceso de JK Translate");
  assert.notEqual(eyePath(), visibleEye);
  await eye(1).dispatch("click");
  app.get("#edit-shortcuts").dispatch("click");
  assert.deepEqual(app.get("#shortcut-list").children, []);
  assert.equal(app.get("#home-shortcuts").hidden, false);
  assert.equal(app.get("#empty-shortcuts").hidden, false);
  assert.deepEqual(ids(app, "active"), ["translate", "volume"]);
  const disable = toggle(cards(app, "active")[0]);
  disable.checked = false;
  await disable.dispatch("change");
  const enable = toggle(cards(app, "inactive").find((card) => card.dataset.module === "translate"));
  enable.checked = true;
  await enable.dispatch("change");
  const reopened = await setup({ preferences: app.state });
  assert.deepEqual(reopened.get("#shortcut-list").children, []);
  reopened.get("#edit-shortcuts").dispatch("click");
  for (const row of reopened.get("#shortcut-rows").children) await row.children[3].dispatch("click");
  reopened.get("#edit-shortcuts").dispatch("click");
  assert.deepEqual(reopened.get("#shortcut-list").children.map((item) => item.children[0].attributes["aria-label"]),
    ["JK Translate", "JK Volume"]);
});

test("declining access does not activate a module", async () => {
  const app = await setup({ preferences: { autoUpdates: false }, denyPermission: true });
  const volume = toggle(cards(app, "inactive")[2]);
  volume.checked = true;
  await volume.dispatch("change");
  assert.deepEqual(ids(app, "active"), []);
  assert.equal(toggle(cards(app, "inactive")[2]).checked, false);
  assert.equal(app.get("#message").textContent, "Permission was not granted.");
});

test("the Features button opens a localized dialog for an inactive module", async () => {
  const app = await setup({ preferences: { autoUpdates: false, language: "es" } });
  const features = action(cards(app, "inactive")[0]);
  assert.equal(features.textContent, "Funciones");
  assert.equal(features.attributes["aria-haspopup"], "dialog");
  features.dispatch("click");
  assert.equal(app.get("#features-dialog").open, true);
  assert.equal(app.get("#features-title").textContent, "Funciones de JK Markdown");
  assert.match(app.get("#features-list").children[0].textContent, /Markdown/);
  app.get("#features-dialog").close();
  assert.equal(app.get('[data-control="markdown-features"]').focused, true);
});

test("manual checks work with automatic checks off and reuse a single launcher download", async () => {
  const app = await setup({
    preferences: { autoUpdates: false },
    checkLatest: async () => ({
      version: "0.3.1", modules: { translate: "0.1.2" }, downloadUrl: "https://example.test/launcher.zip",
    }),
  });
  assert.equal(app.checks(), 0);
  await app.get("#check-updates").dispatch("click");
  assert.equal(app.checks(), 1);
  const translate = cards(app, "inactive")[1];
  assert.ok(translate.children.some((element) => element.textContent === "Version 0.1.2 in the launcher update"));
  assert.equal(app.get("#download-update").href, "https://example.test/launcher.zip");
  const input = app.get("#auto-updates");
  input.checked = true;
  await input.dispatch("change");
  assert.equal(app.state.autoUpdates, true);
});

test("a card icon shares its check with other cards and Settings and reports results under the version", async () => {
  let finish;
  const reply = new Promise((resolve) => { finish = resolve; });
  const app = await setup({ preferences: { autoUpdates: false, language: "es" }, checkLatest: () => reply });
  let [markdown, translate] = cards(app, "inactive");
  const versionCheck = (card) => card.children.find((element) => element.className.includes("version-row")).children[1];
  const check = versionCheck(markdown);
  assert.equal(check.textContent, "");
  assert.equal(check.attributes["aria-label"], "Comprobar actualización de JK Markdown");
  const checking = check.dispatch("click");
  assert.equal(check.attributes["aria-disabled"], "true");
  await versionCheck(translate).dispatch("click");
  await app.get("#check-updates").dispatch("click");
  assert.equal(app.checks(), 1);
  const preference = app.get("#auto-updates");
  preference.checked = true;
  await preference.dispatch("change");
  [markdown, translate] = cards(app, "inactive");
  assert.notEqual(versionCheck(markdown), check);
  assert.ok(markdown.children.some((element) => element.attributes["aria-live"] === "polite"));
  finish({
    version: "0.3.1", modules: { markdown: "0.1.1", translate: "0.1.2" }, downloadUrl: "https://example.test/launcher.zip",
  });
  await checking;
  assert.equal(versionCheck(markdown).attributes["aria-disabled"], "false");
  assert.ok(markdown.children.some((element) => element.textContent === "Al día"));
  assert.ok(translate.children.some((element) => element.textContent === "Versión 0.1.2 en la actualización del launcher"));
  const download = translate.children.find((element) => element.dataset.control === "translate-download");
  assert.equal(download.hidden, false);
  assert.equal(download.href, app.get("#download-update").href);
});
