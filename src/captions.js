/**
 * ساخت زیرنویس از تکه‌های متنی که به‌صورت زنده از مدل می‌رسد
 * و تبدیل آن به SRT / WebVTT.
 */
import { forFile } from "./bidi.js";

const SENTENCE_END = /[.!?؟…۔。！？]["'”»)\]]?$/u;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const NO_SPACE_BEFORE = /^[,.!?;:؟،؛…)\]}»"']/u;

const IDLE_FLUSH_MS = 900;
const MAX_CUE_MS = 7000;
const MAX_CUE_CHARS = 140;
const MIN_SENTENCE_CHARS = 12;
const MIN_CUE_MS = 700;

function joinText(previous, next) {
  if (!previous) return next.trimStart();
  if (/\s$/.test(previous) || /^\s/.test(next)) return previous + next;
  if (NO_SPACE_BEFORE.test(next)) return previous + next;
  if (CJK.test(previous.at(-1) ?? "") || CJK.test(next.at(0) ?? "")) return previous + next;
  return `${previous} ${next}`;
}

const MIN_VISIBLE_MS = 200;
const GAP_MS = 40;

/**
 * کیوها را به اندازهٔ تأخیر مدل عقب می‌برد و بدون هم‌پوشانی می‌چیند (۱.۴.۰).
 *
 * اشکال قبلی: کیوهایی که در `offsetMs` اول جلسه گفته شده بودند همه روی صفر
 * می‌افتادند و حلقهٔ قدیمی فقط کیوی قبلی را تا «شروع + ۲۰۰ms» کوتاه می‌کرد که
 * هنوز از شروع کیوی بعدی رد می‌شد؛ پس زیرنویس‌های ابتدای ویدئو روی هم می‌افتادند.
 *  • کیوی که شروعش به صفر بریده شده، با طول کامل خودش پشت کیوی قبلی می‌نشیند؛
 *  • هم‌پوشانی معمولی کیوی قبلی را کوتاه می‌کند و فقط اگر کمتر از ۲۰۰ms بماند،
 *    کیوی بعدی را جلو می‌برد.
 */
export function arrangeCues(cues, offsetMs = 0) {
  const offset = Number(offsetMs) || 0;
  const shifted = (cues ?? []).map((cue, index) => {
    const duration = Math.max(MIN_CUE_MS, cue.end - cue.start);
    const raw = cue.start - offset;
    const start = Math.max(0, raw);
    return { index, clamped: raw < 0, cue: { start, end: start + duration, text: cue.text } };
  }).sort((a, b) => a.cue.start - b.cue.start || a.index - b.index);

  const out = [];
  for (const entry of shifted) {
    let current = entry.cue;
    const previous = out.at(-1);
    if (previous && current.start < previous.end + GAP_MS) {
      if (entry.clamped) {
        const duration = current.end - current.start;
        const start = previous.end + GAP_MS;
        current = { start, end: start + duration, text: current.text };
      } else {
        const trimmedEnd = current.start - GAP_MS;
        if (trimmedEnd >= previous.start + MIN_VISIBLE_MS) {
          previous.end = trimmedEnd;
        } else {
          previous.end = Math.min(previous.end, previous.start + MIN_VISIBLE_MS);
          const start = previous.end + GAP_MS;
          current = { start, end: Math.max(current.end, start + MIN_VISIBLE_MS), text: current.text };
        }
      }
    }
    out.push(current);
  }
  return out;
}

function stamp(ms, separator) {
  const total = Math.max(0, Math.round(ms));
  const hours = Math.floor(total / 3600000);
  const minutes = Math.floor((total % 3600000) / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  const pad = (value, size = 2) => String(value).padStart(size, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}${separator}${pad(millis, 3)}`;
}

export class CaptionTrack {
  constructor() {
    this.cues = [];
    this.buffer = "";
    this.startMs = 0;
    this.lastMs = 0;
  }

  get isEmpty() {
    return this.cues.length === 0 && !this.buffer.trim();
  }

  get cueCount() {
    return this.cues.length + (this.buffer.trim() ? 1 : 0);
  }

  /** یک تکه متن تازه با زمان رسیدنش */
  push(text, atMs) {
    const chunk = typeof text === "string" ? text : "";
    if (!chunk.trim()) return;
    if (!this.buffer.trim()) this.startMs = atMs;
    this.buffer = joinText(this.buffer, chunk);
    this.lastMs = atMs;

    const trimmed = this.buffer.trim();
    const longEnough = trimmed.length >= MIN_SENTENCE_CHARS;
    if ((SENTENCE_END.test(trimmed) && longEnough) ||
        trimmed.length >= MAX_CUE_CHARS ||
        atMs - this.startMs >= MAX_CUE_MS) {
      this.flush(atMs);
    }
  }

  /** هر چند صد میلی‌ثانیه صدا زده می‌شود تا سکوت‌ها کیو را ببندند */
  tick(nowMs) {
    if (this.buffer.trim() && nowMs - this.lastMs >= IDLE_FLUSH_MS) this.flush(nowMs);
  }

  flush(endMs) {
    const text = this.buffer.trim();
    this.buffer = "";
    if (!text) return;
    const start = this.startMs;
    const end = Math.max(endMs ?? this.lastMs, start + MIN_CUE_MS);
    this.cues.push({ start, end, text });
  }

  /** کیوهای نهایی با اعمال آفست تاخیر و جلوگیری از همپوشانی */
  finalize(offsetMs = 0) {
    this.flush(this.lastMs);
    return arrangeCues(this.cues, offsetMs);
  }

  plainText() {
    this.flush(this.lastMs);
    return this.cues.map((cue) => cue.text).join("\n");
  }
}

/**
 * متن کیو برای فایل.
 * `rtl: true` (پیش‌فرض) سطرهای فارسی/عربی را برای پخش‌کننده‌های بیرونی
 * راست‌چین می‌کند؛ سطرهای لاتین دست‌نخورده می‌مانند. سطر خالی هم حذف
 * می‌شود، چون در SRT سطر خالی یعنی پایان کیو.
 */
function cueText(text, rtl) {
  const value = String(text ?? "");
  const lines = rtl ? forFile(value) : value.split(/\r?\n/).filter((line) => line.trim()).join("\n");
  return lines || " ";
}

export function toSrt(cues, { rtl = true } = {}) {
  return cues
    .map((cue, index) =>
      `${index + 1}\n${stamp(cue.start, ",")} --> ${stamp(cue.end, ",")}\n${cueText(cue.text, rtl)}\n`)
    .join("\n");
}

export function toVtt(cues, { rtl = true } = {}) {
  const body = cues
    .map((cue) => `${stamp(cue.start, ".")} --> ${stamp(cue.end, ".")}\n${cueText(cue.text, rtl)}\n`)
    .join("\n");
  return `WEBVTT\n\n${body}`;
}

/**
 * محتوای کامل فایل زیرنویس، آمادهٔ ذخیره.
 * BOM در ابتدای فایل است تا پخش‌کننده‌های ویندوزی (PotPlayer، MPC، KMPlayer)
 * رمزگذاری UTF-8 را درست تشخیص دهند و حروف فارسی به‌هم‌ریخته نشوند.
 */
export function subtitleFile(format, cues, options) {
  const body = format === "vtt" ? toVtt(cues, options) : toSrt(cues, options);
  return `\uFEFF${body}`;
}
