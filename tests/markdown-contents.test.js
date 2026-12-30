const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");

test("headings without slug characters receive unique navigable anchors", () => {
  const document = {
    createElement() {
      return { setAttribute() {} };
    },
  };
  const context = vm.createContext({ document });
  vm.runInContext(readFileSync("extensions/markdown/render.js", "utf8"), context);
  const addAnchors = vm.runInContext("addMarkdownHeadingAnchors", context);
  const headings = ["🚀", "???", "🚀"].map((textContent) => ({
    textContent,
    id: "",
    prepend(link) { this.link = link; },
  }));
  addAnchors({
    querySelectorAll(selector) { return selector === "[id], a[name]" ? [] : headings; },
  });
  assert.deepEqual(headings.map((heading) => heading.id), [
    "user-content-section", "user-content-section-1", "user-content-section-2",
  ]);
  assert.deepEqual(headings.map((heading) => heading.link.hash), ["section", "section-1", "section-2"]);
});
