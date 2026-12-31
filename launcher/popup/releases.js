"use strict";

const Releases = (() => {
  const repository = "Juankyyy/jk-extensions";
  const api = `https://api.github.com/repos/${repository}/releases`;
  const versionPattern = /^\d{1,5}(?:\.\d{1,5}){0,3}$/;
  const zipPattern = /^jk-launcher-([\d.]+)-chrome\.zip$/;
  const versionsName = "jk-launcher-versions.json";

  function compareVersions(a, b) {
    if (!versionPattern.test(a) || !versionPattern.test(b)) return null;
    const left = a.split(".").map(Number);
    const right = b.split(".").map(Number);
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      const difference = (left[i] ?? 0) - (right[i] ?? 0);
      if (difference) return Math.sign(difference);
    }
    return 0;
  }

  function assetUrl(tag, asset) {
    const url = `https://github.com/${repository}/releases/download/${tag}/${asset.name}`;
    return asset.state === "uploaded" && asset.browser_download_url === url ? url : null;
  }

  async function fetchJson(fetcher, url, signal, headers) {
    const response = await fetcher(url, { cache: "no-store", credentials: "omit", signal, headers });
    if (!response.ok) throw new Error("Could not check releases.");
    return response.json();
  }

  async function checkLatest(fetcher, installedVersion, moduleIds, signal) {
    let latest;
    for (let page = 1;; page++) {
      const releases = await fetchJson(fetcher, `${api}?per_page=100&page=${page}`, signal,
        { Accept: "application/vnd.github+json" });
      if (!Array.isArray(releases)) throw new Error("Invalid releases response.");
      for (const release of releases) {
        if (release?.draft !== false || release.prerelease !== false ||
            typeof release.tag_name !== "string" || !release.tag_name.startsWith("v") ||
            !versionPattern.test(release.tag_name.slice(1)) || !Array.isArray(release.assets)) continue;
        const assets = release.assets.filter((asset) => typeof asset?.name === "string");
        const metadata = assets.find((asset) => asset.name === versionsName);
        const metadataUrl = metadata && assetUrl(release.tag_name, metadata);
        for (const asset of assets) {
          const version = zipPattern.exec(asset.name)?.[1];
          if (!version || !versionPattern.test(version)) continue;
          const difference = latest ? compareVersions(version, latest.version) : 1;
          if (difference > 0 || (difference === 0 && !latest.metadataUrl && metadataUrl)) {
            latest = { version, metadataUrl, downloadUrl: assetUrl(release.tag_name, asset) };
          }
        }
      }
      if (releases.length < 100) break;
    }
    if (!latest || (!latest.metadataUrl && compareVersions(latest.version, installedVersion) < 0)) return null;
    if (!latest.metadataUrl || !latest.downloadUrl) throw new Error("Missing launcher release assets.");

    const versions = await fetchJson(fetcher, latest.metadataUrl, signal);
    if (versions?.launcher !== latest.version || !versions.modules ||
        moduleIds.some((id) => typeof versions.modules[id] !== "string" || !versionPattern.test(versions.modules[id]))) {
      throw new Error("Invalid launcher version manifest.");
    }
    return { version: latest.version, modules: versions.modules, downloadUrl: latest.downloadUrl };
  }

  return { compareVersions, checkLatest };
})();

if (typeof module !== "undefined") module.exports = Releases;
