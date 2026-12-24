import { DEFAULT_LIMIT, NORMAL_LEVEL } from "../levels.js";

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

function showStatus(message, error = false) {
  status.textContent = message;
  status.classList.toggle("error", error);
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
    showStatus("No se pudo abrir la pestaña.", true);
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
  name.textContent = tab.title || "Pestaña sin título";
  name.title = name.textContent;
  label.className = "tab-level";
  label.textContent = current
    ? `Actual · ${percent(level)}`
    : percent(sessions.get(tab.id) ?? NORMAL_LEVEL);
  if (current) {
    content.classList.add("current");
  } else {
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
    empty.textContent = "No hay pestañas con audio ni ajustes activos.";
    empty.hidden = tabs.size > 0;
  } catch {
    if (version !== listRequest) return;
    list.replaceChildren();
    empty.textContent = "No se pudo consultar la lista de pestañas.";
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
    if (version === stateRequest) showStatus("No se pudo consultar el volumen actual.", true);
  }
}

async function applyLevel(next, control) {
  if (next === level || saving) return;
  saving = true;
  ++stateRequest;
  renderControls();
  showLevel(next);
  slider.value = String(next);
  showStatus("Aplicando…");
  try {
    readState(await request("set", { tabId, level: next }));
    showStatus(level === NORMAL_LEVEL ? "Volumen original restaurado." : `Volumen ajustado al ${percent(level)}.`);
  } catch {
    showStatus("No se pudo ajustar el audio. Vuelve a abrir el popup en esa pestaña e inténtalo de nuevo.", true);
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
    await chrome.runtime.openOptionsPage();
    window.close();
  } catch {
    showStatus("No se pudieron abrir los ajustes.", true);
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
    title.textContent = tab?.title || (loaded ? "Pestaña sin título" : "No hay una pestaña disponible.");
    title.title = title.textContent;
    readState(state);
    renderControls();
  } catch {
    title.textContent = "No se pudo consultar la pestaña actual.";
    showStatus("Vuelve a abrir el popup para intentarlo de nuevo.", true);
  }
  refreshList();
}

chrome.tabs.onUpdated.addListener((id, change) => {
  if (id === tabId && "title" in change) {
    title.textContent = change.title || "Pestaña sin título";
    title.title = title.textContent;
  }
  if ("audible" in change || "title" in change) refreshList();
});
chrome.tabs.onRemoved.addListener(refreshList);
chrome.runtime.onMessage.addListener((message) => {
  if (message?.target === "volume-popup" && message.type === "refresh") refreshState();
});

initialize();
