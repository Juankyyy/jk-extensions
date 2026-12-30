"use strict";

const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
const message = document.querySelector("#message");
const retryButton = document.querySelector("#retry");
const downloadsButton = document.querySelector("#downloads-button");
const checkUpdatesButton = document.querySelector("#check-updates");
const autoUpdatesInput = document.querySelector("#auto-updates");
const languageInput = document.querySelector("#language");
const downloadsDialog = document.querySelector("#downloads-dialog");
const downloadsAllow = document.querySelector("#downloads-allow");
const downloadsDismiss = document.querySelector("#downloads-dismiss");
const featuresDialog = document.querySelector("#features-dialog");
const installationDialog = document.querySelector("#installation");

let entries = [];
let catalogLoaded = false;
let hasManagement = null;
let hasDownloads = null;
let managementKnown = false;
let downloadsKnown = false;
let installed = new Map();
let downloaded = new Map();
let downloadsRefresh = 0;
let updates = new Map();
let checkingUpdates = false;
let updateController = null;
let autoUpdates = null;
let language = "en";
let notice = "";

function t(key, values) {
  return translate(language, key, values);
}

function notify(key = "") {
  notice = key;
  message.textContent = t(notice);
}

function applyLanguage(selected) {
  language = selected === "es" ? "es" : "en";
  languageInput.value = language;
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll("[data-message]")) {
    element.textContent = t(element.dataset.message);
  }
  for (const element of document.querySelectorAll("[data-label]")) {
    element.setAttribute("aria-label", t(element.dataset.label));
  }
  notify(notice);
}

function selectTab(name, focus = false) {
  for (const tab of tabs) {
    const selected = tab.getAttribute("aria-controls") === name;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    document.getElementById(tab.getAttribute("aria-controls")).hidden = !selected;
    if (selected && focus) tab.focus();
  }
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectTab(tab.getAttribute("aria-controls")));
  tab.addEventListener("keydown", (event) => {
    const next = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(tabs[next].getAttribute("aria-controls"), true);
  });
});
document.querySelectorAll("[data-go]").forEach((button) => {
  button.addEventListener("click", () => selectTab(button.dataset.go, true));
});

function validCatalogCopy(copy) {
  return copy && typeof copy.description === "string" && copy.description.trim() &&
    (copy.features === undefined || (Array.isArray(copy.features) &&
      copy.features.every((feature) => typeof feature === "string" && feature.trim())));
}

function validateCatalog(data) {
  if (!Array.isArray(data)) throw new Error("The catalog must be an array.");
  const ids = new Set();
  const urls = new Set();
  const releaseNames = new Set();
  return data.map((entry) => {
    if (!entry || typeof entry.name !== "string" || !entry.name.trim() ||
        !validCatalogCopy(entry) || !validCatalogCopy(entry.es) ||
        (entry.features?.length ?? 0) !== (entry.es.features?.length ?? 0) ||
        typeof entry.id !== "string" || !/^[a-p]{32}$/.test(entry.id) ||
        typeof entry.releaseName !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.releaseName) ||
        entry.releaseName === "launcher" || releaseNames.has(entry.releaseName) ||
        (entry.downloadUrl !== undefined && typeof entry.downloadUrl !== "string") ||
        (entry.version !== undefined && (typeof entry.version !== "string" || !entry.version.trim()))) {
      throw new Error("The catalog contains an invalid entry.");
    }
    if (ids.has(entry.id)) throw new Error("The catalog contains a duplicate identifier.");
    if (entry.downloadUrl !== undefined) {
      const url = new URL(entry.downloadUrl);
      if (url.protocol !== "https:" || url.hostname !== "github.com" ||
          url.username || url.password || urls.has(url.href)) {
        throw new Error("The catalog contains an invalid or duplicate URL.");
      }
      urls.add(url.href);
      entry = { ...entry, downloadUrl: url.href };
    }
    ids.add(entry.id);
    releaseNames.add(entry.releaseName);
    return entry;
  });
}

function makeButton(label, handler, primary = false) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = t(label);
  if (primary) button.className = "primary";
  button.addEventListener("click", handler);
  return button;
}

function makeDownload(entry, label = "Download ZIP") {
  const link = document.createElement("a");
  link.className = "button primary";
  link.textContent = t(label);
  link.href = entry.downloadUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function makeText(tag, text, className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

function makeIcon(entry, size = 40) {
  const icon = document.createElement("img");
  icon.className = "extension-icon";
  icon.src = chrome.runtime.getURL(`icons/${entry.releaseName}.png`);
  icon.alt = "";
  icon.width = size;
  icon.height = size;
  return icon;
}

function emptyList(element, text, action) {
  const placeholder = makeText("div", "", "empty");
  placeholder.append(makeText("p", text));
  if (action) placeholder.append(action);
  element.replaceChildren(placeholder);
}

async function refreshManagement() {
  installed = new Map();
  managementKnown = false;
  hasManagement = null;
  hasManagement = await chrome.permissions.contains({ permissions: ["management"] });
  if (!hasManagement) return;
  const all = await chrome.management.getAll();
  installed = new Map(all.map((extension) => [extension.id, extension]));
  managementKnown = true;
}

async function refreshDownloads() {
  const refresh = ++downloadsRefresh;
  let granted = null;
  try {
    granted = await chrome.permissions.contains({ permissions: ["downloads"] });
    const results = granted ? await Promise.all(entries.map(async (entry) => {
      const latest = updates.get(entry.releaseName);
      const urls = new Set();
      if (latest?.state === "ok") urls.add(latest.downloadUrl);
      if (entry.downloadUrl) urls.add(entry.downloadUrl);
      const matches = await Promise.all(Array.from(urls, async (url) => {
        const matchesForUrl = await chrome.downloads.search({ url, state: "complete", orderBy: ["-startTime"] });
        const item = matchesForUrl.find((download) => download.exists);
        return item && { id: item.id, url };
      }));
      return [entry.id, matches.find(Boolean)];
    })) : [];
    if (refresh !== downloadsRefresh) return;
    downloaded = new Map(results.filter(([, item]) => item));
    downloadsKnown = granted;
  } catch (error) {
    if (refresh !== downloadsRefresh) return;
    downloaded = new Map();
    downloadsKnown = false;
    throw error;
  } finally {
    if (refresh === downloadsRefresh) hasDownloads = granted;
  }
}

async function checkUpdates() {
  if (checkingUpdates) return;
  checkingUpdates = true;
  const controller = new AbortController();
  updateController = controller;
  updates = new Map();
  render();
  try {
    const releases = await Releases.fetchAll(fetch, controller.signal);
    if (controller.signal.aborted) return;
    for (const name of ["launcher", ...entries.map((entry) => entry.releaseName)]) {
      updates.set(name, Releases.select(releases, name));
    }
  } catch {
    if (controller.signal.aborted) return;
    for (const name of ["launcher", ...entries.map((entry) => entry.releaseName)]) {
      updates.set(name, { state: "error" });
    }
  }
  if (updateController !== controller) return;
  updateController = null;
  checkingUpdates = false;
  try {
    await refreshDownloads();
  } catch {
    // The download status is shown as unchecked.
  }
  render();
}

function updateDescription(result, currentVersion) {
  if (checkingUpdates) return t("Checking for updates…");
  if (!result) return t("Updates have not been checked.");
  if (result.state === "error") return t("Could not check the published version.");
  if (result.state === "unpublished") return t("No stable release has been published.");
  const comparison = Releases.compareVersions(result.version, currentVersion);
  if (comparison === null) return t("Could not compare the installed version.");
  return t(comparison > 0 ? "Update available: {version}" : "Latest published version: {version}", {
    version: result.version,
  });
}

async function refreshData() {
  const results = await Promise.allSettled([refreshManagement(), refreshDownloads()]);
  if (results.some((result) => result.status === "rejected") && !message.textContent) {
    notify("Could not load all data. Try again.");
  }
}

async function setEnabled(entry, enabled, button) {
  button.disabled = true;
  notify();
  let changed = false;
  try {
    await chrome.management.setEnabled(entry.id, enabled);
    changed = true;
  } catch {
    notify("Could not change the status. Check the browser’s prompt or restrictions.");
  }
  try {
    await refreshManagement();
  } catch {
    managementKnown = false;
    if (changed) notify("The status changed, but could not be verified. Reopen the launcher.");
  }
  render();
  const card = Array.from(document.querySelectorAll("#library-list .card"))
    .find((item) => item.dataset.id === entry.id);
  if (card) card.focus();
}

async function openSettings(info) {
  try {
    await chrome.tabs.create({ url: info.optionsUrl });
  } catch {
    notify("Could not open settings. Open the browser’s extension manager and select the extension details.");
  }
}

function showFeatures(entry) {
  const copy = language === "es" ? entry.es : entry;
  const title = makeText("h2", t("{name} features", { name: entry.name }));
  title.id = "features-title";
  document.querySelector("#features-heading").replaceChildren(makeIcon(entry), title);
  document.querySelector("#features-list").replaceChildren(
    ...copy.features.map((feature) => makeText("li", feature))
  );
  showCardDialog(featuresDialog);
}

function showInstallation() {
  showCardDialog(installationDialog);
}

function showCardDialog(dialog) {
  const opener = document.activeElement;
  const card = opener?.closest(".card[data-id]");
  if (card) {
    const panelId = card.closest('[role="tabpanel"]').id;
    dialog.addEventListener("close", () => {
      if (opener.isConnected) return;
      const replacement = document.querySelector(`#${panelId} [data-id="${card.dataset.id}"]`);
      const button = Array.from(replacement?.querySelectorAll("button") ?? [])
        .find((candidate) => candidate.textContent === opener.textContent);
      (button ?? replacement ?? document.querySelector(`[aria-controls="${panelId}"]`))?.focus();
    }, { once: true });
  }
  dialog.showModal();
}

function makeCardHeading(entry, label, state, compact = false) {
  const heading = document.createElement(compact ? "span" : "div");
  heading.className = "extension-heading";
  heading.append(
    makeIcon(entry, compact ? 32 : 40),
    makeText(compact ? "span" : "h3", entry.name, "extension-name"),
    makeText("span", t(label), `status ${state}`)
  );
  return heading;
}

function viewInLibrary(entry) {
  selectTab("library", true);
  document.querySelector(`#library-list [data-id="${entry.id}"]`)?.focus();
}

function makeCard(entry, store = false) {
  const copy = language === "es" ? entry.es : entry;
  const info = managementKnown ? installed.get(entry.id) : undefined;
  const download = downloadsKnown ? downloaded.get(entry.id) : undefined;
  const card = document.createElement("article");
  card.className = "card";
  card.dataset.id = entry.id;
  card.tabIndex = -1;
  const state = info ? (store || info.enabled ? "active" : "inactive") : download ? "pending" : "neutral";
  const label = info ? (store ? "Installed" : info.enabled ? "Active" : "Inactive")
    : download ? "ZIP downloaded" : managementKnown ? "Available" : "Not checked";
  if (store && info) card.className += " owned-card";
  if (download && !info) card.className += " pending-card";
  card.append(makeCardHeading(entry, label, state), makeText("p", copy.description, "description"));
  if (download && !info) {
    card.append(makeText("p", t(managementKnown ? "Ready to install." : "Installation not checked."), "card-meta"));
  }
  const latest = updates.get(entry.releaseName);
  if (!store && info) {
    card.append(makeText("p", t("Installed version: {version}", { version: info.version }), "card-meta"));
  }
  if (store && !info && !download && latest?.state !== "ok") {
    const catalogVersion = entry.version ? t("Catalog version: {version}. ", { version: entry.version }) : "";
    card.append(makeText("p", catalogVersion + t("The catalog download may not be the latest version."), "card-meta"));
  }
  const actions = document.createElement("div");
  actions.className = "actions";
  const hasUpdate = info && latest?.state === "ok" &&
    Releases.compareVersions(latest.version, info.version) > 0;
  const catalogComparison = latest?.state === "ok" && entry.version
    ? Releases.compareVersions(latest.version, entry.version) : null;
  const hasPublishedZip = !info && download && latest?.state === "ok" &&
    download.url !== latest.downloadUrl && (catalogComparison === null || catalogComparison > 0);
  if (hasUpdate) {
    card.append(makeText("p", t("Update available: {version}", { version: latest.version }), "card-meta update-label"));
  }
  if (hasPublishedZip) {
    const label = catalogComparison > 0 ? "A newer ZIP is available: {version}" : "Latest published version: {version}";
    card.append(makeText("p", t(label, { version: latest.version }), "card-meta update-label"));
  }
  if (!store && info) {
    if (info.enabled && info.optionsUrl) actions.append(makeButton("Settings", () => openSettings(info), true));
    if (info.enabled && info.mayDisable) actions.append(makeButton("Disable", (event) => setEnabled(entry, false, event.currentTarget)));
    if (!info.enabled && info.mayEnable !== false) actions.append(makeButton("Enable", (event) => setEnabled(entry, true, event.currentTarget), true));
    if (hasUpdate && download?.url !== latest.downloadUrl) actions.append(makeDownload(latest, "Download update"));
    if (hasUpdate || download) actions.append(makeButton("How to install", showInstallation));
  }
  if (!store && download) {
    actions.append(makeButton("Show in folder", () => chrome.downloads.show(download.id)));
    if (!info) actions.append(makeButton("How to install", showInstallation, true));
    if (hasPublishedZip) {
      actions.append(makeDownload(latest, catalogComparison > 0 ? "Download newer version" : "Download published version"));
    }
  }
  if (store) {
    if (info) {
      actions.append(makeButton("View in My extensions", () => viewInLibrary(entry)));
    } else {
      if (!download) actions.append(makeDownload(latest?.state === "ok" ? latest : entry));
      actions.append(makeButton("How to install", showInstallation, Boolean(download)));
      if (hasPublishedZip) actions.append(makeButton("View in My extensions", () => viewInLibrary(entry)));
    }
  }
  if (copy.features?.length) actions.append(makeButton("Features", () => showFeatures(entry)));
  if (actions.childElementCount) card.append(actions);
  return card;
}

function render() {
  const sortedEntries = [...entries].sort((a, b) => a.name.localeCompare(b.name, language));
  const launcherUpdate = document.querySelector("#launcher-update");
  const latestLauncher = updates.get("launcher");
  const launcherVersion = chrome.runtime.getManifest().version;
  launcherUpdate.replaceChildren(
    makeText("p", t("Installed version: {version}", { version: launcherVersion }), "description"),
    makeText("p", updateDescription(latestLauncher, launcherVersion), "description")
  );
  if (latestLauncher?.state === "ok" && Releases.compareVersions(latestLauncher.version, launcherVersion) > 0) {
    const actions = document.createElement("div");
    actions.className = "actions";
    actions.append(makeDownload(latestLauncher), makeButton("How to install", showInstallation));
    launcherUpdate.append(actions);
  }
  checkUpdatesButton.disabled = checkingUpdates;
  checkUpdatesButton.textContent = t(checkingUpdates ? "Checking…" : "Check for updates");
  const knownEntries = managementKnown ? sortedEntries.filter((entry) => installed.has(entry.id)) : [];
  document.querySelector("#available-count").textContent = catalogLoaded ? entries.length : "—";
  document.querySelector("#installed-count").textContent = catalogLoaded && managementKnown ? knownEntries.length : "—";
  document.querySelector("#active-count").textContent = catalogLoaded && managementKnown ? knownEntries.filter((entry) => installed.get(entry.id).enabled).length : "—";
  document.querySelector("#disabled-count").textContent = catalogLoaded && managementKnown ? knownEntries.filter((entry) => !installed.get(entry.id).enabled).length : "—";
  const home = document.querySelector("#home-installed");
  home.replaceChildren();
  if (!catalogLoaded) emptyList(home, t("Could not read the catalog."));
  else if (!managementKnown) emptyList(home, t("Could not check installed extensions. Reopen the launcher to try again."));
  else if (!knownEntries.length) emptyList(home, t("No project extensions are installed."));
  else knownEntries.forEach((entry) => {
    const info = installed.get(entry.id);
    const canOpenSettings = entry.releaseName === "youtube-tweaks" && info.enabled && info.optionsUrl;
    const row = document.createElement(canOpenSettings ? "button" : "div");
    row.className = "card compact-card";
    row.dataset.id = entry.id;
    if (canOpenSettings) {
      row.type = "button";
      row.setAttribute("aria-label", t("Open {name} settings", { name: entry.name }));
      row.setAttribute("aria-describedby", `home-status-${entry.id}`);
      row.addEventListener("click", () => openSettings(info));
    }
    const heading = makeCardHeading(entry, info.enabled ? "Active" : "Inactive", info.enabled ? "active" : "inactive", true);
    heading.lastElementChild.id = `home-status-${entry.id}`;
    row.append(heading);
    home.append(row);
  });

  const library = document.querySelector("#library-list");
  library.replaceChildren();
  const libraryEntries = sortedEntries.filter((entry) =>
    (managementKnown && installed.has(entry.id)) || (downloadsKnown && downloaded.has(entry.id)));
  if (!catalogLoaded) emptyList(library, t("Could not read the catalog."));
  else if (!entries.length) emptyList(library, t("The catalog has no extensions yet."));
  else if (!libraryEntries.length) {
    const text = t(managementKnown && downloadsKnown
      ? "You have no installed extensions or downloaded ZIP files yet."
      : "No extensions were found in the available data.");
    emptyList(library, text, makeButton("Browse store", () => selectTab("store", true), true));
  }
  else libraryEntries.forEach((entry) => library.append(makeCard(entry)));
  if (entries.length && !managementKnown) library.append(makeText("p", t("Installations have not been checked. Reopen the launcher to try again."), "muted"));
  if (entries.length && !downloadsKnown) library.append(makeText("p", t(hasDownloads === false
    ? "Download tracking is off. You can enable it in Settings → Permissions."
    : "Downloads have not been checked. Review Settings → Permissions."), "muted"));

  const store = document.querySelector("#store-list");
  const storeEntries = sortedEntries.filter((entry) =>
    entry.downloadUrl || updates.get(entry.releaseName)?.state === "ok");
  store.replaceChildren();
  if (!catalogLoaded) emptyList(store, t("Could not load the catalog."));
  else if (!storeEntries.length) emptyList(store, t("No extensions are available yet."));
  else storeEntries.forEach((entry) => store.append(makeCard(entry, true)));
  downloadsButton.textContent = t(hasDownloads === null ? "Check permission"
    : hasDownloads ? "Disable download tracking" : "Enable download tracking");
  const downloadsStatus = document.querySelector("#downloads-status");
  downloadsStatus.textContent = t(hasDownloads === null ? "Not checked" : hasDownloads ? "On" : "Off");
  downloadsStatus.className = `status ${hasDownloads ? "active" : "neutral"}`;
}

async function changeDownloadsPermission(button) {
  button.disabled = true;
  notify();
  try {
    const granted = hasDownloads;
    if (granted === null) {
      await refreshData();
      render();
      return;
    }
    const changed = granted
      ? await chrome.permissions.remove({ permissions: ["downloads"] })
      : await chrome.permissions.request({ permissions: ["downloads"] });
    if (!changed) notify(granted ? "Could not remove the permission." : "Permission was not granted.");
    await refreshData();
    render();
  } catch {
    notify("Could not change the permission. Try again.");
    await refreshData();
    render();
  } finally {
    button.disabled = false;
  }
}

downloadsButton.addEventListener("click", () => {
  if (hasDownloads === false) {
    downloadsDialog.showModal();
  } else {
    changeDownloadsPermission(downloadsButton);
  }
});
downloadsAllow.addEventListener("click", () => {
  downloadsDialog.close();
  changeDownloadsPermission(downloadsButton);
});
downloadsDismiss.addEventListener("click", () => downloadsDialog.close());
checkUpdatesButton.addEventListener("click", checkUpdates);
document.querySelector("#installation-help").addEventListener("click", showInstallation);

async function loadPreferences() {
  try {
    const result = await chrome.storage.local.get({ autoUpdates: true, language: "en" });
    autoUpdates = result.autoUpdates !== false;
    autoUpdatesInput.checked = autoUpdates;
    autoUpdatesInput.disabled = false;
    applyLanguage(result.language);
    languageInput.disabled = false;
  } catch {
    autoUpdates = null;
    notify("Could not load settings. Reopen the launcher.");
  }
}

autoUpdatesInput.addEventListener("change", async () => {
  const previous = autoUpdates;
  const next = autoUpdatesInput.checked;
  autoUpdatesInput.disabled = true;
  notify();
  try {
    await chrome.storage.local.set({ autoUpdates: next });
    autoUpdates = next;
    if (!next) {
      updateController?.abort();
      updateController = null;
      checkingUpdates = false;
      updates = new Map();
      render();
    }
  } catch {
    autoUpdatesInput.checked = previous;
    notify("Could not save the update setting.");
  } finally {
    autoUpdatesInput.disabled = false;
  }
});

languageInput.addEventListener("change", async () => {
  const selected = languageInput.value;
  if (languageInput.disabled || (selected !== "en" && selected !== "es")) return;
  languageInput.disabled = true;
  notify();
  try {
    await chrome.storage.local.set({ language: selected });
    applyLanguage(selected);
    render();
  } catch {
    languageInput.value = language;
    notify("Could not save the language setting.");
  } finally {
    languageInput.disabled = false;
  }
});

async function load() {
  retryButton.hidden = true;
  if (autoUpdates !== null) notify();
  try {
    const response = await fetch(chrome.runtime.getURL("catalog.json"));
    if (!response.ok) throw new Error("Could not load the catalog.");
    entries = validateCatalog(await response.json());
    catalogLoaded = true;
  } catch {
    entries = [];
    catalogLoaded = false;
    retryButton.hidden = false;
    notify("Could not load the catalog. Try again.");
  }
  await refreshData();
  render();
  if (autoUpdates === true) checkUpdates();
}

retryButton.addEventListener("click", load);
loadPreferences().then(load);
