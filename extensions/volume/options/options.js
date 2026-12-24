import { LIMIT_KEY, readLimit } from "../levels.js";

const select = document.querySelector("#limit");
const status = document.querySelector("#status");
let savedLimit;

function showStatus(message, error = false) {
  status.textContent = message;
  status.classList.toggle("error", error);
}

select.addEventListener("change", async () => {
  const limit = Number(select.value);
  select.disabled = true;
  try {
    await chrome.storage.local.set({ [LIMIT_KEY]: limit });
    savedLimit = limit;
    showStatus("Ajustes guardados.");
  } catch {
    select.value = String(savedLimit);
    showStatus("No se pudo guardar el límite.", true);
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
  showStatus("No se pudieron cargar los ajustes.", true);
}
