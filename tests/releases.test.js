"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { compareVersions, checkLatest } = require("../launcher/popup/releases.js");

const versionsName = "jk-launcher-versions.json";
const moduleIds = ["markdown", "translate", "volume", "youtube-tweaks"];
const moduleVersions = { markdown: "0.1.0", translate: "0.1.1", volume: "0.1.3", "youtube-tweaks": "0.1.4" };

function release(tag, filenames, overrides = {}) {
  return {
    tag_name: tag, draft: false, prerelease: false,
    assets: filenames.map((name) => ({
      name, state: "uploaded",
      browser_download_url: `https://github.com/Juankyyy/jk-extensions/releases/download/${tag}/${name}`,
    })),
    ...overrides,
  };
}

function check(pages, versions = { launcher: "0.3.2", modules: moduleVersions }, calls = []) {
  return checkLatest(async (url, options) => {
    calls.push({ url, options });
    const page = Number(new URL(url).searchParams.get("page"));
    return { ok: true, json: async () => page ? pages[page - 1] : versions };
  }, "0.3.0", moduleIds, AbortSignal.timeout(1000));
}

test("compares numeric version components", () => {
  assert.equal(compareVersions("0.10.0", "0.9.0"), 1);
  assert.equal(compareVersions("1.0", "1.0.0"), 0);
  assert.equal(compareVersions("1.0.0.1", "1.0"), 1);
  assert.equal(compareVersions("1.0-beta", "1.0"), null);
});

test("uses module versions from the newest stable launcher ZIP across all release pages", async () => {
  const page = [
    release("v0.9.0", ["translate-42.0-chrome.zip"]),
    release("v0.8.0", ["jk-launcher-0.9.0-chrome.zip", versionsName], { prerelease: true }),
    release("v0.7.0", ["jk-launcher-0.8.0-chrome.zip", versionsName], { draft: true }),
    release("v0.6.0", ["jk-launcher-0.3.1-chrome.zip", versionsName]),
    ...Array(96).fill({}),
  ];
  const calls = [];
  const latest = await check([page, [release("v0.5.0", ["jk-launcher-0.3.2-chrome.zip", versionsName])]], undefined, calls);
  assert.deepEqual(latest, {
    version: "0.3.2", modules: moduleVersions,
    downloadUrl: "https://github.com/Juankyyy/jk-extensions/releases/download/v0.5.0/jk-launcher-0.3.2-chrome.zip",
  });
  assert.match(calls[1].url, /page=2$/);
  assert.match(calls[2].url, /\/v0\.5\.0\/jk-launcher-versions\.json$/);
  assert.ok(calls.every(({ options }) => options.credentials === "omit" && options.signal));
});

test("distinguishes legacy releases from broken new releases or network errors", async () => {
  assert.equal(await check([[release("v0.2.5", ["jk-launcher-0.2.1-chrome.zip"])]]), null);
  await assert.rejects(check([[release("v0.4.0", ["jk-launcher-0.3.2-chrome.zip"])]]), /Missing/);
  const candidate = release("v0.4.0", ["jk-launcher-0.3.2-chrome.zip", versionsName]);
  await assert.rejects(check([[candidate]], { launcher: "0.3.1", modules: moduleVersions }), /Invalid/);
  await assert.rejects(check([[candidate]], { launcher: "0.3.2", modules: { volume: "0.1.3" } }), /Invalid/);
  candidate.assets[1].browser_download_url = "https://example.com/jk-launcher-versions.json";
  await assert.rejects(check([[candidate]]), /Missing/);
  await assert.rejects(checkLatest(async () => ({ ok: false }), "0.3.0", moduleIds), /Could not check/);
});
