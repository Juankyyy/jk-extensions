const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const catalog = require("../launcher/catalog.json");
const launcher = require("../launcher/manifest.json");
const releaseTag = "v0.2.5";

test("README download points to the prepared launcher package", () => {
  const readme = readFileSync(join(__dirname, "../README.md"), "utf8");
  const download = `https://github.com/Juankyyy/jk-extensions/releases/download/${releaseTag}/jk-launcher-${launcher.version}-chrome.zip`;
  assert.ok(readme.includes(`[launcher-download]: ${download}`));
});

test("catalog entries match the packaged extension versions and stable IDs", () => {
  assert.deepEqual(catalog.map(({ releaseName }) => releaseName).sort(), ["markdown", "translate", "volume", "youtube-tweaks"]);
  for (const entry of catalog) {
    const manifest = require(`../extensions/${entry.releaseName}/manifest.json`);
    const hash = createHash("sha256").update(Buffer.from(manifest.key, "base64")).digest();
    const id = Array.from(hash.subarray(0, 16), (byte) =>
      String.fromCharCode(97 + (byte >> 4), 97 + (byte & 15))).join("");
    assert.equal(entry.id, id);
    assert.equal(entry.version, manifest.version);
    const downloadUrl = entry.releaseName === "markdown" ? undefined :
      `https://github.com/Juankyyy/jk-extensions/releases/download/${releaseTag}/${entry.releaseName}-${manifest.version}-chrome.zip`;
    assert.equal(entry.downloadUrl, downloadUrl);
    const bundledIcon = readFileSync(join(__dirname, `../launcher/icons/${entry.releaseName}.png`));
    const officialIcon = readFileSync(join(__dirname, `../extensions/${entry.releaseName}/icons/icon-48.png`));
    assert.deepEqual(bundledIcon, officialIcon);
  }
});
