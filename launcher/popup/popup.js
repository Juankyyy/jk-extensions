"use strict";

const catalogElement = document.querySelector("#catalog");
const managementElement = document.querySelector("#management");
const managementDescription = document.querySelector("#management-description");
const managementButton = document.querySelector("#management-button");
const message = document.querySelector("#message");
const retryButton = document.querySelector("#retry");

let entries = [];
let hasManagement = false;
let installed = new Map();

function notify(text = "") {
  message.textContent = text;
}

function validateCatalog(data) {
  if (!Array.isArray(data)) throw new Error("El catálogo debe ser una lista.");
  const ids = new Set();
  return data.map((entry) => {
    if (!entry || typeof entry.name !== "string" || !entry.name.trim() ||
        typeof entry.description !== "string" || !entry.description.trim() ||
        typeof entry.id !== "string" || !/^[a-p]{32}$/.test(entry.id) ||
        typeof entry.downloadUrl !== "string") {
      throw new Error("El catálogo contiene una entrada inválida.");
    }
    const url = new URL(entry.downloadUrl);
    if (url.protocol !== "https:" || url.hostname !== "github.com" ||
        url.username || url.password || ids.has(entry.id)) {
      throw new Error("El catálogo contiene un enlace o identificador inválido.");
    }
    ids.add(entry.id);
    return entry;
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

function makeDownload(entry) {
  const link = document.createElement("a");
  link.className = "button primary";
  link.textContent = "Descargar ZIP";
  link.href = entry.downloadUrl;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

async function refreshInstalled() {
  hasManagement = await chrome.permissions.contains({ permissions: ["management"] });
  installed = new Map();
  if (hasManagement) {
    const extensions = await chrome.management.getAll();
    installed = new Map(extensions.map((extension) => [extension.id, extension]));
  }
}

async function setEnabled(entry, enabled, actions) {
  const controls = actions.querySelectorAll("button, a");
  controls.forEach((control) => {
    if (control.tagName === "BUTTON") control.disabled = true;
    else control.hidden = true;
  });
  notify();
  try {
    await chrome.management.setEnabled(entry.id, enabled);
    await refreshInstalled();
    render();
  } catch (error) {
    try {
      await refreshInstalled();
      render();
    } catch {
      installed = new Map();
      hasManagement = false;
      render();
    }
    notify("No se pudo cambiar el estado. Comprueba la confirmación o las restricciones de Chrome y vuelve a intentarlo.");
  }
  const card = Array.from(catalogElement.children).find((item) => item.dataset.id === entry.id);
  if (card) card.focus();
}

async function openSettings(info) {
  notify();
  try {
    await chrome.tabs.create({ url: info.optionsUrl });
  } catch {
    notify("No se pudieron abrir los ajustes. Abre chrome://extensions y selecciona los detalles de la extensión.");
  }
}

function render() {
  catalogElement.replaceChildren();
  managementElement.hidden = entries.length === 0;
  if (entries.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    const title = document.createElement("h2");
    title.textContent = "Aún no hay extensiones disponibles";
    const description = document.createElement("p");
    description.className = "muted";
    description.textContent = "Las extensiones del proyecto aparecerán aquí cuando estén disponibles.";
    empty.append(title, description);
    catalogElement.append(empty);
    return;
  }

  managementDescription.textContent = hasManagement
    ? "La gestión está habilitada. Puedes retirar el permiso cuando quieras."
    : "Permite consultar y cambiar el estado de las extensiones instaladas. Chrome solicitará el permiso de gestión.";
  managementButton.textContent = hasManagement ? "Quitar permiso de gestión" : "Gestionar extensiones";

  for (const entry of entries) {
    const info = hasManagement ? installed.get(entry.id) : undefined;
    const card = document.createElement("article");
    card.className = "card";
    card.dataset.id = entry.id;
    card.tabIndex = -1;
    const header = document.createElement("div");
    header.className = "card-header";
    const name = document.createElement("h2");
    name.textContent = entry.name;
    const status = document.createElement("span");
    status.className = "status";
    status.textContent = !hasManagement ? "Sin comprobar" : !info ? "No instalada" : info.enabled ? "Activa" : "Desactivada";
    if (info && info.enabled) status.classList.add("active");
    header.append(name, status);
    const description = document.createElement("p");
    description.className = "description muted";
    description.textContent = entry.description;
    const actions = document.createElement("div");
    actions.className = "actions";
    if (!hasManagement || !info) {
      actions.append(makeDownload(entry));
    } else if (info.enabled) {
      if (info.optionsUrl) actions.append(makeButton("Ajustes", () => openSettings(info), true));
      if (info.mayDisable) actions.append(makeButton("Desactivar", () => setEnabled(entry, false, actions)));
    } else if (info.mayEnable !== false) {
      actions.append(makeButton("Activar", () => setEnabled(entry, true, actions), true));
    }
    card.append(header, description, actions);
    catalogElement.append(card);
  }
}

managementButton.addEventListener("click", async () => {
  managementButton.disabled = true;
  notify();
  try {
    if (hasManagement) {
      const removed = await chrome.permissions.remove({ permissions: ["management"] });
      if (!removed) notify("No se pudo retirar el permiso de gestión.");
    } else {
      const granted = await chrome.permissions.request({ permissions: ["management"] });
      if (!granted) notify("No se concedió el permiso. Puedes seguir consultando el catálogo.");
    }
    await refreshInstalled();
    render();
  } catch {
    hasManagement = false;
    installed = new Map();
    render();
    notify("No se pudo consultar o cambiar el permiso de gestión. Vuelve a intentarlo.");
  } finally {
    managementButton.disabled = false;
  }
});

async function load() {
  retryButton.hidden = true;
  notify();
  try {
    const response = await fetch(chrome.runtime.getURL("catalog.json"));
    if (!response.ok) throw new Error("No se pudo cargar el catálogo.");
    entries = validateCatalog(await response.json());
  } catch {
    entries = [];
    catalogElement.replaceChildren();
    managementElement.hidden = true;
    retryButton.hidden = false;
    notify("No se pudo cargar el catálogo. Vuelve a intentarlo.");
    return;
  }
  if (entries.length) {
    try {
      await refreshInstalled();
    } catch {
      hasManagement = false;
      installed = new Map();
      notify("No se pudo consultar el estado de las extensiones. Puedes seguir usando el catálogo.");
    }
  }
  render();
}

retryButton.addEventListener("click", load);
load();
