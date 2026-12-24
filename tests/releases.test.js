"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { compareVersions, select, fetchAll } = require("../launcher/popup/releases.js");

function release(name, version, overrides = {}) {
  const filename = `${name}-${version}-chrome.zip`;
  return {
    tag_name: `${name}/v${version}`, draft: false, prerelease: false,
    assets: [{
      name: filename, state: "uploaded",
      browser_download_url: `https://github.com/Juankyyy/jk-extensions/releases/download/${name}/v${version}/${filename}`
    }],
    ...overrides
  };
}

test("compares numeric version components", () => {
  assert.equal(compareVersions("0.10.0", "0.9.0"), 1);
  assert.equal(compareVersions("1.0", "1.0.0"), 0);
  assert.equal(compareVersions("1.0.0.1", "1.0"), 1);
  assert.equal(compareVersions("1.0-beta", "1.0"), null);
});

test("selects highest stable release for each component", () => {
  const releases = [
    release("launcher", "2.0"),
    release("youtube-tweaks", "0.9.0"),
    release("youtube-tweaks", "0.10.0"),
    release("youtube-tweaks", "1.0.0", { prerelease: true }),
    release("youtube-tweaks", "3.0.0", { draft: true })
  ];
  assert.equal(select(releases, "youtube-tweaks").version, "0.10.0");
  assert.equal(select(releases, "launcher").version, "2.0");
  assert.equal(select(releases, "other").state, "unpublished");
});

test("rejects absent or untrusted assets", () => {
  assert.equal(select([release("launcher", "1.0", { assets: [] })], "launcher").state, "error");
  const invalid = release("launcher", "1.0");
  invalid.assets[0].browser_download_url = "https://example.com/file.zip";
  assert.equal(select([invalid], "launcher").state, "error");
});

test("fetches every page and reports errors", async () => {
  const calls = [];
  const result = await fetchAll(async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => calls.length === 1 ? Array(100).fill({}) : [{}] };
  });
  assert.equal(result.length, 101);
  assert.match(calls[1].url, /page=2$/);
  assert.equal(calls[0].options.credentials, "omit");
  await assert.rejects(fetchAll(async () => ({ ok: false })));
});
