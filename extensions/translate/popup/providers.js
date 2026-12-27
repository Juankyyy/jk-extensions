const googleKeyUrl = "https://translate.googleapis.com/_/translate_http/_/js/k=translate_http.tr.en_US.YusFYy3P_ro.O/am=AAg/d=1/exm=el_conf/ed=1/rs=AN8SPfq1Hb8iJRleQqQc8zhdzXmF9E56eQ/m=el_main";
const googleTranslateUrl = "https://translate-pa.googleapis.com/v1/translateHtml";
const googleFallbackKey = "AIzaSyATBXajvzQLTDHEQbcpq0Ihe0vWDHmO520";
const deeplFreeUrl = "https://oneshot-free.www.deepl.com/v1/translate";
export const deeplApiEndpoints = new Map([
  ["free", "https://api-free.deepl.com"],
  ["pro", "https://api.deepl.com"],
]);
const deeplLanguageCode = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i;
export const deeplApiKeyPattern = /^[!-~]{1,256}$/;

const googleCodes = "ab,ace,ach,aa,af,sq,alz,am,ar,hy,as,av,awa,ay,az,ban,bal,bm,bci,ba,eu,btx,bts,bbc,be,bem,bn,bew,bho,bik,bs,br,bg,bua,yue,ca,ceb,ch,ce,ny,zh-CN,zh-TW,chk,cv,co,crh,crh-Latn,hr,cs,da,prs,dv,din,doi,dov,nl,dyu,dz,en,eo,et,ee,fo,fj,tl,fi,fon,fr,fr-CA,fy,fur,ff,gaa,gl,ka,de,el,gn,gu,ht,cnh,ha,haw,he,hil,hi,hmn,hu,hrx,iba,is,ig,ilo,id,iu-Latn,iu,ga,it,jam,ja,jv,kac,kl,kn,kr,pam,kk,kha,km,cgg,kg,rw,ktu,trp,kv,gom,ko,kri,ku,ckb,ky,lo,ltg,la,lv,lij,li,ln,lt,lmo,lg,luo,lb,mk,mad,mai,mak,mg,ms,ms-Arab,ml,mt,mam,gv,mi,mr,mh,mwr,mfe,chm,mni-Mtei,min,lus,mn,my,nhe,ndc-ZW,nr,new,ne,bm-Nkoo,no,nus,oc,or,om,os,pag,pap,ps,fa,pl,pt,pt-PT,pa,pa-Arab,qu,kek,rom,ro,rn,ru,se,sm,sg,sa,sat-Latn,sat,gd,nso,sr,st,crs,shn,sn,scn,szl,sd,si,sk,sl,so,es,su,sus,sw,ss,sv,ty,tg,ber-Latn,ber,ta,tt,te,tet,th,bo,ti,tiv,tpi,to,lua,ts,tn,tcy,tum,tr,tk,tyv,ak,udm,uk,ur,ug,uz,ve,vec,vi,war,cy,wo,xh,sah,yi,yo,yua,zap,zu".split(",");
const deeplFreeCodes = [
  "ar", "bg", "cs", "da", "de", "el", "en-gb", "en-us", "es", "es-419", "et",
  "fi", "fr", "he", "hu", "id", "it", "ja", "ko", "lt", "lv", "nb", "nl", "pl",
  "pt-br", "pt-pt", "ro", "ru", "sk", "sl", "sv", "tr", "uk", "vi", "zh-hans",
  "zh-hant",
];
const deeplFreeSourceCodes = ["auto", "en", "pt", "zh", ...deeplFreeCodes];
const googleLanguages = { source: ["auto", ...googleCodes], target: googleCodes };
const deeplFreeLanguages = { source: deeplFreeSourceCodes, target: deeplFreeCodes };
const googleCodeReplacements = { prs: "fa-AF", "es-MX": "es" };
const deeplTargetCodes = {
  "en-gb": "en-GB",
  "en-us": "en-US",
  "es-419": "es-419",
  "pt-br": "pt-BR",
  "pt-pt": "pt-PT",
  "zh-hans": "zh-Hans",
  "zh-hant": "zh-Hant",
};
const deeplSourceCodes = { ...deeplTargetCodes, "zh-hans": "zh", "zh-hant": "zh" };
const htmlEscapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function issue(message, retryAfter) {
  return Object.assign(new Error(message), retryAfter ? { retryAfter } : {});
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => htmlEscapes[character]);
}

function fromCodePoint(value) {
  try {
    return Number.isInteger(value) && value >= 0 && value <= 0x10ffff ? String.fromCodePoint(value) : "";
  } catch {
    return "";
  }
}

function unescapeHtml(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, code) => {
    const name = code.toLowerCase();
    if (name === "amp") return "&";
    if (name === "lt") return "<";
    if (name === "gt") return ">";
    if (name === "quot") return '"';
    if (name === "apos") return "'";
    if (name.startsWith("#x")) return fromCodePoint(Number.parseInt(name.slice(2), 16));
    if (name.startsWith("#")) return fromCodePoint(Number.parseInt(name.slice(1), 10));
    return entity;
  });
}

function retryAfter(response) {
  const header = response.headers?.get("Retry-After") ?? "";
  if (/^\d+$/.test(header)) {
    const seconds = Number(header);
    if (seconds > 0) return seconds;
  }
  const date = Date.parse(header);
  if (Number.isFinite(date)) {
    const seconds = Math.ceil((date - Date.now()) / 1000);
    if (seconds > 0) return seconds;
  }
  return undefined;
}

function parseGoogleTranslation(value) {
  let result = value.replace(/^<pre[^>]*>/i, "").replace(/<\/pre>\s*$/i, "");
  if (/<b>/i.test(result)) {
    const sentences = [...result.matchAll(/<b>([\s\S]*?)(?=<i>|<\/b>)/gi)].map((match) => match[1]);
    if (sentences.length) result = sentences.join(" ");
  }
  return unescapeHtml(result.replace(/<[^>]*>/g, ""));
}

function googleCode(code) {
  return googleCodeReplacements[code] ?? code;
}

function deeplTargetCode(code) {
  return deeplTargetCodes[code] ?? code;
}

function deeplSourceCode(code) {
  return deeplSourceCodes[code] ?? deeplTargetCode(code);
}

export function splitText(text, limit) {
  const parts = [];
  let rest = text;
  while (rest.length > limit) {
    let cut = -1;
    const head = rest.slice(0, limit);
    const newline = head.lastIndexOf("\n");
    if (newline > 0) cut = newline;
    if (cut <= 0) {
      const sentences = [...head.matchAll(/[.!?。！？…](?=\s)/g)];
      if (sentences.length) cut = sentences.at(-1).index + 1;
    }
    if (cut <= 0) {
      for (let index = limit - 1; index > 0; index--) {
        if (/\s/.test(rest[index])) {
          cut = index;
          break;
        }
      }
    }
    if (cut <= 0) {
      cut = limit;
      const leading = rest.charCodeAt(cut - 1);
      if (leading >= 0xd800 && leading <= 0xdbff) cut--;
      if (cut <= 0) cut = limit;
    }
    let end = cut;
    while (end < rest.length && /\s/.test(rest[end])) end++;
    const chunk = rest.slice(0, cut);
    const separator = rest.slice(cut, end);
    if (chunk) parts.push({ text: chunk, separator });
    rest = rest.slice(end);
  }
  if (rest) parts.push({ text: rest, separator: "" });
  return parts;
}

async function translateParts(parts, translateChunk, signal) {
  let text = "";
  let detected = null;
  for (const part of parts) {
    if (!part.text.trim()) {
      text += part.text + part.separator;
      continue;
    }
    const result = await translateChunk(part.text, signal);
    text += result.text + part.separator;
    detected ??= result.detected ?? null;
  }
  return { text, detected };
}

export function createDirectProviders({
  fetch: fetchImpl = (...args) => globalThis.fetch(...args),
  now = Date.now,
  timeout = 12000,
} = {}) {
  let googleKey = googleFallbackKey;
  let googleKeyExpiry = Infinity;
  let googleKeyRequest = null;

  async function fetchWithTimeout(url, options = {}, signal) {
    const deadline = AbortSignal.timeout(timeout);
    const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
    const { cache = "no-store", ...requestOptions } = options;
    try {
      return await fetchImpl(url, {
        ...requestOptions,
        signal: combined,
        credentials: "omit",
        cache,
        redirect: "error",
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      if (error?.name === "TimeoutError" || error?.name === "AbortError") throw issue("timeout");
      throw issue("network");
    }
  }

  async function readJson(response, signal) {
    try {
      return await response.json();
    } catch (error) {
      if (signal?.aborted) throw error;
      if (error?.name === "TimeoutError" || error?.name === "AbortError") throw issue("timeout");
      return null;
    }
  }

  async function loadGoogleKey(signal, force) {
    let key = googleFallbackKey;
    let fallback = true;
    try {
      const response = await fetchWithTimeout(googleKeyUrl, {
        cache: force ? "reload" : "default",
      }, signal);
      if (response.ok) {
        const source = await response.text();
        const match = source.match(/['"]x-goog-api-key['"]\s*:\s*['"]([\w-]{39})['"]/i);
        if (match) {
          key = match[1];
          fallback = false;
        }
      }
    } catch (error) {
      if (signal?.aborted) throw error;
    }
    googleKey = key;
    googleKeyExpiry = now() + (fallback ? 60 * 1000 : 20 * 60 * 1000);
    return key;
  }

  function getGoogleKey(force, signal) {
    if (!force && googleKey && now() < googleKeyExpiry) return Promise.resolve(googleKey);
    if (!force && googleKeyRequest) return googleKeyRequest;
    googleKeyRequest = loadGoogleKey(signal, force).finally(() => {
      googleKeyRequest = null;
    });
    return googleKeyRequest;
  }

  async function sendGoogle(body, key, signal) {
    return fetchWithTimeout(googleTranslateUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json+protobuf", "X-goog-api-key": key },
      body: JSON.stringify(body),
    }, signal);
  }

  async function requestGoogle(body, signal) {
    let key = await getGoogleKey(false, signal);
    let response = await sendGoogle(body, key, signal);
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      key = await getGoogleKey(true, signal);
      response = await sendGoogle(body, key, signal);
    }
    if (!response.ok) {
      if (response.status === 429) throw issue("rateLimit", retryAfter(response));
      if (response.status === 400 || response.status === 413) throw issue("googleUnsupported");
      throw issue("googleUnavailable");
    }
    const data = await readJson(response, signal);
    if (!Array.isArray(data?.[0]) || typeof data[0][0] !== "string") throw issue("googleUnavailable");
    return data;
  }

  async function translateGoogle({ text, source, target, signal }) {
    const parts = splitText(text, 800);
    return translateParts(parts, async (chunk, chunkSignal) => {
      const body = [
        [[`<pre>${escapeHtml(chunk)}</pre>`], googleCode(source), googleCode(target)],
        "te",
      ];
      const data = await requestGoogle(body, chunkSignal);
      const detected = data[1]?.[0];
      return {
        text: parseGoogleTranslation(data[0][0]),
        detected: typeof detected === "string" ? detected.toLowerCase() : null,
      };
    }, signal);
  }

  async function translateDeeplChunk(chunk, source, target, signal) {
    const body = { text: [chunk], target_lang: deeplTargetCode(target), usage_type: "translate" };
    if (source !== "auto") body.source_lang = deeplSourceCode(source);
    const response = await fetchWithTimeout(deeplFreeUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }, signal);
    if (!response.ok) {
      if (response.status === 429) throw issue("rateLimit", retryAfter(response));
      if (response.status === 400) throw issue("deeplFreeUnsupported");
      throw issue("deeplFreeUnavailable");
    }
    const data = await readJson(response, signal);
    const translation = data?.translations?.[0];
    if (data?.translations?.length !== 1 || typeof translation?.text !== "string") {
      throw issue("deeplFreeUnavailable");
    }
    return {
      text: translation.text,
      detected: typeof translation.detected_source_language === "string"
        ? translation.detected_source_language.toLowerCase()
        : null,
    };
  }

  async function translateDeeplFree({ text, source, target, signal }) {
    const parts = splitText(text, 1500);
    return translateParts(parts, (chunk, chunkSignal) => translateDeeplChunk(chunk, source, target, chunkSignal), signal);
  }

  const deeplRetryAt = new Map();

  async function requestDeeplApi(account, path, body, signal) {
    const endpoint = deeplApiEndpoints.get(account?.endpoint);
    if (!endpoint || !deeplApiKeyPattern.test(account?.key ?? "")) throw issue("credentials");
    const rateGroup = path === "/v2/usage" ? `${endpoint}/usage` : endpoint;
    const remaining = Math.ceil(((deeplRetryAt.get(rateGroup) ?? 0) - now()) / 1000);
    if (remaining > 0) throw issue("rateLimit", remaining);
    const headers = { Authorization: `DeepL-Auth-Key ${account.key}` };
    if (body) headers["Content-Type"] = "application/json";
    const response = await fetchWithTimeout(`${endpoint}${path}`, {
      method: body ? "POST" : "GET",
      headers,
      body: body && JSON.stringify(body),
    }, signal);
    if (!response.ok) {
      if ([401, 403].includes(response.status)) throw issue("credentials");
      if (response.status === 456) throw issue("quota");
      if (response.status === 413) throw issue("tooLong");
      if (response.status === 400) throw issue("unsupported");
      const delay = retryAfter(response);
      if ([429, 529].includes(response.status) || (response.status === 503 && delay)) {
        const seconds = Math.max(30, delay ?? 0);
        deeplRetryAt.set(rateGroup, now() + seconds * 1000);
        throw issue("rateLimit", seconds);
      }
      throw issue("unavailable");
    }
    return readJson(response, signal);
  }

  async function deeplApiLanguages(account) {
    const result = await requestDeeplApi(account, "/v3/languages?resource=translate_text");
    if (!Array.isArray(result)) throw issue("unavailable");
    const available = result.filter((entry) => typeof entry?.lang === "string" && deeplLanguageCode.test(entry.lang));
    const source = available.filter((entry) => entry.usable_as_source === true).map((entry) => entry.lang.toLowerCase());
    const target = available.filter((entry) => entry.usable_as_target === true).map((entry) => entry.lang.toLowerCase());
    if (!source.length || !target.length) throw issue("unavailable");
    return { source, target };
  }

  async function deeplApiUsage(account, signal) {
    const usage = await requestDeeplApi(account, "/v2/usage", undefined, signal);
    const used = usage?.character_count;
    const limit = usage?.character_limit;
    if (!Number.isSafeInteger(used) || used < 0 || !Number.isSafeInteger(limit) || limit < 0) {
      throw issue("unavailable");
    }
    return { used, limit, checkedAt: now() };
  }

  async function validateDeeplApi(account) {
    const usage = await deeplApiUsage(account);
    const languages = await deeplApiLanguages(account);
    return { usage, languages };
  }

  async function translateDeeplApi(account, { text, source, target, signal }) {
    const body = { text: [text], target_lang: target.toUpperCase() };
    if (source !== "auto") body.source_lang = source.toUpperCase();
    const data = await requestDeeplApi(account, "/v2/translate", body, signal);
    const translation = data?.translations?.[0];
    if (typeof translation?.text !== "string") throw issue("unavailable");
    return { text: translation.text, detected: translation.detected_source_language?.toLowerCase() };
  }

  return {
    google: { languages: googleLanguages, translate: translateGoogle },
    deeplFree: { languages: deeplFreeLanguages, translate: translateDeeplFree },
    deepl: { languages: deeplApiLanguages, usage: deeplApiUsage, validate: validateDeeplApi, translate: translateDeeplApi },
  };
}
