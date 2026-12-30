const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");

test("auto-refresh defaults on, pauses for hidden tabs, and drops stale reads", async () => {
  const timers = new Map();
  const reads = [];
  const updates = [];
  const errors = [];
  let timer = 0;
  let visibilityChange;
  let storageChange;
  const document = {
    hidden: false,
    characterSet: "UTF-8",
    addEventListener(_event, listener) { visibilityChange = listener; },
  };
  const context = vm.createContext({
    document,
    setTimeout(callback, delay) {
      timers.set(++timer, { callback, delay });
      return timer;
    },
    clearTimeout(id) { timers.delete(id); },
    chrome: {
      runtime: {
        sendMessage(message) {
          return new Promise((resolve) => reads.push({ message, resolve }));
        },
      },
      storage: {
        local: { get: async (defaults) => defaults },
        onChanged: { addListener(listener) { storageChange = listener; } },
      },
    },
  });
  vm.runInContext(readFileSync("extensions/markdown/auto-refresh.js", "utf8"), context);
  const watch = vm.runInContext("watchMarkdown", context);
  watch((text) => updates.push(text), (failed) => errors.push(failed));
  await new Promise(setImmediate);

  function nextCheck(delay) {
    assert.equal(timers.size, 1);
    const [[id, check]] = timers;
    assert.equal(check.delay, delay);
    timers.delete(id);
    return check.callback();
  }

  const first = nextCheck(1000);
  assert.equal(reads[0].message.encoding, "UTF-8");
  document.hidden = true;
  visibilityChange();
  reads[0].resolve({ text: "Outdated" });
  await first;
  assert.deepEqual(updates, []);
  assert.equal(timers.size, 0);

  document.hidden = false;
  visibilityChange();
  const second = nextCheck(0);
  reads[1].resolve({ text: "" });
  await second;
  assert.deepEqual(updates, [""]);
  assert.deepEqual(errors, [false]);
  assert.equal(timers.size, 1);

  storageChange({ autoRefresh: { newValue: false } }, "local");
  assert.equal(timers.size, 0);
  visibilityChange();
  assert.equal(timers.size, 0);
  storageChange({ autoRefresh: {} }, "local");
  assert.equal(timers.size, 1);
});

test("the reload worker reads only the original local Markdown URL from its own top-level script", async () => {
  const requests = [];
  let bytes = Uint8Array.of(0x63, 0x61, 0x66, 0xe9);
  let listener;
  vm.runInNewContext(readFileSync("extensions/markdown/service-worker.js", "utf8"), {
    URL, AbortSignal, TextDecoder,
    fetch: async (url, options) => {
      requests.push([url.href, options.cache]);
      return { ok: true, arrayBuffer: async () => bytes.buffer };
    },
    chrome: {
      action: { onClicked: { addListener() {} } },
      runtime: {
        id: "markdown-id",
        onMessage: { addListener(handler) { listener = handler; } },
        onMessageExternal: { addListener() {} },
      },
    },
  });
  const message = { type: "jk-markdown:read-file", encoding: "windows-1252" };
  const sender = { id: "markdown-id", frameId: 0, tab: { id: 1 }, url: "file:///repo/Guide.md?raw=1#section" };
  assert.equal(listener(message, { ...sender, frameId: 1 }, assert.fail), undefined);
  assert.equal(listener(message, { ...sender, id: "other" }, assert.fail), undefined);
  assert.equal(listener(message, { ...sender, url: "file:///repo/notes.txt" }, assert.fail), undefined);
  assert.equal(listener(message, { ...sender, url: "https://example.test/Guide.md" }, assert.fail), undefined);
  assert.deepEqual(requests, []);

  const read = () => new Promise((resolve) => {
    assert.equal(listener(message, sender, resolve), true);
  });
  assert.equal((await read()).text, "café");
  assert.deepEqual(requests, [["file:///repo/Guide.md", "no-store"]]);
  bytes = new TextEncoder().encode("Edición ✨");
  assert.equal((await read()).text, "Edición ✨");
  bytes = Uint8Array.of(0xff, 0xfe, 0xe9, 0x00);
  assert.equal((await read()).text, "é");
});
