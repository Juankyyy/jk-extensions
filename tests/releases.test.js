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

function unified(projectVersion, name, version, overrides = {}) {
  const filename = `${name}-${version}-chrome.zip`;
  return {
    tag_name: `v${projectVersion}`, draft: false, prerelease: false,
    assets: [{
      name: filename, state: "uploaded",
      browser_download_url: `https://github.com/Juankyyy/jk-extensions/releases/download/v${projectVersion}/${filename}`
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

test("uses component versions from unified assets rather than the project tag", () => {
  const releases = [
    release("launcher", "0.1.0"),
    unified("0.8.0", "jk-launcher", "0.2.0"),
    unified("0.9.0", "youtube-tweaks", "0.3.0"),
    unified("1.0.0", "jk-launcher", "9.0.0", { prerelease: true })
  ];
  const launcher = select(releases, "launcher");
  assert.equal(launcher.version, "0.2.0");
  assert.match(launcher.downloadUrl, /\/v0\.8\.0\/jk-launcher-0\.2\.0-chrome\.zip$/);
  assert.equal(select(releases, "youtube-tweaks").version, "0.3.0");
});

test("keeps earlier packages when a later unified release omits them", () => {
  const releases = [
    unified("0.1.0", "youtube-tweaks", "0.1.0"),
    unified("0.1.1", "jk-launcher", "0.1.1")
  ];
  assert.equal(select(releases, "youtube-tweaks").version, "0.1.0");
  assert.equal(select(releases, "launcher").version, "0.1.1");
  assert.equal(select(releases, "other").state, "unpublished");
});

test("rejects invalid unified download URLs and incomplete assets", () => {
  const invalid = unified("0.2.0", "jk-launcher", "0.1.1");
  invalid.assets[0].browser_download_url =
    "https://github.com/Juankyyy/jk-extensions/releases/download/v0.1.1/jk-launcher-0.1.1-chrome.zip";
  assert.equal(select([invalid], "launcher").state, "error");
  const incomplete = unified("0.2.0", "jk-launcher", "0.1.1");
  incomplete.assets[0].state = "new";
  assert.equal(select([incomplete], "launcher").state, "error");
});

test("prefers an existing asset over a historical release with the same version and no asset", () => {
  const missing = release("launcher", "0.1.0", { assets: [] });
  const available = unified("0.1.0", "jk-launcher", "0.1.0");
  assert.equal(select([missing, available], "launcher").state, "ok");
  assert.equal(select([available, missing], "launcher").state, "ok");
  const invalid = release("launcher", "0.1.0");
  invalid.assets[0].browser_download_url = "https://example.com/file.zip";
  assert.equal(select([invalid, available], "launcher").state, "ok");
  assert.equal(select([available, invalid], "launcher").state, "ok");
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
