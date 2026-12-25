import { LIMIT_KEY, readLimit } from "../levels.js";

const { text } = startLanguage({
  "JK Volume Settings": "Ajustes de JK Volume",
  "Maximum volume per tab": "Volumen máximo por pestaña",
  "Lowering the limit also reduces any active volume levels above it.": "Al reducir el límite, los volúmenes activos que lo superen también se reducen.",
  "Settings saved.": "Ajustes guardados.",
  "Could not save the limit.": "No se pudo guardar el límite.",
  "Could not load settings.": "No se pudieron cargar los ajustes.",
  "Language": "Idioma",
  "Language is managed by JK Launcher.": "El idioma se configura en JK Launcher.",
  "Could not load the language setting.": "No se pudo cargar el ajuste de idioma.",
  "Could not save the language setting.": "No se pudo guardar el ajuste de idioma.",
});

const select = document.querySelector("#limit");
const status = document.querySelector("#status");
let savedLimit;

function showStatus(message, error = false) {
  text(status, message);
  status.classList.toggle("error", error);
}

select.addEventListener("change", async () => {
  const limit = Number(select.value);
  select.disabled = true;
  try {
    await chrome.storage.local.set({ [LIMIT_KEY]: limit });
    savedLimit = limit;
    showStatus("Settings saved.");
  } catch {
    select.value = String(savedLimit);
    showStatus("Could not save the limit.", true);
  } finally {
    select.disabled = false;
    if (document.activeElement === document.body) select.focus();
  }
});

try {
  savedLimit = await readLimit();
  select.value = String(savedLimit);
  select.disabled = false;
} catch {
  showStatus("Could not load settings.", true);
}
