const assert = require("node:assert/strict");
const { mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { request } = require("node:http");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { once } = require("node:events");
const { test } = require("node:test");

test("the local service validates keys before replacing them and respects DeepL limits", async (t) => {
  const { createTranslationServer } = await import("../services/translate/server.mjs");
  const directory = mkdtempSync(join(tmpdir(), "jk-translate-test-"));
  const calls = [];
  let translateStatus = 200;
  let revoked = false;
  const mockDeepL = async (url, options) => {
    calls.push({ url, ...options });
    if (options.headers.Authorization.endsWith("rejected") ||
        (revoked && options.headers.Authorization.endsWith("accepted"))) {
      return Response.json({ message: "Forbidden" }, { status: 403 });
    }
    if (url.endsWith("/v2/usage")) return Response.json({ character_count: 0, character_limit: 10 });
    if (url.includes("/v3/languages")) {
      return Response.json([
        { lang: "en", usable_as_source: true },
        { lang: "es", usable_as_source: true, usable_as_target: true },
      ]);
    }
    if (translateStatus !== 200) {
      return Response.json({}, { status: translateStatus, headers: { "Retry-After": "90" } });
    }
    return Response.json({ translations: [{ text: "Hola", detected_source_language: "EN" }] });
  };
  let server = createTranslationServer(directory, mockDeepL);
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    rmSync(directory, { recursive: true, force: true });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const token = readFileSync(join(directory, "pairing-token"), "utf8");

  function local(method, path, body, credential = token, headers = {}) {
    return new Promise((resolve, reject) => {
      const req = request({
        hostname: "127.0.0.1",
        port: server.address().port,
        method,
        path,
        headers: {
          Host: "127.0.0.1:8787",
          Authorization: `Bearer ${credential}`,
          "Content-Type": "application/json",
          ...headers,
        },
      }, async (response) => {
        const chunks = [];
        for await (const chunk of response) chunks.push(chunk);
        resolve({ status: response.statusCode, headers: response.headers, body: JSON.parse(Buffer.concat(chunks)) });
      });
      req.on("error", reject);
      req.end(body && JSON.stringify(body));
    });
  }

  assert.equal((await local("GET", "/status", null, "invalid")).status, 401);
  assert.equal((await local("GET", "/status", null, token, { Host: "wrong.test" })).status, 403);
  assert.equal((await local("GET", "/status", null, token, { Origin: "https://wrong.test" })).status, 403);
  assert.equal((await local("PUT", "/key", { key: "accepted", endpoint: "free" })).status, 200);
  assert.equal(calls[0].url, "https://api-free.deepl.com/v2/usage");
  assert.equal((await local("PUT", "/key", { key: "rejected", endpoint: "pro" })).status, 403);
  assert.equal(calls.at(-1).url, "https://api.deepl.com/v2/usage");
  const translation = { text: "Hello", source: "auto", target: "es" };
  assert.deepEqual((await local("POST", "/translate", translation)).body, { text: "Hola", detected: "en" });
  assert.deepEqual(JSON.parse(calls.at(-1).body), { text: ["Hello"], target_lang: "ES" });
  assert.equal(calls.at(-1).headers.Authorization, "DeepL-Auth-Key accepted");

  await new Promise((resolve) => server.close(resolve));
  revoked = true;
  server = createTranslationServer(directory, mockDeepL);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const revokedStatus = await local("GET", "/status");
  assert.equal(revokedStatus.status, 200);
  assert.deepEqual(revokedStatus.body, { endpoint: "free", languages: null, issue: "credentials" });
  assert.equal((await local("PUT", "/key", { key: "replacement", endpoint: "pro" })).status, 200);
  assert.equal((await local("POST", "/translate", translation)).status, 200);

  translateStatus = 456;
  assert.equal((await local("POST", "/translate", translation)).body.error, "quota");
  translateStatus = 429;
  assert.equal((await local("POST", "/translate", translation)).body.retryAfter, 90);
  const numberOfCalls = calls.length;
  const limited = await local("POST", "/translate", translation);
  assert.equal(limited.status, 429);
  assert.ok(limited.body.retryAfter > 0 && limited.body.retryAfter <= 90);
  assert.equal(limited.headers["retry-after"], String(limited.body.retryAfter));
  assert.equal(calls.length, numberOfCalls);
  assert.equal((await local("DELETE", "/key")).body.endpoint, null);
  assert.equal(JSON.parse(readFileSync(join(directory, "deepl.json"), "utf8")), null);
});
