"use strict";

const Releases = (() => {
  const api = "https://api.github.com/repos/Juankyyy/jk-extensions/releases";
  const repository = "/Juankyyy/jk-extensions/releases/download/";
  const versionPattern = /^\d+(?:\.\d+){0,3}$/;

  function compareVersions(a, b) {
    if (!versionPattern.test(a) || !versionPattern.test(b)) return null;
    const left = a.split(".");
    const right = b.split(".");
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      const x = (left[i] || "0").replace(/^0+(?=\d)/, "");
      const y = (right[i] || "0").replace(/^0+(?=\d)/, "");
      if (x.length !== y.length) return x.length > y.length ? 1 : -1;
      if (x !== y) return x > y ? 1 : -1;
    }
    return 0;
  }

  function select(releases, name) {
    let latest = null;
    for (const release of releases) {
      if (!release || release.draft !== false || release.prerelease !== false ||
          typeof release.tag_name !== "string" || !release.tag_name.startsWith(`${name}/v`)) continue;
      const version = release.tag_name.slice(name.length + 2);
      if (!versionPattern.test(version)) continue;
      if (!latest || compareVersions(version, latest.version) > 0) latest = { version, release };
    }
    if (!latest) return { state: "unpublished" };
    const filename = `${name}-${latest.version}-chrome.zip`;
    const asset = Array.isArray(latest.release.assets)
      ? latest.release.assets.find((item) => item && item.name === filename && item.state === "uploaded")
      : null;
    try {
      const url = new URL(asset.browser_download_url);
      const expectedPath = `${repository}${name}/v${latest.version}/${filename}`;
      if (url.protocol !== "https:" || url.hostname !== "github.com" ||
          url.port || url.username || url.password || url.pathname !== expectedPath ||
          url.search || url.hash) throw new Error("Invalid asset URL.");
      return { state: "ok", version: latest.version, downloadUrl: url.href };
    } catch {
      return { state: "error" };
    }
  }

  async function fetchAll(fetcher, signal) {
    const releases = [];
    let page = 1;
    while (true) {
      const response = await fetcher(`${api}?per_page=100&page=${page}`, {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store",
        credentials: "omit",
        signal
      });
      if (!response.ok) throw new Error("Could not check releases.");
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("Invalid releases response.");
      releases.push(...data);
      if (data.length < 100) return releases;
      page++;
    }
  }

  return { compareVersions, select, fetchAll };
})();

if (typeof module !== "undefined") module.exports = Releases;
