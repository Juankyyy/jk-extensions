import { messages } from "./messages.js";
import { createDirectProviders } from "./providers.js";

const launcherId = "djcfkocpgemefcpggkbdpdclbegblcme";
const service = "http://127.0.0.1:8787";
const origin = "http://127.0.0.1/*";
const characterLimit = 5000;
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
let provider = "google";
let ready = false;
let saving = false;
let translating = false;
let detected = "";
let revision = 0;
let languageRevision = 0;
let translationRequest;
const notices = new Map();

function t(key) {
  return messages[key]?.[Number(language === "es")] ?? messages.unavailable[Number(language === "es")];
}

function languageName(code) {
  try {
    return new Intl.DisplayNames(language, { type: "language" }).of(code);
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

function reportConnection(error) {
  showConnection(error.message, error.retryAfter, "error");
  report(provider === "deepl" ? localStatus : settingsStatus, error);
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

function populate(select, codes, value, fallback) {
  const options = [...new Set(codes)].map((code) => new Option(
    code === "auto" ? t("auto") : languageName(code), code,
  )).sort((a, b) => a.value === "auto" ? -1 : b.value === "auto" ? 1 : a.text.localeCompare(b.text, language));
  select.replaceChildren(...options);
  const selected = canonicalCode(codes, value)
    ?? canonicalCode(codes, fallback)
    ?? (codes.includes("auto") ? "auto" : codes[0])
    ?? "";
  select.value = selected;
}

function providerLanguages() {
  if (provider === "google") return directProviders.google.languages;
  if (provider === "deeplFree") return directProviders.deeplFree.languages;
  return account?.languages;
}

function renderLanguages() {
  const languages = providerLanguages();
  populate(source, ["auto", ...(languages?.source ?? [])], preferences.source, "auto");
  const targets = languages?.target ?? [];
  populate(target, targets, preferences.target, reverseCode(language, targets));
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
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll("[data-message]")) {
    element.textContent = t(element.dataset.message);
  }
  $("swap").title = t("swap");
  $("swap").setAttribute("aria-label", t("swap"));
  input.placeholder = t("inputPlaceholder");
  $("language").value = language;
  $("language").disabled = followsLauncher || !local;
  $("launcher-language").hidden = !followsLauncher;
  for (const [element, { key, detail, tone }] of notices) show(element, key, detail, tone);
  renderLanguages();
  renderCounter([...input.value].length);
}

function updateControls() {
  const languages = providerLanguages();
  const configured = Boolean(languages?.target?.length);
  const count = [...input.value].length;
  $("translate").disabled = !ready || !configured || !input.value.trim() || count > characterLimit || translating || saving;
  $("clear").disabled = !count;
  renderCounter(count);
  const providerPill = $("active-provider");
  if (providerPill.dataset.provider !== provider) {
    providerPill.dataset.provider = provider;
    providerPill.dataset.message = `${provider}Provider`;
    providerPill.textContent = t(providerPill.dataset.message);
  }
  $("provider").disabled = !ready || saving;
  $("google-settings").hidden = provider !== "google";
  $("deepl-free-settings").hidden = provider !== "deeplFree";
  $("deepl-settings").hidden = provider !== "deepl";
  $("swap").disabled = !ready || !configured || saving;
  source.disabled = target.disabled = !ready || !configured || saving;
  $("copy").disabled = !output.value;
  $("pair-form").querySelector("button").disabled = !ready || saving || provider !== "deepl";
  $("credentials").disabled = !account || saving || provider !== "deepl";
  $("disconnect").disabled = !token || saving || provider !== "deepl";
  $("remove-key").disabled = !account?.endpoint || saving || provider !== "deepl";
}

function setAccount(next) {
  account = next;
  if (next?.endpoint) $("endpoint").value = next.endpoint;
  renderLanguages();
  const issue = next?.issue ?? (next?.endpoint ? null : next ? "missingKey" : "setup");
  showConnection(issue, next?.retryAfter, next?.issue ? "error" : "");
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

function invalidate(resultMessage = input.value.trim() ? "waitingForTranslation" : "waitingForText") {
  revision++;
  translationRequest?.abort();
  translating = false;
  output.value = "";
  attribution.hidden = true;
  detected = "";
  show(status, resultMessage);
  updateControls();
}

async function changeSettings(action, feedback = settingsStatus) {
  if (saving) return;
  saving = true;
  invalidate();
  show(feedback, "savingSettings");
  try {
    await action();
  } catch (error) {
    report(feedback, error);
    if ($("settings").hidden) report(status, error);
  } finally {
    saving = false;
    $("provider").value = provider;
    updateControls();
  }
}

async function persistLanguages() {
  preferences = { source: source.value, target: target.value };
  const key = preferenceKeys[provider];
  await chrome.storage.local.set({ [key]: preferences }).catch(() => show(status, "storage"));
}

async function loadProvider(stored) {
  preferences = stored[preferenceKeys[provider]] ?? {};
  if (provider !== "deepl") {
    account = null;
    renderLanguages();
    showConnection();
    show(settingsStatus);
    updateControls();
    return;
  }
  show(accountStatus, "connectFirst");
  if (token) {
    showConnection("checkingConnection");
    show(localStatus, "checkingConnection");
  }
  setAccount(token ? await request("/status") : null);
  show(settingsStatus);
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
  settingsTrigger = trigger;
  $("translator").hidden = true;
  openSettings.hidden = true;
  $("settings").hidden = false;
  $("close-settings").focus();
}

openSettings.addEventListener("click", () => showSettings(openSettings));
setupSettings.addEventListener("click", () => showSettings(setupSettings));

$("close-settings").addEventListener("click", () => {
  $("settings").hidden = true;
  $("translator").hidden = false;
  openSettings.hidden = false;
  (settingsTrigger.hidden ? openSettings : settingsTrigger).focus();
});

input.addEventListener("input", () => invalidate());
for (const select of [source, target]) {
  select.addEventListener("change", () => {
    invalidate();
    void persistLanguages();
  });
}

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
  invalidate();
  void persistLanguages();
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

$("translate").addEventListener("click", async () => {
  const text = input.value;
  if ($("translate").disabled || !text.trim() || [...text].length > characterLimit) return;
  invalidate("translating");
  const current = revision;
  const activeProvider = provider;
  translationRequest = new AbortController();
  translating = true;
  updateControls();
  try {
    const result = activeProvider === "deepl"
      ? await request("/translate", {
        method: "POST",
        body: { text, source: source.value, target: target.value },
        signal: translationRequest.signal,
      })
      : await directProviders[activeProvider].translate({
        text,
        source: source.value,
        target: target.value,
        signal: translationRequest.signal,
      });
    if (current !== revision) return;
    output.value = result.text;
    if (activeProvider === "google" && result.text) attribution.hidden = false;
    detected = result.detected ?? "";
    if (!result.text) show(status, "emptyResult");
    else show(status, source.value === "auto" && detected ? "detected" : "resultReady", detected, "success");
  } catch (error) {
    if (current === revision) report(status, error);
  } finally {
    if (current === revision) {
      translating = false;
      translationRequest = null;
      updateControls();
    }
  }
});

$("pair-form").addEventListener("submit", (event) => {
  event.preventDefault();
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
  }, localStatus);
});

$("disconnect").addEventListener("click", () => void changeSettings(async () => {
  await chrome.storage.local.remove("serviceToken").catch(() => { throw new Error("storage"); });
  token = "";
  setAccount(null);
  await chrome.permissions.remove({ origins: [origin] }).catch(() => { throw new Error("denied"); });
}, localStatus));

$("key-form").addEventListener("submit", (event) => {
  event.preventDefault();
  void changeSettings(async () => {
    const body = { endpoint: $("endpoint").value, key: $("key").value.trim() };
    setAccount(await request("/key", { method: "PUT", body }));
    $("key").value = "";
  }, accountStatus);
});

$("remove-key").addEventListener("click", () => void changeSettings(async () => {
  setAccount(await request("/key", { method: "DELETE" }));
  $("key").value = "";
}, accountStatus));

function storedSettings() {
  return chrome.storage.local.get({
    serviceToken: "",
    translationLanguages: {},
    googleTranslationLanguages: {},
    deeplFreeTranslationLanguages: {},
    translationProvider: "",
  }).catch(() => { throw new Error("storage"); });
}

$("provider").addEventListener("change", () => {
  const next = $("provider").value;
  if (!providerNames.has(next)) return;
  void changeSettings(async () => {
    const stored = await storedSettings();
    await chrome.storage.local.set({ translationProvider: next }).catch(() => { throw new Error("storage"); });
    provider = next;
    preferences = stored[preferenceKeys[provider]] ?? {};
    account = null;
    renderLanguages();
    updateControls();
    show(settingsStatus);
    try {
      await loadProvider(stored);
    } catch (error) {
      show(settingsStatus);
      reportConnection(error);
    }
  });
});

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
$("provider").value = provider;
updateControls();
await refreshLanguage();
try {
  const stored = await storedSettings();
  provider = providerNames.has(stored.translationProvider) ? stored.translationProvider : "google";
  $("provider").value = provider;
  preferences = stored[preferenceKeys[provider]] ?? {};
  token = stored.serviceToken;
  renderLanguages();
  updateControls();
  await loadProvider(stored);
} catch (error) {
  renderLanguages();
  reportConnection(error);
} finally {
  ready = true;
  updateControls();
}
