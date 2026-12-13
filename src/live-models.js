/**
 * فهرست مدل‌های زندهٔ Gemini (Live / BidiGenerateContent) — تازهٔ ۱.۴.۰.
 *
 * سه منبع با هم ادغام می‌شوند:
 *   ۱) مدل‌های داخلی افزونه (همیشه هستند، حتی بدون اینترنت)؛
 *   ۲) مدل‌هایی که گوگل برای همین کلید اعلام می‌کند (`models.list`، فقط آن‌هایی که
 *      `bidiGenerateContent` دارند) — پس هر مدل Live تازه‌ای که گوگل منتشر کند،
 *      بدون به‌روزرسانی افزونه خودش به فهرست اضافه می‌شود؛
 *   ۳) شناسه‌هایی که کاربر خودش وارد کرده است.
 *
 * دو خانوادهٔ مدل روی سیم فرق دارند (`liveMode`):
 *   • مدل‌های ترجمهٔ زنده (`*-live-translate-*`): `translationConfig` و تقلید صدای گوینده؛
 *   • بقیهٔ مدل‌های Live مثل `gemini-4-live`: مدل گفت‌وگوی زنده‌اند و با دستور سیستمی
 *     به «مترجم همزمان» تبدیل می‌شوند.
 *
 * Live model catalogue (1.4.0): built-ins + models Google announces for the key +
 * the user's own IDs, merged, validated and cached per key fingerprint.
 *
 * ساخته‌شده توسط QW-AI-Code — https://github.com/QW-AI-Code
 */
import { keyTag } from "./model-cache.js";

export const TRANSLATE_DEFAULT = "gemini-3.5-live-translate-preview";
export const GEMINI_4_LIVE = "gemini-4-live";

/** همیشه در فهرست، به همین ترتیب؛ اولی پیش‌فرض است */
export const BUILT_IN_LIVE_MODELS = [TRANSLATE_DEFAULT, GEMINI_4_LIVE];

export const LIVE_MODELS_KEY = "dubleParsiLiveModels";

/** مدل Live تازه حداکثر بعد از چند ساعت پیدا می‌شود */
export const LIVE_MODELS_TTL_MS = 6 * 60 * 60 * 1000;

export const MAX_MODEL_ID_LENGTH = 120;

const API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const PAGE_SIZE = 1000;
const MAX_PAGES = 5;
const REQUEST_TIMEOUT_MS = 20000;

const VALID_ID = /^[a-z0-9][a-z0-9._-]*$/;
/** اولین عدد شناسه: gemini-4-live ⇒ ۴، gemini-live-2.5-flash ⇒ ۲٫۵ */
const VERSION = /(?:^|-)(\d+(?:\.\d+)?)(?=-|$)/;
/** روی کاغذ Live هستند، ولی به کار دوبله نمی‌آیند */
const EXCLUDED = /embedding|robotics|computer-use|image-generation/;

/**
 * شناسهٔ استاندارد: بدون فاصله، بدون پیشوند `models/`، حروف کوچک.
 * هر چیزی که شبیه شناسهٔ مدل نباشد `""` برمی‌گرداند، تا هیچ ورودی اشتباهی به
 * نشانی سوکت یا پیام setup نرسد.
 */
export function normalizeModelId(raw) {
  let id = String(raw ?? "").trim();
  if (id.startsWith("models/")) id = id.slice("models/".length);
  id = id.trim().toLowerCase();
  if (!id || id.length > MAX_MODEL_ID_LENGTH || !VALID_ID.test(id)) return "";
  return id;
}

/** "translate" برای مدل‌های ترجمهٔ زنده، "interpret" برای مدل‌های گفت‌وگو */
export function liveMode(model) {
  return /translate/i.test(String(model ?? "")) ? "translate" : "interpret";
}

/** آیا این ردیف `models.list` یک مدل Live قابل‌استفاده برای دوبله است؟ */
export function isLiveCandidate(entry) {
  const id = normalizeModelId(entry?.name);
  if (!id || EXCLUDED.test(id)) return false;
  const methods = Array.isArray(entry?.supportedGenerationMethods) ? entry.supportedGenerationMethods : [];
  return methods.some((method) => String(method).toLowerCase() === "bidigeneratecontent");
}

export function modelVersion(model) {
  const hit = VERSION.exec(String(model ?? ""));
  const value = hit ? Number.parseFloat(hit[1]) : 0;
  return Number.isFinite(value) ? value : 0;
}

const isPreview = (model) => /preview|-exp/.test(model);

/** جدیدترین نسل اول؛ داخل یک نسل نسخهٔ پایدار پیش از پیش‌نمایش؛ بعد الفبایی */
export function sortNewestFirst(ids) {
  const unique = [...new Set((ids ?? []).map(normalizeModelId).filter(Boolean))];
  return unique.sort((a, b) =>
    modelVersion(b) - modelVersion(a)
    || Number(isPreview(a)) - Number(isPreview(b))
    || a.localeCompare(b));
}

/**
 * فهرستی که کاربر می‌بیند: مدل‌های داخلی، بعد اعلام‌شده‌های گوگل (جدیدترین اول)،
 * بعد شناسه‌های خودِ کاربر، و در آخر مدل انتخاب‌شده اگر در هیچ‌کدام نبود.
 */
export function mergeLiveModels({ discovered = [], custom = [], selected = "" } = {}) {
  const out = new Set(BUILT_IN_LIVE_MODELS);
  for (const id of sortNewestFirst(discovered)) out.add(id);
  for (const id of custom ?? []) {
    const clean = normalizeModelId(id);
    if (clean) out.add(clean);
  }
  const chosen = normalizeModelId(selected);
  if (chosen) out.add(chosen);
  return [...out];
}

/** مدل‌هایی از `discovered` که پیش‌تر دیده نشده‌اند و داخلی هم نیستند */
export function freshModels(discovered, known) {
  const seen = new Set([...(known ?? []).map(normalizeModelId), ...BUILT_IN_LIVE_MODELS]);
  return sortNewestFirst(discovered).filter((id) => !seen.has(id));
}

/** مدل انتخاب‌شده، یا پیش‌فرض اگر مقدار ذخیره‌شده قابل استفاده نیست */
export function resolveLiveModel(selected) {
  return normalizeModelId(selected) || TRANSLATE_DEFAULT;
}

/* ══════════════════════ گرفتن فهرست از گوگل ══════════════════════ */

function classify(status, message) {
  if (status === 429 || /quota|resource_exhausted|rate limit/i.test(message)) return "quota";
  if (status === 400 || status === 401 || status === 403) return "badKey";
  return "error";
}

/**
 * مدل‌های Live همین کلید را از `models.list` می‌گیرد. توکن مصرف نمی‌کند.
 * @returns {Promise<{kind: string, models: string[], listed: number}>}
 */
export async function discoverLiveModels(apiKey, { fetchImpl } = {}) {
  const key = String(apiKey ?? "").trim();
  if (!key) return { kind: "noKey", models: [], listed: 0 };
  const doFetch = fetchImpl ?? globalThis.fetch;
  const found = new Set();
  let listed = 0;
  let pageToken = "";

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const query = new URLSearchParams({ pageSize: String(PAGE_SIZE) });
    if (pageToken) query.set("pageToken", pageToken);
    let answer;
    try {
      answer = await doFetch(`${API_BASE}/models?${query}`, {
        headers: { "x-goog-api-key": key },
        signal: globalThis.AbortSignal?.timeout?.(REQUEST_TIMEOUT_MS)
      });
    } catch {
      if (found.size) break;
      return { kind: "offline", models: [], listed };
    }
    if (!answer?.ok) {
      if (found.size) break;
      const raw = await answer?.text?.().catch(() => "") ?? "";
      return { kind: classify(Number(answer?.status), raw), models: [], listed };
    }
    let payload = null;
    try {
      payload = await answer.json();
    } catch {
      return { kind: "error", models: [], listed };
    }
    const models = Array.isArray(payload?.models) ? payload.models : [];
    listed += models.length;
    for (const entry of models) {
      if (isLiveCandidate(entry)) found.add(normalizeModelId(entry.name));
    }
    pageToken = String(payload?.nextPageToken ?? "");
    if (!pageToken) break;
  }
  return { kind: "ok", models: sortNewestFirst([...found]), listed };
}

/* ══════════════════════ حافظهٔ فهرست ══════════════════════ */

function area() {
  return globalThis.chrome?.storage?.local ?? null;
}

export const EMPTY_CATALOG = Object.freeze({
  tag: "", at: 0, discovered: [], known: [], fresh: [], lastKind: ""
});

export async function readLiveCatalog() {
  try {
    const saved = (await area()?.get(LIVE_MODELS_KEY))?.[LIVE_MODELS_KEY];
    if (!saved || typeof saved !== "object") return { ...EMPTY_CATALOG };
    const list = (value) => (Array.isArray(value) ? value.map(normalizeModelId).filter(Boolean) : []);
    return {
      tag: String(saved.tag ?? ""),
      at: Number(saved.at) || 0,
      discovered: list(saved.discovered),
      known: list(saved.known),
      fresh: list(saved.fresh),
      lastKind: String(saved.lastKind ?? "")
    };
  } catch {
    return { ...EMPTY_CATALOG };
  }
}

async function writeLiveCatalog(entry) {
  try {
    await area()?.set({ [LIVE_MODELS_KEY]: entry });
  } catch {}
  return entry;
}

/** آیا فهرست برای همین کلید و هنوز تازه است؟ */
export function catalogIsFresh(entry, tag, now = Date.now()) {
  return Boolean(entry && tag && entry.tag === tag && entry.at > 0 && now >= entry.at &&
    now - entry.at < LIVE_MODELS_TTL_MS);
}

/**
 * پس از گرفتن فهرست تازه، حافظه را به‌روز می‌کند.
 * اولین بررسی فقط یاد می‌گیرد چه چیزی وجود دارد؛ هنوز چیزی «جدید» نیست.
 */
export function nextCatalog(previous, tag, models, now = Date.now()) {
  const sameKey = previous?.tag === tag;
  const firstCheck = !(previous?.at > 0);
  const known = previous?.known ?? [];
  const newlySeen = firstCheck ? [] : freshModels(models, known);
  const keptFresh = sameKey ? (previous?.fresh ?? []).filter((id) => models.includes(id)) : [];
  return {
    tag,
    at: now,
    discovered: [...models],
    known: [...new Set([...known, ...models])],
    fresh: [...new Set([...keptFresh, ...newlySeen])],
    lastKind: "ok"
  };
}

let inflight = null;

/**
 * فهرست را اگر کهنه باشد (یا با `force`) از گوگل تازه می‌کند.
 * درخواست‌های همزمان یکی می‌شوند.
 */
export async function refreshLiveCatalog(apiKey, { force = false, fetchImpl } = {}) {
  const key = String(apiKey ?? "").trim();
  const previous = await readLiveCatalog();
  if (!key) return { ...previous, lastKind: "noKey" };
  const tag = await keyTag(key).catch(() => "");
  if (!force && catalogIsFresh(previous, tag)) return previous;
  if (inflight) return inflight;
  inflight = (async () => {
    const result = await discoverLiveModels(key, { fetchImpl });
    if (result.kind !== "ok") {
      return writeLiveCatalog({ ...previous, lastKind: result.kind });
    }
    return writeLiveCatalog(nextCatalog(previous, tag, result.models));
  })();
  try {
    return await inflight;
  } finally {
    inflight = null;
  }
}

/** کاربر فهرست را دید: برچسب‌های «جدید» برداشته می‌شوند */
export async function acknowledgeLiveCatalog() {
  const previous = await readLiveCatalog();
  if (!previous.fresh.length) return previous;
  return writeLiveCatalog({ ...previous, fresh: [] });
}
