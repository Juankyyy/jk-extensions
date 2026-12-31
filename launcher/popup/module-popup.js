import { navigatePopup } from "./popup-motion.js";

export async function mountModulePopup(id, brand, { settingsOnly = false } = {}) {
  const stateKey = `jkModule:${id}`;
  const fromHome = location.hash === "#home";
  const launcherPage = chrome.runtime.getURL(fromHome ? "popup/popup.html" : "popup/popup.html#extensions");
  const back = document.createElement("a");
  back.href = launcherPage;
  back.className = "launcher-back";
  back.addEventListener("click", (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.defaultPrevented) return;
    event.preventDefault();
    void navigatePopup(back.href, "back");
  });
  const arrow = document.createElement("span");
  arrow.className = "launcher-back-arrow";
  arrow.setAttribute("aria-hidden", "true");
  const svgNamespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(svgNamespace, "svg");
  icon.setAttribute("width", "15");
  icon.setAttribute("height", "15");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("fill", "none");
  icon.setAttribute("stroke", "currentColor");
  icon.setAttribute("stroke-width", "1.8");
  icon.setAttribute("stroke-linecap", "round");
  icon.setAttribute("stroke-linejoin", "round");
  const path = document.createElementNS(svgNamespace, "path");
  path.setAttribute("d", "M19 12H5m6-6-6 6 6 6");
  icon.append(path);
  arrow.append(icon);
  const tooltip = document.createElement("span");
  tooltip.className = "launcher-back-tooltip";
  tooltip.setAttribute("aria-hidden", "true");
  back.append(arrow, tooltip);

  function translate(language) {
    const label = fromHome
      ? (language === "es" ? "Volver a Inicio" : "Back to Home")
      : (language === "es" ? "Volver a Extensiones" : "Back to Extensions");
    back.setAttribute("aria-label", label);
    tooltip.textContent = label;
  }

  let disabled = false;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.language) translate(changes.language.newValue);
    if (!settingsOnly && changes[stateKey]?.newValue === false) {
      disabled = true;
      location.replace(launcherPage);
    }
  });
  const settings = await chrome.storage.local.get({ [stateKey]: false, language: "en" }).catch(() => null);
  if (disabled || (!settingsOnly && !settings?.[stateKey])) {
    location.replace(launcherPage);
    return false;
  }

  translate(settings?.language);
  const logo = brand.querySelector("img");
  logo.replaceWith(back);
  back.prepend(logo);
  return true;
}
