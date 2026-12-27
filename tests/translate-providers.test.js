const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const providerSource = readFileSync(join(__dirname, "../extensions/translate/popup/providers.js"), "utf8")
  .replace(/^export /gm, "");
const googleKeyUrl = "https://translate.googleapis.com/_/translate_http/_/js/k=translate_http.tr.en_US.YusFYy3P_ro.O/am=AAg/d=1/exm=el_conf/ed=1/rs=AN8SPfq1Hb8iJRleQqQc8zhdzXmF9E56eQ/m=el_main";
const googleTranslateUrl = "https://translate-pa.googleapis.com/v1/translateHtml";
const deeplFreeUrl = "https://oneshot-free.www.deepl.com/v1/translate";
const fallbackKey = "AIzaSyATBXajvzQLTDHEQbcpq0Ihe0vWDHmO520";

function load(fetchImpl, options = {}) {
  const context = {
    fetch: fetchImpl,
    AbortSignal,
    AbortController,
    Response,
    setTimeout,
    clearTimeout,
    Date,
    URL,
    console,
  };
  const api = vm.runInNewContext(`${providerSource}\n({ createDirectProviders, splitText })`, context);
  return { splitText: api.splitText, providers: api.createDirectProviders({ fetch: fetchImpl, ...options }) };
}

function header(options, name) {
  const wanted = name.toLowerCase();
  return Object.entries(options.headers ?? {}).find(([key]) => key.toLowerCase() === wanted)?.[1];
}

test("long text is split without losing characters or exceeding the provider limit", () => {
  const { splitText } = load(async () => { throw new Error("unused"); });
  const samples = [
    "Hello world. ".repeat(100),
    "line one\nline two\n" + "x".repeat(1700),
    "  " + "a".repeat(900) + " " + "b".repeat(700),
    "😀".repeat(700),
    "Short text.",
  ];
  for (const text of samples) {
    for (const limit of [800, 1500]) {
      const parts = splitText(text, limit);
      assert.equal(parts.map((part) => part.text + part.separator).join(""), text);
      assert.ok(parts.every((part) => part.text.length <= limit));
    }
  }
});

test("only the official DeepL API hosts need optional access", () => {
  const manifest = require("../extensions/translate/manifest.json");
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.deepEqual(manifest.host_permissions, [
    "https://translate-pa.googleapis.com/*",
    "https://translate.googleapis.com/*",
    "https://oneshot-free.www.deepl.com/*",
  ]);
  assert.deepEqual(manifest.optional_host_permissions, ["https://api-free.deepl.com/*", "https://api.deepl.com/*"]);
});

test("Google Translate sends direct requests with the fallback key and no authorization", async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (url === googleTranslateUrl) return Response.json([["<pre>Hola</pre>"], ["en"]]);
    throw new Error(`Unexpected URL: ${url}`);
  };
  const { providers } = load(fetchImpl);
  const result = await providers.google.translate({
    text: "Hello & <world>", source: "en", target: "es", signal: new AbortController().signal,
  });
  assert.deepEqual({ ...result }, { text: "Hola", detected: "en" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, googleTranslateUrl);
  assert.equal(calls[0].options.method, "POST");
  assert.equal(header(calls[0].options, "x-goog-api-key"), fallbackKey);
  assert.equal(header(calls[0].options, "content-type"), "application/json+protobuf");
  assert.equal(calls[0].options.credentials, "omit");
  assert.equal(calls[0].options.cache, "no-store");
  assert.equal(calls[0].options.redirect, "error");
  assert.equal(header(calls[0].options, "authorization"), undefined);
  assert.deepEqual(JSON.parse(calls[0].options.body), [
    [["<pre>Hello &amp; &lt;world&gt;</pre>"], "en", "es"],
    "te",
  ]);

  await providers.google.translate({ text: "Again", source: "auto", target: "es" });
  assert.equal(calls.length, 2);
  assert.equal(calls.filter(({ url }) => url === googleKeyUrl).length, 0);
});

test("Google response markup is decoded", async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (url === googleTranslateUrl) {
      return Response.json([["<pre><b>Hola &amp; adi&#243;s</b><i>Bye</i></pre>"], ["en"]]);
    }
    throw new Error(`Unexpected URL: ${url}`);
  };
  const { providers } = load(fetchImpl);
  const result = await providers.google.translate({ text: "Bye", source: "en", target: "es" });
  assert.deepEqual({ ...result }, { text: "Hola & adiós", detected: "en" });
  assert.equal(header(calls[0].options, "x-goog-api-key"), fallbackKey);
  assert.equal(header(calls[0].options, "authorization"), undefined);
});

test("Google refreshes its web key once when the fallback key is rejected", async () => {
  let keyFetches = 0;
  let translations = 0;
  const calls = [];
  const webKey = "A".repeat(39);
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (url === googleKeyUrl) {
      keyFetches++;
      return new Response(`{"x-goog-api-key":"${webKey}"}`, { status: 200 });
    }
    if (url === googleTranslateUrl) {
      translations++;
      const used = header(options, "x-goog-api-key");
      return used === fallbackKey
        ? new Response("", { status: 403 })
        : Response.json([["<pre>Hola</pre>"], ["en"]]);
    }
    throw new Error(`Unexpected URL: ${url}`);
  };
  const { providers } = load(fetchImpl);
  assert.deepEqual({ ...await providers.google.translate({ text: "Hello", source: "en", target: "es" }) }, {
    text: "Hola", detected: "en",
  });
  assert.equal(keyFetches, 1);
  assert.equal(translations, 2);
  assert.deepEqual(calls.map(({ url }) => url), [googleTranslateUrl, googleKeyUrl, googleTranslateUrl]);
  assert.equal(calls[1].options.cache, "reload");
  assert.equal(header(calls[2].options, "x-goog-api-key"), webKey);

  await providers.google.translate({ text: "Again", source: "en", target: "es" });
  assert.equal(keyFetches, 1);
  assert.equal(translations, 3);
  assert.equal(header(calls.at(-1).options, "x-goog-api-key"), webKey);
});

test("Google chunks long input, maps language codes, and reports upstream failures", async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (url === googleKeyUrl) return new Response(`{"x-goog-api-key":"${"A".repeat(39)}"}`, { status: 200 });
    if (url === googleTranslateUrl) {
      const html = JSON.parse(options.body)[0][0][0];
      const text = html.replace(/^<pre>|<\/pre>$/g, "");
      return Response.json([[`<pre>${text.toUpperCase()}</pre>`], ["en"]]);
    }
    throw new Error(`Unexpected URL: ${url}`);
  };
  const { providers } = load(fetchImpl);
  const input = "First sentence. " + "a".repeat(900) + "\nSecond line.";
  const result = await providers.google.translate({
    text: input, source: "prs", target: "es-MX",
  });
  assert.equal(result.text, input.toUpperCase());
  const translationCalls = calls.filter(({ url }) => url === googleTranslateUrl);
  assert.equal(translationCalls.length, 3);
  assert.equal(JSON.parse(translationCalls[0].options.body)[0][1], "fa-AF");
  assert.equal(JSON.parse(translationCalls[0].options.body)[0][2], "es");

  for (const [status, code, retryAfter] of [
    [429, "rateLimit", 30],
    [400, "googleUnsupported", undefined],
    [500, "googleUnavailable", undefined],
  ]) {
    const failing = load(async (url) => {
      if (url === googleKeyUrl) return new Response(`{"x-goog-api-key":"${"A".repeat(39)}"}`, { status: 200 });
      return new Response("", { status, headers: status === 429 ? { "Retry-After": "30" } : {} });
    }).providers;
    await assert.rejects(
      failing.google.translate({ text: "Hello", source: "en", target: "es" }),
      (error) => error.message === code && error.retryAfter === retryAfter,
    );
  }

  const offline = load(async (url) => {
    if (url === googleKeyUrl) return new Response(`{"x-goog-api-key":"${"A".repeat(39)}"}`, { status: 200 });
    throw new TypeError("offline");
  }).providers;
  await assert.rejects(
    offline.google.translate({ text: "Hello", source: "en", target: "es" }),
    (error) => error.message === "network",
  );

  const bodyTimeout = load(async () => ({
    ok: true,
    status: 200,
    json: async () => { throw Object.assign(new Error("aborted"), { name: "AbortError" }); },
  })).providers;
  await assert.rejects(
    bodyTimeout.google.translate({ text: "Hello", source: "en", target: "es" }),
    (error) => error.message === "timeout",
  );
});

test("DeepL Experimental translates without a key, maps languages, and preserves long text", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    const body = JSON.parse(options.body);
    return Response.json({
      translations: [{ text: body.text[0], detected_source_language: "EN" }],
    });
  };
  const { providers } = load(fetchImpl);
  assert.deepEqual({ ...await providers.deeplFree.translate({ text: "Hello", source: "auto", target: "es" }) }, {
    text: "Hello", detected: "en",
  });
  assert.equal(calls[0].url, deeplFreeUrl);
  assert.equal(calls[0].options.method, "POST");
  assert.equal(header(calls[0].options, "content-type"), "application/json");
  assert.equal(header(calls[0].options, "authorization"), undefined);
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    text: ["Hello"], target_lang: "es", usage_type: "translate",
  });

  await providers.deeplFree.translate({ text: "Hello", source: "en-us", target: "zh-hans" });
  assert.deepEqual(JSON.parse(calls[1].options.body), {
    text: ["Hello"], target_lang: "zh-Hans", usage_type: "translate", source_lang: "en-US",
  });
  await providers.deeplFree.translate({ text: "Hello", source: "zh-hant", target: "pt-br" });
  assert.deepEqual(JSON.parse(calls[2].options.body), {
    text: ["Hello"], target_lang: "pt-BR", usage_type: "translate", source_lang: "zh",
  });

  calls.length = 0;
  const input = "Hello world. " + "a".repeat(1600) + "\nEnd.";
  const result = await providers.deeplFree.translate({ text: input, source: "auto", target: "es" });
  assert.equal(result.text, input);
  assert.equal(calls.length, 3);
  assert.ok(calls.every(({ options }) => JSON.parse(options.body).text[0].length <= 1500));
  assert.ok(calls.every(({ options }) => !header(options, "authorization")));
});

test("DeepL Experimental reports limits, invalid requests, outages, network failures, and timeouts", async () => {
  for (const [status, code, retryAfter] of [
    [429, "rateLimit", 60],
    [400, "deeplFreeUnsupported", undefined],
    [500, "deeplFreeUnavailable", undefined],
  ]) {
    const { providers } = load(async () => new Response("", {
      status,
      headers: status === 429 ? { "Retry-After": "60" } : {},
    }));
    await assert.rejects(
      providers.deeplFree.translate({ text: "Hello", source: "en", target: "es" }),
      (error) => error.message === code && error.retryAfter === retryAfter,
    );
  }

  const invalid = load(async () => Response.json({ translations: [] })).providers;
  await assert.rejects(
    invalid.deeplFree.translate({ text: "Hello", source: "en", target: "es" }),
    (error) => error.message === "deeplFreeUnavailable",
  );

  const offline = load(async () => { throw new TypeError("offline"); }).providers;
  await assert.rejects(
    offline.deeplFree.translate({ text: "Hello", source: "en", target: "es" }),
    (error) => error.message === "network",
  );

  const slow = load((url, options) => new Promise((resolve, reject) => {
    options.signal.addEventListener("abort", () => reject(options.signal.reason));
  }), { timeout: 10 }).providers;
  await assert.rejects(
    slow.deeplFree.translate({ text: "Hello", source: "en", target: "es" }),
    (error) => error.message === "timeout",
  );

  const bodyTimeout = load(async () => ({
    ok: true,
    status: 200,
    json: async () => { throw Object.assign(new Error("aborted"), { name: "AbortError" }); },
  })).providers;
  await assert.rejects(
    bodyTimeout.deeplFree.translate({ text: "Hello", source: "en", target: "es" }),
    (error) => error.message === "timeout",
  );
});
