"use strict";

const assert = require("node:assert/strict");
const { existsSync, mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { dirname, join } = require("node:path");
const { pathToFileURL } = require("node:url");
const { test } = require("node:test");
const { stageLauncher } = require("../scripts/stage-launcher.cjs");

test("the staged launcher contains one manifest, all runnable module entries, and matching release metadata", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "jk-launcher-test-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const output = join(directory, "release");
  const bundle = stageLauncher(output);
  const manifest = require(join(bundle, "manifest.json"));
  const versions = require(join(output, "jk-launcher-versions.json"));
  const { modules } = await import(pathToFileURL(join(bundle, "bundled-modules.js")).href);
  assert.equal(manifest.version, versions.launcher);
  assert.deepEqual(Object.keys(versions.modules).sort(), ["markdown", "translate", "volume", "youtube-tweaks"]);
  assert.ok(existsSync(join(bundle, "LICENSE")));
  assert.ok(!manifest.permissions.includes("management"));
  assert.ok(!manifest.optional_permissions.includes("downloads"));
  assert.ok(!manifest.content_scripts);
  for (const { id, action, settings, icon, scripts, version } of modules) {
    assert.equal(version, require(`../extensions/${id}/manifest.json`).version);
    assert.equal(versions.modules[id], version);
    assert.ok(!existsSync(join(bundle, "modules", id, "manifest.json")));
    const pages = [action, settings].filter(({ page }) => page).map(({ page }) => page.split("#")[0]);
    for (const file of [...pages, icon, ...scripts.flatMap(({ js, css = [] }) => [...js, ...css])]) {
      assert.ok(existsSync(join(bundle, file)), file);
    }
    if (action.popup) {
      const page = join(bundle, action.page);
      const html = readFileSync(page, "utf8");
      const href = html.match(/href="([^"]*module-popup\.css)"/)?.[1];
      assert.ok(href && existsSync(join(dirname(page), href)), `${action.page}: module-popup.css`);
      assert.doesNotMatch(html, /popup-frame\.css/);
      assert.match(html, /<script type="module" src="[^"]*popup-arrival\.js"><\/script>[\s\S]*<script type="module" src="popup\.js"><\/script>/);
    }
  }
  assert.deepEqual(manifest.web_accessible_resources[0].resources, ["modules/markdown/icons/icon-48.png"]);
  const popup = readFileSync(join(bundle, "popup/popup.html"), "utf8");
  assert.doesNotMatch(popup, /popup-frame\.css/);
  assert.match(popup, /id="home-tab"[^>]*aria-selected="true"/);
  assert.match(popup, /id="active-list"[\s\S]*id="inactive-list"/);
  assert.match(popup, /<dialog id="youtube-dialog"/);
  assert.doesNotMatch(popup, /id="(?:store|view-extensions)"/);
});

test("the packaged worker registers scripts only for selected modules and stops Volume on disable", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "jk-launcher-worker-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const bundle = stageLauncher(join(directory, "release"));
  const state = {};
  const scripts = new Map();
  const messages = [];
  let canAccess = false;
  let audioOpen = true;
  let failSave = false;
  let onRemoved;
  const id = "djcfkocpgemefcpggkbdpdclbegblcme";
  const getURL = (path) => `chrome-extension://${id}/${path}`;
  const event = { addListener() {} };

  globalThis.chrome = {
    runtime: {
      id, getURL, onInstalled: event, onMessageExternal: event,
      onMessage: { addListener(listener) { messages.push(listener); } },
      async getContexts({ documentUrls }) {
        assert.deepEqual(documentUrls, [getURL("modules/volume/audio.html")]);
        return audioOpen ? [{}] : [];
      },
    },
    storage: {
      onChanged: event,
      session: { async get() { return { translationDraft: { text: "Saved draft" } }; } },
      local: {
        async get(key) { return Object.fromEntries([key].flat().map((name) => [name, state[name]])); },
        async set(changes) {
          if (failSave) throw new Error("Storage unavailable");
          Object.assign(state, changes);
        },
      },
    },
    scripting: {
      async getRegisteredContentScripts({ ids }) { return ids.map((name) => scripts.get(name)).filter(Boolean); },
      async registerContentScripts(items) { for (const item of items) scripts.set(item.id, item); },
      async updateContentScripts(items) { for (const item of items) scripts.set(item.id, item); },
      async unregisterContentScripts({ ids }) { for (const name of ids) scripts.delete(name); },
    },
    permissions: {
      async contains() { return canAccess; },
      onRemoved: { addListener(listener) { onRemoved = listener; } },
    },
    offscreen: { async closeDocument() { audioOpen = false; } },
    tabs: { onUpdated: event },
  };
  t.after(() => { delete globalThis.chrome; });
  t.mock.method(console, "warn", () => {});
  await import(pathToFileURL(join(bundle, "service-worker.js")).href);
  const sender = { url: getURL("popup/popup.html#extensions") };
  const select = (id, enabled) => new Promise((resolve) => {
    assert.ok(messages.some((listener) => listener({ type: "jk:set-module", id, enabled }, sender, resolve)));
  });
  assert.equal(scripts.size, 0);
  assert.deepEqual(await select("youtube-tweaks", true), { ok: false });
  canAccess = true;
  assert.deepEqual(await select("youtube-tweaks", true), { ok: true });
  assert.equal(scripts.size, 3);
  assert.equal(scripts.get("youtube-tweaks-1").world, "MAIN");
  canAccess = false;
  onRemoved();
  failSave = true;
  assert.deepEqual(await select("markdown", true), { ok: false });
  assert.equal(scripts.has("markdown-0"), false);
  failSave = false;
  onRemoved();
  assert.deepEqual(await select("markdown", true), { ok: true });
  assert.deepEqual([...scripts.keys()], ["markdown-0"]);
  assert.deepEqual(await select("markdown", false), { ok: true });
  assert.equal(scripts.size, 0);
  canAccess = true;
  assert.deepEqual(await select("volume", true), { ok: true });
  assert.deepEqual(await select("volume", false), { ok: true });
  assert.equal(state["jkModule:volume"], false);
  assert.equal(audioOpen, false);

  assert.deepEqual(await select("translate", true), { ok: true });
  const readDraft = { type: "translationDraft", action: "read" };
  const fromHome = { url: getURL("modules/translate/popup/popup.html#home") };
  const draft = await new Promise((resolve) => {
    assert.ok(messages.some((listener) => listener(readDraft, fromHome, resolve)));
  });
  assert.deepEqual(draft, { ok: true, draft: { text: "Saved draft" } });
  assert.ok(messages.every((listener) => !listener(readDraft, sender, assert.fail)));
});
