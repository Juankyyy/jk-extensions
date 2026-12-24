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

  function downloadUrl(candidate) {
    try {
      if (candidate.asset.state !== "uploaded") return null;
      const url = new URL(candidate.asset.browser_download_url);
      const expectedPath = `${repository}${candidate.tag}/${candidate.asset.name}`;
      if (url.protocol !== "https:" || url.hostname !== "github.com" ||
          url.port || url.username || url.password || url.pathname !== expectedPath ||
          url.search || url.hash) return null;
      return url.href;
    } catch {
      return null;
    }
  }

  function select(releases, name) {
    let latest = null;
    for (const release of releases) {
      if (!release || release.draft !== false || release.prerelease !== false ||
          typeof release.tag_name !== "string") continue;
      const tag = release.tag_name;
      const unified = tag.startsWith("v") && versionPattern.test(tag.slice(1));
      const legacy = tag.startsWith(`${name}/v`) && versionPattern.test(tag.slice(name.length + 2));
      if (!unified && !legacy) continue;
      const prefix = `${unified && name === "launcher" ? "jk-launcher" : name}-`;
      const suffix = "-chrome.zip";
      const assets = Array.isArray(release.assets) ? release.assets : [];
      let matched = false;
      for (const asset of assets) {
        if (!asset || typeof asset.name !== "string" ||
            !asset.name.startsWith(prefix) || !asset.name.endsWith(suffix)) continue;
        const version = asset.name.slice(prefix.length, -suffix.length);
        if (!versionPattern.test(version) || (legacy && version !== tag.slice(name.length + 2))) continue;
        matched = true;
        const candidate = { version, asset, tag };
        if (!latest || compareVersions(version, latest.version) > 0 ||
            (compareVersions(version, latest.version) === 0 && !downloadUrl(latest) && downloadUrl(candidate))) {
          latest = candidate;
        }
      }
      if (legacy && !matched) {
        const version = tag.slice(name.length + 2);
        if (!latest || compareVersions(version, latest.version) > 0) latest = { version };
      }
    }
    if (!latest) return { state: "unpublished" };
    const url = downloadUrl(latest);
    return url ? { state: "ok", version: latest.version, downloadUrl: url } : { state: "error" };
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
