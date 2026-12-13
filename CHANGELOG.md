# Changelog

All notable changes to **Doble Parsi** are documented here, in English first and
Persian second. This project follows [Semantic Versioning](https://semver.org).
Every release must update this file, both READMEs, `.github/release-notes.md`,
`manifest.json` and `package.json` with the same version.

Only the current release is listed here; earlier releases live in the git history and on the GitHub Releases page.

---

## [1.4.0] — 2026-12-13

### Added

- **Gemini 4 Live (`gemini-4-live`)** in the built-in model list (`TRANSLATE_MODELS`, `BUILT_IN_LIVE_MODELS`). Dialogue models get an interpreter setup in `buildSetup()` (`src/live-client.js`): a system instruction that only allows the translation in the chosen language, `realtimeInputConfig.activityHandling = NO_INTERRUPTION` and `contextWindowCompression.slidingWindow`. Translate models keep `translationConfig`.
- **Live dubbing model picker** in *API key and language*: built-in models, models discovered for the key, and custom model IDs (*Enter a custom model…*, validated by `normalizeModelId`, removable). It replaces the free-text *Translation model* field that used to sit under *Advanced*.
- **Automatic Live model discovery** (`src/live-models.js`): `models.list` is paged, models with `bidiGenerateContent` are kept, newest generation first; the result is cached in `chrome.storage.local` (`dubleParsiLiveModels`) for 6 hours under the key fingerprint; models that appear later are marked *new* until the list is looked at. *Refresh the Live model list* forces a check; *Add new Live models automatically* turns it off.
- `LiveDubClient.endAudio()` (`audioStreamEnd`) and a tail wait in the offscreen document, so the model's last sentence is played and recorded before the socket closes.
- 26 unit tests in `test/release-1.4.0.test.mjs` (catalogue, discovery, setup message, reconnect policy with a fake WebSocket, goAway, setup refusal, close fence, dub tail, cue layout, migration, popup layout, strings) and `test/quick-panel-layer.test.mjs` (panel layer, open signal, the cut-out rectangle).

### Changed

- Settings version 11: `customLiveModels`, `autoModelUpdate`; a stored model ID is normalised, an unusable one falls back to the default.
- Reconnects: exponential backoff for drops (`backoffDelay`), long and growing pauses for quota errors that stop after 4 hits (`quotaDelay`), a separate goAway timer, each socket handled once.
- `pacificDayKey()` is built from `formatToParts` and no longer depends on ICU locale data.
- Version 1.4.0 in `manifest.json`, `package.json`, both READMEs, `SECURITY.md` and the release notes.

### Fixed

- A quota close (429 / `RESOURCE_EXHAUSTED`) reconnected every 2 seconds.
- A socket that dropped right after `goAway` waited for the goAway deadline instead of reconnecting.
- A refused setup (unknown model, invalid field) was retried forever; it is now reported as `err.setup`.
- The last sentence of the dub was lost on *Stop* (neither played nor in the MP3 / subtitles).
- Opening subtitles overlapped after the delay offset was subtracted (`arrangeCues`).
- The Persian text of `err.stageInject` said the opposite of what was meant; `SECURITY.md` still claimed there were no content scripts.
- With the YouTube quick panel open, the dub subtitle was drawn over the panel and hid its controls. The panel host now uses the top-most z-index and, while the panel is open (`data-open` on its host), the stage clips the panel's rectangle plus 6 px out of itself (`clip-path: polygon(evenodd, …)`), so the subtitle goes under the panel.

---

## [<span dir="ltr">1.4.0</span>] — ۲۲ آذر ۱۴۰۵

### افزوده شد

- **مدل <span dir="ltr">Gemini 4 Live</span> (<span dir="ltr">`gemini-4-live`</span>)** در فهرست مدل‌های داخلی (<span dir="ltr">`TRANSLATE_MODELS`</span>، <span dir="ltr">`BUILT_IN_LIVE_MODELS`</span>). مدل‌های گفت‌وگو در <span dir="ltr">`buildSetup()`</span> (<span dir="ltr">`src/live-client.js`</span>) پیکربندی مترجم همزمان می‌گیرند: دستور سیستمی که فقط ترجمه به زبان انتخاب‌شده را مجاز می‌کند، <span dir="ltr">`realtimeInputConfig.activityHandling = NO_INTERRUPTION`</span> و <span dir="ltr">`contextWindowCompression.slidingWindow`</span>. مدل‌های ترجمهٔ زنده همان <span dir="ltr">`translationConfig`</span> را نگه می‌دارند.
- **فهرست انتخاب مدل دوبلهٔ زنده** در بخش «کلید <span dir="ltr">API</span> و زبان»: مدل‌های داخلی، مدل‌های پیداشده برای کلید و شناسه‌های دلخواه («وارد کردن مدل دلخواه…»، اعتبارسنجی با <span dir="ltr">`normalizeModelId`</span>، قابل حذف). جای فیلد متنی «مدل ترجمه» در «تنظیمات پیشرفته» را گرفت.
- **کشف خودکار مدل‌های <span dir="ltr">Live</span>** (<span dir="ltr">`src/live-models.js`</span>): <span dir="ltr">`models.list`</span> صفحه‌به‌صفحه خوانده می‌شود، مدل‌های دارای <span dir="ltr">`bidiGenerateContent`</span> نگه داشته و از جدیدترین نسل مرتب می‌شوند؛ نتیجه ۶ ساعت در <span dir="ltr">`chrome.storage.local`</span> (<span dir="ltr">`dubleParsiLiveModels`</span>) زیر اثر انگشت کلید می‌ماند؛ مدل‌هایی که بعداً پیدا شوند تا دیده شدن فهرست برچسب «جدید» دارند. دکمهٔ «به‌روزرسانی فهرست مدل‌های Live» بررسی را اجباری می‌کند و سوئیچ «افزودن خودکار مدل‌های Live جدید» خاموشش می‌کند.
- <span dir="ltr">`LiveDubClient.endAudio()`</span> (<span dir="ltr">`audioStreamEnd`</span>) و صبر برای دنبالهٔ دوبله در سند <span dir="ltr">offscreen</span>، تا جملهٔ آخر مدل پیش از بسته شدن سوکت پخش و ضبط شود.
- ۲۶ تست واحد در <span dir="ltr">`test/release-1.4.0.test.mjs`</span> (فهرست مدل‌ها، کشف، پیام <span dir="ltr">setup</span>، سیاست اتصال دوباره با <span dir="ltr">WebSocket</span> جعلی، <span dir="ltr">goAway</span>، ردِ <span dir="ltr">setup</span>، حصار بستن، دنبالهٔ دوبله، چیدمان کیوها، مهاجرت، چیدمان پاپ‌آپ، متن‌ها) و <span dir="ltr">`test/quick-panel-layer.test.mjs`</span> (لایهٔ پنل، اعلام باز شدن، مستطیل بریده‌شده).

### تغییر کرد

- نسخهٔ ۱۱ تنظیمات: <span dir="ltr">`customLiveModels`</span> و <span dir="ltr">`autoModelUpdate`</span>؛ شناسهٔ مدل ذخیره‌شده استاندارد می‌شود و شناسهٔ خراب به پیش‌فرض برمی‌گردد.
- اتصال دوباره: <span dir="ltr">backoff</span> نمایی برای قطع شبکه (<span dir="ltr">`backoffDelay`</span>)، مکث‌های طولانی و رو به افزایش برای خطای سهمیه که بعد از ۴ بار متوقف می‌شوند (<span dir="ltr">`quotaDelay`</span>)، زمان‌سنج جدا برای <span dir="ltr">goAway</span> و پردازش هر سوکت فقط یک بار.
- <span dir="ltr">`pacificDayKey()`</span> با <span dir="ltr">`formatToParts`</span> ساخته می‌شود و دیگر به دادهٔ محلی <span dir="ltr">ICU</span> وابسته نیست.
- نسخهٔ <span dir="ltr">1.4.0</span> در <span dir="ltr">`manifest.json`</span>، <span dir="ltr">`package.json`</span>، هر دو ردمی، <span dir="ltr">`SECURITY.md`</span> و یادداشت ریلیز.

### رفع شد

- بسته شدن سوکت با خطای سهمیه (<span dir="ltr">429 / RESOURCE_EXHAUSTED</span>) هر ۲ ثانیه اتصال دوباره می‌ساخت.
- سوکتی که درست بعد از <span dir="ltr">`goAway`</span> قطع می‌شد تا مهلت <span dir="ltr">goAway</span> منتظر می‌ماند.
- <span dir="ltr">setup</span> ردشده (مدل ناموجود، فیلد نامعتبر) بی‌نهایت تکرار می‌شد؛ حالا با <span dir="ltr">`err.setup`</span> گزارش می‌شود.
- جملهٔ آخر دوبله با زدن «پایان» از دست می‌رفت (نه پخش می‌شد و نه در <span dir="ltr">MP3</span> و زیرنویس می‌آمد).
- زیرنویس‌های ابتدای ویدئو بعد از کسر جبران تأخیر روی هم می‌افتادند (<span dir="ltr">`arrangeCues`</span>).
- متن فارسی <span dir="ltr">`err.stageInject`</span> عکس معنای درست را می‌گفت؛ <span dir="ltr">`SECURITY.md`</span> هنوز می‌گفت <span dir="ltr">content script</span> ندارد.
- وقتی پنل سریع یوتیوب باز بود، زیرنویس دوبله روی پنل می‌افتاد و کنترل‌هایش را می‌پوشاند. میزبان پنل حالا بالاترین <span dir="ltr">z-index</span> را دارد و تا وقتی پنل باز است (<span dir="ltr">`data-open`</span> روی میزبان)، صحنهٔ زیرنویس مستطیل پنل را به‌علاوهٔ ۶ پیکسل از خودش می‌بُرد (<span dir="ltr">`clip-path: polygon(evenodd, …)`</span>)؛ پس زیرنویس زیرِ پنل می‌رود.
