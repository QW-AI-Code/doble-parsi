## Doble Parsi v1.4.0

**Dub the audio of any browser tab live with AI, then keep the MP3 and the SRT/VTT subtitles named exactly after the video.**

### Downloads

| File | What it is |
| --- | --- |
| `doble-parsi-1.4.0-chrome.zip` | Main extension package. Unzip it, then load it in Chrome/Edge via **Load unpacked**. |
| `doble-parsi-1.4.0.crx` | Signed package (optional). |

### Install in one minute

1. Download and unzip `doble-parsi-1.4.0-chrome.zip`.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and pick the unzipped folder. Updating from 1.3.0? Press the reload icon on the extension card instead; your settings, key and model are kept.
5. Open the popup, paste your Gemini API key, choose a language, press **Start dubbing** or **Show subtitles on the video**.

Requires Chrome or Edge 116+.

### What's new in v1.4.0

- **Gemini 4 Live (`gemini-4-live`) is in the model list.** It is a real-time dialogue model rather than a translation model, so the extension turns it into a simultaneous interpreter with a system instruction: it only speaks the translation of the tab's speech, never answers, greets or comments. Barge-in is switched off (`NO_INTERRUPTION`) so a video's continuous speech cannot cut the dub off, and context window compression is on for long videos. Live translate models (`*-live-translate-*`) keep using `translationConfig` and the speaker's own voice; `gemini-3.5-live-translate-preview` stays the default.
- **Pick any Live model, or type your own.** A new **Live dubbing model** list sits in *API key and language* (it replaces the old free-text field under *Advanced*). It shows the built-in models, every Live model Google announces for your key and the IDs you added, each labelled *live translate* or *interpreter*. *Enter a custom model…* adds any model ID (validated, at most 120 characters of `a-z 0-9 . _ -`), and a custom model can be removed again.
- **New Live models are added automatically.** Whenever the popup opens or the key changes, the extension reads Google's model list (`models.list`) and keeps the models that support `bidiGenerateContent`; a model that was not there before is added on its own and marked **new**, newest generation first. The list is cached for 6 hours per key, *Refresh the Live model list* checks by hand, and *Add new Live models automatically* turns it off. Listing models costs no tokens, the key travels only in the `x-goog-api-key` header, and only a 16-hex SHA-256 fingerprint of it is stored.

### Bugs fixed in v1.4.0

| # | Problem | What changed |
| --- | --- | --- |
| 1 | A quota error (429 / `RESOURCE_EXHAUSTED`) closed the socket and the client reconnected every 2 seconds, hammering an API that had already said no | Quota errors now wait 30 s, 1, 2 and 4 minutes (honouring the server's `retryDelay`) and stop completely after 4 hits in a row; ordinary drops use exponential backoff (1.5 s → 30 s) |
| 2 | `goAway` reused the shared reconnect timer, so a socket that dropped right after it waited until the goAway deadline | `goAway` has its own timer; a drop right after it reconnects at once with the session resumption handle |
| 3 | A setup the server refused (unknown model, invalid field) was retried forever | It is reported once with a clear message (`err.setup`) and not retried |
| 4 | On **Stop**, the socket was closed immediately, so the model's last sentence was neither played nor written to the MP3 / subtitles | The last partial chunk is sent, the end of the input is signalled with `audioStreamEnd`, and the extension waits for the last sentence (1.8 s minimum, 8 s maximum) before closing |
| 5 | Opening subtitles overlapped: every cue spoken during the first *Delay offset* ms was clamped to 0 | Clamped cues are laid out one after another with their full length; no two cues ever overlap (checked by a randomised test) |
| 6 | The token counter's Pacific-day key depended on ICU locale data (`en-CA` fell back to `MM/DD/YYYY` with a small ICU) | The key is built from `formatToParts`, so it is always `YYYY-MM-DD` |
| 7 | The Persian message for `err.stageInject` said the opposite of what was meant | Corrected |
| 8 | With the YouTube quick panel (the Doble Parsi button in the player) open, the dub subtitle was drawn **over** the panel and hid its buttons and sliders | The panel is now on the top-most layer, and while it is open the subtitle layer cuts the panel's rectangle (plus 6 px) out of itself, so the subtitle goes **under** the panel and every control stays visible and clickable. The subtitle comes back in full as soon as the panel closes |

- Settings version 11 (`customLiveModels`, `autoModelUpdate`). 26 new unit tests in `test/release-1.4.0.test.mjs` and `test/quick-panel-layer.test.mjs`; `npm run verify` passes: lint, 152 tests, build.

### Security audit

| Area | Result |
| --- | --- |
| Remote code | None. No CDN, no remote script, no `eval`. CSP is `script-src 'self' 'wasm-unsafe-eval'`. |
| Network destinations | Exactly one: the AI live endpoint declared in `host_permissions`. No analytics or telemetry. |
| API key handling | Stored locally with `chrome.storage.local`, sent only to that endpoint over TLS, never synced or logged. |
| Host access | No `<all_urls>`, no `tabs` permission. Page access via `activeTab` after you click the icon, plus one content script (the quick-panel button) limited to `https://www.youtube.com/*`. |
| Injected script | Two, on demand only: a metadata reader that returns the title and caption list, and the subtitle stage inside its own closed Shadow DOM. Neither writes to the page. |
| File writes | Only through `chrome.downloads`. Paths are sanitised twice and `..` segments dropped, so writes stay inside the downloads folder. |
| Bundled encoder | A pre-built WebAssembly MP3 encoder under MPL-2.0, in a worker with no network access, receiving PCM only. |
| Third-party runtime dependencies | None. The build, lint and test tooling is plain Node.js. |
| Data retention | Nothing leaves your machine except the audio sent for translation. The session snapshot and the on-video subtitle cues live in `storage.session` and clear on browser restart. |
| Model cache | Models that answered on your key are kept in `storage.local` under a 16-hex SHA-256 fingerprint of the key, never the key itself; the list expires after 12 hours. |
| Live model list (1.4.0) | `GET /v1beta/models` on the same declared host, key in the `x-goog-api-key` header, no tokens used; cached for 6 hours under the key fingerprint. Custom model IDs are validated (`a-z 0-9 . _ -`, 120 characters) before they reach the WebSocket. |
| Artifact integrity | Built by the release workflow and published with a SHA-256 checksum file. |

Full details: [README](https://github.com/QW-AI-Code/doble-parsi/blob/main/README.md) · [CHANGELOG](https://github.com/QW-AI-Code/doble-parsi/blob/main/CHANGELOG.md) · [SECURITY](https://github.com/QW-AI-Code/doble-parsi/blob/main/SECURITY.md)

---

<div dir="rtl">

## دوبله پارسی نسخهٔ <span dir="ltr">v1.4.0</span>

**صدای هر تب مرورگر را زنده و با هوش مصنوعی دوبله کن، بعد فایل <span dir="ltr">MP3</span> و زیرنویس <span dir="ltr">SRT/VTT</span> را دقیقاً هم‌نام همان ویدئو تحویل بگیر.**

### فایل‌های دانلود

| فایل | چیست |
| --- | --- |
| <span dir="ltr">`doble-parsi-1.4.0-chrome.zip`</span> | فایل اصلی اکستنشن. آن را دانلود و از حالت فشرده خارج کن، سپس در کروم با <span dir="ltr">**Load unpacked**</span> بارگذاری کن. |
| <span dir="ltr">`doble-parsi-1.4.0.crx`</span> | بستهٔ امضاشده (اختیاری). |

### نصب در یک دقیقه

۱. فایل <span dir="ltr">`doble-parsi-1.4.0-chrome.zip`</span> را دانلود و از حالت فشرده خارج کن.
۲. در مرورگر <span dir="ltr">`chrome://extensions`</span> (یا <span dir="ltr">`edge://extensions`</span>) را باز کن.
۳. گزینهٔ <span dir="ltr">**Developer mode**</span> را روشن کن.
۴. روی <span dir="ltr">**Load unpacked**</span> بزن و پوشهٔ خارج‌شده را انتخاب کن. اگر از نسخهٔ <span dir="ltr">1.3.0</span> به‌روزرسانی می‌کنی، کافی است دکمهٔ بارگذاری دوباره روی کارت افزونه را بزنی؛ تنظیمات، کلید و مدل سر جایشان می‌مانند.
۵. پاپ‌آپ را باز کن، کلید <span dir="ltr">API</span> جِمینای را بچسبان، زبان را انتخاب کن و **شروع دوبله** یا **نمایش زیرنویس روی ویدئو** را بزن.

به کروم یا اِج نسخهٔ ۱۱۶ و بالاتر نیاز دارد.

### تازه‌های نسخهٔ <span dir="ltr">v1.4.0</span>

- **مدل <span dir="ltr">Gemini 4 Live</span> (<span dir="ltr">`gemini-4-live`</span>) به فهرست اضافه شد.** این مدل یک مدل گفت‌وگوی زنده است نه مدل ترجمه؛ پس افزونه آن را با یک دستور سیستمی به «مترجم همزمان» تبدیل می‌کند: فقط ترجمهٔ گفتار تب را می‌گوید و جواب، سلام یا توضیح اضافه نمی‌دهد. قطع شدن با صدای تازه (<span dir="ltr">barge-in</span>) خاموش است (<span dir="ltr">`NO_INTERRUPTION`</span>) تا گفتار پیوستهٔ ویدئو دوبله را نبُرد، و فشرده‌سازی پنجرهٔ کانتکست برای ویدئوهای طولانی روشن است. مدل‌های ترجمهٔ زنده (<span dir="ltr">`*-live-translate-*`</span>) مثل قبل با <span dir="ltr">`translationConfig`</span> و صدای خودِ گوینده کار می‌کنند و <span dir="ltr">`gemini-3.5-live-translate-preview`</span> همچنان پیش‌فرض است.
- **انتخاب هر مدل Live یا وارد کردن مدل دلخواه.** فهرست تازهٔ **مدل دوبلهٔ زنده (<span dir="ltr">Live</span>)** در بخش «کلید <span dir="ltr">API</span> و زبان» است (جای فیلد متنی قدیمی در «تنظیمات پیشرفته» را گرفت). مدل‌های داخلی، همهٔ مدل‌های <span dir="ltr">Live</span> که گوگل برای کلید تو اعلام می‌کند و شناسه‌هایی که خودت اضافه کرده‌ای را با برچسب «ترجمهٔ زنده» یا «مترجم همزمان» نشان می‌دهد. با «وارد کردن مدل دلخواه…» هر شناسه‌ای اضافه می‌شود (اعتبارسنجی‌شده، حداکثر ۱۲۰ نویسه از <span dir="ltr">`a-z 0-9 . _ -`</span>) و مدل دلخواه دوباره قابل حذف است.
- **مدل‌های Live جدید خودکار و هوشمند اضافه می‌شوند.** هر بار که پاپ‌آپ باز می‌شود یا کلید عوض می‌شود، افزونه فهرست مدل‌های گوگل (<span dir="ltr">`models.list`</span>) را می‌خواند و مدل‌هایی را که <span dir="ltr">`bidiGenerateContent`</span> دارند نگه می‌دارد؛ مدلی که قبلاً نبوده خودش اضافه و با برچسب **جدید** مشخص می‌شود و مرتب‌سازی از جدیدترین نسل است. فهرست برای هر کلید ۶ ساعت نگه داشته می‌شود، دکمهٔ «به‌روزرسانی فهرست مدل‌های Live» بررسی دستی است و سوئیچ «افزودن خودکار مدل‌های Live جدید» آن را خاموش می‌کند. گرفتن فهرست توکن مصرف نمی‌کند، کلید فقط در هدر <span dir="ltr">`x-goog-api-key`</span> می‌رود و فقط اثر انگشت ۱۶ رقمی <span dir="ltr">SHA-256</span> آن ذخیره می‌شود.

### باگ‌های رفع‌شده در نسخهٔ <span dir="ltr">v1.4.0</span>

| # | مشکل | چه تغییری کرد |
| --- | --- | --- |
| ۱ | خطای سهمیه (<span dir="ltr">429 / RESOURCE_EXHAUSTED</span>) سوکت را می‌بست و کلاینت هر ۲ ثانیه دوباره وصل می‌شد و به سرویسی که «نه» گفته بود فشار می‌آورد | حالا با خطای سهمیه ۳۰ ثانیه، ۱، ۲ و ۴ دقیقه صبر می‌شود (با رعایت <span dir="ltr">`retryDelay`</span> سرور) و بعد از ۴ بار پشت سر هم کاملاً متوقف می‌شود؛ قطع معمولی شبکه با <span dir="ltr">backoff</span> نمایی (۱٫۵ تا ۳۰ ثانیه) دوباره وصل می‌شود |
| ۲ | <span dir="ltr">`goAway`</span> همان زمان‌سنج مشترک اتصال دوباره را پر می‌کرد و اگر سوکت درست بعد از آن قطع می‌شد، اتصال تا مهلت <span dir="ltr">goAway</span> عقب می‌افتاد | <span dir="ltr">`goAway`</span> زمان‌سنج جدا دارد و قطع ناگهانی بعد از آن، همان لحظه با شناسهٔ ادامهٔ جلسه دوباره وصل می‌شود |
| ۳ | <span dir="ltr">setup</span>ی که سرور رد می‌کرد (مدل ناموجود، فیلد نامعتبر) بی‌نهایت تکرار می‌شد | یک بار با پیام روشن (<span dir="ltr">`err.setup`</span>) گزارش می‌شود و دیگر تکرار نمی‌شود |
| ۴ | با زدن **پایان**، سوکت همان لحظه بسته می‌شد و جملهٔ آخر مدل نه پخش می‌شد و نه در <span dir="ltr">MP3</span> و زیرنویس می‌آمد | تکهٔ نیمه‌کارهٔ آخر فرستاده می‌شود، پایان ورودی با <span dir="ltr">`audioStreamEnd`</span> به مدل اعلام می‌شود و افزونه پیش از بستن تا گفته شدن جملهٔ آخر صبر می‌کند (حداقل ۱٫۸ و حداکثر ۸ ثانیه) |
| ۵ | زیرنویس‌های ابتدای ویدئو روی هم می‌افتادند: همهٔ کیوهای گفته‌شده در میلی‌ثانیه‌های اول «جبران تأخیر» روی صفر بریده می‌شدند | کیوهای بریده‌شده با طول کامل خودشان پشت سر هم چیده می‌شوند؛ هیچ دو کیویی هم‌پوشانی ندارند (با تست تصادفی بررسی شده) |
| ۶ | کلید روز پسیفیک در شمارندهٔ توکن به دادهٔ محلی <span dir="ltr">ICU</span> وابسته بود (با <span dir="ltr">ICU</span> کوچک، <span dir="ltr">`en-CA`</span> به <span dir="ltr">`MM/DD/YYYY`</span> برمی‌گشت) | کلید با <span dir="ltr">`formatToParts`</span> ساخته می‌شود و همیشه <span dir="ltr">`YYYY-MM-DD`</span> است |
| ۷ | متن فارسی خطای <span dir="ltr">`err.stageInject`</span> عکسِ معنای درست را می‌گفت | اصلاح شد |
| ۸ | وقتی پنل سریع یوتیوب (دکمهٔ دوبله پارسی روی پخش‌کننده) باز بود، زیرنویس دوبله **روی** پنل می‌افتاد و دکمه‌ها و لغزنده‌هایش را می‌پوشاند | پنل حالا در بالاترین لایه است و تا وقتی باز است، لایهٔ زیرنویس مستطیل پنل (به‌علاوهٔ ۶ پیکسل) را از خودش خالی می‌کند؛ پس زیرنویس **زیرِ** پنل می‌رود و همهٔ کنترل‌ها دیده و کلیک می‌شوند. با بستن پنل، زیرنویس دوباره کامل دیده می‌شود |

- نسخهٔ ۱۱ تنظیمات (<span dir="ltr">`customLiveModels`</span>، <span dir="ltr">`autoModelUpdate`</span>). ۲۶ تست واحد تازه در <span dir="ltr">`test/release-1.4.0.test.mjs`</span> و <span dir="ltr">`test/quick-panel-layer.test.mjs`</span>؛ <span dir="ltr">`npm run verify`</span> سالم می‌گذرد: لینت، ۱۵۲ تست و بیلد.

### خلاصهٔ ممیزی امنیتی

| بخش | نتیجه |
| --- | --- |
| کد راه دور | ندارد. نه <span dir="ltr">CDN</span>، نه اسکریپت بیرونی، نه <span dir="ltr">`eval`</span>. سیاست امنیتی <span dir="ltr">`script-src 'self' 'wasm-unsafe-eval'`</span> است. |
| مقصدهای شبکه | فقط یکی: همان سرویس هوش مصنوعی که در <span dir="ltr">`host_permissions`</span> اعلام شده. نه آنالیتیکس، نه تلمتری. |
| نگهداری کلید <span dir="ltr">API</span> | محلی در <span dir="ltr">`chrome.storage.local`</span>، فقط روی <span dir="ltr">TLS</span> به همان سرویس فرستاده می‌شود، بدون همگام‌سازی و بدون لاگ. |
| دسترسی به سایت‌ها | نه <span dir="ltr">`<all_urls>`</span>، نه دسترسی <span dir="ltr">`tabs`</span>. دسترسی به صفحه با <span dir="ltr">`activeTab`</span> و بعد از کلیک تو، به‌علاوهٔ یک <span dir="ltr">content script</span> (دکمهٔ پنل سریع) محدود به <span dir="ltr">`https://www.youtube.com/*`</span>. |
| کد تزریق‌شده | دو مورد، فقط در لحظهٔ نیاز: خوانندهٔ متادیتا که عنوان و فهرست زیرنویس را برمی‌گرداند، و صحنهٔ زیرنویس داخل <span dir="ltr">Shadow DOM</span> بستهٔ خودش. هیچ‌کدام در صفحه نمی‌نویسند. |
| نوشتن فایل | فقط از راه <span dir="ltr">`chrome.downloads`</span>. مسیرها دو بار پاک‌سازی می‌شوند و بخش‌های <span dir="ltr">`..`</span> حذف می‌شوند، پس نوشتن داخل پوشهٔ دانلود می‌ماند. |
| انکودر همراه بسته | انکودر <span dir="ltr">MP3</span> از پیش ساخته‌شده با مجوز <span dir="ltr">MPL-2.0</span>، در ورکر بدون دسترسی شبکه، که فقط <span dir="ltr">PCM</span> می‌گیرد. |
| وابستگی‌های شخص ثالث | ندارد. ابزار بیلد، لینت و تست همه نود خالص است. |
| نگهداری داده | هیچ چیز از دستگاه تو بیرون نمی‌رود جز صدایی که برای ترجمه می‌رود. وضعیت جلسه و کیوهای زیرنویسِ روی ویدئو در <span dir="ltr">`storage.session`</span> هستند و با شروع مرورگر پاک می‌شوند. |
| حافظهٔ مدل‌ها | مدل‌هایی که روی کلید تو جواب داده‌اند در <span dir="ltr">`storage.local`</span> و زیر اثر انگشت ۱۶ رقمی <span dir="ltr">SHA-256</span> از کلید نگه داشته می‌شوند، نه خود کلید؛ این فهرست بعد از ۱۲ ساعت منقضی می‌شود. |
| فهرست مدل‌های <span dir="ltr">Live</span> (۱.۴.۰) | <span dir="ltr">`GET /v1beta/models`</span> روی همان میزبان اعلام‌شده، کلید در هدر <span dir="ltr">`x-goog-api-key`</span>، بدون مصرف توکن؛ ۶ ساعت زیر اثر انگشت کلید نگه داشته می‌شود. شناسهٔ مدل دلخواه پیش از رسیدن به <span dir="ltr">WebSocket</span> اعتبارسنجی می‌شود (<span dir="ltr">`a-z 0-9 . _ -`</span>، ۱۲۰ نویسه). |
| اصالت فایل‌ها | با ورک‌فلوی ریلیز ساخته و همراه فایل چک‌سام <span dir="ltr">SHA-256</span> منتشر می‌شوند. |

جزئیات کامل: [<span dir="ltr">README فارسی</span>](https://github.com/QW-AI-Code/doble-parsi/blob/main/README.fa.md) · [<span dir="ltr">CHANGELOG</span>](https://github.com/QW-AI-Code/doble-parsi/blob/main/CHANGELOG.md) · [<span dir="ltr">SECURITY</span>](https://github.com/QW-AI-Code/doble-parsi/blob/main/SECURITY.md)

</div>
