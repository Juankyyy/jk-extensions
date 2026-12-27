import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const host = "127.0.0.1:8787";
const extensionOrigin = "chrome-extension://jlnolmpmgkbadhhjfgkcdkmhooaelbfd";
const endpoints = new Map([
  ["free", "https://api-free.deepl.com"],
  ["pro", "https://api.deepl.com"],
]);
const languageCode = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i;

function failure(status, code, retryAfter) {
  return Object.assign(new Error(code), { status, code, retryAfter });
}

async function readBody(request) {
  if (request.headers["content-type"] !== "application/json") {
    throw failure(400, "unsupported");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 32768) throw failure(413, "tooLong");
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString());
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {
    // Treat malformed JSON like other invalid requests.
  }
  throw failure(400, "unsupported");
}

export function createTranslationServer(directory, requestDeepL = fetch) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const tokenPath = join(directory, "pairing-token");
  try {
    writeFileSync(tokenPath, randomBytes(32).toString("hex"), { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  const token = readFileSync(tokenPath, "utf8").trim();
  if (!/^[a-f0-9]{64}$/.test(token)) throw new Error("Invalid pairing-token file.");
  const authorization = Buffer.from(`Bearer ${token}`);
  const settingsPath = join(directory, "deepl.json");
  let settings = null;
  try {
    settings = JSON.parse(readFileSync(settingsPath, "utf8"));
    if (settings !== null && (!endpoints.has(settings?.endpoint) || typeof settings.key !== "string")) {
      throw new Error("Invalid DeepL settings file.");
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  let revision = 0;
  let languages = null;
  let translating = false;
  let retryAt = 0;

  function save(nextSettings, nextLanguages) {
    const temporary = `${settingsPath}.${randomBytes(8).toString("hex")}.tmp`;
    writeFileSync(temporary, JSON.stringify(nextSettings), { flag: "wx", mode: 0o600 });
    try {
      renameSync(temporary, settingsPath);
    } catch (error) {
      // Remove a failed replacement without touching the previous settings.
      try { rmSync(temporary); } catch {}
      throw error;
    }
    settings = nextSettings;
    languages = nextLanguages;
    revision++;
  }

  async function deepl(account, path, body) {
    let response;
    try {
      response = await requestDeepL(`${endpoints.get(account.endpoint)}${path}`, {
        method: body ? "POST" : "GET",
        headers: { Authorization: `DeepL-Auth-Key ${account.key}`, "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      });
      if (response.ok) return await response.json();
    } catch (error) {
      if (error.name === "TimeoutError" || error.name === "AbortError") throw failure(504, "timeout");
      throw failure(502, "unavailable");
    }
    if (response.status === 403 || response.status === 401) throw failure(403, "credentials");
    if (response.status === 456) throw failure(456, "quota");
    if (response.status === 413) throw failure(413, "tooLong");
    if (response.status === 400) throw failure(400, "unsupported");
    if ([429, 529].includes(response.status) || (response.status === 503 && response.headers.has("retry-after"))) {
      const header = response.headers.get("retry-after") || "";
      const until = /^\d+$/.test(header) ? Date.now() + Number(header) * 1000 : Date.parse(header);
      retryAt = Math.max(retryAt, Date.now() + 30000, until || 0);
      throw failure(429, "rateLimit", Math.ceil((retryAt - Date.now()) / 1000));
    }
    throw failure(502, "unavailable");
  }

  async function getLanguages(account) {
    const result = await deepl(account, "/v3/languages?resource=translate_text");
    if (!Array.isArray(result)) throw failure(502, "unavailable");
    const valid = result.filter((entry) => typeof entry?.lang === "string" && languageCode.test(entry.lang));
    const source = valid.filter((entry) => entry.usable_as_source === true).map((entry) => entry.lang.toLowerCase());
    const target = valid.filter((entry) => entry.usable_as_target === true).map((entry) => entry.lang.toLowerCase());
    if (!source.length || !target.length) throw failure(502, "unavailable");
    return { source, target };
  }

  function state() {
    return { endpoint: settings?.endpoint ?? null, languages };
  }

  async function route(request) {
    const route = `${request.method} ${request.url}`;
    if (route === "DELETE /key") {
      save(null, null);
      return state();
    }
    if (route === "GET /status") {
      if (settings && !languages) {
        const currentRevision = revision;
        try {
          if (Date.now() < retryAt) throw failure(429, "rateLimit", Math.ceil((retryAt - Date.now()) / 1000));
          const available = await getLanguages(settings);
          if (revision === currentRevision) languages = available;
        } catch (error) {
          if (revision === currentRevision && !languages) {
            return { ...state(), issue: error.status ? error.code : "unavailable", retryAfter: error.retryAfter };
          }
        }
      }
      return state();
    }
    if (Date.now() < retryAt) throw failure(429, "rateLimit", Math.ceil((retryAt - Date.now()) / 1000));
    if (route === "PUT /key") {
      const currentRevision = revision;
      const { endpoint, key } = await readBody(request);
      if (!endpoints.has(endpoint) || typeof key !== "string" || !/^[!-~]{1,256}$/.test(key)) {
        throw failure(400, "credentials");
      }
      const candidate = { endpoint, key };
      const usage = await deepl(candidate, "/v2/usage");
      if (!Number.isFinite(usage?.character_count) || !Number.isFinite(usage?.character_limit)) {
        throw failure(502, "unavailable");
      }
      const available = await getLanguages(candidate);
      if (revision !== currentRevision) throw failure(409, "conflict");
      save(candidate, available);
      return state();
    }
    if (route === "POST /translate") {
      if (!settings) throw failure(409, "missingKey");
      const { text, source, target } = await readBody(request);
      if (typeof text !== "string" || !text.trim()) throw failure(400, "unsupported");
      if ([...text].length > 5000) throw failure(413, "tooLong");
      if (!settings) throw failure(409, "missingKey");
      if (!languages?.target.includes(target) || (source !== "auto" && !languages?.source.includes(source))) {
        throw failure(400, "unsupported");
      }
      if (translating) throw failure(429, "rateLimit");
      translating = true;
      try {
        const payload = { text: [text], target_lang: target.toUpperCase() };
        if (source !== "auto") payload.source_lang = source.toUpperCase();
        const result = (await deepl(settings, "/v2/translate", payload))?.translations?.[0];
        if (typeof result?.text !== "string") throw failure(502, "unavailable");
        return { text: result.text, detected: result.detected_source_language?.toLowerCase() };
      } finally {
        translating = false;
      }
    }
    throw failure(404, "unsupported");
  }

  return createServer(async (request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.setHeader("Cache-Control", "no-store");
    try {
      const origin = request.headers.origin;
      if (request.headers.host !== host || (origin && origin !== extensionOrigin)) {
        throw failure(403, "invalidToken");
      }
      const received = Buffer.from(request.headers.authorization ?? "");
      if (received.length !== authorization.length || !timingSafeEqual(received, authorization)) {
        throw failure(401, "invalidToken");
      }
      response.end(JSON.stringify(await route(request)));
    } catch (error) {
      response.statusCode = error.status ?? 500;
      if (error.retryAfter) response.setHeader("Retry-After", String(error.retryAfter));
      response.end(JSON.stringify({ error: error.status ? error.code : "unavailable", retryAfter: error.retryAfter }));
    }
    request.resume();
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const directory = resolve(process.argv[2] ?? join(homedir(), ".jk-translate"));
  const server = createTranslationServer(directory);
  server.listen(8787, "127.0.0.1", () => {
    console.log(`JK Translate service listening on http://${host}. Pairing token: ${join(directory, "pairing-token")}`);
  });
}
