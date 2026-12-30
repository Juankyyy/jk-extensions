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

test("source highlighting colors Markdown headings and HTML without altering the text", () => {
  function node() {
    return {
      children: [],
      append(child) { this.children.push(child); },
      replaceChildren(child) { this.children = [child]; },
    };
  }
  const document = { createElement: node, createDocumentFragment: node };
  const context = vm.createContext({ document });
  vm.runInContext(readFileSync("extensions/markdown/vendor/prism.min.js", "utf8"), context);
  vm.runInContext(readFileSync("extensions/markdown/render.js", "utf8"), context);
  const highlightSource = vm.runInContext("highlightMarkdownSource", context);
  const source = node();
  const text = '## Projects\u00a0\n\n<img src="./hero.svg" width="900">\n\n&lt;script&gt;\n';
  highlightSource(source, text);

  const tokens = [];
  function readText(value) {
    if (typeof value === "string") return value;
    if (value.className) tokens.push(...value.className.split(" "));
    return value.textContent ?? value.children.map(readText).join("");
  }
  assert.equal(readText(source), text);
  assert.ok(tokens.includes("title"));
  assert.ok(tokens.includes("tag"));
  assert.ok(tokens.includes("attr-value"));
});
