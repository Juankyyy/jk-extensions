import { messages } from "./messages.js";
import { createDirectProviders, deeplApiEndpoints, deeplApiKeyPattern } from "./providers.js";

const launcherId = "djcfkocpgemefcpggkbdpdclbegblcme";
const settingsOnly = chrome.runtime.id === launcherId && location.hash === "#settings";
const characterLimit = 5000;
const translationDelay = 500;
const spinnerDelay = 150;
const usageFreshTime = 60_000;
const deeplUnlimited = 1_000_000_000_000;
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
const accountStatus = $("account-status");
const attribution = $("google-attribution");
let language = "en";
let preferences = {};
let deeplSettings;
let pendingAccountWrite;
let account = null;
let accountCheck;
let usageReading;
let usageRequest;
let usageFailed = false;
let provider = "google";
let ready = false;
let saving = false;
let savingTranslationSettings = false;
let detected = "";
let revision = 0;
let draftId;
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
    chrome.runtime.id === launcherId ? null : chrome.runtime.sendMessage(launcherId, { type: "jk:get-language" }).catch(() => null),
  ]);
  if (request !== languageRevision) return;
  const followsLauncher = chrome.runtime.id === launcherId || ["en", "es"].includes(launcher?.language);
  language = (launcher?.language ?? local?.language) === "es" ? "es" : "en";
  displayNames = new Intl.DisplayNames(language, { type: "language" });
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll("[data-message]")) {
    element.textContent = t(element.dataset.message);
  }
  $("swap").title = t("swap");
  $("swap").setAttribute("aria-label", t("swap"));
  $("open-settings").title = t("settings");
  $("open-settings").setAttribute("aria-label", t("settings"));
  $("close-settings").title = t("backToTranslation");
  $("close-settings").setAttribute("aria-label", t("backToTranslation"));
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
  renderUsage();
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
  $("credentials").disabled = accountBusy;
  $("remove-key").disabled = accountBusy || !deeplSettings;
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
  if (provider === "deepl") {
    renderLanguages();
    const issue = next?.issue ?? (next?.languages ? null : "missingKey");
    showConnection(issue, next?.retryAfter, next?.issue ? "error" : "");
  }
  if (next?.issue) show(accountStatus, next.issue, next.retryAfter, "error");
  else if (next?.languages) show(accountStatus, "configured", null, "success");
  else show(accountStatus, "addKey");
  updateControls();
}

function deeplAccess(settings) {
  return { origins: [`${deeplApiEndpoints.get(settings.endpoint)}/*`] };
}

function readDeepLSettings(saved) {
  if (!deeplApiEndpoints.has(saved?.endpoint) || typeof saved.key !== "string" || !deeplApiKeyPattern.test(saved.key)) {
    return null;
  }
  return saved;
}

function sameDeepLSettings(first, second) {
  return first?.endpoint === second?.endpoint && first?.key === second?.key;
}

function setUsageReading(reading) {
  if (!Number.isSafeInteger(reading?.used) || reading.used < 0
      || !Number.isSafeInteger(reading.limit) || reading.limit < 0
      || !Number.isSafeInteger(reading.checkedAt) || reading.checkedAt <= 0
      || !Number.isFinite(new Date(reading.checkedAt).getTime())) return;
  if (usageReading && usageReading.checkedAt > reading.checkedAt) return;
  usageReading = reading;
  usageFailed = false;
}

function renderUsage() {
  const visible = ready && provider === "deepl" && Boolean(deeplSettings);
  const settingsOpen = !$("settings").hidden;
  const meter = $("usage-meter");
  meter.hidden = !visible || settingsOpen;
  $("usage-settings").hidden = !visible;
  if (meter.hidden) {
    $("usage-details").hidePopover();
    if (!visible) return;
  }

  const reading = usageReading;
  // DeepL uses this sentinel for Pro accounts without a configured cost limit.
  const hasLimit = Boolean(reading) && !(deeplSettings.endpoint === "pro" && reading.limit === deeplUnlimited);
  const fraction = hasLimit ? (reading.limit ? Math.min(reading.used / reading.limit, 1) : 1) : 0;
  const level = fraction >= 1 ? "full" : fraction >= 0.8 ? "warning" : reading && hasLimit ? "normal" : "unknown";
  const locale = language === "es" ? "es-ES" : "en-US";
  const numbers = new Intl.NumberFormat(locale, { useGrouping: "always" });
  const percent = new Intl.NumberFormat(locale, { style: "percent" });
  const meterLabel = hasLimit ? t("usagePercent").replace("{percent}", percent.format(fraction)) : t("deeplUsage");
  meter.setAttribute("aria-label", meterLabel);
  meter.title = meterLabel;
  meter.dataset.level = level;
  $("usage-arc").setAttribute("stroke-dasharray", `${fraction * 100} 100`);
  $("usage-details-plan").textContent = deeplSettings.endpoint === "free" ? "Free" : "Pro";

  const count = reading
    ? t(hasLimit ? "usageCount" : "usageCountWithoutLimit")
      .replace("{used}", numbers.format(reading.used)).replace("{limit}", numbers.format(reading.limit))
    : t("usageUnknown");
  const updated = reading ? t("usageUpdated").replace("{date}", new Intl.DateTimeFormat(locale, {
    dateStyle: "short", timeStyle: "short",
  }).format(reading.checkedAt)) : "";
  const status = usageRequest ? t("usageLoading") : usageFailed ? t(reading ? "usageStale" : "usageFailed") : "";

  for (const panel of ["usage-details", "usage-settings"]) {
    $(panel).dataset.level = level;
    $(`${panel}-count`).textContent = count;
    const progress = $(`${panel}-progress`);
    progress.hidden = !hasLimit;
    progress.max = 1;
    progress.value = fraction;
    const remaining = $(`${panel}-remaining`);
    remaining.hidden = !hasLimit;
    remaining.textContent = hasLimit ? t("usageRemaining").replace("{remaining}", numbers.format(Math.max(0, reading.limit - reading.used))) : "";
    $(`${panel}-updated`).hidden = !updated;
    $(`${panel}-updated`).textContent = updated;
    $(`${panel}-status`).textContent = status;
    $(`${panel}-refresh`).disabled = Boolean(usageRequest);
  }
}

async function refreshUsage(force = false) {
  if (!ready || provider !== "deepl" || !deeplSettings || usageRequest) return;
  if (!force && usageReading && Date.now() - usageReading.checkedAt < usageFreshTime) return;
  const settings = deeplSettings;
  const request = new AbortController();
  usageRequest = request;
  usageFailed = false;
  renderUsage();
  try {
    if (!await chrome.permissions.contains(deeplAccess(settings)) || request.signal.aborted) throw new Error("denied");
    const reading = await directProviders.deepl.usage(settings, request.signal);
    if (usageRequest !== request) return;
    setUsageReading(reading);
    renderUsage();
    await navigator.locks.request("jk-translate-deepl-settings", async () => {
      if (usageRequest !== request) return;
      const { deeplApiSettings: saved } = await chrome.storage.local.get({ deeplApiSettings: null });
      if (usageRequest !== request || !sameDeepLSettings(settings, saved) || saved.usage?.checkedAt > reading.checkedAt) return;
      await chrome.storage.local.set({ deeplApiSettings: { ...saved, usage: reading } });
    }).catch(() => {}); // The current reading remains available if caching fails.
  } catch {
    if (usageRequest === request) usageFailed = true;
  } finally {
    if (usageRequest === request) {
      usageRequest = undefined;
      renderUsage();
    }
  }
}

function applyDeepLSettings(next, languages) {
  deeplSettings = next;
  usageRequest?.abort();
  usageRequest = undefined;
  usageReading = undefined;
  usageFailed = false;
  setUsageReading(next?.usage);
  renderUsage();
  accountCheck = undefined;
  if (next) $("endpoint").value = next.endpoint;
  setAccount(languages ? { languages } : null);
  if (next && !languages) {
    if (ready && (provider === "deepl" || !$("settings").hidden)) void refreshAccount();
    else show(accountStatus, "configured", null, "success");
  }
}

async function saveDeepLSettings(previous, next, languages) {
  await navigator.locks.request("jk-translate-deepl-settings", async () => {
    const stored = await chrome.storage.local.get({ deeplApiSettings: null }).catch(() => { throw new Error("storage"); });
    if (!sameDeepLSettings(previous, readDeepLSettings(stored.deeplApiSettings))) throw new Error("conflict");
    pendingAccountWrite = next;
    try {
      const write = next
        ? chrome.storage.local.set({ deeplApiSettings: next })
        : chrome.storage.local.remove("deeplApiSettings");
      await write.catch(() => { throw new Error("storage"); });
      applyDeepLSettings(next, languages);
      $("key").value = "";
    } finally {
      pendingAccountWrite = undefined;
    }
  });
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

function saveDraft(result) {
  if (settingsOnly) return;
  const current = revision;
  if (!result) draftId = crypto.randomUUID();
  const change = result
    ? { action: "result", id: draftId, result }
    : { action: "replace", id: draftId, text: input.value };
  // Dispatch immediately so saving does not depend on the popup staying open.
  const failed = () => {
    if (current === revision) show(status, "storage", null, "error");
  };
  void chrome.runtime.sendMessage({ type: "translationDraft", ...change })
    .then((response) => { if (!response?.ok) failed(); }, failed);
}

function showResult(text, detectedLanguage) {
  output.value = text;
  attribution.hidden = provider !== "google" || !text;
  detected = detectedLanguage;
  renderLanguageLabel(source);
  if (!text) show(status, "emptyResult");
  else show(status, detected ? "detected" : "resultReady", detected, "success");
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
  saveDraft();
}

function canTranslate() {
  return !settingsOnly && ready && !savingTranslationSettings && !composing && Boolean(target.value && input.value.trim())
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
  if (!deeplSettings || account?.languages) {
    setAccount(account);
    return;
  }
  if (provider === "deepl") showConnection("checkingConnection");
  if (accountCheck) return accountCheck;
  show(accountStatus, "checkingConnection");
  const settings = deeplSettings;
  const check = chrome.permissions.contains(deeplAccess(settings)).then(async (allowed) => {
    if (!allowed) throw new Error("denied");
    if (accountCheck !== check) return;
    const languages = await directProviders.deepl.languages(settings);
    if (accountCheck === check) setAccount({ languages });
  }).catch((error) => {
    if (accountCheck === check) setAccount({ issue: error.message, retryAfter: error.retryAfter });
  }).finally(() => {
    if (accountCheck !== check) return;
    accountCheck = undefined;
    updateControls();
  });
  accountCheck = check;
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
  if (ready && !$("settings").hidden) return refreshAccount();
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
const closeSettings = $("close-settings");
const setupSettings = $("setup-settings");
let settingsTrigger = openSettings;

function showSettings(trigger) {
  closePickers();
  if (translationTimer !== undefined || translationRequest || queued) invalidate();
  settingsTrigger = trigger;
  $("translator").hidden = true;
  openSettings.hidden = true;
  closeSettings.hidden = settingsOnly;
  $("provider-tools").hidden = true;
  $("settings").hidden = false;
  renderUsage();
  if (!settingsOnly) closeSettings.focus();
  if (ready && !saving && !account?.languages) void refreshAccount();
  if (ready && !saving) void refreshUsage();
}

openSettings.addEventListener("click", () => showSettings(openSettings));
setupSettings.addEventListener("click", () => showSettings(setupSettings));

closeSettings.addEventListener("click", () => {
  $("settings").hidden = true;
  $("translator").hidden = false;
  openSettings.hidden = false;
  closeSettings.hidden = true;
  $("provider-tools").hidden = false;
  renderUsage();
  (settingsTrigger.hidden ? openSettings : settingsTrigger).focus();
});

const pickerIds = ["source-picker", "target-picker", "provider-picker", "usage-details"];

$("usage-details").addEventListener("beforetoggle", (event) => {
  if (event.newState !== "open") return;
  const top = $("usage-meter").getBoundingClientRect().bottom + 4;
  $("usage-details").style.setProperty("--picker-top", `${top}px`);
  closeProviderHelp();
  if (!usageFailed) void refreshUsage();
});
for (const id of ["usage-details-refresh", "usage-settings-refresh"]) {
  $(id).addEventListener("click", () => void refreshUsage(true));
}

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
  const defaultLanguage = preferences.target ? null : language;
  const active = { revision, controller: new AbortController() };
  translationRequest = active;
  if (activeProvider === "deepl") deepLRequest = active;
  updateControls();
  try {
    const result = activeProvider === "deepl"
      ? await directProviders.deepl.translate(deeplSettings, {
        text,
        ...pair,
        signal: active.controller.signal,
      })
      : await directProviders[activeProvider].translate({
        text,
        ...pair,
        signal: active.controller.signal,
      });
    if (active.revision !== revision) return;
    showResult(result.text, pair.source === "auto" ? result.detected ?? "" : "");
    saveDraft({
      text: result.text, detected, provider: activeProvider, ...pair,
      defaultLanguage,
    });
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

$("key-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!ready || saving || accountCheck) return;
  const candidate = { endpoint: $("endpoint").value, key: $("key").value.trim() };
  if (!deeplApiEndpoints.has(candidate.endpoint) || !deeplApiKeyPattern.test(candidate.key)) {
    show(accountStatus, "credentials", null, "error");
    return;
  }
  const previous = deeplSettings;
  void changeSettings(async () => {
    if (!await chrome.permissions.request(deeplAccess(candidate))) throw new Error("denied");
    const { usage, languages } = await directProviders.deepl.validate(candidate);
    await saveDeepLSettings(previous, { ...candidate, usage }, languages);
  }, accountStatus, provider === "deepl");
});

$("remove-key").addEventListener("click", () => {
  if (!deeplSettings || saving || accountCheck) return;
  const previous = deeplSettings;
  void changeSettings(() => saveDeepLSettings(previous, null), accountStatus, provider === "deepl");
});

function storedSettings() {
  return chrome.storage.local.get({
    serviceToken: "",
    deeplApiSettings: null,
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
    renderUsage();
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

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.language && chrome.runtime.id === launcherId) void refreshLanguage();
  if (!changes.deeplApiSettings) return;
  const next = readDeepLSettings(changes.deeplApiSettings.newValue);
  if (pendingAccountWrite !== undefined && sameDeepLSettings(next, pendingAccountWrite)) return;
  if (deeplSettings !== undefined && sameDeepLSettings(next, deeplSettings)) {
    setUsageReading(next?.usage);
    renderUsage();
    return;
  }
  if (provider === "deepl") invalidate();
  deepLRequest?.controller.abort();
  applyDeepLSettings(next);
});

if (chrome.runtime.id === launcherId) {
  const { mountModulePopup } = await import(chrome.runtime.getURL("popup/module-popup.js"));
  if (await mountModulePopup("translate", document.querySelector(".topbar .brand"), { settingsOnly })) {
    if (settingsOnly) showSettings(openSettings);
    await initialize();
  }
} else {
  await initialize();
}

async function initialize() {
  show(status, "waitingForText");
  setAccount(null);
  const [, session] = await Promise.all([
    refreshLanguage(),
    settingsOnly ? { ok: true } : chrome.runtime.sendMessage({ type: "translationDraft", action: "read" }).catch(() => null),
  ]);
  const draft = session?.draft;
  if (typeof draft?.text === "string" && draft.text) {
    input.value = draft.text;
    show(status, draft.text.trim() ? "waitingForTranslation" : "waitingForText");
  }
  input.disabled = false;
  if (!session?.ok) show(status, "storage", null, "error");
  try {
    const stored = await storedSettings();
    if (Array.isArray(stored.favoriteTranslationLanguages)) {
      favorites = new Set(stored.favoriteTranslationLanguages.filter((code) => typeof code === "string").map((code) => code.toLowerCase()));
    }
    provider = providerNames.has(stored.translationProvider) ? stored.translationProvider : "google";
    preferences = stored[preferenceKeys[provider]] ?? {};
    if (stored.serviceToken) await chrome.storage.local.remove("serviceToken").catch(() => {});
    if (deeplSettings === undefined) applyDeepLSettings(readDeepLSettings(stored.deeplApiSettings));
    renderLanguages();
    updateControls();
    const result = draft?.result;
    // DeepL API loads its language list separately; the saved preferences already
    // tell us whether the cached translation belongs to this setup.
    if (revision === 0 && result?.provider === provider && typeof result.text === "string"
        && (provider === "deepl"
          ? deeplSettings && result.source === (preferences.source || "auto")
            && (preferences.target ? result.target === preferences.target : result.defaultLanguage === language)
          : result.source === source.value && result.target === target.value)) {
      showResult(result.text, typeof result.detected === "string" ? result.detected : "");
      updateControls();
    }
    await loadProvider(stored);
    if (revision === 0 && output.value && target.value
        && (result.source !== source.value || result.target !== target.value)) {
      output.value = "";
      attribution.hidden = true;
      detected = "";
      renderLanguageLabel(source);
      show(status, "waitingForTranslation");
    }
  } catch (error) {
    renderLanguages();
    showConnection(error.message, error.retryAfter, "error");
    report(settingsStatus, error);
  } finally {
    ready = true;
    renderUsage();
    updateControls();
    if ((!account && provider === "deepl" && deeplSettings) || (!$("settings").hidden && provider !== "deepl")) {
      void refreshAccount();
    }
  }
}
