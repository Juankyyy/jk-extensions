const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");

const viewerScript = readFileSync("extensions/markdown/viewer.js", "utf8");
const launcherId = "djcfkocpgemefcpggkbdpdclbegblcme";

function eventTarget(properties = {}) {
  const listeners = new Map();
  return Object.assign(properties, {
    addEventListener(name, listener) {
      if (!listeners.has(name)) listeners.set(name, []);
      listeners.get(name).push(listener);
    },
    dispatch(name) {
      for (const listener of listeners.get(name) ?? []) listener();
    },
  });
}

async function openViewer(href, storage, { limit = 2000, loadingImage = false, extensionId = "markdown-id" } = {}) {
  const elements = new Map();
  const timerCallbacks = new Map();
  const writes = [];
  const location = new URL(href);
  const history = { scrollRestoration: "auto" };
  let nextTimer = 0;
  let update;
  let onStorageChange;
  let scrollLimit = limit;
  let headingOffset = 900;
  const previewClasses = new Set();
  const sourceClasses = new Set();
  let highlightCount = 0;
  let sourceHighlightCount = 0;
  const window = eventTarget({
    scrollX: 0,
    scrollY: 0,
    scrollTo(x, y) {
      this.scrollX = x;
      this.scrollY = Math.min(y, scrollLimit);
    },
  });
  const document = eventTarget({
    contentType: "text/plain",
    documentElement: { style: { setProperty() {} } },
    head: {
      children: [],
      append(child) { this.children.push(child); },
    },
    createElement(tagName) { return { tagName }; },
    body: {
      firstElementChild: { tagName: "PRE", textContent: "Original" },
      childElementCount: 1,
      classList: { add() {} },
      dataset: {},
    },
    getElementById(id) {
      if (id === "user-content-install") return heading;
      if (!elements.has(id)) {
        elements.set(id, eventTarget({
          dataset: {},
          querySelectorAll: () => [],
          replaceChildren() {},
        }));
      }
      return elements.get(id);
    },
    get scrollingElement() { return { scrollTop: window.scrollY }; },
  });
  const preview = document.getElementById("preview");
  preview.classList = {
    toggle(name, enabled) {
      if (enabled) previewClasses.add(name);
      else previewClasses.delete(name);
    },
  };
  document.getElementById("source").classList = {
    toggle(name, enabled) {
      if (enabled) sourceClasses.add(name);
      else sourceClasses.delete(name);
    },
  };
  const heading = { parentElement: preview, scrollIntoView: () => window.scrollTo(0, headingOffset) };
  const image = { complete: !loadingImage };
  preview.contains = (target) => target === heading;
  preview.querySelectorAll = (selector) => selector === "img" ? [image] : [];
  await vm.runInNewContext(viewerScript, {
    URL, location, history, window, document,
    markdownAnchorPrefix: "user-content-",
    mountMarkdownSettings: () => ({ text() {} }),
    renderMarkdown: () => ({}),
    highlightMarkdownCode: () => { highlightCount++; },
    highlightMarkdownSource: () => { sourceHighlightCount++; },
    ResizeObserver: class { observe() {} },
    watchMarkdown: (onUpdate) => { update = onUpdate; },
    setTimeout: (callback) => {
      timerCallbacks.set(++nextTimer, callback);
      return nextTimer;
    },
    clearTimeout: (id) => timerCallbacks.delete(id),
    chrome: {
      runtime: { id: extensionId, getURL: (path) => `chrome-extension://${extensionId}/${path}` },
      storage: {
        local: {
          async get(defaults) {
            if (typeof defaults === "string") return { [defaults]: storage[defaults] };
            return Object.fromEntries(
              Object.entries(defaults).map(([key, value]) => [key, storage[key] ?? value]),
            );
          },
          set: async (positions) => {
            writes.push({ ...positions });
            Object.assign(storage, positions);
          },
        },
        onChanged: { addListener(listener) { onStorageChange = listener; } },
      },
    },
  });
  return {
    writes, history, window, document, timerCallbacks, update, previewClasses, sourceClasses,
    get highlightCount() { return highlightCount; },
    get sourceHighlightCount() { return sourceHighlightCount; },
    setAppearance(key, value) {
      storage[key] = value;
      onStorageChange({ [key]: { newValue: value } }, "local");
    },
    setRememberPosition(value) {
      storage.rememberReadingPosition = value;
      onStorageChange({ rememberReadingPosition: { newValue: value } }, "local");
    },
    setScrollLimit: (limit) => { scrollLimit = limit; },
    loadImage(limit, headingY = 900) {
      image.complete = true;
      scrollLimit = limit;
      headingOffset = headingY;
      preview.dispatch("load");
    },
    toggle: () => document.getElementById("toggle-view").dispatch("click"),
    scroll(y) {
      window.scrollTo(0, y);
      window.dispatch("scroll");
    },
  };
}

test("the viewer sets the official favicon only when Markdown is active", async () => {
  const href = "file:///docs/Guide.md";
  const standalone = await openViewer(href, {});
  const bundled = await openViewer(href, { "jkModule:markdown": true }, { extensionId: launcherId });
  const disabled = await openViewer(href, {}, { extensionId: launcherId });

  assert.deepEqual(standalone.document.head.children, [
    { tagName: "link", rel: "icon", href: "chrome-extension://markdown-id/icons/icon-48.png" },
  ]);
  assert.deepEqual(bundled.document.head.children, [
    { tagName: "link", rel: "icon", href: `chrome-extension://${launcherId}/modules/markdown/icons/icon-48.png` },
  ]);
  assert.deepEqual(disabled.document.head.children, []);
});

test("appearance settings apply on open, across view changes, and after auto-refresh", async () => {
  const storage = { showContents: false, syntaxHighlighting: false };
  const href = "file:///docs/Guide.md#install";
  const guide = await openViewer(href, storage);
  const contents = guide.document.getElementById("contents");
  assert.equal(contents.hidden, true);
  assert.equal(guide.window.scrollY, 900);
  assert.equal(guide.highlightCount, 0);
  assert.equal(guide.previewClasses.has("jk-plain-code"), true);

  guide.toggle();
  assert.equal(guide.sourceHighlightCount, 0);
  guide.setAppearance("showContents", true);
  guide.setAppearance("syntaxHighlighting", true);
  assert.equal(guide.sourceHighlightCount, 1);
  assert.equal(contents.hidden, true);
  guide.toggle();
  assert.equal(contents.hidden, false);
  assert.equal(guide.window.scrollY, 900);
  assert.equal(guide.highlightCount, 1);
  assert.equal(guide.previewClasses.has("jk-plain-code"), false);

  guide.setAppearance("syntaxHighlighting", false);
  assert.equal(guide.previewClasses.has("jk-plain-code"), true);
  assert.equal(guide.sourceClasses.has("jk-plain-code"), true);
  guide.update("Updated preview");
  assert.equal(guide.highlightCount, 1);
  guide.setAppearance("syntaxHighlighting", true);
  assert.equal(guide.highlightCount, 2);
  guide.setAppearance("syntaxHighlighting", false);
  guide.setAppearance("syntaxHighlighting", true);
  assert.equal(guide.highlightCount, 2);
  assert.equal(guide.sourceHighlightCount, 1);
  guide.toggle();
  assert.equal(guide.sourceHighlightCount, 2);
  assert.equal(guide.sourceClasses.has("jk-plain-code"), false);
  guide.update("Updated source");
  assert.equal(guide.sourceHighlightCount, 3);
});

test("reading positions are debounced and persisted independently by file and view", async () => {
  const storage = {};
  const guide = await openViewer("file:///docs/Guide.md", storage);
  assert.equal(guide.history.scrollRestoration, "manual");
  guide.scroll(100);
  guide.scroll(450);
  assert.equal(guide.writes.length, 0);
  assert.equal(guide.timerCallbacks.size, 1);
  guide.timerCallbacks.values().next().value();
  assert.equal(guide.writes.length, 1);

  guide.toggle();
  assert.equal(guide.window.scrollY, 0);
  guide.scroll(720);
  guide.toggle();
  assert.equal(guide.window.scrollY, 450);
  guide.document.hidden = true;
  guide.document.dispatch("visibilitychange");
  guide.window.dispatch("pagehide");
  assert.equal(guide.writes.length, 2);

  const other = await openViewer("file:///other/Guide.md", storage);
  assert.equal(other.window.scrollY, 0);
  other.scroll(175);
  other.window.dispatch("pagehide");

  const reopened = await openViewer("file:///docs/Guide.md?raw=1", storage);
  assert.equal(reopened.window.scrollY, 450);
  reopened.toggle();
  assert.equal(reopened.window.scrollY, 720);
  reopened.toggle();
  reopened.scroll(0);
  reopened.window.dispatch("pagehide");
  assert.equal((await openViewer("file:///docs/Guide.md", storage)).window.scrollY, 0);
  assert.equal((await openViewer("file:///other/Guide.md", storage)).window.scrollY, 175);
});

test("valid fragments take priority on open, and refresh preserves each view's position", async () => {
  const storage = {};
  const href = "file:///docs/Guide.md";
  const original = await openViewer(href, storage);
  original.scroll(450);
  original.toggle();
  original.scroll(600);
  original.window.dispatch("pagehide");

  const linked = await openViewer(`${href}#install`, storage);
  assert.equal(linked.window.scrollY, 900);
  linked.document.hidden = true;
  linked.document.dispatch("visibilitychange");
  assert.equal(linked.writes.length, 0);
  assert.equal((await openViewer(`${href}#missing`, storage)).window.scrollY, 450);

  linked.document.hidden = false;
  linked.scroll(1120);
  linked.update("Updated preview");
  assert.equal(linked.window.scrollY, 1120);
  linked.toggle();
  assert.equal(linked.window.scrollY, 600);
  linked.update("Updated source");
  assert.equal(linked.window.scrollY, 600);
  linked.toggle();
  assert.equal(linked.window.scrollY, 1120);
  linked.setScrollLimit(500);
  linked.update("Shortened file");
  assert.equal(linked.window.scrollY, 500);
  linked.window.dispatch("pagehide");
  assert.equal((await openViewer(href, storage)).window.scrollY, 500);
});

test("late images can complete a restore unless the reader has already scrolled", async () => {
  const storage = {};
  const href = "file:///docs/Guide.md";
  const original = await openViewer(href, storage);
  original.scroll(1400);
  original.window.dispatch("pagehide");

  const loading = await openViewer(href, storage, { limit: 700, loadingImage: true });
  assert.equal(loading.window.scrollY, 700);
  loading.loadImage(2000);
  assert.equal(loading.window.scrollY, 1400);

  const linked = await openViewer(`${href}#install`, storage, { loadingImage: true });
  assert.equal(linked.window.scrollY, 900);
  linked.loadImage(2000, 1250);
  assert.equal(linked.window.scrollY, 1250);

  const interacting = await openViewer(href, storage, { limit: 700, loadingImage: true });
  interacting.window.dispatch("wheel");
  interacting.scroll(300);
  interacting.loadImage(2000);
  assert.equal(interacting.window.scrollY, 300);
});

test("disabling reading memory cancels pending writes without affecting positions within the tab", async () => {
  const storage = {};
  const href = "file:///docs/Guide.md";
  const guide = await openViewer(href, storage);
  guide.scroll(450);
  guide.timerCallbacks.values().next().value();
  guide.scroll(650);
  guide.setRememberPosition(false);
  assert.equal(guide.timerCallbacks.size, 0);
  guide.toggle();
  guide.scroll(700);
  guide.toggle();
  assert.equal(guide.window.scrollY, 650);
  guide.window.dispatch("pagehide");
  assert.equal(guide.writes.length, 1);

  const reopened = await openViewer(href, storage);
  assert.equal(reopened.window.scrollY, 0);
  assert.equal((await openViewer(`${href}#install`, storage)).window.scrollY, 900);
  reopened.setRememberPosition(true);
  assert.equal((await openViewer(href, storage)).window.scrollY, 450);
});

test("disabling reading memory cancels a delayed position restore but still follows a heading link", async () => {
  const storage = {};
  const href = "file:///docs/Guide.md";
  const guide = await openViewer(href, storage);
  guide.scroll(1400);
  guide.window.dispatch("pagehide");

  const loading = await openViewer(href, storage, { limit: 700, loadingImage: true });
  assert.equal(loading.window.scrollY, 700);
  loading.setRememberPosition(false);
  loading.loadImage(2000);
  assert.equal(loading.window.scrollY, 700);
  loading.toggle();
  loading.toggle();
  assert.equal(loading.window.scrollY, 700);

  loading.setRememberPosition(true);
  const linked = await openViewer(`${href}#install`, storage, { loadingImage: true });
  linked.setRememberPosition(false);
  linked.loadImage(2000, 1250);
  assert.equal(linked.window.scrollY, 1250);
});
