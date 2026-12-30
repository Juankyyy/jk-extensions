const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");

const context = vm.createContext({ URL });
vm.runInContext(readFileSync("extensions/markdown/render.js", "utf8"), context);
const resolveResource = vm.runInContext("markdownResourceUrl", context);
const readme = new URL("file:///C:/repo/docs/README.md");

test("local Markdown resolves relative resources from the original file URL", () => {
  assert.equal(resolveResource("../assets/logo.png", readme, false)?.href, "file:///C:/repo/assets/logo.png");
  assert.equal(resolveResource("/logo.png", readme, false), null);
  assert.equal(resolveResource("file:///C:/logo.png", readme, false), null);
  assert.equal(resolveResource("https://example.com/logo.png", readme, false)?.href, "https://example.com/logo.png");
});

test("Markdown resource references reject control characters before URL parsing", () => {
  for (const character of ["\u0000", "\u0001", "\t", "\n", "\u007f"]) {
    assert.equal(resolveResource(`${character}image.png`, readme, false), null);
    assert.equal(resolveResource(`release${character}notes.md`, readme, true), null);
  }
  assert.equal(resolveResource(" release notes.md ", readme, true)?.href, "file:///C:/repo/docs/release%20notes.md");
});

test("the start page points to file access settings until permission is enabled", async () => {
  let allowed = false;
  let settingsUrl;
  let openSettings;
  let focus;
  const permissionNotice = {};
  const elements = {
    "file-access-required": permissionNotice,
    "file-access-settings": { addEventListener(_event, handler) { openSettings = handler; } },
    "file-access-status": {},
  };
  vm.runInNewContext(readFileSync("extensions/markdown/file-access.js", "utf8"), {
    document: { getElementById: (id) => elements[id] },
    window: { addEventListener(_event, handler) { focus = handler; } },
    chrome: {
      extension: { isAllowedFileSchemeAccess: async () => allowed },
      runtime: { id: "markdown-id" },
      tabs: { create: async ({ url }) => { settingsUrl = url; } },
    },
    markdownSpanish: {},
    mountMarkdownSettings: () => ({}),
  });
  await new Promise(setImmediate);
  assert.equal(permissionNotice.hidden, false);
  await openSettings();
  assert.equal(settingsUrl, "chrome://extensions/?id=markdown-id");
  allowed = true;
  await focus();
  assert.equal(permissionNotice.hidden, true);
});
