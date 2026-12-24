"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

test("home keeps update controls without the removed resource notice", () => {
  const html = fs.readFileSync("launcher/popup/popup.html", "utf8");
  assert.doesNotMatch(html, /Uso de recursos|administrador de tareas/i);
  assert.match(html, /id="launcher-update"/);
  assert.match(html, /id="check-updates"/);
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
  focus() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
}

async function settle() {
  for (let i = 0; i < 5; i++) await new Promise(setImmediate);
}

async function setup({ autoUpdates = true, failStorage = false, failWrite = false, initialPermission = false, denyPermission = false } = {}) {
  const elements = new Map();
  const get = (selector) => {
    if (!elements.has(selector)) {
      const element = new Element();
      if (selector === "#auto-updates") element.disabled = true;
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
  let permission = initialPermission;
  let requests = 0;
  let networkChecks = 0;
  let saved;
  const chrome = {
    runtime: { getURL: (path) => path, getManifest: () => ({ version: "0.1.0" }) },
    storage: { local: {
      get: async () => {
        if (failStorage) throw new Error("Storage unavailable");
        return { autoUpdates };
      },
      set: async (value) => {
        if (failWrite) {
          failWrite = false;
          throw new Error("Write failed");
        }
        saved = value.autoUpdates;
      }
    } },
    permissions: {
      contains: async ({ permissions }) => permissions[0] === "management" || permission,
      request: async () => { requests++; permission = !denyPermission; return permission; },
      remove: async () => { permission = false; return true; }
    },
    management: { getAll: async () => [] },
    downloads: { search: async () => [] }
  };
  const context = vm.createContext({
    chrome, URL, AbortController,
    document: {
      querySelector: get,
      getElementById: (id) => get(`#${id}`),
      querySelectorAll: (selector) => selector === '[role="tab"]' ? tabs : [],
      createElement: () => new Element()
    },
    fetch: async (url) => {
      if (url === "catalog.json") return { ok: true, json: async () => [] };
      networkChecks++;
      return { ok: true, json: async () => [] };
    }
  });
  vm.runInContext(fs.readFileSync("launcher/popup/releases.js", "utf8"), context);
  vm.runInContext(fs.readFileSync("launcher/popup/popup.js", "utf8"), context);
  await settle();
  return { get, tabs, context, networkChecks: () => networkChecks,
    requests: () => requests, saved: () => saved };
}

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
  assert.match(failed.get("#message").textContent, /ajustes/);
});

test("downloads permission is optional and requested only on approval", async () => {
  const app = await setup({ autoUpdates: false });
  app.tabs[1].dispatch("click");
  assert.equal(app.get("#downloads-dialog").open, false);
  app.tabs[2].dispatch("click");
  assert.equal(app.get("#downloads-dialog").open, false);
  assert.equal(app.requests(), 0);
  app.get("#downloads-button").dispatch("click");
  assert.equal(app.get("#downloads-dialog").open, true);
  app.get("#downloads-dismiss").dispatch("click");
  assert.equal(app.get("#downloads-dialog").open, false);
  app.tabs[0].dispatch("click");
  app.tabs[2].dispatch("click");
  assert.equal(app.get("#downloads-dialog").open, false);
  app.get("#downloads-button").dispatch("click");
  assert.equal(app.get("#downloads-dialog").open, true);
  app.get("#downloads-allow").dispatch("click");
  await settle();
  assert.equal(app.requests(), 1);
  assert.match(app.get("#downloads-button").textContent, /Desactivar/);
  app.get("#downloads-button").dispatch("click");
  await settle();
  assert.match(app.get("#downloads-button").textContent, /Activar/);
});

test("a successful retry clears a storage error", async () => {
  const app = await setup({ autoUpdates: true, failWrite: true });
  const input = app.get("#auto-updates");
  input.checked = false;
  await input.dispatch("change");
  assert.equal(input.checked, true);
  assert.match(app.get("#message").textContent, /guardar/);
  input.checked = false;
  await input.dispatch("change");
  assert.equal(app.saved(), false);
  assert.equal(app.get("#message").textContent, "");
});

test("a manually dismissed dialog does not reopen automatically", async () => {
  const app = await setup({ autoUpdates: false, initialPermission: true });
  app.tabs[2].dispatch("click");
  app.get("#downloads-button").dispatch("click");
  await settle();
  app.get("#downloads-button").dispatch("click");
  app.get("#downloads-dismiss").dispatch("click");
  app.tabs[0].dispatch("click");
  app.tabs[2].dispatch("click");
  assert.equal(app.get("#downloads-dialog").open, false);
});

test("denied download permission leaves the store and library usable", async () => {
  const app = await setup({ autoUpdates: false, denyPermission: true });
  app.tabs[2].dispatch("click");
  app.get("#downloads-button").dispatch("click");
  app.get("#downloads-allow").dispatch("click");
  await settle();
  assert.equal(app.requests(), 1);
  assert.equal(app.get("#store").hidden, false);
  app.tabs[1].dispatch("click");
  assert.equal(app.get("#library").hidden, false);
  assert.match(app.get("#message").textContent, /no se concedió/i);
  assert.match(app.get("#downloads-button").textContent, /Activar/);
});

test("download tracking control is in the store near installation instructions", () => {
  const html = fs.readFileSync("launcher/popup/popup.html", "utf8");
  const library = html.match(/<section id="library"[\s\S]*?<\/section>/)[0];
  const store = html.match(/<section id="store"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(library, /id="downloads-button"/);
  assert.match(store, /id="downloads-button"[\s\S]*id="installation"/);
});
