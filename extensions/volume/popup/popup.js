import { DEFAULT_LIMIT, NORMAL_LEVEL } from "../levels.js";

const { t, text } = startLanguage({
  "Settings": "Ajustes",
  "Current tab": "Pestaña actual",
  "Loading…": "Cargando…",
  "Volume": "Volumen",
  "Reset to 100%": "Restablecer al 100 %",
  "Tabs playing audio or adjusted": "Pestañas con audio o ajustadas",
  "Looking for tabs…": "Buscando pestañas…",
  "Could not open the tab.": "No se pudo abrir la pestaña.",
  "Untitled tab": "Pestaña sin título",
  "Current · {level}": "Actual · {level}",
  "No tabs are playing audio or have active adjustments.": "No hay pestañas con audio ni ajustes activos.",
  "Could not load the list of tabs.": "No se pudo consultar la lista de pestañas.",
  "Could not load the current volume.": "No se pudo consultar el volumen actual.",
  "Applying…": "Aplicando…",
  "Original volume restored.": "Volumen original restaurado.",
  "Volume set to {level}.": "Volumen ajustado al {level}.",
  "Could not adjust the audio. Reopen the popup on that tab and try again.": "No se pudo ajustar el audio. Vuelve a abrir el popup en esa pestaña e inténtalo de nuevo.",
  "Could not open settings.": "No se pudieron abrir los ajustes.",
  "No tab is available.": "No hay una pestaña disponible.",
  "Could not load the current tab.": "No se pudo consultar la pestaña actual.",
  "Reopen the popup to try again.": "Vuelve a abrir el popup para intentarlo de nuevo.",
});

const settings = document.querySelector("#settings");
const title = document.querySelector("#tab-title");
const controlPanel = document.querySelector(".control");
const slider = document.querySelector("#slider");
const sliderControl = document.querySelector(".slider-control");
const normalMark = document.querySelector("#normal-mark");
const value = document.querySelector("#value");
const limitLabel = document.querySelector("#limit");
const reset = document.querySelector("#reset");
const status = document.querySelector("#status");
const list = document.querySelector("#tabs");
const empty = document.querySelector("#empty");

let tabId;
let level = NORMAL_LEVEL;
let limit = DEFAULT_LIMIT;
let sessions = new Map();
let saving = false;
let loaded = false;
let refreshPending = false;
let stateRequest = 0;
let listRequest = 0;

const percent = (number) => `${number} %`;
const colorStops = [
  [200, "--accent"],
  [300, "--volume-amber"],
  [450, "--volume-orange"],
  [DEFAULT_LIMIT, "--volume-red"],
];

function showStatus(message, error = false, values) {
  text(status, message, values);
  status.classList.toggle("error", error);
}

function showTabTitle(element, tabTitle, fallback = "Untitled tab") {
  if (tabTitle) {
    delete element.dataset.message;
    delete element.dataset.tooltip;
    element.textContent = tabTitle;
  } else {
    text(element, fallback);
    element.dataset.tooltip = fallback;
  }
  element.title = tabTitle || t(fallback);
}

function volumeColor(level) {
  if (level <= colorStops[0][0]) return "var(--accent)";

  for (let index = 1; index < colorStops.length; index++) {
    const [end, endColor] = colorStops[index];
    if (level > end) continue;

    const [start, startColor] = colorStops[index - 1];
    const blend = (level - start) / (end - start) * 100;
    return `color-mix(in srgb, var(${startColor}), var(${endColor}) ${blend}%)`;
  }
  return "var(--volume-red)";
}

function showLevel(number) {
  sliderControl.style.setProperty("--progress", `${number / limit * 100}%`);
  controlPanel.style.setProperty("--volume-color", volumeColor(number));
  value.textContent = percent(number);
  slider.setAttribute("aria-valuetext", percent(number));
}

function renderControls() {
  slider.max = String(limit);
  slider.value = String(level);
  limitLabel.textContent = percent(limit);
  sliderControl.style.setProperty("--normal-stop", `${NORMAL_LEVEL / limit * 100}%`);
  normalMark.hidden = limit === NORMAL_LEVEL;
  showLevel(level);
  slider.disabled = !loaded || saving;
  reset.disabled = !loaded || saving || level === NORMAL_LEVEL;
}

async function request(type, data = {}) {
  const response = await chrome.runtime.sendMessage({ target: "volume-worker", type, ...data });
  if (!response?.ok) throw new Error("Volume request did not succeed");
  return response;
}

function readState(state) {
  limit = state.limit;
  sessions = new Map(state.sessions.map(({ tabId, level }) => [tabId, level]));
  level = sessions.get(tabId) ?? NORMAL_LEVEL;
}

async function focusTab(tab) {
  try {
    await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true });
    window.close();
  } catch {
    showStatus("Could not open the tab.", true);
    refreshList();
  }
}

function tabRow(tab) {
  const current = tab.id === tabId;
  const row = document.createElement("li");
  const content = document.createElement(current ? "div" : "button");
  const name = document.createElement("span");
  const label = document.createElement("span");

  content.className = "tab-row";
  name.className = "tab-name";
  showTabTitle(name, tab.title);
  label.className = "tab-level";
  if (current) {
    text(label, "Current · {level}", { level: percent(level) });
    content.classList.add("current");
  } else {
    label.textContent = percent(sessions.get(tab.id) ?? NORMAL_LEVEL);
    content.type = "button";
    content.addEventListener("click", () => focusTab(tab));
  }
  content.append(name, label);
  row.append(content);
  return row;
}

async function refreshList() {
  const version = ++listRequest;
  try {
    const [audible, adjusted] = await Promise.all([
      chrome.tabs.query({ audible: true }),
      Promise.all([...sessions.keys()].map((id) => chrome.tabs.get(id).catch(() => null))),
    ]);
    if (version !== listRequest) return;
    const tabs = new Map();
    for (const tab of [...audible, ...adjusted]) {
      if (tab) tabs.set(tab.id, tab);
    }
    list.replaceChildren(...Array.from(tabs.values(), tabRow));
    text(empty, "No tabs are playing audio or have active adjustments.");
    empty.hidden = tabs.size > 0;
  } catch {
    if (version !== listRequest) return;
    list.replaceChildren();
    text(empty, "Could not load the list of tabs.");
    empty.hidden = false;
  }
}

async function refreshState() {
  if (saving) {
    refreshPending = true;
    return;
  }
  const version = ++stateRequest;
  try {
    const state = await request("state");
    if (version !== stateRequest) return;
    readState(state);
    renderControls();
    refreshList();
  } catch {
    if (version === stateRequest) showStatus("Could not load the current volume.", true);
  }
}

async function applyLevel(next, control) {
  if (next === level || saving) return;
  saving = true;
  ++stateRequest;
  renderControls();
  showLevel(next);
  slider.value = String(next);
  showStatus("Applying…");
  try {
    readState(await request("set", { tabId, level: next }));
    if (level === NORMAL_LEVEL) showStatus("Original volume restored.");
    else showStatus("Volume set to {level}.", false, { level: percent(level) });
  } catch {
    showStatus("Could not adjust the audio. Reopen the popup on that tab and try again.", true);
    refreshPending = true;
  } finally {
    saving = false;
    renderControls();
    refreshList();
    if (document.activeElement === document.body) {
      (control.disabled ? slider : control).focus();
    }
    if (refreshPending) {
      refreshPending = false;
      refreshState();
    }
  }
}

slider.addEventListener("input", () => showLevel(slider.valueAsNumber));
slider.addEventListener("change", () => applyLevel(slider.valueAsNumber, slider));
reset.addEventListener("click", () => applyLevel(NORMAL_LEVEL, reset));
settings.addEventListener("click", async () => {
  try {
    if (bundled) {
      await chrome.tabs.create({ url: chrome.runtime.getURL("modules/volume/options/options.html") });
    } else {
      await chrome.runtime.openOptionsPage();
    }
    window.close();
  } catch {
    showStatus("Could not open settings.", true);
  }
});

async function initialize() {
  try {
    const [[tab], state] = await Promise.all([
      chrome.tabs.query({ active: true, currentWindow: true }),
      request("state"),
    ]);
    tabId = tab?.id;
    loaded = Number.isInteger(tabId) && tabId >= 0;
    showTabTitle(title, tab?.title, loaded ? "Untitled tab" : "No tab is available.");
    readState(state);
    renderControls();
  } catch {
    showTabTitle(title, null, "Could not load the current tab.");
    showStatus("Reopen the popup to try again.", true);
  }
  refreshList();
}

chrome.tabs.onUpdated.addListener((id, change) => {
  if (id === tabId && "title" in change) {
    showTabTitle(title, change.title);
  }
  if ("audible" in change || "title" in change) refreshList();
});
chrome.tabs.onRemoved.addListener(refreshList);
chrome.runtime.onMessage.addListener((message) => {
  if (message?.target === "volume-popup" && message.type === "refresh") refreshState();
});

const bundled = chrome.runtime.id === "djcfkocpgemefcpggkbdpdclbegblcme";
if (bundled) {
  const { mountModulePopup } = await import(chrome.runtime.getURL("popup/module-popup.js"));
  if (await mountModulePopup("volume", document.querySelector(".toolbar .brand"))) initialize();
} else {
  initialize();
}
