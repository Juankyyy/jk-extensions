"use strict";

const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
const message = document.querySelector("#message");
const retryButton = document.querySelector("#retry");
const downloadsButton = document.querySelector("#downloads-button");
const checkUpdatesButton = document.querySelector("#check-updates");
const autoUpdatesInput = document.querySelector("#auto-updates");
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

function notify(text = "") {
  message.textContent = text;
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

function validateCatalog(data) {
  if (!Array.isArray(data)) throw new Error("The catalog must be an array.");
  const ids = new Set();
  const urls = new Set();
  const releaseNames = new Set();
  return data.map((entry) => {
    if (!entry || typeof entry.name !== "string" || !entry.name.trim() ||
        typeof entry.description !== "string" || !entry.description.trim() ||
        typeof entry.id !== "string" || !/^[a-p]{32}$/.test(entry.id) ||
        typeof entry.releaseName !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.releaseName) ||
        entry.releaseName === "launcher" || releaseNames.has(entry.releaseName) ||
        typeof entry.downloadUrl !== "string" ||
        (entry.version !== undefined && (typeof entry.version !== "string" || !entry.version.trim())) ||
        (entry.features !== undefined && (!Array.isArray(entry.features) ||
          entry.features.some((feature) => typeof feature !== "string" || !feature.trim())))) {
      throw new Error("The catalog contains an invalid entry.");
    }
    const url = new URL(entry.downloadUrl);
    if (url.protocol !== "https:" || url.hostname !== "github.com" ||
        url.username || url.password || ids.has(entry.id) || urls.has(url.href)) {
      throw new Error("The catalog contains an invalid or duplicate URL or identifier.");
    }
    ids.add(entry.id);
    releaseNames.add(entry.releaseName);
    urls.add(url.href);
    return { ...entry, downloadUrl: url.href };
  }).sort((a, b) => a.name.localeCompare(b.name, "es"));
}

function makeButton(label, handler, primary = false) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  if (primary) button.className = "primary";
  button.addEventListener("click", handler);
  return button;
}

function makeDownload(entry, label = "Descargar ZIP") {
  const link = document.createElement("a");
  link.className = "button primary";
  link.textContent = label;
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
      const urls = new Set([...(latest?.state === "ok" ? [latest.downloadUrl] : []), entry.downloadUrl]);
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
  if (checkingUpdates) return "Comprobando actualizaciones…";
  if (!result) return "Actualizaciones sin comprobar.";
  if (result.state === "error") return "No se pudo comprobar la versión publicada.";
  if (result.state === "unpublished") return "No hay ninguna release estable publicada.";
  if (!currentVersion) return `Última versión publicada: ${result.version}`;
  const comparison = Releases.compareVersions(result.version, currentVersion);
  if (comparison === null) return "No se pudo comparar la versión instalada.";
  if (comparison > 0) return `Actualización disponible: ${result.version}`;
  return `Última versión publicada: ${result.version}`;
}

async function refreshData() {
  const results = await Promise.allSettled([refreshManagement(), refreshDownloads()]);
  if (results.some((result) => result.status === "rejected") && !message.textContent) {
    notify("No se pudieron consultar todos los datos. Vuelve a intentarlo.");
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
    notify("No se pudo cambiar el estado. Comprueba la confirmación o las restricciones del navegador.");
  }
  try {
    await refreshManagement();
  } catch {
    managementKnown = false;
    if (changed) notify("El estado cambió, pero no se pudo comprobar el resultado. Vuelve a abrir el launcher.");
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
    notify("No se pudieron abrir los ajustes. Abre el gestor de extensiones del navegador y selecciona los detalles de la extensión.");
  }
}

function showFeatures(entry) {
  const title = makeText("h2", `Funciones de ${entry.name}`);
  title.id = "features-title";
  document.querySelector("#features-heading").replaceChildren(makeIcon(entry), title);
  document.querySelector("#features-list").replaceChildren(
    ...entry.features.map((feature) => makeText("li", feature))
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
  const heading = document.createElement("div");
  heading.className = "extension-heading";
  heading.append(
    makeIcon(entry, compact ? 32 : 40),
    makeText(compact ? "span" : "h3", entry.name, "extension-name"),
    makeText("span", label, `status ${state}`)
  );
  return heading;
}

function viewInLibrary(entry) {
  selectTab("library", true);
  document.querySelector(`#library-list [data-id="${entry.id}"]`)?.focus();
}

function makeCard(entry, store = false) {
  const info = managementKnown ? installed.get(entry.id) : undefined;
  const download = downloadsKnown ? downloaded.get(entry.id) : undefined;
  const card = document.createElement("article");
  card.className = "card";
  card.dataset.id = entry.id;
  card.tabIndex = -1;
  const state = info ? (store || info.enabled ? "active" : "inactive") : download ? "pending" : "neutral";
  const label = info ? (store ? "Instalada" : info.enabled ? "Activa" : "Desactivada")
    : download ? "ZIP descargado" : managementKnown ? "Disponible" : "Sin comprobar";
  if (store && info) card.className += " owned-card";
  if (download && !info) card.className += " pending-card";
  card.append(makeCardHeading(entry, label, state), makeText("p", entry.description, "description"));
  if (download && !info) {
    card.append(makeText("p", managementKnown ? "Pendiente de instalar." : "Instalación sin comprobar.", "card-meta"));
  }
  const latest = updates.get(entry.releaseName);
  if (!store && info) {
    card.append(makeText("p", `Versión instalada: ${info.version}`, "card-meta"));
  }
  if (store && !info && !download && latest?.state !== "ok") {
    const catalogVersion = entry.version ? `Versión del catálogo: ${entry.version}. ` : "";
    card.append(makeText("p", `${catalogVersion}La descarga del catálogo puede no ser la última versión.`, "card-meta"));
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
    card.append(makeText("p", `Actualización disponible: ${latest.version}`, "card-meta update-label"));
  }
  if (hasPublishedZip) {
    const label = catalogComparison > 0 ? "Hay un ZIP más reciente" : "Última versión publicada";
    card.append(makeText("p", `${label}: ${latest.version}`, "card-meta update-label"));
  }
  if (!store && info) {
    if (info.enabled && info.optionsUrl) actions.append(makeButton("Ajustes", () => openSettings(info), true));
    if (info.enabled && info.mayDisable) actions.append(makeButton("Desactivar", (event) => setEnabled(entry, false, event.currentTarget)));
    if (!info.enabled && info.mayEnable !== false) actions.append(makeButton("Activar", (event) => setEnabled(entry, true, event.currentTarget), true));
    if (hasUpdate && download?.url !== latest.downloadUrl) actions.append(makeDownload(latest, "Descargar actualización"));
    if (hasUpdate || download) actions.append(makeButton("Cómo instalar", showInstallation));
  }
  if (!store && download) {
    actions.append(makeButton("Mostrar en carpeta", () => chrome.downloads.show(download.id)));
    if (!info) actions.append(makeButton("Cómo instalar", showInstallation, true));
    if (hasPublishedZip) {
      actions.append(makeDownload(latest, catalogComparison > 0 ? "Descargar versión nueva" : "Descargar versión publicada"));
    }
  }
  if (store) {
    if (info) {
      actions.append(makeButton("Ver en Mis extensiones", () => viewInLibrary(entry)));
    } else {
      if (!download) actions.append(makeDownload(latest?.state === "ok" ? latest : entry));
      actions.append(makeButton("Cómo instalar", showInstallation, Boolean(download)));
      if (hasPublishedZip) actions.append(makeButton("Ver en Mis extensiones", () => viewInLibrary(entry)));
    }
  }
  if (entry.features?.length) actions.append(makeButton("Funciones", () => showFeatures(entry)));
  if (actions.childElementCount) card.append(actions);
  return card;
}

function render() {
  const launcherUpdate = document.querySelector("#launcher-update");
  const latestLauncher = updates.get("launcher");
  const launcherVersion = chrome.runtime.getManifest().version;
  launcherUpdate.replaceChildren(
    makeText("p", `Versión instalada: ${launcherVersion}`, "description"),
    makeText("p", updateDescription(latestLauncher, launcherVersion), "description")
  );
  if (latestLauncher?.state === "ok" && Releases.compareVersions(latestLauncher.version, launcherVersion) > 0) {
    const actions = document.createElement("div");
    actions.className = "actions";
    actions.append(makeDownload(latestLauncher), makeButton("Cómo instalar", showInstallation));
    launcherUpdate.append(actions);
  }
  checkUpdatesButton.disabled = checkingUpdates;
  checkUpdatesButton.textContent = checkingUpdates ? "Comprobando…" : "Comprobar actualizaciones";
  const knownEntries = managementKnown ? entries.filter((entry) => installed.has(entry.id)) : [];
  document.querySelector("#available-count").textContent = catalogLoaded ? entries.length : "—";
  document.querySelector("#installed-count").textContent = catalogLoaded && managementKnown ? knownEntries.length : "—";
  document.querySelector("#active-count").textContent = catalogLoaded && managementKnown ? knownEntries.filter((entry) => installed.get(entry.id).enabled).length : "—";
  document.querySelector("#disabled-count").textContent = catalogLoaded && managementKnown ? knownEntries.filter((entry) => !installed.get(entry.id).enabled).length : "—";
  const home = document.querySelector("#home-installed");
  home.replaceChildren();
  if (!catalogLoaded) emptyList(home, "No se pudo consultar el catálogo.");
  else if (!managementKnown) emptyList(home, "Sin comprobar. No se pudo consultar la gestión de extensiones; vuelve a abrir el launcher.");
  else if (!knownEntries.length) emptyList(home, "Todavía no tienes extensiones del catálogo instaladas.");
  else knownEntries.forEach((entry) => {
    const row = document.createElement("div");
    row.className = "card compact-card";
    const enabled = installed.get(entry.id).enabled;
    row.append(makeCardHeading(entry, enabled ? "Activa" : "Desactivada", enabled ? "active" : "inactive", true));
    home.append(row);
  });

  const library = document.querySelector("#library-list");
  library.replaceChildren();
  const libraryEntries = entries.filter((entry) =>
    (managementKnown && installed.has(entry.id)) || (downloadsKnown && downloaded.has(entry.id)));
  if (!catalogLoaded) emptyList(library, "No se pudo consultar el catálogo.");
  else if (!entries.length) emptyList(library, "Aún no hay extensiones disponibles en el catálogo.");
  else if (!libraryEntries.length) {
    const text = managementKnown && downloadsKnown
      ? "Todavía no tienes extensiones instaladas ni ZIP descargados."
      : "No se encontraron extensiones entre los datos consultados.";
    emptyList(library, text, makeButton("Explorar tienda", () => selectTab("store", true), true));
  }
  else libraryEntries.forEach((entry) => library.append(makeCard(entry)));
  if (entries.length && !managementKnown) library.append(makeText("p", "Instalaciones sin comprobar. Vuelve a abrir el launcher para intentarlo de nuevo.", "muted"));
  if (entries.length && !downloadsKnown) library.append(makeText("p", hasDownloads === false
    ? "El seguimiento está desactivado. Puedes activarlo en Ajustes → Permisos."
    : "Descargas sin comprobar. Revisa Ajustes → Permisos.", "muted"));

  const store = document.querySelector("#store-list");
  store.replaceChildren();
  if (!catalogLoaded) emptyList(store, "No se pudo cargar el catálogo.");
  else if (!entries.length) emptyList(store, "Aún no hay extensiones disponibles.");
  else entries.forEach((entry) => store.append(makeCard(entry, true)));
  downloadsButton.textContent = hasDownloads === null ? "Comprobar permiso"
    : hasDownloads ? "Desactivar seguimiento de descargas" : "Activar seguimiento de descargas";
  const downloadsStatus = document.querySelector("#downloads-status");
  downloadsStatus.textContent = hasDownloads === null ? "Sin comprobar" : hasDownloads ? "Activado" : "Desactivado";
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
    if (!changed) notify(granted ? "No se pudo retirar el permiso." : "No se concedió el permiso.");
    await refreshData();
    render();
  } catch {
    notify("No se pudo cambiar el permiso. Vuelve a intentarlo.");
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
    const result = await chrome.storage.local.get({ autoUpdates: true });
    autoUpdates = result.autoUpdates !== false;
    autoUpdatesInput.checked = autoUpdates;
    autoUpdatesInput.disabled = false;
  } catch {
    autoUpdates = null;
    notify("No se pudieron cargar los ajustes. Vuelve a abrir el launcher.");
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
    notify("No se pudo guardar el ajuste de actualizaciones.");
  } finally {
    autoUpdatesInput.disabled = false;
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
    notify("No se pudo cargar el catálogo. Vuelve a intentarlo.");
  }
  await refreshData();
  render();
  if (autoUpdates === true) checkUpdates();
}

retryButton.addEventListener("click", load);
loadPreferences().then(load);
