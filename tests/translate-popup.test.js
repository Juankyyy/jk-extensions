const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { randomUUID } = require("node:crypto");
const vm = require("node:vm");

const folder = join(__dirname, "../extensions/translate/popup");
const html = readFileSync(join(folder, "popup.html"), "utf8");
const messages = readFileSync(join(folder, "messages.js"), "utf8").replace("export const", "const");
const providers = readFileSync(join(folder, "providers.js"), "utf8").replace(/^export /gm, "");
const popup = readFileSync(join(folder, "popup.js"), "utf8")
  .replace(/^import[^\n]+\n/gm, "")
  .replace('await import(chrome.runtime.getURL("popup/module-popup.js"))', "globalThis.modulePopup");
const background = readFileSync(join(folder, "../background.js"), "utf8");
const workers = new WeakMap();
const popupUrl = "chrome-extension://test/popup/popup.html";
const googleKeyUrl = "https://translate.googleapis.com/_/translate_http/_/js/k=translate_http.tr.en_US.YusFYy3P_ro.O/am=AAg/d=1/exm=el_conf/ed=1/rs=AN8SPfq1Hb8iJRleQqQc8zhdzXmF9E56eQ/m=el_main";
const googleTranslateUrl = "https://translate-pa.googleapis.com/v1/translateHtml";
const deeplFreeUrl = "https://oneshot-free.www.deepl.com/v1/translate";
const deeplApiFree = "https://api-free.deepl.com";
const deeplApiPro = "https://api.deepl.com";
const deeplLanguagesPath = "/v3/languages?resource=translate_text";
const savedDeepL = { endpoint: "free", key: "deepl-test-key" };
const settle = () => new Promise(setImmediate);
const key = "K".repeat(39);

function header(options, name) {
  const wanted = name.toLowerCase();
  return Object.entries(options.headers ?? {}).find(([key]) => key.toLowerCase() === wanted)?.[1];
}

async function waitFor(predicate) {
  for (let attempt = 0; attempt < 50; attempt++) {
    await settle();
    if (predicate()) return;
  }
  throw new Error("Timed out waiting for popup state");
}

function storageEvents() {
  const listeners = [];
  let lock = Promise.resolve();
  return {
    addListener(listener) { listeners.push(listener); },
    dispatch(changes) {
      for (const listener of listeners) listener(changes, "local");
    },
    requestLock(name, callback) {
      const request = lock.then(callback);
      lock = request.catch(() => {});
      return request;
    },
  };
}

async function openPopup(settings = {}, overrides = {}, beforeSave = async () => {}) {
  const elements = new Map();
  let focused;
  function element(id, attributes = "") {
    return {
      id,
      hidden: /\bhidden\b/.test(attributes),
      open: false,
      value: "",
      children: [],
      dataset: {},
      listeners: {},
      style: { setProperty() {} },
      addEventListener(name, listener) { this.listeners[name] = listener; },
      append(child) { this.children.push(child); },
      contains(child) { return child === this || this.children.includes(child); },
      replaceChildren(...children) { this.children = children; },
      querySelector(selector) {
        if (selector === '[data-code="auto"]') return this.children.flatMap((group) => group.children)
          .flatMap((row) => row.children).find((button) => button.dataset.code === "auto");
        return this;
      },
      setAttribute(name, value) { this[name] = value; },
      getAttribute(name) { return this[name]; },
      focus() { focused = id; },
      matches(selector) {
        if (selector === ":popover-open") return this.open;
        return selector === ":focus-visible" && this.focusVisible === true;
      },
      hidePopover() { this.open = false; },
      showPopover() {
        this.listeners.beforetoggle?.({ newState: "open" });
        this.open = true;
      },
      getBoundingClientRect() { return { bottom: 100 }; },
    };
  }
  for (const [, attributes, id] of html.matchAll(/<(\w+\s[^>]*\bid="([^"]+)"[^>]*)>/g)) {
    elements.set(id, element(id, attributes));
  }
  let time = 0;
  let timerId = 0;
  const timers = new Map();
  const requests = [];
  const permissionRequests = [];
  const events = overrides.storageEvents ?? storageEvents();
  let externalListener;
  const local = {
    async get(defaults) {
      await overrides.beforeRead?.(defaults);
      return { ...defaults, ...settings };
    },
    async set(values) {
      await beforeSave(values);
      const changes = Object.fromEntries(Object.entries(values).map(([name, newValue]) => [
        name, { oldValue: settings[name], newValue },
      ]));
      Object.assign(settings, values);
      events.dispatch(changes);
    },
    async remove(name) {
      const oldValue = settings[name];
      delete settings[name];
      if (oldValue !== undefined) events.dispatch({ [name]: { oldValue } });
    },
  };
  const savedSession = overrides.session ?? {};
  if (!workers.has(savedSession)) {
    const session = {
      async get(defaults) { return { ...defaults, ...savedSession }; },
      async set(values) {
        await overrides.beforeSessionWrite?.();
        Object.assign(savedSession, values);
      },
      async remove(name) { delete savedSession[name]; },
    };
    vm.runInNewContext(background, {
      chrome: {
        storage: { session },
        runtime: {
          getURL: () => popupUrl,
          onMessage: { addListener: (listener) => workers.set(savedSession, listener) },
        },
      },
    });
  }
  const sendToWorker = (message) => new Promise((resolve) => {
    workers.get(savedSession)(message, { url: popupUrl }, resolve);
  });
  const fetchMock = async (url, options = {}) => {
    requests.push({ url, options });
    if (url === googleKeyUrl) return new Response(`{"x-goog-api-key":"${key}"}`, { status: 200 });
    if (url === googleTranslateUrl) {
      return overrides.google
        ? overrides.google(url, options)
        : Response.json([["<pre>Hola</pre>"], ["en"]]);
    }
    if (url === deeplFreeUrl) {
      return overrides.deeplFree
        ? overrides.deeplFree(url, options)
        : Response.json({ translations: [{ text: "Hola", detected_source_language: "en" }] });
    }
    if (url.endsWith(deeplLanguagesPath)) {
      return overrides.languages
        ? overrides.languages(url, options, (id) => elements.get(id))
        : Response.json(["en", "es"].map((lang) => ({ lang, usable_as_source: true, usable_as_target: true })));
    }
    if (url.endsWith("/v2/usage")) {
      return overrides.usage
        ? overrides.usage(url, options)
        : Response.json({ character_count: 0, character_limit: 500000 });
    }
    if (url === `${deeplApiFree}/v2/translate` || url === `${deeplApiPro}/v2/translate`) {
      return overrides.deeplApi
        ? overrides.deeplApi(url, options)
        : Response.json({ translations: [{ text: "Hola", detected_source_language: "EN" }] });
    }
    throw new Error(`Unexpected URL: ${url}`);
  };
  const context = {
    location: { hash: overrides.settingsOnly ? "#settings" : "" },
    modulePopup: { mountModulePopup: async () => true },
    document: {
      documentElement: {},
      querySelectorAll: () => [],
      querySelector: () => null,
      getElementById: (id) => elements.get(id),
      createElement: () => element(),
      addEventListener() {},
    },
    window: { addEventListener() {} },
    navigator: { locks: { request: events.requestLock } },
    chrome: {
      storage: { local, onChanged: { addListener: events.addListener } },
      permissions: {
        async contains({ origins }) {
          return overrides.permissionsContains ? overrides.permissionsContains(origins) : true;
        },
        async request({ origins }) {
          permissionRequests.push({ type: "request", origins });
          return overrides.permissionsRequest ? overrides.permissionsRequest(origins) : true;
        },
      },
      runtime: {
        id: overrides.settingsOnly ? "djcfkocpgemefcpggkbdpdclbegblcme" : undefined,
        sendMessage: async (destination) => typeof destination === "object"
          ? sendToWorker(destination)
          : (overrides.launcherLanguage ? { language: overrides.launcherLanguage } : null),
        onMessageExternal: {
          addListener(listener) { externalListener = listener; },
        },
      },
    },
    setTimeout(callback, delay) {
      timers.set(++timerId, { callback, at: time + delay });
      return timerId;
    },
    clearTimeout: (id) => timers.delete(id),
    AbortController,
    AbortSignal,
    crypto: { randomUUID },
    Response,
    fetch: fetchMock,
  };
  await vm.runInNewContext(`(async () => {${messages}\n${providers}\n${popup}\n})()`, context);
  return {
    get: (id) => elements.get(id),
    requests,
    permissionRequests,
    settings,
    focused: () => focused,
    async advance(ms) {
      const end = time + ms;
      for (;;) {
        const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        const [id, { at, callback }] = next;
        timers.delete(id);
        time = at;
        callback();
        await settle();
      }
      time = end;
    },
    receiveLauncherMessage(message, senderId) {
      let response;
      externalListener(message, { id: senderId }, (value) => { response = value; });
      return response;
    },
  };
}

test("changing DeepL credentials from launcher settings preserves the session draft", async () => {
  const draft = { id: "saved", text: "Saved draft" };
  const session = { translationDraft: draft };
  const settings = { translationProvider: "deepl", deeplApiSettings: savedDeepL };
  const { get } = await openPopup(settings, { settingsOnly: true, session });
  assert.equal(get("translator").hidden, true);
  assert.equal(get("input").value, "");
  get("remove-key").listeners.click();
  await waitFor(() => !Object.hasOwn(settings, "deeplApiSettings"));
  await settle();
  assert.deepEqual(session.translationDraft, draft);
});

async function selectProvider(get, value) {
  const choice = get(`choose-${value}`);
  choice.listeners.click();
  await waitFor(() => !choice.disabled && choice["aria-pressed"] === "true");
}

function languageRows(get, field) {
  get(`${field}-picker`).showPopover();
  return get(`${field}-list`).children.flatMap((group) => group.children)
    .filter((row) => row.className === "language-row");
}

test("the popup defaults to Google, makes no requests on open, and translates directly without credentials", async () => {
  const { get, requests } = await openPopup({
    googleTranslationLanguages: { source: "en", target: "es" },
  });
  assert.equal(get("choose-google")["aria-pressed"], "true");
  assert.equal(get("active-provider").disabled, false);
  assert.ok(languageRows(get, "source").some((row) => row.children[0].dataset.code === "auto"));
  assert.ok(languageRows(get, "source").some((row) => row.children[0].dataset.code === "en"));
  assert.ok(languageRows(get, "target").some((row) => row.children[0].dataset.code === "es"));
  assert.equal(get("target").value, "es");
  assert.equal(get("deepl-settings").hidden, false);
  assert.equal(requests.length, 0);

  get("input").value = "Hello";
  get("input").listeners.input();
  await get("translate").listeners.click();
  assert.equal(get("output").value, "Hola");
  assert.equal(get("google-attribution").hidden, false);
  assert.deepEqual(requests.map(({ url }) => url), [googleTranslateUrl]);
  assert.ok(requests.every(({ options }) => !header(options, "authorization")));
  assert.deepEqual(JSON.parse(requests[0].options.body), [[["<pre>Hello</pre>"], "en", "es"], "te"]);
  assert.equal(requests[0].options.credentials, "omit");
  assert.equal(get("status").dataset.tone, "success");
  assert.match(get("status").textContent, /Translation ready/);
});

test("reopening restores the draft immediately after typing and restores its result without retranslating", async () => {
  const session = {};
  const first = await openPopup({}, { session });
  first.get("input").value = "Hello\nworld";
  first.get("input").listeners.input();
  assert.equal(first.requests.length, 0);

  const second = await openPopup({}, { session });
  assert.equal(second.get("input").value, "Hello\nworld");
  assert.equal(second.get("output").value, "");
  await second.advance(500);
  assert.equal(second.requests.length, 0);
  await second.get("translate").listeners.click();
  assert.equal(second.get("output").value, "Hola");

  const third = await openPopup({}, { session });
  assert.equal(third.get("input").value, "Hello\nworld");
  assert.equal(third.get("output").value, "Hola");
  assert.equal(third.get("copy").disabled, false);
  assert.equal(third.get("google-attribution").hidden, false);
  assert.equal(third.get("source").value, "auto");
  assert.match(third.get("source").textContent, /English/);
  await third.advance(500);
  assert.equal(third.requests.length, 0);

  third.get("input").value = "New draft";
  third.get("input").listeners.input();
  const fourth = await openPopup({}, { session });
  assert.equal(fourth.get("input").value, "New draft");
  assert.equal(fourth.get("output").value, "");
  fourth.get("clear").listeners.click();
  const cleared = await openPopup({}, { session });
  assert.equal(Object.hasOwn(session, "translationDraft"), false);
  assert.equal(cleared.get("input").value, "");
  assert.equal(cleared.get("output").value, "");
});

test("a late translation in another window cannot overwrite a newer draft", async () => {
  const session = {};
  let finishTranslation;
  const first = await openPopup({}, {
    session,
    google: () => new Promise((resolve) => { finishTranslation = resolve; }),
  });
  first.get("input").value = "Old draft";
  first.get("input").listeners.input();
  const translation = first.get("translate").listeners.click();
  await waitFor(() => finishTranslation);

  const second = await openPopup({}, { session });
  second.get("input").value = "New draft";
  second.get("input").listeners.input();
  finishTranslation(Response.json([["<pre>Antiguo</pre>"], ["en"]]));
  await translation;
  const reopened = await openPopup({}, { session });
  assert.equal(reopened.get("input").value, "New draft");
  assert.equal(reopened.get("output").value, "");
});

test("clearing while a draft write is pending leaves the next popup empty", async () => {
  const session = {};
  let finishWrite;
  const first = await openPopup({}, {
    session,
    beforeSessionWrite: () => new Promise((resolve) => { finishWrite = resolve; }),
  });
  first.get("input").value = "Draft";
  first.get("input").listeners.input();
  await waitFor(() => finishWrite);
  first.get("clear").listeners.click();
  const next = openPopup({}, { session });
  finishWrite();
  const reopened = await next;
  assert.equal(reopened.get("input").value, "");
  assert.equal(Object.hasOwn(session, "translationDraft"), false);
});

test("a saved DeepL API result survives a failed language check but not a changed target", async () => {
  const session = {};
  const settings = {
    translationProvider: "deepl",
    deeplApiSettings: savedDeepL,
    translationLanguages: { source: "en", target: "es" },
  };
  const first = await openPopup(settings, { session });
  first.get("input").value = "Hello";
  first.get("input").listeners.input();
  await first.get("translate").listeners.click();

  let whileChecking;
  const offline = await openPopup(settings, {
    session,
    async languages(url, options, get) {
      whileChecking = { output: get("output").value, copyDisabled: get("copy").disabled };
      throw new TypeError("Offline");
    },
  });
  assert.deepEqual(whileChecking, { output: "Hola", copyDisabled: false });
  assert.equal(offline.get("output").value, "Hola");
  assert.equal(offline.get("copy").disabled, false);
  assert.match(offline.get("connection-status").textContent, /check your connection/i);
  assert.equal(offline.requests.some(({ url }) => url.endsWith("/v2/translate")), false);

  const changed = await openPopup({ ...settings, translationLanguages: { source: "en", target: "en" } }, { session });
  assert.equal(changed.get("input").value, "Hello");
  assert.equal(changed.get("output").value, "");

  const unconfigured = await openPopup({ ...settings, deeplApiSettings: null }, { session });
  assert.equal(unconfigured.get("output").value, "");
});

test("favorites are shared by both pickers and restored without duplicating languages", async () => {
  const { get, settings } = await openPopup();
  const spanish = languageRows(get, "source").find((row) => row.children[0].dataset.code === "es");
  spanish.children[1].listeners.click();
  await settle();
  assert.deepEqual([...settings.favoriteTranslationLanguages], ["es"]);
  const rows = languageRows(get, "target");
  assert.equal(get("target-list").children[0].children[0].textContent, "Favorites");
  assert.equal(rows[0].children[0].dataset.code, "es");
  assert.equal(rows.filter((row) => row.children[0].dataset.code === "es").length, 1);
  const reopened = await openPopup(settings);
  assert.equal(languageRows(reopened.get, "target")[0].children[0].dataset.code, "es");
});

test("typing debounces translation, keeps one loader, and only updates detection from current text", async () => {
  const complete = [];
  const { get, requests, advance } = await openPopup({}, {
    google: () => new Promise((resolve) => complete.push(resolve)),
  });
  const edit = (text) => {
    get("input").value = text;
    get("input").listeners.input();
  };
  edit("Bonjour");
  await advance(499);
  assert.equal(requests.length, 0);
  await advance(1);
  await advance(150);
  assert.equal(get("translation-spinner").hidden, false);
  edit("Hola");
  await advance(300);
  edit("Guten Tag");
  complete[0](Response.json([["<pre>Old</pre>"], ["fr"]]));
  await advance(499);
  assert.equal(requests.length, 1);
  assert.equal(get("translation-spinner").hidden, false);
  assert.equal(get("output").value, "");
  await advance(1);
  assert.equal(requests.length, 2);
  assert.equal(JSON.parse(requests[1].options.body)[0][1], "auto");
  complete[1](Response.json([["<pre>Hello</pre>"], ["de"]]));
  await settle();
  assert.equal(get("source").textContent, "German (detected)");
  assert.equal(get("source").value, "auto");
  assert.equal(get("translation-spinner").hidden, true);
  edit("Bonjour");
  await advance(500);
  complete[2](Response.json([["<pre>Hello</pre>"], ["fr"]]));
  await settle();
  assert.equal(get("source").textContent, "French (detected)");
  assert.equal(get("translation-spinner").hidden, true);
});

test("the header switches providers without sending a queued draft", async () => {
  const { get, requests, advance, settings } = await openPopup();
  get("input").value = "Hola";
  get("input").listeners.input();
  get("choose-deeplFree").listeners.click();
  await waitFor(() => !get("choose-deeplFree").disabled && settings.translationProvider === "deeplFree");
  await advance(1000);
  assert.equal(requests.length, 0);
  assert.equal(get("input").value, "Hola");
  assert.equal(get("choose-deeplFree")["aria-pressed"], "true");
  assert.match(get("provider-help-text").textContent, /directly to DeepL/);
  await get("translate").listeners.click();
  assert.deepEqual(requests.map(({ url }) => url), [deeplFreeUrl]);
});

test("only the information icon opens the provider disclosure on hover", async () => {
  const { get } = await openPopup();
  const info = get("provider-info");
  const help = get("provider-help");
  const badge = get("active-provider");
  badge.listeners.pointerenter?.({ pointerType: "mouse" });
  assert.equal(help.open, false);
  info.listeners.pointerenter({ pointerType: "mouse" });
  assert.equal(help.open, true);
  assert.equal(info["aria-expanded"], "true");
  info.listeners.pointerleave({ relatedTarget: help });
  assert.equal(help.open, true);
  help.listeners.pointerleave({ relatedTarget: badge });
  assert.equal(help.open, false);
  assert.equal(info["aria-expanded"], "false");

  info.listeners.click();
  assert.equal(help.open, true);
  info.listeners.click();
  assert.equal(help.open, false);
  assert.equal(get("provider-setting"), undefined);
  assert.equal(get("google-settings"), undefined);
  assert.equal(get("deepl-free-settings"), undefined);
});

test("keyboard focus on the information icon replaces an open picker", async () => {
  const { get } = await openPopup();
  const picker = get("provider-picker");
  const info = get("provider-info");
  picker.showPopover();
  info.listeners.pointerenter({ pointerType: "mouse" });
  assert.equal(picker.open, true);
  assert.equal(get("provider-help").open, false);

  info.focusVisible = true;
  info.listeners.focus();
  assert.equal(picker.open, false);
  assert.equal(get("provider-help").open, true);
  assert.equal(info["aria-expanded"], "true");
});

test("automatic DeepL API translation waits for the previous request to finish", async () => {
  const complete = [];
  const { get, requests, advance } = await openPopup({
    translationProvider: "deepl", deeplApiSettings: savedDeepL,
  }, { deeplApi: () => new Promise((resolve) => complete.push(resolve)) });
  const edit = (text) => {
    get("input").value = text;
    get("input").listeners.input();
  };
  edit("Hola");
  await advance(550);
  assert.equal(get("translation-spinner").hidden, true);
  edit("Adiós");
  await advance(500);
  assert.equal(complete.length, 1);
  assert.match(get("status").textContent, /Translating/);
  await advance(150);
  assert.equal(get("translation-spinner").hidden, false);
  complete[0](Response.json({ translations: [{ text: "Hello", detected_source_language: "ES" }] }));
  await waitFor(() => complete.length === 2);
  assert.deepEqual(JSON.parse(requests.at(-1).options.body), { text: ["Adiós"], target_lang: "EN" });
  assert.equal(get("output").value, "");
  complete[1](Response.json({ translations: [{ text: "Goodbye", detected_source_language: "ES" }] }));
  await waitFor(() => get("output").value === "Goodbye");
  assert.equal(get("translation-spinner").hidden, true);
});

test("a failed manual retranslation clears the previous result and attribution", async () => {
  let fail = false;
  const { get } = await openPopup({}, {
    google: () => fail ? new Response("", { status: 503 }) : Response.json([["<pre>Hello</pre>"], ["es"]]),
  });
  get("input").value = "Hola";
  get("input").listeners.input();
  await get("translate").listeners.click();
  assert.equal(get("source").textContent, "Spanish (detected)");
  assert.equal(get("google-attribution").hidden, false);

  fail = true;
  await get("translate").listeners.click();
  assert.match(get("status").textContent, /unavailable/);
  assert.equal(get("output").value, "");
  assert.equal(get("copy").disabled, true);
  assert.equal(get("google-attribution").hidden, true);
  assert.equal(get("source").textContent, "Detect automatically");
});

test("DeepL Experimental translates without an API key and keeps its own preferences", async () => {
  const { get, requests, settings } = await openPopup({
    translationProvider: "deeplFree",
    googleTranslationLanguages: { source: "en", target: "es" },
    deeplFreeTranslationLanguages: { source: "en-us", target: "fr" },
  });
  assert.equal(get("choose-deeplFree")["aria-pressed"], "true");
  assert.equal(get("active-provider-name").textContent, "DeepL · Experimental");
  assert.equal(get("active-provider").dataset.provider, "deeplFree");
  assert.equal(get("target").value, "fr");
  assert.equal(get("deepl-settings").hidden, false);
  assert.equal(requests.length, 0);

  get("input").value = "Hello";
  get("input").listeners.input();
  await get("translate").listeners.click();
  assert.equal(get("output").value, "Hola");
  assert.equal(get("google-attribution").hidden, true);
  assert.deepEqual(requests.map(({ url }) => url), [deeplFreeUrl]);
  assert.equal(header(requests[0].options, "authorization"), undefined);
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    text: ["Hello"], target_lang: "fr", usage_type: "translate", source_lang: "en-US",
  });

  languageRows(get, "target").find((row) => row.children[0].dataset.code === "de").children[0].listeners.click();
  await settle();
  assert.equal(settings.deeplFreeTranslationLanguages.target, "de");
  assert.equal(settings.googleTranslationLanguages.target, "es");
});

test("switching providers preserves credentials, language preferences, and does not cross-send text", async () => {
  const { get, requests, settings } = await openPopup({
    deeplApiSettings: savedDeepL,
    googleTranslationLanguages: { source: "en", target: "es" },
    deeplFreeTranslationLanguages: { source: "en-us", target: "fr" },
    translationLanguages: { source: "es", target: "en" },
  });
  get("input").value = "Hello";
  get("input").listeners.input();
  await get("translate").listeners.click();
  assert.equal(get("output").value, "Hola");
  assert.deepEqual(requests.map(({ url }) => url), [googleTranslateUrl]);

  await selectProvider(get, "deeplFree");
  assert.equal(settings.translationProvider, "deeplFree");
  assert.equal(get("target").value, "fr");
  assert.equal(get("output").value, "");
  assert.equal(get("google-attribution").hidden, true);
  assert.equal(requests.length, 1);
  await get("translate").listeners.click();
  assert.equal(requests.at(-1).url, deeplFreeUrl);
  assert.equal(header(requests.at(-1).options, "authorization"), undefined);

  await selectProvider(get, "deepl");
  assert.equal(settings.translationProvider, "deepl");
  assert.equal(get("active-provider-name").textContent, "DeepL API");
  assert.equal(get("active-provider").dataset.provider, "deepl");
  assert.equal(get("source").value, "es");
  assert.equal(get("target").value, "en");
  assert.equal(get("deepl-settings").hidden, false);
  assert.equal(requests.at(-1).url, `${deeplApiFree}${deeplLanguagesPath}`);
  assert.equal(header(requests.at(-1).options, "authorization"), `DeepL-Auth-Key ${savedDeepL.key}`);
  await get("translate").listeners.click();
  assert.equal(requests.at(-1).url, `${deeplApiFree}/v2/translate`);
  assert.equal(header(requests.at(-1).options, "authorization"), `DeepL-Auth-Key ${savedDeepL.key}`);
  assert.deepEqual(JSON.parse(requests.at(-1).options.body), { text: ["Hello"], source_lang: "ES", target_lang: "EN" });
  assert.equal(get("google-attribution").hidden, true);
  assert.deepEqual(settings.deeplApiSettings, savedDeepL);

  const before = requests.length;
  await selectProvider(get, "google");
  assert.equal(get("active-provider-name").textContent, "Google Translate");
  assert.equal(get("active-provider").dataset.provider, "google");
  assert.equal(get("target").value, "es");
  assert.equal(requests.length, before);
  assert.deepEqual(settings.deeplApiSettings, savedDeepL);
});

test("direct provider failures are shown and never fall back to another provider", async () => {
  const google = await openPopup({
    googleTranslationLanguages: { source: "en", target: "es" },
  }, {
    google: async () => new Response("", { status: 503 }),
  });
  google.get("input").value = "Hello";
  google.get("input").listeners.input();
  await google.get("translate").listeners.click();
  assert.match(google.get("status").textContent, /Google Translate is unavailable/);
  assert.equal(google.get("status").dataset.tone, "error");
  assert.equal(google.get("output").value, "");
  assert.deepEqual(google.requests.map(({ url }) => url), [googleTranslateUrl]);
  assert.equal(google.get("translate").disabled, false);

  const deepl = await openPopup({
    translationProvider: "deeplFree",
    deeplFreeTranslationLanguages: { source: "en", target: "es" },
  }, {
    deeplFree: async () => new Response("", { status: 503 }),
  });
  deepl.get("input").value = "Hello";
  deepl.get("input").listeners.input();
  await deepl.get("translate").listeners.click();
  assert.match(deepl.get("status").textContent, /DeepL · Experimental is unavailable/);
  assert.equal(deepl.get("status").dataset.tone, "error");
  assert.deepEqual(deepl.requests.map(({ url }) => url), [deeplFreeUrl]);
});

test("the previously selected provider remains active on a failed save from the header", async () => {
  let rejectSave;
  const pendingSave = new Promise((resolve, reject) => { rejectSave = reject; });
  const { get } = await openPopup({}, {}, () => pendingSave);
  const choice = get("choose-deeplFree");
  choice.listeners.click();
  await settle();

  assert.equal(choice.disabled, true);
  assert.equal(get("choose-google")["aria-pressed"], "true");
  rejectSave(new Error("Storage write failed"));
  await waitFor(() => !choice.disabled);

  assert.equal(get("choose-google")["aria-pressed"], "true");
  assert.equal(get("active-provider-name").textContent, "Google Translate");
  assert.match(get("settings-status").textContent, /Could not save/);
});

test("the bilingual counter blocks oversized requests and clearing restores the idle result", async () => {
  const { get, requests, focused } = await openPopup({
    language: "es",
    googleTranslationLanguages: { source: "auto", target: "es" },
  });
  const input = get("input");
  assert.equal(input.placeholder, "Escribe o pega texto");
  assert.match(get("status").textContent, /Introduce texto/);

  input.value = "🌍".repeat(5001);
  input.listeners.input();
  assert.match(get("character-count").textContent, /5001 \/ 5000 caracteres/);
  assert.match(get("limit-warning").textContent, /supera el límite/);
  assert.equal(input["aria-invalid"], "true");
  assert.equal(get("translate").disabled, true);
  await get("translate").listeners.click();
  assert.equal(requests.length, 0);

  input.value = "Hello";
  input.listeners.input();
  assert.equal(get("limit-warning").textContent, "");
  assert.equal(input["aria-invalid"], "false");
  assert.equal(get("translate").disabled, false);
  await get("translate").listeners.click();
  assert.match(get("status").textContent, /Idioma detectado/);
  assert.equal(get("copy").disabled, false);

  get("clear").listeners.click();
  assert.equal(get("output").value, "");
  assert.equal(get("copy").disabled, true);
  assert.match(get("status").textContent, /Introduce texto/);
  assert.equal(focused(), "input");
});

test("the setup notice opens DeepL settings and returns focus to its trigger", async () => {
  const { get, requests, focused, settings } = await openPopup({
    translationProvider: "deepl", serviceToken: "old-pairing-token",
  });
  assert.equal(get("choose-deepl")["aria-pressed"], "true");
  assert.equal(get("setup-settings").hidden, false);
  assert.equal(get("pair-form"), undefined);
  assert.equal("serviceToken" in settings, false);
  assert.match(get("account-status").textContent, /Choose Free or Pro/);
  assert.equal(get("credentials").disabled, false);
  assert.equal(get("deepl-settings").hidden, false);
  assert.equal(requests.length, 0);

  assert.equal(get("close-settings").hidden, true);
  get("setup-settings").listeners.click();
  assert.equal(get("translator").hidden, true);
  assert.equal(get("settings").hidden, false);
  assert.equal(get("open-settings").hidden, true);
  assert.equal(get("close-settings").hidden, false);
  assert.equal(focused(), "close-settings");
  get("close-settings").listeners.click();
  assert.equal(get("translator").hidden, false);
  assert.equal(get("settings").hidden, true);
  assert.equal(get("open-settings").hidden, false);
  assert.equal(get("close-settings").hidden, true);
  assert.equal(focused(), "setup-settings");
});

test("DeepL Experimental swaps generic Chinese detection to a supported target", async () => {
  const { get } = await openPopup({
    translationProvider: "deeplFree",
    deeplFreeTranslationLanguages: { source: "auto", target: "fr" },
  }, {
    deeplFree: async () => Response.json({
      translations: [{ text: "Hola", detected_source_language: "zh" }],
    }),
  });
  get("input").value = "你好";
  get("input").listeners.input();
  await get("translate").listeners.click();
  assert.match(get("status").textContent, /Detected language: Chinese/);

  get("swap").listeners.click();
  assert.equal(get("source").value, "fr");
  assert.equal(get("target").value, "zh-hans");
  assert.equal(get("input").value, "Hola");
  assert.equal(get("output").value, "");
});

test("a failed startup preferences read is visible without opening settings", async () => {
  const { get, requests } = await openPopup({}, {
    beforeRead(defaults) {
      if ("translationProvider" in defaults) throw new Error("Storage read failed");
    },
  });
  assert.equal(get("settings").hidden, true);
  assert.equal(get("connection-status").textContent, "Could not save or load settings.");
  assert.equal(get("connection-status").dataset.tone, "error");
  assert.equal(requests.length, 0);
});

test("a saved DeepL API connection failure does not leave Google languages in the selects", async () => {
  const { get, requests } = await openPopup({
    translationProvider: "deepl",
    deeplApiSettings: savedDeepL,
    translationLanguages: { source: "es", target: "en" },
  }, {
    languages: async () => { throw new TypeError("offline"); },
  });
  assert.equal(get("choose-deepl")["aria-pressed"], "true");
  assert.deepEqual(languageRows(get, "source").map((row) => row.children[0].dataset.code), ["auto"]);
  assert.equal(languageRows(get, "target").length, 0);
  assert.equal(get("source").disabled, true);
  assert.equal(get("target").disabled, true);
  assert.equal(get("swap").disabled, true);
  assert.match(get("connection-status").textContent, /Could not reach the translation service/);
  assert.equal(get("setup-settings").hidden, false);
  assert.deepEqual(requests.map(({ url }) => url), [`${deeplApiFree}${deeplLanguagesPath}`]);
});

test("DeepL API can be configured while another provider is active", async () => {
  const { get, requests, settings, permissionRequests } = await openPopup({
    translationProvider: "deeplFree",
    translationLanguages: { source: "es", target: "en" },
  });
  get("open-settings").listeners.click();
  assert.equal(get("deepl-settings").hidden, false);
  assert.equal(get("credentials").disabled, false);
  assert.equal(get("choose-deeplFree")["aria-pressed"], "true");
  assert.equal(get("setup-settings").hidden, true);
  assert.match(get("account-status").textContent, /Choose Free or Pro/);

  get("endpoint").value = "pro";
  get("key").value = "deepl-secret";
  get("key-form").listeners.submit({ preventDefault() {} });
  await waitFor(() => /DeepL API key configured/.test(get("account-status").textContent));
  assert.equal(permissionRequests.length, 1);
  assert.deepEqual(Array.from(permissionRequests[0].origins), [`${deeplApiPro}/*`]);
  assert.deepEqual(requests.map(({ url }) => url), [`${deeplApiPro}/v2/usage`, `${deeplApiPro}${deeplLanguagesPath}`]);
  for (const { options } of requests) {
    assert.equal(header(options, "authorization"), "DeepL-Auth-Key deepl-secret");
    assert.equal(options.redirect, "error");
    assert.equal(options.body, undefined);
  }
  assert.equal(settings.deeplApiSettings.endpoint, "pro");
  assert.equal(settings.deeplApiSettings.key, "deepl-secret");
  assert.equal(settings.deeplApiSettings.usage.limit, 500000);
  assert.equal(get("key").value, "");
  assert.equal(get("credentials").disabled, false);
  assert.equal(get("setup-settings").hidden, true);
  assert.equal(settings.translationProvider, "deeplFree");
  assert.equal(get("connection-status").textContent, "");
  get("close-settings").listeners.click();
  await selectProvider(get, "deepl");

  get("input").value = "Hello";
  get("input").listeners.input();
  await get("translate").listeners.click();
  assert.equal(get("output").value, "Hola");
  assert.equal(requests.at(-1).url, `${deeplApiPro}/v2/translate`);
  assert.equal(header(requests.at(-1).options, "authorization"), "DeepL-Auth-Key deepl-secret");

  get("open-settings").listeners.click();
  get("remove-key").listeners.click();
  await waitFor(() => /Choose Free or Pro/.test(get("account-status").textContent));
  assert.equal(get("setup-settings").hidden, false);
  assert.equal("deeplApiSettings" in settings, false);
  assert.equal(requests.length, 3);
});

test("a saved DeepL connection is checked on opening settings with Google active", async () => {
  const { get, requests } = await openPopup({ deeplApiSettings: savedDeepL });
  assert.equal(requests.length, 0);
  get("open-settings").listeners.click();
  await waitFor(() => !get("credentials").disabled);
  assert.deepEqual(requests.map(({ url }) => url), [`${deeplApiFree}${deeplLanguagesPath}`]);
  assert.match(get("account-status").textContent, /DeepL API key configured/);
  assert.equal(get("choose-google")["aria-pressed"], "true");
  assert.equal(get("connection-status").textContent, "");
});

test("a pending DeepL key change does not block Google translation or show its error in the translator", async () => {
  let finishKeyChange;
  const { get, advance, settings } = await openPopup({ deeplApiSettings: savedDeepL }, {
    usage: () => new Promise((resolve) => { finishKeyChange = resolve; }),
  });
  get("open-settings").listeners.click();
  await waitFor(() => !get("credentials").disabled);
  get("endpoint").value = "pro";
  get("key").value = "deepl-secret";
  get("key-form").listeners.submit({ preventDefault() {} });
  await waitFor(() => Boolean(finishKeyChange));
  get("close-settings").listeners.click();
  get("input").value = "Hello";
  get("input").listeners.input();
  await advance(500);
  await waitFor(() => get("output").value === "Hola");

  finishKeyChange(Response.json({ error: "credentials" }, { status: 403 }));
  await waitFor(() => get("account-status").dataset.tone === "error");
  assert.deepEqual(settings.deeplApiSettings, savedDeepL);
  assert.equal(get("status").dataset.tone, "success");
  assert.equal(get("output").value, "Hola");
});

test("a DeepL API key is not sent or stored when endpoint access is denied", async () => {
  const { get, requests, settings, permissionRequests } = await openPopup({
    translationProvider: "deepl",
  }, {
    permissionsRequest: async () => false,
  });
  get("endpoint").value = "free";
  get("key").value = "deepl-secret";
  get("key-form").listeners.submit({ preventDefault() {} });
  await waitFor(() => get("account-status").dataset.tone === "error");
  assert.match(get("account-status").textContent, /Allow access to the selected DeepL API endpoint/);
  assert.equal("deeplApiSettings" in settings, false);
  assert.equal(requests.length, 0);
  assert.equal(permissionRequests.length, 1);
  assert.equal(permissionRequests[0].type, "request");
  assert.deepEqual(Array.from(permissionRequests[0].origins), [`${deeplApiFree}/*`]);
});

test("DeepL API translation errors are shown in the popup", async () => {
  const { get } = await openPopup({
    translationProvider: "deepl",
    deeplApiSettings: savedDeepL,
    translationLanguages: { source: "en", target: "es" },
  }, {
    deeplApi: async () => new Response(null, { status: 456 }),
  });
  get("input").value = "Hello";
  get("input").listeners.input();
  await get("translate").listeners.click();
  assert.match(get("status").textContent, /DeepL API quota has been reached/);
  assert.equal(get("status").dataset.tone, "error");
  assert.equal(get("output").value, "");
});

test("the DeepL usage meter and settings share the official reading, including after a failed refresh", async () => {
  let finishUsage;
  const { get, requests, settings } = await openPopup({
    language: "es", translationProvider: "deepl", deeplApiSettings: savedDeepL,
  }, {
    usage: () => new Promise((resolve) => { finishUsage = resolve; }),
  });
  const usageCalls = () => requests.filter(({ url }) => url === `${deeplApiFree}/v2/usage`);
  assert.equal(get("usage-meter").hidden, false);
  assert.equal(usageCalls().length, 0);

  get("usage-details").showPopover();
  await waitFor(() => Boolean(finishUsage));
  assert.match(get("usage-details-status").textContent, /Consultando uso/);
  get("open-settings").listeners.click();
  assert.equal(get("usage-details").open, false);
  assert.equal(get("usage-meter").hidden, true);
  assert.equal(get("usage-settings").hidden, false);
  assert.equal(usageCalls().length, 1);
  assert.equal(header(usageCalls()[0].options, "authorization"), `DeepL-Auth-Key ${savedDeepL.key}`);
  finishUsage(Response.json({ character_count: 452180, character_limit: 500000 }));
  await waitFor(() => !get("usage-settings-refresh").disabled);
  assert.equal(get("usage-settings-count").textContent, "452.180 / 500.000 caracteres usados");
  assert.equal(get("usage-settings-remaining").textContent, "47.820 caracteres disponibles");
  assert.equal(get("usage-meter").dataset.level, "warning");
  assert.equal(settings.deeplApiSettings.usage.used, 452180);

  get("close-settings").listeners.click();
  get("usage-details").showPopover();
  assert.equal(usageCalls().length, 1);
  assert.equal(get("usage-details-count").textContent, get("usage-settings-count").textContent);
  assert.match(get("usage-meter")["aria-label"], /90\s*%/);
  const lastChecked = get("usage-details-updated").textContent;
  finishUsage = undefined;
  get("usage-details-refresh").listeners.click();
  await waitFor(() => Boolean(finishUsage));
  finishUsage(new Response(null, { status: 503 }));
  await waitFor(() => /última lectura/.test(get("usage-details-status").textContent));
  assert.equal(get("usage-details-updated").textContent, lastChecked);
  assert.equal(get("usage-details-progress").value, 452180 / 500000);

  await selectProvider(get, "deeplFree");
  get("open-settings").listeners.click();
  assert.equal(get("usage-meter").hidden, true);
  assert.equal(get("usage-settings").hidden, true);
  assert.equal(usageCalls().length, 2);
});

test("a saved Pro reading without a cost limit shows usage without a quota bar", async () => {
  const { get, requests } = await openPopup({
    translationProvider: "deepl",
    deeplApiSettings: {
      endpoint: "pro", key: savedDeepL.key,
      usage: { used: 724680, limit: 1000000000000, checkedAt: Date.now() },
    },
  });
  get("usage-details").showPopover();
  assert.equal(get("usage-details-count").textContent, "724,680 characters used · No spending limit set");
  assert.equal(get("usage-details-progress").hidden, true);
  assert.equal(get("usage-details-remaining").hidden, true);
  assert.deepEqual(requests.map(({ url }) => url), [`${deeplApiPro}${deeplLanguagesPath}`]);
});

test("removing a DeepL key updates other windows and prevents an older validation from restoring it", async () => {
  const settings = {
    translationProvider: "deepl",
    deeplApiSettings: { ...savedDeepL, usage: { used: 20, limit: 500000, checkedAt: Date.now() } },
  };
  const events = storageEvents();
  let completeValidation;
  let completeTranslation;
  const first = await openPopup(settings, { storageEvents: events });
  const second = await openPopup(settings, {
    storageEvents: events,
    usage: () => new Promise((resolve) => { completeValidation = resolve; }),
    deeplApi: () => new Promise((resolve) => { completeTranslation = resolve; }),
  });

  second.get("input").value = "Hello";
  second.get("input").listeners.input();
  const translating = second.get("translate").listeners.click();
  await waitFor(() => Boolean(completeTranslation));
  const request = second.requests.at(-1);
  second.get("open-settings").listeners.click();
  second.get("key").value = "replacement-key";
  second.get("key-form").listeners.submit({ preventDefault() {} });
  await waitFor(() => Boolean(completeValidation));

  first.get("open-settings").listeners.click();
  first.get("remove-key").listeners.click();
  await waitFor(() => second.get("remove-key").disabled && request.options.signal.aborted);
  assert.match(second.get("connection-status").textContent, /Configure a DeepL API key/);

  completeTranslation(Response.json({ translations: [{ text: "Hola", detected_source_language: "EN" }] }));
  await translating;
  assert.equal(second.get("output").value, "");
  completeValidation(Response.json({ character_count: 0, character_limit: 500000 }));
  await waitFor(() => /changed in another window/.test(second.get("account-status").textContent));
  assert.equal("deeplApiSettings" in settings, false);
  assert.equal(second.get("translate").disabled, true);
});

test("the popup follows the launcher language and ignores other extensions", async () => {
  const overrides = { launcherLanguage: "es" };
  const ui = await openPopup({ language: "en" }, overrides);
  assert.equal(ui.get("language").value, "es");
  assert.equal(ui.get("language").disabled, true);
  assert.equal(ui.get("launcher-language").hidden, false);
  assert.match(ui.get("status").textContent, /Introduce texto/);
  assert.equal(ui.get("open-settings")["aria-label"], "Ajustes");
  assert.equal(ui.get("open-settings").title, "Ajustes");
  assert.equal(ui.get("close-settings")["aria-label"], "Volver a la traducción");
  assert.equal(ui.get("close-settings").title, "Volver a la traducción");

  assert.equal(ui.receiveLauncherMessage({ type: "jk:language-changed" }, "unrelated"), undefined);
  assert.match(ui.get("status").textContent, /Introduce texto/);
  overrides.launcherLanguage = "en";
  assert.deepEqual(
    { ...ui.receiveLauncherMessage({ type: "jk:language-changed" }, "djcfkocpgemefcpggkbdpdclbegblcme") },
    { ok: true },
  );
  await waitFor(() => /Enter text to get started/.test(ui.get("status").textContent));
  assert.equal(ui.get("language").value, "en");
  assert.equal(ui.get("open-settings")["aria-label"], "Settings");
  assert.equal(ui.get("open-settings").title, "Settings");
  assert.equal(ui.get("close-settings")["aria-label"], "Back to translation");
  assert.equal(ui.get("close-settings").title, "Back to translation");
});
