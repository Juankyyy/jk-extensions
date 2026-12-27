import { messages } from "./messages.js";
import { createDirectProviders } from "./providers.js";

const launcherId = "djcfkocpgemefcpggkbdpdclbegblcme";
const service = "http://127.0.0.1:8787";
const origin = "http://127.0.0.1/*";
const characterLimit = 5000;
const translationDelay = 500;
const spinnerDelay = 150;
const directProviders = createDirectProviders();
const preferenceKeys = {
  google: "googleTranslationLanguages",
  deeplFree: "deeplFreeTranslationLanguages",
  deepl: "translationLanguages",
};
const providerNames = new Set(Object.keys(preferenceKeys));
const $ = (id) => document.getElementById(id);
const input = $("input");
const output = $("output");
const source = $("source");
const target = $("target");
const status = $("status");
const connectionStatus = $("connection-status");
const settingsStatus = $("settings-status");
const localStatus = $("local-status");
const accountStatus = $("account-status");
const attribution = $("google-attribution");
let language = "en";
let preferences = {};
let token = "";
let account = null;
let accountCheck;
let provider = "google";
let ready = false;
let saving = false;
let savingTranslationSettings = false;
let detected = "";
let revision = 0;
let languageRevision = 0;
let translationRequest;
let deepLRequest;
let translationTimer;
let spinnerTimer;
let queued = false;
let composing = false;
let favorites = new Set();
let savingFavorite = false;
let displayNames = new Intl.DisplayNames(language, { type: "language" });
const notices = new Map();

function t(key) {
  return messages[key]?.[Number(language === "es")] ?? messages.unavailable[Number(language === "es")];
}

function languageName(code) {
  try {
    return displayNames.of(code);
  } catch {
    return code;
  }
}

function show(element, key, detail, tone = "") {
  notices.set(element, { key, detail, tone });
  let text = key ? t(key) : "";
  if (key === "detected" && detail) text += ` ${languageName(detail)}`;
  if (key === "rateLimit" && detail) text += ` (${detail} s)`;
  if (element.textContent !== text) element.textContent = text;
  element.dataset.tone = tone;
}

function report(element, error) {
  show(element, error.message, error.retryAfter, "error");
}

function showConnection(key, detail, tone) {
  show(connectionStatus, key, detail, tone);
  $("setup-settings").hidden = provider !== "deepl" || !key || key === "checkingConnection";
}

function renderCounter(count) {
  const format = new Intl.NumberFormat(language === "es" ? "es-ES" : "en-US");
  $("character-count").textContent = t("characterCount")
    .replace("{count}", format.format(count))
    .replace("{limit}", format.format(characterLimit));
  $("character-count").dataset.tone = count > characterLimit ? "error" : "";
  show($("limit-warning"), count > characterLimit ? "tooLong" : null, null, "error");
  input.setAttribute("aria-invalid", String(count > characterLimit));
}

function canonicalCode(codes, value) {
  if (!value) return null;
  const wanted = String(value).toLowerCase();
  return codes.find((code) => code.toLowerCase() === wanted) ?? null;
}

function languageCodes(field) {
  const codes = providerLanguages()?.[field.id] ?? [];
  return [...new Set(field === source ? ["auto", ...codes] : codes)];
}

function renderLanguageLabel(field) {
  field.textContent = field.value === "auto"
    ? (detected ? t("detectedLanguage").replace("{language}", languageName(detected)) : t("auto"))
    : (field.value ? languageName(field.value) : "—");
  field.title = field.textContent;
  if (field === source) {
    const auto = $("source-list").querySelector('[data-code="auto"]');
    if (auto) auto.textContent = detected
      ? t("detectAgain").replace("{language}", languageName(detected)) : t("auto");
  }
}

function renderLanguageList(field, focusCode) {
  const picker = $(`${field.id}-picker`);
  const list = $(`${field.id}-list`);
  const query = $(`${field.id}-search`).value.trim().toLocaleLowerCase(language);
  const entries = languageCodes(field).map((code) => ({
    code,
    name: code === "auto"
      ? (detected ? t("detectAgain").replace("{language}", languageName(detected)) : t("auto"))
      : languageName(code),
  })).filter(({ code, name }) => !query || code === "auto" || name.toLocaleLowerCase(language).includes(query));
  const manual = entries.filter(({ code }) => code !== "auto")
    .sort((a, b) => a.name.localeCompare(b.name, language));
  const starred = ({ code }) => favorites.has(code.toLowerCase());
  let focusButton;

  function group(items, title) {
    if (!items.length) return;
    const section = document.createElement("div");
    section.className = "language-group";
    if (title) {
      const heading = document.createElement("h3");
      heading.textContent = t(title);
      section.append(heading);
    }
    for (const { code, name } of items) {
      const row = document.createElement("div");
      row.className = "language-row";
      const select = document.createElement("button");
      select.type = "button";
      select.className = "language-choice";
      select.dataset.code = code;
      select.textContent = name;
      select.setAttribute("aria-pressed", String(field.value === code));
      select.addEventListener("click", () => {
        picker.hidePopover();
        field.focus();
        if (code === field.value) return;
        field.value = code;
        renderLanguageLabel(field);
        void persistLanguages();
        scheduleTranslation();
      });
      row.append(select);
      if (code !== "auto") {
        const favorite = document.createElement("button");
        favorite.type = "button";
        favorite.className = "favorite";
        favorite.textContent = starred({ code }) ? "★" : "☆";
        favorite.setAttribute("aria-label", t("favoriteLanguage").replace("{language}", name));
        favorite.setAttribute("aria-pressed", String(starred({ code })));
        favorite.addEventListener("click", () => void toggleFavorite(field, code));
        row.append(favorite);
        if (code === focusCode) focusButton = favorite;
      }
      section.append(row);
    }
    list.append(section);
  }

  list.replaceChildren();
  group(entries.filter(({ code }) => code === "auto"));
  const pinned = manual.filter(starred);
  group(pinned, "favoriteLanguages");
  group(manual.filter((entry) => !starred(entry)), pinned.length ? "otherLanguages" : "allLanguages");
  if (!manual.length && query) {
    const empty = document.createElement("p");
    empty.textContent = t("noLanguages");
    list.append(empty);
  }
  focusButton?.focus();
}

async function toggleFavorite(field, code) {
  if (savingFavorite) return;
  const previous = favorites;
  const next = new Set(previous);
  const key = code.toLowerCase();
  if (!next.delete(key)) next.add(key);
  savingFavorite = true;
  favorites = next;
  renderLanguageList(field, code);
  try {
    await chrome.storage.local.set({ favoriteTranslationLanguages: [...next] });
  } catch {
    favorites = previous;
    if ($(`${field.id}-picker`).matches(":popover-open")) renderLanguageList(field, code);
    show(status, "storage", null, "error");
  } finally {
    savingFavorite = false;
  }
}

function providerLanguages() {
  if (provider === "google") return directProviders.google.languages;
  if (provider === "deeplFree") return directProviders.deeplFree.languages;
  return account?.languages;
}

function renderLanguages() {
  for (const field of [source, target]) {
    const codes = languageCodes(field);
    field.value = canonicalCode(codes, preferences[field.id])
      ?? (field === target ? reverseCode(language, codes) : "auto")
      ?? codes[0] ?? "";
    renderLanguageLabel(field);
    if ($(`${field.id}-picker`).matches(":popover-open")) renderLanguageList(field);
  }
}

async function refreshLanguage() {
  const request = ++languageRevision;
  const [local, launcher] = await Promise.all([
    chrome.storage.local.get({ language: "en" }).catch(() => null),
    chrome.runtime.sendMessage(launcherId, { type: "jk:get-language" }).catch(() => null),
  ]);
  if (request !== languageRevision) return;
  const followsLauncher = ["en", "es"].includes(launcher?.language);
  language = (followsLauncher ? launcher.language : local?.language) === "es" ? "es" : "en";
  displayNames = new Intl.DisplayNames(language, { type: "language" });
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll("[data-message]")) {
    element.textContent = t(element.dataset.message);
  }
  $("swap").title = t("swap");
  $("swap").setAttribute("aria-label", t("swap"));
  $("open-settings").title = t("settings");
  $("open-settings").setAttribute("aria-label", t("settings"));
  input.placeholder = t("inputPlaceholder");
  $("language").value = language;
  $("language").disabled = followsLauncher || !local;
  $("launcher-language").hidden = !followsLauncher;
  for (const field of [source, target]) {
    const search = $(`${field.id}-search`);
    search.placeholder = t("searchLanguages");
    search.setAttribute("aria-label", t("searchLanguages"));
  }
  $("provider-info").setAttribute("aria-label", t("providerInfo"));
  renderProvider();
  for (const [element, { key, detail, tone }] of notices) show(element, key, detail, tone);
  if (!ready) renderLanguages();
  else for (const field of [source, target]) {
    renderLanguageLabel(field);
    if ($(`${field.id}-picker`).matches(":popover-open")) renderLanguageList(field);
  }
  renderCounter([...input.value].length);
}

function updateControls() {
  const languages = providerLanguages();
  const configured = Boolean(languages?.target?.length);
  const count = [...input.value].length;
  $("translate").disabled = !canTranslate() || translationRequest?.revision === revision || queued;
  $("clear").disabled = !count;
  renderCounter(count);
  renderProvider();
  $("swap").disabled = !ready || !configured || savingTranslationSettings;
  source.disabled = target.disabled = !ready || !configured || savingTranslationSettings;
  $("copy").disabled = !output.value;
  const accountBusy = !ready || saving || Boolean(accountCheck);
  $("pair-form").querySelector("button").disabled = accountBusy;
  $("credentials").disabled = accountBusy || !account;
  $("disconnect").disabled = accountBusy || !token;
  $("remove-key").disabled = accountBusy || !account?.endpoint;
}

function renderProvider() {
  const name = t(`${provider}Provider`);
  const disclosure = { google: "googleDisclosure", deeplFree: "deeplFreeDisclosure", deepl: "disclosure" }[provider];
  $("active-provider").dataset.provider = provider;
  $("active-provider").disabled = !ready;
  $("active-provider-name").textContent = name;
  $("provider-help-title").textContent = name;
  $("provider-help-text").textContent = t(disclosure);
  $("provider-disclaimer").textContent = provider === "google" ? t("googleDisclaimer") : "";
  for (const choice of providerNames) {
    $(`choose-${choice}`).disabled = !ready || saving;
    $(`choose-${choice}`).setAttribute("aria-pressed", String(provider === choice));
  }
}

function setAccount(next) {
  account = next;
  if (next?.endpoint) $("endpoint").value = next.endpoint;
  if (provider === "deepl") {
    renderLanguages();
    const issue = next?.issue ?? (next?.endpoint ? null : next ? "missingKey" : "setup");
    showConnection(issue, next?.retryAfter, next?.issue ? "error" : "");
  }
  show(localStatus, next ? "connected" : "pairingHelp", null, next ? "success" : "");
  if (!next) show(accountStatus, "connectFirst");
  else if (next.issue) show(accountStatus, next.issue, next.retryAfter, "error");
  else if (next.endpoint) show(accountStatus, "configured", null, "success");
  else show(accountStatus, "addKey");
  updateControls();
}

async function request(path, { method = "GET", body, access = token, signal } = {}) {
  let response;
  try {
    const deadline = AbortSignal.timeout(26000);
    response = await fetch(`${service}${path}`, {
      method,
      headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
    });
  } catch (error) {
    throw new Error(error.name === "TimeoutError" ? "timeout" : "offline");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw Object.assign(new Error(result?.error ?? "unavailable"), { retryAfter: result?.retryAfter });
  }
  return result;
}

function stopSpinner() {
  clearTimeout(spinnerTimer);
  spinnerTimer = undefined;
  $("translation-spinner").hidden = true;
  output.setAttribute("aria-busy", "false");
}

function showLoading() {
  show(status, "translating");
  output.setAttribute("aria-busy", "true");
  const spinner = $("translation-spinner");
  if (spinner.hidden && spinnerTimer === undefined) {
    spinnerTimer = setTimeout(() => {
      spinnerTimer = undefined;
      spinner.hidden = false;
    }, spinnerDelay);
  }
}

function invalidate(keepLoading = false) {
  revision++;
  clearTimeout(translationTimer);
  translationTimer = undefined;
  queued = false;
  if (translationRequest !== deepLRequest) translationRequest?.controller.abort();
  translationRequest = undefined;
  output.value = "";
  attribution.hidden = true;
  detected = "";
  renderLanguageLabel(source);
  if (!keepLoading || $("translation-spinner").hidden) {
    stopSpinner();
    show(status, input.value.trim() ? "waitingForTranslation" : "waitingForText");
  }
  updateControls();
}

function canTranslate() {
  return ready && !savingTranslationSettings && !composing && Boolean(target.value && input.value.trim())
    && [...input.value].length <= characterLimit;
}

function scheduleTranslation() {
  const eligible = canTranslate();
  invalidate(eligible);
  if (eligible) translationTimer = setTimeout(() => void translate(), translationDelay);
}

async function changeSettings(action, feedback = settingsStatus, affectsTranslation = true) {
  if (saving) return;
  saving = true;
  savingTranslationSettings = affectsTranslation;
  if (affectsTranslation) invalidate();
  else updateControls();
  show(feedback, "savingSettings");
  try {
    await action();
  } catch (error) {
    report(feedback, error);
    if (affectsTranslation && $("settings").hidden) report(status, error);
  } finally {
    saving = false;
    savingTranslationSettings = false;
    updateControls();
  }
}

async function persistLanguages() {
  preferences = { source: source.value, target: target.value };
  const key = preferenceKeys[provider];
  await chrome.storage.local.set({ [key]: preferences }).catch(() => show(status, "storage"));
}

function refreshAccount() {
  if (!token) {
    setAccount(null);
    return;
  }
  if (provider === "deepl") showConnection("checkingConnection");
  if (accountCheck) return accountCheck;
  show(localStatus, "checkingConnection");
  show(accountStatus, "checkingConnection");
  accountCheck = request("/status").then(setAccount).catch((error) => {
    setAccount(null);
    report(localStatus, error);
    if (provider === "deepl") showConnection(error.message, error.retryAfter, "error");
  }).finally(() => {
    accountCheck = undefined;
    updateControls();
  });
  updateControls();
  return accountCheck;
}

function loadProvider(stored) {
  preferences = stored[preferenceKeys[provider]] ?? {};
  renderLanguages();
  show(settingsStatus);
  if (provider === "deepl") return refreshAccount();
  showConnection();
  updateControls();
  if (ready && !$("settings").hidden && token) return refreshAccount();
}

function reverseCode(code, codes, preferred) {
  if (!code || code === "auto") return null;
  const exact = canonicalCode(codes, code);
  if (exact) return exact;
  const base = String(code).toLowerCase().split("-")[0];
  const baseMatch = codes.find((candidate) => candidate.toLowerCase() === base);
  if (baseMatch) return baseMatch;
  const variants = codes.filter((candidate) => candidate.toLowerCase().startsWith(`${base}-`));
  const preferredMatch = canonicalCode(variants, preferred);
  if (preferredMatch) return preferredMatch;
  const defaultVariant = { en: "en-us", pt: "pt-br", zh: "zh-hans" }[base];
  const defaultMatch = canonicalCode(variants, defaultVariant);
  if (defaultMatch) return defaultMatch;
  return variants.length === 1 ? variants[0] : null;
}

const openSettings = $("open-settings");
const setupSettings = $("setup-settings");
let settingsTrigger = openSettings;

function showSettings(trigger) {
  closePickers();
  if (translationTimer !== undefined || translationRequest || queued) invalidate();
  settingsTrigger = trigger;
  $("translator").hidden = true;
  openSettings.hidden = true;
  $("provider-tools").hidden = true;
  $("settings").hidden = false;
  $("close-settings").focus();
  if (ready && !saving && provider !== "deepl" && token) void refreshAccount();
}

openSettings.addEventListener("click", () => showSettings(openSettings));
setupSettings.addEventListener("click", () => showSettings(setupSettings));

$("close-settings").addEventListener("click", () => {
  $("settings").hidden = true;
  $("translator").hidden = false;
  openSettings.hidden = false;
  $("provider-tools").hidden = false;
  (settingsTrigger.hidden ? openSettings : settingsTrigger).focus();
});

const pickerIds = ["source-picker", "target-picker", "provider-picker"];

function closePickers() {
  for (const id of pickerIds) $(id).hidePopover();
  closeProviderHelp();
}

for (const trigger of [source, target, $("active-provider")]) {
  const field = trigger === source || trigger === target;
  const picker = $(field ? `${trigger.id}-picker` : "provider-picker");
  picker.addEventListener("beforetoggle", (event) => {
    if (event.newState !== "open") return;
    picker.style.setProperty("--picker-top", `${trigger.getBoundingClientRect().bottom + 4}px`);
    closeProviderHelp();
    if (field) {
      $(`${trigger.id}-search`).value = "";
      renderLanguageList(trigger);
    }
  });
  if (field) $(`${trigger.id}-search`).addEventListener("input", () => renderLanguageList(trigger));
}
const providerInfo = $("provider-info");
const providerHelp = $("provider-help");
let helpPinned = false;

function showProviderHelp(replacePicker = false) {
  if (providerHelp.matches(":popover-open")) return;
  const openPicker = pickerIds.map($).find((picker) => picker.matches(":popover-open"));
  if (openPicker && !replacePicker) return;
  openPicker?.hidePopover();
  providerHelp.style.setProperty("--help-top", `${providerInfo.getBoundingClientRect().bottom}px`);
  providerHelp.showPopover();
  providerInfo.setAttribute("aria-expanded", "true");
}

function closeProviderHelp() {
  helpPinned = false;
  providerHelp.hidePopover();
  providerInfo.setAttribute("aria-expanded", "false");
}

function isProviderHelpTarget(target) {
  return target === providerInfo || providerInfo.contains(target) || providerHelp.contains(target);
}

providerInfo.addEventListener("pointerenter", (event) => {
  if (event.pointerType === "mouse") showProviderHelp();
});
providerInfo.addEventListener("focus", () => {
  if (providerInfo.matches(":focus-visible")) showProviderHelp(true);
});
providerInfo.addEventListener("click", () => {
  if (helpPinned) {
    closeProviderHelp();
    return;
  }
  showProviderHelp(true);
  helpPinned = providerHelp.matches(":popover-open");
});
for (const element of [providerInfo, providerHelp]) {
  element.addEventListener("pointerleave", (event) => {
    if (helpPinned || isProviderHelpTarget(event.relatedTarget)) return;
    if (providerInfo.matches(":focus-visible") || providerHelp.matches(":focus-within")) return;
    closeProviderHelp();
  });
  element.addEventListener("focusout", (event) => {
    if (isProviderHelpTarget(event.relatedTarget)) return;
    if (providerInfo.matches(":hover") || providerHelp.matches(":hover")) return;
    closeProviderHelp();
  });
}
document.addEventListener("pointerdown", (event) => {
  if (!isProviderHelpTarget(event.target)) closeProviderHelp();
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !providerHelp.matches(":popover-open")) return;
  if (providerHelp.contains(event.target)) providerInfo.focus();
  closeProviderHelp();
});

input.addEventListener("compositionstart", () => {
  composing = true;
  invalidate();
});
input.addEventListener("compositionend", () => {
  composing = false;
  scheduleTranslation();
});
input.addEventListener("input", scheduleTranslation);

$("clear").addEventListener("click", () => {
  input.value = "";
  invalidate();
  input.focus();
});

$("swap").addEventListener("click", () => {
  const languages = providerLanguages();
  if (!languages) {
    show(status, "swapUnavailable");
    return;
  }
  const previousSource = source.value === "auto" ? detected : source.value;
  const nextSource = reverseCode(target.value, languages.source);
  const nextTarget = reverseCode(previousSource, languages.target, preferences.target);
  if (!nextSource || !nextTarget) {
    show(status, "swapUnavailable");
    return;
  }
  source.value = nextSource;
  target.value = nextTarget;
  if (output.value) input.value = output.value;
  void persistLanguages();
  renderLanguageLabel(target);
  scheduleTranslation();
});

$("copy").addEventListener("click", async () => {
  const current = revision;
  try {
    await navigator.clipboard.writeText(output.value);
    if (current === revision) show(status, "copied", null, "success");
  } catch {
    if (current === revision) show(status, "copyFailed", null, "error");
  }
});

async function translate() {
  clearTimeout(translationTimer);
  translationTimer = undefined;
  if (!canTranslate() || translationRequest?.revision === revision) return;
  showLoading();
  if (provider === "deepl" && deepLRequest) {
    queued = true;
    updateControls();
    return;
  }
  queued = false;
  const text = input.value;
  const pair = { source: source.value, target: target.value };
  const activeProvider = provider;
  const active = { revision, controller: new AbortController() };
  translationRequest = active;
  if (activeProvider === "deepl") deepLRequest = active;
  updateControls();
  try {
    const result = activeProvider === "deepl"
      ? await request("/translate", {
        method: "POST",
        body: { text, ...pair },
        signal: active.controller.signal,
      })
      : await directProviders[activeProvider].translate({
        text,
        ...pair,
        signal: active.controller.signal,
      });
    if (active.revision !== revision) return;
    output.value = result.text;
    if (activeProvider === "google" && result.text) attribution.hidden = false;
    detected = pair.source === "auto" ? result.detected ?? "" : "";
    renderLanguageLabel(source);
    if (!result.text) show(status, "emptyResult");
    else show(status, detected ? "detected" : "resultReady", detected, "success");
  } catch (error) {
    if (active.revision === revision) report(status, error);
  } finally {
    if (deepLRequest === active) deepLRequest = undefined;
    if (translationRequest === active) {
      translationRequest = undefined;
      stopSpinner();
      updateControls();
    }
    if (queued) void translate();
  }
}

$("translate").addEventListener("click", () => {
  if ($("translate").disabled) return;
  invalidate(true);
  return translate();
});

$("pair-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!ready || saving || accountCheck) return;
  const candidate = $("token").value.trim() || token;
  if (!/^[a-f0-9]{64}$/.test(candidate)) {
    show(localStatus, "invalidToken", null, "error");
    return;
  }
  void changeSettings(async () => {
    if (!await chrome.permissions.request({ origins: [origin] })) throw new Error("denied");
    const next = await request("/status", { access: candidate });
    await chrome.storage.local.set({ serviceToken: candidate }).catch(() => { throw new Error("storage"); });
    token = candidate;
    $("token").value = "";
    setAccount(next);
  }, localStatus, provider === "deepl");
});

$("disconnect").addEventListener("click", () => void changeSettings(async () => {
  await chrome.storage.local.remove("serviceToken").catch(() => { throw new Error("storage"); });
  token = "";
  setAccount(null);
  await chrome.permissions.remove({ origins: [origin] }).catch(() => { throw new Error("denied"); });
}, localStatus, provider === "deepl"));

$("key-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!ready || saving || accountCheck || !account) return;
  void changeSettings(async () => {
    const body = { endpoint: $("endpoint").value, key: $("key").value.trim() };
    setAccount(await request("/key", { method: "PUT", body }));
    $("key").value = "";
  }, accountStatus, provider === "deepl");
});

$("remove-key").addEventListener("click", () => void changeSettings(async () => {
  setAccount(await request("/key", { method: "DELETE" }));
  $("key").value = "";
}, accountStatus, provider === "deepl"));

function storedSettings() {
  return chrome.storage.local.get({
    serviceToken: "",
    translationLanguages: {},
    googleTranslationLanguages: {},
    deeplFreeTranslationLanguages: {},
    favoriteTranslationLanguages: [],
    translationProvider: "",
  }).catch(() => { throw new Error("storage"); });
}

function chooseProvider(next) {
  if (!providerNames.has(next) || next === provider || saving) return;
  void changeSettings(async () => {
    const stored = await storedSettings();
    await chrome.storage.local.set({ translationProvider: next }).catch(() => { throw new Error("storage"); });
    provider = next;
    await loadProvider(stored);
  });
}

for (const choice of providerNames) {
  $(`choose-${choice}`).addEventListener("click", () => {
    $("provider-picker").hidePopover();
    $("active-provider").focus();
    chooseProvider(choice);
  });
}

$("language").addEventListener("change", async () => {
  try {
    await chrome.storage.local.set({ language: $("language").value });
    await refreshLanguage();
  } catch {
    show(settingsStatus, "storage", null, "error");
  }
});
chrome.runtime.onMessageExternal.addListener((message, sender, respond) => {
  if (sender.id !== launcherId || message?.type !== "jk:language-changed") return;
  void refreshLanguage();
  respond({ ok: true });
});
window.addEventListener("focus", refreshLanguage);

show(status, "waitingForText");
setAccount(null);
await refreshLanguage();
try {
  const stored = await storedSettings();
  if (Array.isArray(stored.favoriteTranslationLanguages)) {
    favorites = new Set(stored.favoriteTranslationLanguages.filter((code) => typeof code === "string").map((code) => code.toLowerCase()));
  }
  provider = providerNames.has(stored.translationProvider) ? stored.translationProvider : "google";
  preferences = stored[preferenceKeys[provider]] ?? {};
  token = stored.serviceToken;
  renderLanguages();
  updateControls();
  await loadProvider(stored);
} catch (error) {
  renderLanguages();
  showConnection(error.message, error.retryAfter, "error");
  report(settingsStatus, error);
} finally {
  ready = true;
  updateControls();
  if (!$("settings").hidden && provider !== "deepl" && token) void refreshAccount();
}
