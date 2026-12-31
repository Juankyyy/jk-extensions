import { modules } from "../bundled-modules.js";
import { navigatePopup } from "./popup-motion.js";

const installedVersion = chrome.runtime.getManifest().version;
const tabs = [...document.querySelectorAll('[role="tab"]')];
const homeTab = document.querySelector("#home-tab");
const extensionsTab = document.querySelector("#extensions-tab");
const shortcuts = document.querySelector("#home-shortcuts");
const shortcutList = document.querySelector("#shortcut-list");
const editShortcuts = document.querySelector("#edit-shortcuts");
const shortcutEditor = document.querySelector("#shortcut-editor");
const shortcutRows = document.querySelector("#shortcut-rows");
const shortcutStatus = document.querySelector("#shortcut-status");
const totalCount = document.querySelector("#total-count");
const activeCount = document.querySelector("#active-count");
const inactiveCount = document.querySelector("#inactive-count");
const activeList = document.querySelector("#active-list");
const inactiveList = document.querySelector("#inactive-list");
const languageInput = document.querySelector("#language");
const invertLayoutInput = document.querySelector("#invert-popup-layout");
const autoUpdatesInput = document.querySelector("#auto-updates");
const checkUpdatesButton = document.querySelector("#check-updates");
const downloadLink = document.querySelector("#download-update");
const featuresDialog = document.querySelector("#features-dialog");
const youtubeDialog = document.querySelector("#youtube-dialog");
const status = document.querySelector("#message");
const enabledModules = new Set();
const pending = new Set();
const shortcutWrites = new Set();
const hiddenShortcuts = new Set();
const shortcutOrderKey = "jkShortcutOrder";
const moduleUpdates = new Map();
const updateMessages = {
  idle: "Updates have not been checked.",
  checking: "Checking for updates…",
  error: "Could not check for updates. Try again.",
};
let language = "en";
let invertedLayout = false;
let pendingLayout = null;
let settingsKnown = false;
let latest = null;
let updateState = "idle";
let updateRequester = null;
let featuresModule = null;
let youtubeOpener;
let youtubeSettingsMounted = false;
let message = "";
let shortcutOrder = [];
let editingShortcuts = false;
let draggedShortcut = null;

function t(key, values) {
  return translate(language, key, values);
}

function text(tag, value, className) {
  const element = document.createElement(tag);
  element.textContent = value;
  if (className) element.className = className;
  return element;
}

function notify(key = "") {
  message = key;
  status.textContent = t(key);
}

function selectTab(tab) {
  for (const button of tabs) {
    const selected = button === tab;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    document.getElementById(button.getAttribute("aria-controls")).hidden = !selected;
  }
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    const next = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(tabs[next]);
    tabs[next].focus();
  });
});
if (location.hash === "#extensions") selectTab(extensionsTab);

function renderFeatures() {
  const copy = language === "es" ? featuresModule.es : featuresModule;
  document.querySelector("#features-title").textContent = t("{name} features", featuresModule);
  document.querySelector("#features-list").replaceChildren(...copy.features.map((feature) => text("li", feature)));
}

featuresDialog.addEventListener("close", () => {
  document.querySelector(`[data-control="${featuresModule.id}-features"]`)?.focus();
  featuresModule = null;
});

async function toggleModule(module, control) {
  const enabled = control.checked;
  if (!settingsKnown || pending.has(module.id)) {
    control.checked = enabledModules.has(module.id);
    return;
  }
  pending.add(module.id);
  control.setAttribute("aria-disabled", "true");
  notify();
  try {
    // Permission requests must begin in the switch's user gesture.
    if (enabled && module.permissions && !await chrome.permissions.request(module.permissions)) {
      notify("Permission was not granted.");
      return;
    }
    const result = await chrome.runtime.sendMessage({ type: "jk:set-module", id: module.id, enabled });
    if (!result?.ok) throw new Error("Could not change the module state.");
    if (enabled && module.id === "youtube-tweaks") {
      notify("Reload any open YouTube tabs to apply JK YouTube.");
    } else if (enabled && module.id === "markdown") {
      notify("Allow access to file URLs in the browser if prompted, then reopen any Markdown files you want to preview.");
    }
  } catch {
    notify("Could not change the extension state. Try again.");
  } finally {
    pending.delete(module.id);
    renderModules();
  }
}

function makeVersion(module) {
  const row = document.createElement("div");
  row.className = "version-row card-meta";
  const check = text("button", "", "version-check");
  check.type = "button";
  check.dataset.control = `${module.id}-check`;
  const label = t("Check for updates to {name}", module);
  check.setAttribute("aria-label", label);
  const svgNamespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(svgNamespace, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("width", "12");
  icon.setAttribute("height", "12");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svgNamespace, "path");
  path.setAttribute("d", "M20 11a8 8 0 1 0-2.4 6.7M20 4v7h-7");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "2");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  icon.append(path);
  check.append(icon);
  const tooltip = text("span", label, "version-tooltip");
  tooltip.setAttribute("aria-hidden", "true");
  row.append(text("span", t("Installed version: {version}", module)), check, tooltip);
  const result = text("p", "", "card-meta version-status");
  const download = text("a", t("Download launcher update"), "button version-download");
  download.dataset.control = `${module.id}-download`;
  download.target = "_blank";
  download.rel = "noopener noreferrer";
  check.addEventListener("click", () => checkUpdates(module));
  const controls = { check, result, download };
  moduleUpdates.set(module, controls);
  renderModuleUpdate(module, controls);
  return [row, result, download];
}

function launcherUpdateAvailable() {
  return latest && Releases.compareVersions(latest.version, installedVersion) > 0;
}

function renderModuleUpdate(module, { check, result, download }) {
  const checking = updateState === "checking";
  const published = latest?.modules[module.id];
  const newer = published && Releases.compareVersions(published, module.version) > 0;
  const hasUpdate = updateState === "done" && launcherUpdateAvailable() && newer;
  let key = updateMessages[updateState];
  if (updateState === "done") {
    if (!published) key = "No published version yet.";
    else if (hasUpdate) key = "Version {version} in the launcher update";
    else key = newer ? "Latest published version: {version}" : "Up to date";
  }
  const message = updateState === "idle" ? "" : t(key, { version: published });
  if (module === updateRequester) result.setAttribute("aria-live", "polite");
  else result.removeAttribute("aria-live");
  if (result.textContent !== message) result.textContent = message;
  result.className = hasUpdate ? "card-meta version-status update-label" : "card-meta version-status";
  check.setAttribute("aria-disabled", String(checking));
  download.hidden = !hasUpdate;
  if (hasUpdate) download.href = latest.downloadUrl;
  else download.removeAttribute("href");
}

youtubeDialog.addEventListener("close", () => {
  const opener = document.querySelector(`[data-control="${youtubeOpener}"]`);
  (opener ?? homeTab).focus();
});

async function openDestination(destination, opener, fromHome = false) {
  if (destination.dialog) {
    youtubeOpener = opener.dataset.control;
    if (!youtubeSettingsMounted) {
      mountYouTubePreferences(youtubeDialog, (element, key) => {
        element.dataset.message = key;
        element.textContent = t(key);
      });
      youtubeSettingsMounted = true;
    }
    youtubeDialog.showModal();
    return;
  }
  const url = chrome.runtime.getURL(destination.page);
  if (destination.popup) {
    await navigatePopup(fromHome ? `${url}#home` : url, "forward");
  } else {
    try {
      await chrome.tabs.create({ url });
    } catch {
      notify("Could not open the extension. Try again.");
    }
  }
}

function makeModuleIcon(module, size) {
  const icon = document.createElement("img");
  icon.className = "extension-icon";
  icon.src = chrome.runtime.getURL(module.icon);
  icon.width = size;
  icon.height = size;
  icon.alt = "";
  return icon;
}

function makeShortcut(module) {
  const shortcut = document.createElement("div");
  shortcut.className = "shortcut";
  const open = text("button", "", "shortcut-button");
  open.type = "button";
  open.dataset.control = `${module.id}-shortcut`;
  const label = module.name;
  open.setAttribute("aria-label", label);
  if (module.action.dialog) open.setAttribute("aria-haspopup", "dialog");
  open.append(makeModuleIcon(module, 25));
  open.addEventListener("click", () => openDestination(module.action, open, true));
  const tooltip = text("span", label, "shortcut-tooltip");
  tooltip.setAttribute("aria-hidden", "true");
  shortcut.append(open, tooltip);
  return shortcut;
}

function shortcutHiddenKey(id) {
  return `jkShortcutHidden:${id}`;
}

function orderedShortcutIds() {
  const defaults = [...modules].sort((a, b) => a.name.localeCompare(b.name, language)).map(({ id }) => id);
  const translateIndex = defaults.indexOf("translate");
  if (translateIndex > 0) defaults.unshift(...defaults.splice(translateIndex, 1));
  return [...new Set([...shortcutOrder.filter((id) => defaults.includes(id)), ...defaults])];
}

async function saveShortcut(key, value) {
  if (shortcutWrites.has(key)) return false;
  shortcutWrites.add(key);
  try {
    if (message === "Could not save settings. Try again.") notify();
    await chrome.storage.local.set({ [key]: value });
    return true;
  } catch {
    notify("Could not save settings. Try again.");
    return false;
  } finally {
    shortcutWrites.delete(key);
  }
}

async function moveShortcut(module, target) {
  if (!target || target === module.id || !enabledModules.has(target) || !enabledModules.has(module.id)) return;
  const order = orderedShortcutIds();
  const index = order.indexOf(target);
  order.splice(order.indexOf(module.id), 1);
  order.splice(index, 0, module.id);
  if (await saveShortcut(shortcutOrderKey, order)) {
    const position = order.filter((id) => enabledModules.has(id)).indexOf(module.id) + 1;
    shortcutStatus.textContent = t("{name} moved to position {position}.", { name: module.name, position });
  }
}

function makeShortcutSymbol(pathData) {
  const namespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(namespace, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("width", "17");
  icon.setAttribute("height", "17");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(namespace, "path");
  path.setAttribute("d", pathData);
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "2");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  icon.append(path);
  return icon;
}

function makeShortcutRow(module, active, index) {
  const hidden = hiddenShortcuts.has(module.id);
  const row = document.createElement("li");
  row.className = hidden ? "card shortcut-row shortcut-row-hidden" : "card shortcut-row";
  row.draggable = true;
  const handle = text("span", "", "shortcut-handle");
  handle.dataset.control = `shortcut-handle-${module.id}`;
  handle.tabIndex = 0;
  handle.setAttribute("role", "group");
  handle.setAttribute("aria-label", t("Move {name}", module));
  handle.setAttribute("aria-describedby", "shortcut-help");
  handle.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown");
  handle.append(makeShortcutSymbol("M9 5h.1m6 0h.1M9 12h.1m6 0h.1M9 19h.1m6 0h.1"));
  handle.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    return moveShortcut(module, active[index + (event.key === "ArrowUp" ? -1 : 1)]);
  });
  const visibility = text("button", "", "shortcut-visibility");
  visibility.type = "button";
  visibility.draggable = false;
  visibility.dataset.control = `shortcut-visibility-${module.id}`;
  const label = t(hidden ? "Show {name} shortcut" : "Hide {name} shortcut", module);
  visibility.setAttribute("aria-label", label);
  visibility.title = label;
  visibility.append(makeShortcutSymbol(hidden
    ? "M3 3l18 18M10.5 6.1 12 6c6 0 10 6 10 6s-1 1.7-3 3.3M6.4 7.7C3.6 9.4 2 12 2 12s4 6 10 6c1.3 0 2.5-.3 3.6-.7"
    : "M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Zm10-2.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"));
  visibility.addEventListener("click", () => saveShortcut(shortcutHiddenKey(module.id), !hidden));
  row.addEventListener("dragstart", (event) => {
    if (visibility.contains(event.target) || shortcutWrites.has(shortcutOrderKey)) {
      event.preventDefault();
      return;
    }
    draggedShortcut = module.id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", module.id);
  });
  row.addEventListener("dragover", (event) => {
    if (!draggedShortcut || draggedShortcut === module.id) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    row.dataset.drop = active.indexOf(draggedShortcut) < index ? "after" : "before";
  });
  row.addEventListener("dragleave", (event) => {
    if (!row.contains(event.relatedTarget)) delete row.dataset.drop;
  });
  row.addEventListener("drop", (event) => {
    if (!draggedShortcut) return;
    event.preventDefault();
    delete row.dataset.drop;
    const source = modules.find(({ id }) => id === draggedShortcut);
    draggedShortcut = null;
    return moveShortcut(source, module.id);
  });
  row.addEventListener("dragend", () => {
    draggedShortcut = null;
    for (const item of shortcutRows.children) delete item.dataset.drop;
  });
  const icon = makeModuleIcon(module, 25);
  icon.draggable = false;
  row.append(handle, icon, text("span", module.name), visibility);
  return row;
}

function renderShortcuts() {
  const focused = document.activeElement?.dataset.control;
  const active = orderedShortcutIds().filter((id) => enabledModules.has(id));
  const visible = active.filter((id) => !hiddenShortcuts.has(id));
  shortcuts.hidden = active.length === 0;
  if (shortcuts.hidden) editingShortcuts = false;
  editShortcuts.textContent = t(editingShortcuts ? "Done" : "Edit");
  editShortcuts.setAttribute("aria-expanded", String(editingShortcuts));
  shortcutList.hidden = editingShortcuts;
  shortcutEditor.hidden = !editingShortcuts;
  document.querySelector("#empty-shortcuts").hidden = editingShortcuts || visible.length > 0;
  draggedShortcut = null;
  const findModule = (id) => modules.find((module) => module.id === id);
  shortcutList.replaceChildren(...(editingShortcuts ? [] : visible.map((id) => makeShortcut(findModule(id)))));
  shortcutRows.replaceChildren(...(editingShortcuts
    ? active.map((id, index) => makeShortcutRow(findModule(id), active, index))
    : []));
  if (focused?.endsWith("-shortcut") || focused?.startsWith("shortcut-") || document.activeElement === editShortcuts) {
    const replacement = focused && document.querySelector(`[data-control="${focused}"]`);
    (replacement || (shortcuts.hidden ? homeTab : editShortcuts)).focus();
  }
}

editShortcuts.addEventListener("click", () => {
  editingShortcuts = !editingShortcuts;
  shortcutStatus.textContent = "";
  renderShortcuts();
});

function makeSettingsButton(module) {
  const button = text("button", "", "module-settings");
  button.type = "button";
  button.dataset.control = `${module.id}-settings`;
  const label = t("Settings for {name}", module);
  button.setAttribute("aria-label", label);
  button.title = label;
  if (module.settings.dialog) button.setAttribute("aria-haspopup", "dialog");
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("width", "16");
  icon.setAttribute("height", "16");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("fill", "none");
  icon.setAttribute("stroke", "currentColor");
  icon.setAttribute("stroke-width", "1.6");
  icon.setAttribute("stroke-linejoin", "round");
  const path = document.createElementNS(icon.namespaceURI, "path");
  path.setAttribute("d", "M10 3h4l.6 2.6 1.3.7 2.5-.8 2 3.5-1.9 1.8v2.4l1.9 1.8-2 3.5-2.5-.8-1.3.7L14 21h-4l-.6-2.6-1.3-.7-2.5.8-2-3.5 1.9-1.8v-2.4L3.6 9l2-3.5 2.5.8 1.3-.7L10 3Z");
  const center = document.createElementNS(icon.namespaceURI, "circle");
  center.setAttribute("cx", "12");
  center.setAttribute("cy", "12");
  center.setAttribute("r", "3");
  icon.append(path, center);
  button.append(icon);
  button.addEventListener("click", () => openDestination(module.settings, button));
  return button;
}

function makeCard(module) {
  const enabled = enabledModules.has(module.id);
  const copy = language === "es" ? module.es : module;
  const card = document.createElement("article");
  card.className = "card";
  const heading = document.createElement("div");
  heading.className = "extension-heading";
  const toggle = document.createElement("input");
  toggle.type = "checkbox";
  toggle.setAttribute("role", "switch");
  toggle.setAttribute("aria-label", t("Enable {name}", { name: module.name }));
  toggle.className = "module-switch";
  toggle.checked = enabled;
  toggle.disabled = !settingsKnown;
  if (pending.has(module.id)) toggle.setAttribute("aria-disabled", "true");
  toggle.dataset.control = `${module.id}-toggle`;
  toggle.addEventListener("change", () => toggleModule(module, toggle));
  heading.append(makeModuleIcon(module, 32), text("h3", module.name, "extension-name"), makeSettingsButton(module), toggle);
  card.append(heading, text("p", copy.description, "description"));
  card.append(...makeVersion(module));
  if (copy.features?.length) {
    const actions = document.createElement("div");
    actions.className = "actions";
    const features = text("button", t("Features"));
    features.type = "button";
    features.dataset.control = `${module.id}-features`;
    features.setAttribute("aria-haspopup", "dialog");
    features.addEventListener("click", () => {
      featuresModule = module;
      renderFeatures();
      featuresDialog.showModal();
    });
    actions.append(features);
    card.append(actions);
  }
  return card;
}

function renderModules() {
  totalCount.textContent = String(modules.length);
  activeCount.textContent = settingsKnown ? String(enabledModules.size) : "—";
  inactiveCount.textContent = settingsKnown ? String(modules.length - enabledModules.size) : "—";
  const focused = document.activeElement?.dataset.control;
  moduleUpdates.clear();
  activeList.replaceChildren();
  inactiveList.replaceChildren();
  const sorted = [...modules].sort((a, b) => a.name.localeCompare(b.name, language));
  for (const module of sorted) {
    const card = makeCard(module);
    card.dataset.module = module.id;
    (enabledModules.has(module.id) ? activeList : inactiveList).append(card);
  }
  if (settingsKnown && !enabledModules.size) {
    activeList.append(text("p", t("No active extensions. Turn one on below to get started."), "muted"));
  }
  if (settingsKnown && enabledModules.size === modules.length) {
    inactiveList.append(text("p", t("All extensions are active."), "muted"));
  }
  if (focused) {
    document.querySelector(`[data-control="${focused}"]`)?.focus();
  }
}

function renderUpdates() {
  const hasUpdate = updateState === "done" && launcherUpdateAvailable();
  let key = updateMessages[updateState];
  if (updateState === "done") {
    if (!latest) key = "No stable all-in-one release has been published.";
    else key = hasUpdate ? "Launcher update available: {version}" : "JK Launcher is up to date.";
  }
  document.querySelector("#launcher-update").replaceChildren(
    text("p", t("Installed version: {version}", { version: installedVersion }), "description"),
    text("p", t(key, { version: latest?.version }), "card-meta"),
  );
  downloadLink.hidden = !hasUpdate;
  document.querySelector("#update-help").hidden = !hasUpdate;
  if (hasUpdate) downloadLink.href = latest.downloadUrl;
  else downloadLink.removeAttribute("href");
  for (const [module, controls] of moduleUpdates) renderModuleUpdate(module, controls);
}

async function checkUpdates(module = null) {
  if (updateState === "checking") return;
  updateRequester = module;
  checkUpdatesButton.disabled = true;
  updateState = "checking";
  renderUpdates();
  try {
    latest = await Releases.checkLatest(fetch, installedVersion, modules.map(({ id }) => id), AbortSignal.timeout(12000));
    updateState = "done";
  } catch {
    latest = null;
    updateState = "error";
  } finally {
    checkUpdatesButton.disabled = false;
    renderUpdates();
  }
}

function applyLanguage(next) {
  language = next === "es" ? "es" : "en";
  document.documentElement.lang = language;
  languageInput.value = language;
  document.querySelectorAll("[data-message]").forEach((element) => { element.textContent = t(element.dataset.message); });
  document.querySelectorAll("[data-label]").forEach((element) => { element.setAttribute("aria-label", t(element.dataset.label)); });
  notify(message);
  if (featuresModule) renderFeatures();
  renderUpdates();
}

function applyPopupLayout(value) {
  const inverted = value === true;
  invertLayoutInput.checked = inverted;
  if (inverted === invertedLayout) return;
  invertedLayout = inverted;

  const focused = document.activeElement;
  const header = document.querySelector(".header");
  const tabBar = document.querySelector(".tabs");
  const main = document.querySelector("main");
  const overview = document.querySelector("#overview-heading").parentElement;
  const shortcutHeading = document.querySelector(".shortcuts-heading");
  document.body.classList.toggle("inverted-layout", inverted);
  if (inverted) {
    main.after(tabBar, header);
    shortcuts.after(overview);
    shortcutList.after(shortcutHeading);
  } else {
    main.before(header, tabBar);
    shortcuts.before(overview);
    shortcutList.before(shortcutHeading);
  }
  if (focused && focused !== document.activeElement) focused.focus();
}

function setEnabled(id, enabled) {
  if (enabled) enabledModules.add(id);
  else enabledModules.delete(id);
}

function setShortcutHidden(id, hidden) {
  if (hidden === true) hiddenShortcuts.add(id);
  else hiddenShortcuts.delete(id);
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.language) applyLanguage(changes.language.newValue);
  if (changes.invertPopupLayout) applyPopupLayout(changes.invertPopupLayout.newValue);
  if (changes.autoUpdates) autoUpdatesInput.checked = changes.autoUpdates.newValue !== false;
  const orderChange = changes[shortcutOrderKey];
  if (orderChange) shortcutOrder = Array.isArray(orderChange.newValue) ? orderChange.newValue : [];
  let shortcutsChanged = Boolean(changes.language || orderChange);
  let modulesChanged = Boolean(changes.language || changes.autoUpdates);
  for (const { id, stateKey } of modules) {
    if (changes[stateKey]) {
      setEnabled(id, changes[stateKey].newValue === true);
      modulesChanged = true;
    }
    const visibilityChange = changes[shortcutHiddenKey(id)];
    if (visibilityChange) {
      setShortcutHidden(id, visibilityChange.newValue);
      shortcutsChanged = true;
    }
  }
  if (modulesChanged) renderModules();
  if (modulesChanged || shortcutsChanged) renderShortcuts();
});

languageInput.addEventListener("change", async () => {
  const previous = language;
  try {
    await chrome.storage.local.set({ language: languageInput.value });
  } catch {
    languageInput.value = previous;
    notify("Could not save settings. Try again.");
  }
});
invertLayoutInput.addEventListener("change", async () => {
  if (pendingLayout !== null) {
    invertLayoutInput.checked = pendingLayout;
    return;
  }
  pendingLayout = invertLayoutInput.checked;
  invertLayoutInput.setAttribute("aria-disabled", "true");
  notify();
  try {
    await chrome.storage.local.set({ invertPopupLayout: pendingLayout });
  } catch {
    invertLayoutInput.checked = invertedLayout;
    notify("Could not save settings. Try again.");
  } finally {
    pendingLayout = null;
    invertLayoutInput.removeAttribute("aria-disabled");
  }
});
autoUpdatesInput.addEventListener("change", async () => {
  try {
    await chrome.storage.local.set({ autoUpdates: autoUpdatesInput.checked });
  } catch {
    autoUpdatesInput.checked = !autoUpdatesInput.checked;
    notify("Could not save settings. Try again.");
  }
});
checkUpdatesButton.addEventListener("click", () => checkUpdates());

try {
  const preferences = await chrome.storage.local.get({
    language: "en", autoUpdates: true, invertPopupLayout: false,
    [shortcutOrderKey]: [],
    ...Object.fromEntries(modules.map(({ stateKey }) => [stateKey, false])),
    ...Object.fromEntries(modules.map(({ id }) => [shortcutHiddenKey(id), false])),
  });
  const savedOrder = preferences[shortcutOrderKey];
  shortcutOrder = Array.isArray(savedOrder) ? savedOrder : [];
  for (const { id, stateKey } of modules) {
    setEnabled(id, preferences[stateKey] === true);
    setShortcutHidden(id, preferences[shortcutHiddenKey(id)]);
  }
  settingsKnown = true;
  applyLanguage(preferences.language);
  applyPopupLayout(preferences.invertPopupLayout);
  autoUpdatesInput.checked = preferences.autoUpdates !== false;
  languageInput.disabled = false;
  invertLayoutInput.disabled = false;
  autoUpdatesInput.disabled = false;
  if (autoUpdatesInput.checked) void checkUpdates();
} catch {
  renderUpdates();
  notify("Could not load settings. Reopen the launcher.");
}
renderModules();
renderShortcuts();
