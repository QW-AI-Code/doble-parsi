/**
 * Tests for 1.4.0: Gemini 4 Live, custom models, automatic Live model discovery,
 * quota-aware reconnects, the goAway fix, the dub tail and the subtitle overlap fix.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import {
  BUILT_IN_LIVE_MODELS, GEMINI_4_LIVE, TRANSLATE_DEFAULT, acknowledgeLiveCatalog, discoverLiveModels,
  freshModels, isLiveCandidate, liveMode, mergeLiveModels, modelVersion, normalizeModelId,
  readLiveCatalog, refreshLiveCatalog, resolveLiveModel, sortNewestFirst
} from "../src/live-models.js";
import {
  LiveDubClient, RECONNECT, backoffDelay, buildSetup, interpreterInstruction, isFatalClose, quotaDelay
} from "../src/live-client.js";
import { CaptionTrack, arrangeCues } from "../src/captions.js";
import { DEFAULT_SETTINGS, SETTINGS_VERSION, migrate } from "../src/defaults.js";
import { TRANSLATE_MODELS } from "../src/languages.js";
import { DICT } from "../src/i18n.js";

const read = (rel) => readFile(new URL(`../${rel}`, import.meta.url), "utf8");

/* ── models ──────────────────────────────────────────────────────────── */

test("Gemini 4 Live ships built in, the default stays the live translate model", () => {
  assert.deepEqual(BUILT_IN_LIVE_MODELS, [TRANSLATE_DEFAULT, GEMINI_4_LIVE]);
  assert.equal(GEMINI_4_LIVE, "gemini-4-live");
  assert.ok(TRANSLATE_MODELS.includes("gemini-4-live"));
  assert.equal(DEFAULT_SETTINGS.translateModel, TRANSLATE_DEFAULT);
});

test("model IDs are normalised and anything odd is refused", () => {
  assert.equal(normalizeModelId("  models/Gemini-4-Live "), "gemini-4-live");
  for (const bad of ["", null, undefined, "gemini 4", "../etc", "a/b", "x".repeat(121), "<script>"]) {
    assert.equal(normalizeModelId(bad), "", String(bad));
  }
  assert.equal(resolveLiveModel("bad id"), TRANSLATE_DEFAULT);
  assert.equal(resolveLiveModel("models/gemini-4-live"), "gemini-4-live");
});

test("the wire mode follows the model family", () => {
  assert.equal(liveMode("gemini-3.5-live-translate-preview"), "translate");
  assert.equal(liveMode("gemini-4-live"), "interpret");
  assert.equal(liveMode("some-future-live-translate"), "translate");
});

test("only bidi models are Live candidates", () => {
  assert.equal(isLiveCandidate({ name: "models/gemini-4-live", supportedGenerationMethods: ["bidiGenerateContent"] }), true);
  assert.equal(isLiveCandidate({ name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] }), false);
  assert.equal(isLiveCandidate({ name: "models/gemini-embedding-001", supportedGenerationMethods: ["bidiGenerateContent"] }), false);
  assert.equal(isLiveCandidate(null), false);
});

test("the list is newest first and keeps built-ins, discoveries, custom IDs and the selection", () => {
  assert.deepEqual(
    sortNewestFirst(["gemini-live-2.5-flash", "gemini-4-live-preview", "gemini-3.5-live-translate-preview", "gemini-4-live"]),
    ["gemini-4-live", "gemini-4-live-preview", "gemini-3.5-live-translate-preview", "gemini-live-2.5-flash"]
  );
  assert.equal(modelVersion("gemini-4-live"), 4);
  assert.equal(modelVersion("gemini-live-2.5-flash"), 2.5);
  assert.deepEqual(
    mergeLiveModels({ discovered: ["gemini-5-live", "gemini-4-live"], custom: ["my-model", "bad id"], selected: "other-model" }),
    ["gemini-3.5-live-translate-preview", "gemini-4-live", "gemini-5-live", "my-model", "other-model"]
  );
  assert.deepEqual(freshModels(["gemini-5-live", "gemini-4-live", "gemini-4.5-live"], ["gemini-4.5-live"]), ["gemini-5-live"]);
});

/* ── automatic discovery ─────────────────────────────────────────────── */

function listing(ids, extra = []) {
  return async (url, options) => {
    listing.calls.push({ url: String(url), key: options?.headers?.["x-goog-api-key"] });
    const models = [
      ...ids.map((id) => ({ name: `models/${id}`, supportedGenerationMethods: ["bidiGenerateContent"] })),
      { name: "models/gemini-flash-latest", supportedGenerationMethods: ["generateContent"] },
      ...extra
    ];
    return { ok: true, status: 200, json: async () => ({ models }) };
  };
}
listing.calls = [];

test("discovery pages through models.list and keeps only Live models, key in the header", async () => {
  const pages = {
    "": {
      models: [
        { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-4-live", supportedGenerationMethods: ["bidiGenerateContent"] }
      ],
      nextPageToken: "p2"
    },
    p2: {
      models: [
        { name: "models/gemini-5-live-preview", supportedGenerationMethods: ["bidiGenerateContent", "countTokens"] },
        { name: "models/gemini-embedding-001", supportedGenerationMethods: ["bidiGenerateContent"] }
      ]
    }
  };
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url: String(url), key: options.headers["x-goog-api-key"] });
    const token = new URL(String(url)).searchParams.get("pageToken") ?? "";
    return { ok: true, status: 200, json: async () => pages[token] };
  };
  const result = await discoverLiveModels("AIzaKEY", { fetchImpl });
  assert.equal(result.kind, "ok");
  assert.deepEqual(result.models, ["gemini-5-live-preview", "gemini-4-live"]);
  assert.equal(result.listed, 4);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].key, "AIzaKEY");
  assert.equal(calls.some((call) => call.url.includes("AIzaKEY")), false, "the key never goes into the URL");
});

test("discovery failures are classified, never thrown", async () => {
  const answer = (status, body) => async () => ({ ok: false, status, text: async () => body });
  assert.equal((await discoverLiveModels("k", { fetchImpl: answer(429, "quota") })).kind, "quota");
  assert.equal((await discoverLiveModels("k", { fetchImpl: answer(403, "denied") })).kind, "badKey");
  assert.equal((await discoverLiveModels("k", { fetchImpl: async () => { throw new Error("offline"); } })).kind, "offline");
  assert.equal((await discoverLiveModels("", { fetchImpl: answer(200, "") })).kind, "noKey");
});

function fakeStorage() {
  const map = new Map();
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) { return map.has(key) ? { [key]: structuredClone(map.get(key)) } : {}; },
        async set(object) { for (const [key, value] of Object.entries(object)) map.set(key, structuredClone(value)); },
        async remove(key) { map.delete(key); }
      }
    }
  };
  return map;
}

test("a new Live model is added automatically and marked new, the first check marks nothing", async () => {
  fakeStorage();
  listing.calls = [];
  try {
    const first = await refreshLiveCatalog("k1", { fetchImpl: listing(["gemini-4-live", "gemini-4.5-live"]) });
    assert.deepEqual(first.discovered, ["gemini-4.5-live", "gemini-4-live"]);
    assert.deepEqual(first.fresh, [], "the first check only learns what exists");

    const cached = await refreshLiveCatalog("k1", { fetchImpl: listing(["gemini-9-live"]) });
    assert.equal(listing.calls.length, 1, "a fresh cache costs no request");
    assert.deepEqual(cached.discovered, first.discovered);

    const next = await refreshLiveCatalog("k1", {
      force: true, fetchImpl: listing(["gemini-4-live", "gemini-4.5-live", "gemini-5-live"])
    });
    assert.deepEqual(next.fresh, ["gemini-5-live"]);
    assert.equal(next.discovered[0], "gemini-5-live");

    const seen = await acknowledgeLiveCatalog();
    assert.deepEqual(seen.fresh, []);
    assert.deepEqual((await readLiveCatalog()).discovered, next.discovered);

    await refreshLiveCatalog("k2", { fetchImpl: listing(["gemini-4-live"]) });
    assert.equal(listing.calls.length, 3, "another key is checked again");
    const stored = JSON.stringify(await readLiveCatalog());
    assert.equal(stored.includes("k1") || stored.includes("k2"), false, "keys are never stored");
  } finally {
    delete globalThis.chrome;
  }
});

/* ── setup message ───────────────────────────────────────────────────── */

test("a translate model keeps translationConfig and no system instruction", () => {
  const { setup } = buildSetup({
    model: "gemini-3.5-live-translate-preview", targetLanguageCode: "fa", targetLanguageName: "Persian",
    sourceTranscription: false, dubTranscription: true
  });
  assert.equal(setup.model, "models/gemini-3.5-live-translate-preview");
  assert.deepEqual(setup.generationConfig.translationConfig, { targetLanguageCode: "fa", echoTargetLanguage: true });
  assert.equal("systemInstruction" in setup, false);
  assert.deepEqual(setup.outputAudioTranscription, {});
  assert.equal("inputAudioTranscription" in setup, false);
  assert.deepEqual(setup.sessionResumption, {});
});

test("Gemini 4 Live becomes a simultaneous interpreter that is never cut off", () => {
  const { setup } = buildSetup({
    model: "gemini-4-live", targetLanguageCode: "fa", targetLanguageName: "Persian (Farsi)",
    sourceTranscription: true, dubTranscription: true, resumptionHandle: "h1"
  });
  assert.equal(setup.model, "models/gemini-4-live");
  assert.equal("translationConfig" in setup.generationConfig, false);
  assert.deepEqual(setup.generationConfig.responseModalities, ["AUDIO"]);
  assert.ok(setup.systemInstruction.parts[0].text.includes("Persian (Farsi) (fa)"));
  assert.equal(setup.realtimeInputConfig.activityHandling, "NO_INTERRUPTION");
  assert.deepEqual(setup.contextWindowCompression, { slidingWindow: {} });
  assert.deepEqual(setup.sessionResumption, { handle: "h1" });
  assert.deepEqual(setup.inputAudioTranscription, {});
  assert.ok(interpreterInstruction("", "de").includes("de (de)"));
});

test("an invalid model never reaches the wire", () => {
  const { setup } = buildSetup({ model: "x y", targetLanguageCode: "fa" });
  assert.equal(setup.model, `models/${TRANSLATE_DEFAULT}`);
});

/* ── reconnect policy ────────────────────────────────────────────────── */

test("drops back off exponentially, quota errors wait long and then stop", () => {
  assert.equal(backoffDelay(1), 1500);
  assert.equal(backoffDelay(2), 3000);
  assert.equal(backoffDelay(5), 24000);
  assert.equal(backoffDelay(6), RECONNECT.MAX_MS);
  assert.equal(quotaDelay(1), 30000);
  assert.equal(quotaDelay(2), 60000);
  assert.equal(quotaDelay(4), 240000);
  assert.equal(quotaDelay(RECONNECT.MAX_QUOTA_RETRIES + 1), null);
  assert.equal(quotaDelay(1, 90000), 90000);
  assert.equal(quotaDelay(1, 9e6), RECONNECT.QUOTA_MAX_MS);
  assert.equal(isFatalClose(1008), true);
  assert.equal(isFatalClose(1011), false);
});

class FakeSocket {
  static all = [];
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.sent = [];
    this.listeners = {};
    FakeSocket.all.push(this);
  }
  static last() { return FakeSocket.all.at(-1); }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  emit(type, event = {}) { for (const fn of this.listeners[type] ?? []) fn(event); }
  open() { this.readyState = 1; this.emit("open"); }
  message(payload) { this.emit("message", { data: JSON.stringify(payload) }); }
  send(data) { this.sent.push(JSON.parse(data)); }
  close() { this.readyState = 3; }
}

/** setTimeout is captured, so no test waits and the chosen delays can be read */
function captureTimers() {
  const realSet = globalThis.setTimeout;
  const realClear = globalThis.clearTimeout;
  const delays = [];
  globalThis.setTimeout = (fn, ms) => { delays.push(ms); return { fn, ms }; };
  globalThis.clearTimeout = () => {};
  return { delays, restore() { globalThis.setTimeout = realSet; globalThis.clearTimeout = realClear; } };
}

function makeClient(model = "gemini-4-live") {
  const seen = { quota: 0, errors: [], audio: 0, ready: 0 };
  const client = new LiveDubClient({
    apiKey: "k", translateModel: model, targetLanguageCode: "fa", targetLanguageName: "Persian",
    dubTranscription: true, sourceTranscription: false, WebSocketImpl: FakeSocket,
    onQuota: () => { seen.quota += 1; },
    onError: (error) => seen.errors.push(error.code),
    onAudio: () => { seen.audio += 1; },
    onReady: () => { seen.ready += 1; }
  });
  return { client, seen };
}

test("a quota close waits at least 30 s instead of reconnecting every 2 s, then gives up", () => {
  const timers = captureTimers();
  try {
    const { client, seen } = makeClient();
    client.connect();
    FakeSocket.last().open();
    assert.ok(FakeSocket.last().sent[0].setup.systemInstruction, "gemini-4-live sends the interpreter setup");
    FakeSocket.last().emit("close", { code: 1011, reason: "You exceeded your current quota (RESOURCE_EXHAUSTED)" });
    assert.equal(seen.quota, 1);
    assert.ok(seen.errors.includes("err.quota"));
    assert.ok(timers.delays.at(-1) >= 30000, `delay was ${timers.delays.at(-1)}`);
    for (let hit = 2; hit <= RECONNECT.MAX_QUOTA_RETRIES + 1; hit += 1) {
      client.reconnectNow();
      FakeSocket.last().open();
      FakeSocket.last().emit("close", { code: 1011, reason: "RESOURCE_EXHAUSTED" });
    }
    assert.equal(client.gaveUp, true, "the daily quota will not come back in minutes");
    const sockets = FakeSocket.all.length;
    client.reconnectNow();
    assert.equal(FakeSocket.all.length, sockets, "no socket after giving up");
  } finally {
    timers.restore();
  }
});

test("a drop right after goAway reconnects with backoff, not at the goAway deadline", () => {
  const timers = captureTimers();
  try {
    const { client, seen } = makeClient("gemini-3.5-live-translate-preview");
    client.connect();
    const socket = FakeSocket.last();
    socket.open();
    socket.message({ setupComplete: {} });
    assert.equal(seen.ready, 1);
    socket.message({ goAway: { timeLeft: "50s" } });
    assert.equal(timers.delays.at(-1), 48000);
    assert.ok(client.goAwayTimer);
    socket.emit("close", { code: 1006, reason: "" });
    assert.equal(client.goAwayTimer, null, "the goAway timer no longer blocks the reconnect");
    assert.equal(timers.delays.at(-1), 1500);
    assert.ok(seen.errors.includes("err.socket"));
  } finally {
    timers.restore();
  }
});

test("a setup the server refuses is reported once and not retried forever", () => {
  const timers = captureTimers();
  try {
    const { client, seen } = makeClient("no-such-live-model");
    client.connect();
    FakeSocket.last().open();
    FakeSocket.last().message({ error: { code: 404, status: "NOT_FOUND", message: "models/no-such-live-model is not found" } });
    assert.deepEqual(seen.errors, ["err.setup"]);
    assert.equal(client.gaveUp, true);
    assert.equal(timers.delays.length, 0);

    const other = makeClient("gemini-4-live");
    other.client.connect();
    FakeSocket.last().open();
    FakeSocket.last().emit("close", { code: 1008, reason: "invalid argument" });
    assert.deepEqual(other.seen.errors, ["err.setup"]);
  } finally {
    timers.restore();
  }
});

test("nothing reaches the session after close()", () => {
  const timers = captureTimers();
  try {
    const { client, seen } = makeClient("gemini-3.5-live-translate-preview");
    client.connect();
    const socket = FakeSocket.last();
    socket.open();
    socket.message({ setupComplete: {} });
    const audio = { serverContent: { modelTurn: { parts: [{ inlineData: { data: "AAAA", mimeType: "audio/pcm;rate=24000" } }] } } };
    socket.message(audio);
    assert.equal(seen.audio, 1);
    client.endAudio();
    assert.deepEqual(socket.sent.at(-1), { realtimeInput: { audioStreamEnd: true } });
    client.close();
    socket.message(audio);
    socket.emit("close", { code: 1006 });
    assert.equal(seen.audio, 1);
    assert.equal(timers.delays.length, 0, "a closed client never reconnects");
  } finally {
    timers.restore();
  }
});

/* ── dub tail ────────────────────────────────────────────────────────── */

test("stopping waits for the model's last sentence before closing the socket", async () => {
  const off = await read("src/offscreen.js");
  const stop = off.slice(off.indexOf("async function stopSession"));
  const ended = stop.indexOf("endAudio()");
  const waited = stop.indexOf("await waitForDubTail()");
  const closed = stop.indexOf("session.client?.close()");
  assert.ok(ended > 0 && waited > ended && closed > waited, "end input -> wait for the tail -> close");
  assert.ok(off.includes("!session.tail"), "tail audio is still accepted after the input closed");
});

/* ── subtitles ───────────────────────────────────────────────────────── */

test("opening cues clamped to zero no longer overlap", () => {
  const cues = arrangeCues([
    { start: 300, end: 1000, text: "a" },
    { start: 900, end: 1600, text: "b" },
    { start: 1100, end: 1900, text: "c" },
    { start: 4000, end: 5000, text: "d" }
  ], 1200);
  assert.deepEqual(cues.map((cue) => cue.text), ["a", "b", "c", "d"]);
  for (let i = 0; i < cues.length - 1; i += 1) assert.ok(cues[i].end <= cues[i + 1].start, JSON.stringify(cues));
  assert.equal(cues[0].start, 0);
  assert.ok(cues[1].end - cues[1].start >= 700);
  assert.equal(cues[3].start, 2800);
});

test("random tracks never overlap after the delay compensation", () => {
  let seed = 7;
  const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let round = 0; round < 300; round += 1) {
    const track = new CaptionTrack();
    let at = random(2000);
    const count = 1 + random(20);
    for (let i = 0; i < count; i += 1) {
      track.cues.push({ start: at, end: at + 100 + random(3000), text: `t${i}` });
      at += random(1500);
    }
    const out = track.finalize(random(3000));
    for (let i = 0; i < out.length - 1; i += 1) assert.ok(out[i].end <= out[i + 1].start);
    for (const cue of out) assert.ok(cue.start >= 0 && cue.end > cue.start);
  }
});

/* ── settings, popup and strings ─────────────────────────────────────── */

test("settings migrate to version 11 with a sanitised model and custom list", () => {
  assert.equal(SETTINGS_VERSION, 11);
  const next = migrate({ version: 10, translateModel: "  models/Gemini-4-Live ", customLiveModels: ["my-model", "bad id", "my-model"] });
  assert.equal(next.translateModel, "gemini-4-live");
  assert.deepEqual(next.customLiveModels, ["my-model"]);
  assert.equal(next.autoModelUpdate, true);
  assert.equal(migrate({ version: 11, translateModel: "../../x" }).translateModel, TRANSLATE_DEFAULT);
  assert.equal(migrate({ version: 11, autoModelUpdate: false }).autoModelUpdate, false);
});

test("the Live model picker lives in the API key section, each control once", async () => {
  const html = await read("src/popup.html");
  const start = html.indexOf('data-section="keys"');
  const end = html.indexOf("</details>", start);
  const keys = html.slice(start, end);
  for (const id of ['id="liveModel"', 'id="translateModel"', 'id="customModelAdd"', 'id="liveModelRefresh"', 'id="autoModelUpdate"', 'id="liveModelStatus"']) {
    assert.ok(keys.includes(id), `${id} must be in the API key section`);
    assert.equal(html.split(id).length - 1, 1, `${id} must exist exactly once`);
  }
});

test("every new string exists in Persian and English", () => {
  for (const key of ["field.liveModel", "opt.customModel", "btn.liveModelRefresh", "model.newFound", "model.customInvalid",
    "sw.autoModel", "model.kind.interpret.desc", "err.setup"]) {
    assert.ok(DICT.fa[key] && DICT.en[key], key);
  }
});
