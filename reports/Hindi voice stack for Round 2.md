# Swap Wispr for Sarvam before Monday

The Wispr Flow API is real and well documented, but the team cannot count on getting a key. Wispr's own docs say access is "exclusive" and that the Flow team must approve your organisation, and a site-wide banner says Wispr is "not taking new partnerships". Nothing public from Scaler or Wispr says hackathon participants get API keys. In this hackathon, "Wispr Flow" means the dictation app the team builds with. **Build Round 2 on Sarvam instead.** One self-serve key with **₹100 of free credits** covers three things:

- `saaras:v4` speech-to-text, which accepts the browser's WebM/Opus or MP4 recording directly, so the README's 16 kHz WAV conversion step can be deleted
- `bulbul:v4-flash` Hindi speech
- `sarvam-105b-conversations` for schema-enforced JSON

All three can be called with plain `fetch` from the existing Supabase Edge Function. Sarvam also has the strongest Hindi evidence available: an independent, human-rated leaderboard ranks Saaras v3 **second of more than 30 systems**, ahead of every global cloud vendor. Judges need no key for the deployed link, because secrets stay on the server. For a local Docker run, the zero-key path is Chrome's built-in `hi-IN` recognition plus `speechSynthesis`, with typed text as the last resort. The hard problems are not which vendor to pick. They are things no vendor documents: how "saade teen sau" comes out of STT, which script loanwords and names come back in, and real REST latency. So the number parser must be deterministic code, the money readback must stay, and those three things should be tested in the first two hours. Also confirm the deadline today: the launch press release said submissions close 29 Nov, while the live hackathon page says 30 Nov.

## Wispr's API is documented but closed to new teams

Wispr publishes a full "Voice Interface API": REST and WebSocket transcription, client JWTs and a warm-up endpoint. Step one of its quickstart, though, says **"Flow API is only available by exclusive access. Your organization must be approved by the Flow team before you can use access the dashboard"** ([Wispr Quickstart](https://api-docs.wisprflow.ai/quickstart)). A non-dismissible site banner adds that Wispr has "an exclusive set of partners" and is not taking new ones. That banner was seen in an indexed copy of the page source, and when it was added is unknown. The developer platform shows only a login page, with no signup or waitlist ([platform.wisprflow.ai](https://platform.wisprflow.ai/)). API pricing is private and set by contract, and there is no free tier ([Usage & Billing](https://api-docs.wisprflow.ai/usage_billing)).

The hackathon materials point the same way. The theme is tools "built hands-free with Wispr Flow". The FAQ describes Flow as something that "types" into ChatGPT, Claude or Cursor. The only Wispr reward is **12 months of Flow Pro**, the consumer app ([hackos.scaler.com/wispr](https://hackos.scaler.com/wispr/)). The launch press release says participants will "use Wispr Flow to develop ideas, draft specifications, interact with AI coding tools" and mentions no API access ([Business Standard, 18 Nov 2026](https://www.business-standard.com/content/press-releases-ani/scaler-and-wispr-flow-launch-india-runs-on-voice-a-nationwide-hackathon-to-build-voice-first-solutions-for-bharat-126111800911_1.html)). The README's plan to "get the key from the hackathon organisers" therefore rests on an assumption nothing public supports.

Three actions follow:

- **Today, send one short message** to the organisers, and optionally to enterprise@wisprflow.ai, asking whether Round 2 teams can get API access.
- **Show the Flow app in the demo video and in a "Built with Wispr Flow" README section.** That is plainly what the sponsor is asking for.
- **Do not route audio through the Flow desktop app as a makeshift STT backend.** The Terms ban access "by any means other than our publicly supported interfaces" ([Wispr Terms, 19 Aug 2026](https://wisprflow.ai/terms-of-service)).

Even with a key, Wispr is a weaker fit for a money ledger than its sponsorship suggests. The API is designed not to transcribe verbatim. It markets "auto-edits, removing filler words, getting names right, making their message more concise", for example turning "6pm, actually let's do 7" into "7pm", and the docs expose no switch to turn this off ([Wispr Introduction](https://api-docs.wisprflow.ai/introduction)). Flow "detects one language per dictation, not per word". Hinglish is a separate app mode that "selecting Hindi plus English does not request" ([Wispr Help Center](https://docs.wisprflow.ai/articles/3191899797-use-flow-with-multiple-languages)), and the API accepts only ISO 639-1 codes. So `["hi"]` should be expected to return Devanagari, and `["hi","en"]` makes the model classify each utterance as either Hindi or English. Wispr has no text-to-speech at all ([Wispr full docs index](https://api-docs.wisprflow.ai/llms-full.txt)).

If a key does arrive, put Wispr behind an `STT_PROVIDER=wispr` flag. Use this contract:

- **Endpoint and auth:** `POST https://platform-api.wisprflow.ai/api/v1/dash/api` with `Authorization: Bearer fl-…`.
- **Body:** a JSON body whose only required field is `audio`, a base64 16 kHz WAV (mono 16-bit PCM to be safe) under 25 MB or 6 minutes ([Request Schema](https://api-docs.wisprflow.ai/request_schema)).
- **Optional fields:** `language: ["hi"]`, plus `context.dictionary_context`, `context.user_first_name` and `context.app.type: "other"`.
- **Warm-up:** call `GET …/warmup_dash` when the button is pressed ([Warm Up API](https://api-docs.wisprflow.ai/warm_up_api)).
- **Speed:** Wispr itself says REST is "slower than web socket requests" ([REST API](https://api-docs.wisprflow.ai/rest_api)).

Switch to Wispr only if it beats Sarvam on the day-1 number-word test set.

## One Sarvam key hears, parses and speaks Hindi

Sarvam's three services share one key, header and credit pool. It sends permissive CORS headers, but it has no short-lived browser tokens, so every call should go through `POST /voice`. Do not ship the key to the client ([Sarvam STT FAQ](https://docs.sarvam.ai/api/speech-to-text/faq); [Dictate limitations](https://docs.sarvam.ai/api/api-guides-tutorials/dictate/limitations)). Native `fetch` + `FormData` in Deno is the lowest-risk path. The `sarvamai` npm SDK (1.1.23, published 27 Nov) claims Deno support, but it ships alpha releases almost daily and is unnecessary here ([npm sarvamai](https://www.npmjs.com/package/sarvamai)).

### Speech-to-text: upload the raw recording to saaras:v4

The REST endpoint takes multipart audio of up to **30 s**. Its accepted formats include **WebM, OGG/Opus, MP4/M4A and WAV**, with the codec auto-detected ([STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)). Sarvam's own guide recommends REST for "push-to-talk commands" ([Which STT API](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/which-api-to-use)). `saaras:v4` has been the default since 29 Sep 2026 and is the only non-legacy model. Saarika is gone from the enum. Use the following call:

```ts
// inside POST /voice (Deno). `audio` is the File the browser uploaded via FormData.
const fd = new FormData();
fd.append("file", audio, audio.type.startsWith("audio/mp4") ? "turn.m4a" : "turn.webm");
fd.append("model", "saaras:v4");
fd.append("language_code", "hi-IN");   // fixed code, not "unknown": skips language detection
fd.append("mode", "codemix");          // A/B test against "transcribe" on day 1
fd.append("keyterms", JSON.stringify([ // <=50 terms, <=64 chars each, saaras:v4 only
  "शर्मा", "वर्मा", "मुरार", "थाटीपुर", "Sharma", "Verma", "Morar", "Thatipur",
  "ठेकेदार", "दिहाड़ी", "एडवांस", "खर्ची", "साइट"
]));
const r = await fetch("https://api.sarvam.ai/speech-to-text", {
  method: "POST",
  headers: { "api-subscription-key": Deno.env.get("SARVAM_API_KEY")! },
  body: fd,                            // let fetch set the multipart boundary
});
// 200 -> { request_id, transcript, language_code }
// 400 too long / unreadable file · 402 credits exhausted · 403 bad key · 429 rate limit
```

The modes matter for parsing. Sarvam's documented example for the audio "मेरा फोन नंबर है 9840950950" shows the difference:

- `transcribe` returns Devanagari with digits.
- `codemix` returns "मेरा phone number है 9840950950", keeping English words in Latin script.
- `translit` returns the whole utterance in Roman script.
- `verbatim` spells numbers out as words.

([Saaras model page](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras)). **`codemix` is the best starting point**, because "site", "advance" and "payment" stay as recognisable English tokens. The parser must still accept both scripts.

Keyterms must be one JSON-encoded form field. They only bias recognition and do not force a word into the output. They return a 400 on any model other than v4 ([STT REST guide](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api)). Sarvam validated them with entity lists in native script ([Saaras V4 blog](https://www.sarvam.ai/blogs/introducing-saaras-v4)), so send both scripts and build the list per worker from his thekedars and sites.

Four gotchas come with this endpoint:

- **Empty WebM blobs.** The single most common failure is a blob that is only a container header, which the API rejects with "Failed to read the file". Wait for the final `dataavailable` after `stop()` and check `blob.size > 0` ([STT FAQ](https://docs.sarvam.ai/api/speech-to-text/faq)).
- **Don't send `input_audio_codec` for WebM or MP4.** A January changelog says the field is ignored, while the reference says raw PCM needs it ([Changelog 2026-01-01](https://docs.sarvam.ai/changelog/2026/1/1)).
- **No confidence scores.** The response has no per-word or per-utterance confidence, so "low confidence → re-ask" cannot be built. The README's range rules and the readback are the only safeguards.
- **Auth errors are 403, not 401** ([Authentication](https://docs.sarvam.ai/api-reference/authentication)). Exhausted credits return **402**, which is distinct from a 429 rate limit ([Pricing](https://docs.sarvam.ai/api/getting-started/pricing)).

For noisy evenings, request the mic with `getUserMedia({audio:{channelCount:1, echoCancellation:true, noiseSuppression:true, autoGainControl:true}})`, because the API has no server-side noise-suppression parameter.

### Extraction: schema-enforced JSON, then code re-checks every number

Both older Sarvam chat models are gone: `sarvam-m` was deprecated in June and `sarvam-30b` in August. **`sarvam-105b-conversations`** fits this job because its reasoning is "always off". By contrast, `sarvam-105b` has reasoning on by default, and its reasoning tokens can use up a small `max_tokens` budget entirely. Sarvam's own pages also disagree on whether its default effort is low or medium ([Sarvam-105B](https://docs.sarvam.ai/api/token-factory/models/sarvam-105b)). `/v1/chat/completions` documents `response_format: {type: "json_schema"}` as Structured Outputs that "guarantees the model generates output matching the supplied JSON Schema" ([Chat completions V1](https://docs.sarvam.ai/api-reference/chat/chat-completions-v1)). Any value of `n` other than 1 returns a 400 ([Chat completions](https://docs.sarvam.ai/api/token-factory/chat-completions)).

```ts
await fetch("https://api.sarvam.ai/v1/chat/completions", {
  method: "POST",
  headers: { "api-subscription-key": KEY, "Content-Type": "application/json" },
  body: JSON.stringify({
    model: "sarvam-105b-conversations",
    temperature: 0, max_tokens: 800, n: 1,
    response_format: { type: "json_schema", json_schema: { name: "hazri_turn", schema: HAZRI_SCHEMA } },
    messages: [
      { role: "system", content: SYSTEM_PROMPT }, // intents, number rules, today's date,
                                                  // this worker's thekedars/sites, pending readback
      { role: "user", content: transcript },
    ],
  }),
});
// parse the assistant message content, then validate every field in code
```

Add two fields to the README's entry shape: **`wage_heard` and `paid_heard`**, the amount phrases exactly as transcribed (for example "साढ़े तीन सौ"). Code should then re-derive each number with a deterministic parser, using these rules:

- Lookup tables for both Devanagari and Roman spellings.
- डेढ़/dedh = 1.5 and ढाई/dhai = 2.5.
- साढ़े/saade adds ½, सवा/sawa adds ¼ and पौने/paune subtracts ¼, each applied to the following multiplier (सौ or हज़ार). So "paune do sau" is 175.
- Plain digits pass through.

Accept a value only when the parser and the LLM agree. Then apply the README's 150–2,000 dihadi bounds. This matters because no STT vendor documents how it normalises Hindi fractional number words. Sarvam's examples cover only spoken digit strings. Its own evaluation blog notes that WER scores treat "different written forms of numbers as completely unrelated tokens" ([Evaluating Indian-language ASR](https://www.sarvam.ai/blogs/evaluating-indian-language-asr)).

**Sarvam Dictate** (`POST /v2/dictate`, ₹0.50/min) can return a transcript plus an LLM-generated JSON string in one call ([Dictate clip](https://docs.sarvam.ai/api-reference/dictate/clip)). It is worth a 20-minute latency experiment, but not as the primary path. Its JSON is guided by a prompt rather than enforced by a schema ([Dictate structured output](https://docs.sarvam.ai/api/api-guides-tutorials/dictate/how-to/structured-output)). The readback, "haan/nahi" and single-field correction turns also depend on conversation state, which a separate chat call handles more cleanly. No independent evaluation of sarvam-105b on Hinglish field extraction exists. If the team already has a working key for another LLM with JSON-schema output, using it carries no evidence-based penalty.

### Text-to-speech: bulbul:v4-flash, fed Devanagari only

`bulbul:v3` is not wrong. It is still the API default, and its end of life on 30 Nov 2026 applies only to Sarvam's Voice Agents product, not the TTS API ([Changelog 2026-11-11](https://docs.sarvam.ai/changelog/2026/11/11)). But **`bulbul:v4-flash` is the recommended model for new integrations** ([TTS API reference](https://docs.sarvam.ai/api-reference/text-to-speech/convert)). It costs ₹2 rather than ₹3 per 1,000 characters ([Pricing](https://docs.sarvam.ai/api/getting-started/pricing)), and Sarvam claims under 250 ms time-to-first-audio ([Bulbul V4 Flash blog](https://www.sarvam.ai/blogs/bulbul-v4-flash)). Speaker names are not shared between models: v4-flash uses persona IDs and rejects v3 names like `shubh` with a 400 ([Choose a model](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/how-to/choose-a-model)). Sarvam's Hindi customer-care picks are **`aparna_hi_customer`** (female) and **`shubh_hi_customer`** (male) ([TTS best practices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/best-practices)). The fallback is v3 with `priya` or `shubh` ([Bulbul v3 best practices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/bulbul-v3-best-practices)).

```ts
await fetch("https://api.sarvam.ai/text-to-speech", {
  method: "POST",
  headers: { "api-subscription-key": KEY, "Content-Type": "application/json" },
  body: JSON.stringify({
    text: "आज, शर्मा जी, मुरार साइट। दिहाड़ी छह सौ, मिले तीन सौ। सही है?",
    language_code: "hi-IN",
    model: "bulbul:v4-flash",
    speaker: "aparna_hi_customer",
    pace: 0.9,                    // slightly slower for first-time listeners
    enable_preprocessing: true,   // default is false; normalises stray digits and English words
    output_audio_codec: "mp3",    // "opus" at the default 22050 Hz returns 400
  }),
});
// 200 -> { audios: ["<base64>"] }  decode before playing or storing
```

Two rules decide whether the readback sounds right. First, **TTS input must be Devanagari**: Sarvam warns that Romanised input like "Aapka order confirm ho gaya hai" "significantly reduces output quality" ([Bulbul model page](https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul)). The README's Roman-script replies are fine for human readers, but the string sent to TTS must be something like "अठारह सौ बाकी". Second, have code render amounts as Devanagari words in the workers' own convention ("अठारह सौ" rather than "एक हज़ार आठ सौ"). That way the readback says exactly the number that will be saved. `enable_preprocessing` stays on as a safety net for any stray digits. Punctuation sets the pauses: use "," for a short pause and "।" to end a sentence.

REST returns only after the whole clip is generated. That is fine for replies under 15 words. If the latency test fails, switch to `POST /text-to-speech/stream`, which Sarvam recommends for serverless and edge use ([TTS best practices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/best-practices)). No STT or TTS product offers a Bundeli or Bhojpuri voice or code, so workers will hear standard Hindi.

### Budget, limits and a naturally capped judge key

Since 1 May, the free credits for a verified account are ₹100, down from ₹1,000 ([Changelog 2026-05-01](https://docs.sarvam.ai/changelog/2026/5/1)). At list prices that is roughly 200 minutes of STT at ₹0.49/min, or about 50,000 characters of v4-flash speech. A full turn costs an estimated **₹0.10–0.30**, so ₹100 covers several hundred demo turns. Pay-as-you-go allows **60 requests/min** for both STT and TTS, shared across all keys on an account ([Pricing](https://docs.sarvam.ai/api/getting-started/pricing)). Give each teammate their own development key so the demo key's quota and rate pool stay clean. A dedicated account funded only by its free credits also makes a **self-limiting judge key**: when the credits run out the API returns 402 rather than billing anyone. The status page showed 99.97% uptime for STT, TTS and chat on 28 Nov ([Sarvam status](https://status.sarvam.ai/)). The docs change several times a week, so re-check model names on build day. Sign up now, because what "verified user" requires is undocumented, and the key is shown only once.

## Judges need no key for the link, and only one for Docker

The deployed HTTPS link is the judge path that matters, and it needs nothing from the judge because the keys sit in Edge Function secrets. HTTPS is not optional: `SpeechRecognition` and `getUserMedia` are both secure-context APIs, so plain HTTP works only on localhost and not on a LAN IP ([Web Speech API spec](https://webaudio.github.io/web-speech-api/)). For the Docker Compose path the FAQ mentions, ship a `.env.example` and an env-var table:

- `SARVAM_API_KEY` (required for full function)
- `STT_PROVIDER` = `sarvam` | `wispr` | `browser`
- `WISPR_API_KEY` and `GEMINI_API_KEY` (both optional)
- the Supabase URL and keys

If the submission form asks for keys, give the capped judge key there, never in the public repo. The exact FAQ answers on Docker and keys were not visible, so check the Round 2 brief before shaping the compose file.

Make the client degrade in three steps: Sarvam, then the browser, then typed text. If `/voice` reports no STT key, or returns 402, 429, 5xx or a timeout, the client switches to the browser's `SpeechRecognition` and posts `{text}` to the same endpoint. The README already accepts "fallback text".

Browser recognition has these limits:

- **Chrome and Edge are the only dependable zero-key Hindi recognisers.** By default they send audio to a Google server. Since Chrome 139, `processLocally` with `SpeechRecognition.available()`/`install()` enables on-device recognition, and **`hi-IN` is on Chrome's on-device list** ([MDN SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition); [on-device explainer](https://github.com/WebAudio/web-speech-api/blob/main/explainers/on-device-speech-recognition.md)). The language pack needs a one-time download, so don't call `install()` during a live demo.
- **Firefox 160 recognises on-device, but first prompts for a ~785 MB multilingual model** ([Mozilla Support](https://support.mozilla.org/en-US/kb/speech-recognition-firefox)). That is unsuitable for a judge's first run.
- **Brave exposes the API but fails with a `network` error** ([Stack Overflow](https://stackoverflow.com/questions/74113965/speechrecognition-emitting-network-error-event-in-brave-browser)). Treat that error as "unsupported" and show the text box.
- **Safari has only the prefixed `webkitSpeechRecognition`.**
- **Chrome Android lacks `continuous`**, so start on pointerdown, stop on pointerup, and accept whatever final result arrives at `onend`.

No source documents the output script or number format of Chrome's `hi-IN` recogniser, so test it alongside Sarvam.

Reply audio degrades the same way: Sarvam MP3 first, then `speechSynthesis` with a Hindi voice, then on-screen text. Pick the voice by language prefix (`hi-IN`, `hi_IN` or `hi-HI`), not by name. Hindi voices exist on most platforms: "Google हिन्दी" in desktop Chrome, Microsoft Hemant/Kalpana on Windows, and Lekha on macOS/iOS. Bare Linux and Docker images have none ([talkrapp](https://talkrapp.com/speechSynthesis.html); [invisible_playwright notes](https://github.com/feder-cr/invisible_playwright/blob/cccef5dadb665dafea1bda842f87de66f11ef65f/docs/speech-synthesis-voices.md)). Voices load asynchronously, so wait briefly for `voiceschanged`. `speak()` needs a user gesture, and iOS requires the call inside the handler itself. Chrome cuts utterances after about 15 s, or roughly 200–250 characters, which a 15-word reply stays well under ([TestMu AI](https://www.testmuai.com/learning-hub/speech-synthesis-api-browser-support/)). For Sarvam audio on iOS, unlock playback during the press itself (`audioContext.resume()` or a silent `play()`). For barge-in, call `speechSynthesis.cancel()` and pause the `<audio>` element on the next press.

One honest limit applies: the zero-key path covers voice in and voice out, not understanding. Without some LLM key, extraction needs a rules-only parser for the demo-script patterns. The deterministic number, date and alias code gets most of the way there, so treat that parser as optional.

If Sarvam signup fails, **Gemini is the break-glass backup**. An AI Studio key unlocks `gemini-3.5-transcribe`, which ranks #8 on the independent Hindi leaderboard. It is free on the free tier, accepts WebM and Opus, and takes up to 1,000 `custom_vocabulary` terms ([Gemini transcribe docs](https://ai.google.dev/gemini-api/docs/transcribe)). Gemini 3.8 Flash TTS also supports Hindi on the free tier ([Gemini TTS docs](https://ai.google.dev/gemini-api/docs/speech-generation)). The catch is that free-tier content is "used to improve our products" ([Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)), which must be disclosed for workers' voices.

Self-hosting is a Round 3 idea, not a Round 2 task:

- IndicConformer-600M scores a respectable 8.2% Hindi WER, but it is gated and requires an `HF_TOKEN` ([HF card](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual)).
- Whisper-family Hindi accuracy trails Indic-specific models by a wide margin. One 2026 study measured a 48% WER Whisper-only baseline on its test set ([Scientific Reports](https://www.nature.com/articles/s41598-026-67788-0)).
- Piper's `hi_IN` voices are small but robotic ([Piper voices](https://github.com/rhasspy/piper/blob/master/VOICES.md)).
- No CPU latency for any of these was measured.

## Sixteen README fixes before the first commit

| # | README location | Currently says | Change to |
|---|---|---|---|
| 1 | Title and dialogue labels | "HelloPay" | "Hazri Khata" everywhere; the body, voice flow and greeting already use it |
| 2 | Architecture diagram, STT line | "Speech-to-text ........ Wispr Flow API" | "Speech-to-text ........ Sarvam saaras:v4 (Wispr adapter behind `STT_PROVIDER=wispr`)" |
| 3 | Diagram first line and "Recording" row | "converted to 16 kHz mono WAV in the browser" | "MediaRecorder blob uploaded as-is (`audio/webm;codecs=opus`, or `audio/mp4` on Safari < 18.4); echoCancellation, noiseSuppression and autoGainControl on; reject empty blobs; capped at 25 s (Sarvam REST limit 30 s)" |
| 4 | Tech stack "Speech-to-text" | "Wispr Flow API, REST `POST /api` with API-key auth" | "`POST https://api.sarvam.ai/speech-to-text`, `saaras:v4`, `language_code=hi-IN`, `mode=codemix`, `keyterms` (≤50, Devanagari + Latin)" |
| 5 | "Speech-to-text fallback" | "Browser Web Speech API, `hi-IN`" | "Web Speech `hi-IN` on Chrome/Edge (HTTPS only; Brave errors with `network`; Safari prefixed; no `continuous` on Chrome Android), then typed text and the 1/2 buttons" |
| 6 | "Understanding" and voice flow step 3 | "One LLM call, temperature 0, strict JSON" | "`sarvam-105b-conversations`, `response_format: json_schema`, explicit `max_tokens`; entries carry `wage_heard`/`paid_heard`; code re-parses every amount" |
| 7 | "Text-to-speech" | "Sarvam bulbul:v3, hi-IN" | "`bulbul:v4-flash`, `aparna_hi_customer` (or `shubh_hi_customer`), Devanagari text, `enable_preprocessing: true`, `mp3`; fallback v3 + `priya`, then browser `speechSynthesis`" |
| 8 | "Secrets" row | keys "stored as Edge Function secrets" | Keep it, and add an env-var table plus `.env.example`: `SARVAM_API_KEY`, `STT_PROVIDER`, optional `WISPR_API_KEY`/`GEMINI_API_KEY`, Supabase URL/keys |
| 9 | "Wispr Flow settings" heading | Presented as the primary config | Rename it "Optional Wispr adapter"; use the full URL `https://platform-api.wisprflow.ai/api/v1/dash/api`; audio is base64 16 kHz **mono 16-bit PCM** WAV; add `context.app.type: "other"`; note that REST is Wispr's "slower" path and that a warm-up endpoint exists |
| 10 | Wispr `language` row | `["hi","en"]` "for mixed words like site and advance" | `["hi"]`. Flow picks one language per dictation, `hi`+`en` does not produce Hinglish, and the API has no Hinglish code |
| 11 | "Output script" note | "The docs don't say whether Hindi comes back in Devanagari or Roman letters" | "Sarvam documents it: `codemix` = Devanagari with English words in Latin; `translit` = all Roman. The parser accepts both scripts and digits" |
| 12 | "API access" note | "get the key from the hackathon organisers" | "No public evidence that organisers issue Wispr API keys; we asked on 28 Nov; the build does not depend on it" |
| 13 | Noise table, "Hindi number words" | "Understand sau, hazaar, dedh, dhai…" | "A deterministic parser over Devanagari, Roman and digits (dedh 1.5, dhai 2.5, saade +½, sawa +¼, paune −¼, × sau/hazaar), cross-checked against the LLM. No STT vendor documents Hindi fractional number normalisation" |
| 14 | Reply rules and example replies | Replies in Roman script | "Text sent to TTS is Devanagari, with amounts as Devanagari words generated by code (e.g. 'अठारह सौ'). Roman lines in this README are for readers" |
| 15 | "Dialects" test note | "Check how it handles Bundeli, Bhojpuri and Marwari" | Add: "Sarvam has no Bhojpuri, Bundeli or Marwari code; Bhojpuri WER is 4–5× Hindi in the Voice of India benchmark; the readback is the safeguard" |
| 16 | Build checklist | Wispr key, WAV conversion, "speech-to-text with the Wispr Flow API", "bulbul:v3" | Get a Sarvam key and run the day-1 tests; delete the WAV item; STT with saaras:v4; TTS with bulbul:v4-flash; add a `speechSynthesis` fallback, HTTPS deploy, Docker Compose + `.env.example`, and a demo video with live voice and a "built with Wispr Flow" clip |

## Two hours of tests settle the open unknowns

The most important unknowns are about the users, not the vendors. The June 2026 Voice of India benchmark covered 306,000 utterances from 675 districts. It found that low-resource varieties like Bhojpuri suffer **WERs 4–5× higher than Hindi**. It also found "a systematic 3.1–4.3% male-speaker penalty" across all architectures, and that models "fail catastrophically for out-of-region migrants" ([Voice of India, arXiv 2604.19151](https://arxiv.org/html/2604.19151v3)). Male migrant labourers with Bundeli or Bhojpuri accents, calling from noisy places, sit at the intersection of all three weaknesses. Clean-audio vendor numbers therefore overstate what the demo will see. Run the tests below against the deployed function before writing extraction prompts.

| # | Unknown | Test | Decision it drives |
|---|---|---|---|
| 1 | Deadline and rules | Check the Round 2 brief or dashboard: submit date (29 vs 30 Nov), Docker and env-var rules, any Wispr keys on offer | Hour plan; whether to build the Wispr adapter |
| 2 | Plumbing | One STT, one chat and one TTS call from the deployed Edge Function; force a bad key (expect 403) | Map 402, 403 and 429 to spoken and on-screen messages |
| 3 | Recording formats | Record on Chrome desktop, Android Chrome and iPhone Safari; check `blob.size > 0`; upload | A "Failed to read the file" error means fixing the recorder before anything else |
| 4 | Hindi number words | Two speakers say: छह सौ, साढ़े तीन सौ, ढाई हज़ार, डेढ़ सौ, सवा पाँच सौ, पौने दो सौ, साठ vs सात, अठारह सौ, बारह सौ पचास, "roz paanch sau", "teen sau nahi, chaar sau". Run each in `transcribe` and `codemix` | Log digits vs words vs ०–९; parser + LLM must score 12/12 on clean audio; pick the mode |
| 5 | Script and names | Say Sharma, Verma, Morar, Thatipur, site, advance and kharchi, with and without keyterms | Which script the keyterms use; alias rows such as शर्मा/Sharma |
| 6 | Extraction | 10 transcripts, including "Somvaar se budhvaar Verma ke yahan, roz paanch sau" (must give 3 entries) and a self-correction | 10/10 schema-valid; any wrong amount caught by code |
| 7 | REST latency | 20 runs; time each hop and release-to-first-audio | If the median is over ~3 s, move TTS to `/text-to-speech/stream` and trim the prompt |
| 8 | Noise and dialect | 5 utterances near traffic, a fan or a TV, plus one Bundeli/Bhojpuri-flavoured line from a native speaker | Confirm the "Awaaz saaf nahi aayi" re-ask path fires; state the error rate in the README |
| 9 | Readback voice | "₹600" with `enable_preprocessing` on and off vs "छह सौ रुपये"; `aparna_hi_customer` vs `shubh_hi_customer` vs v3 `priya`; also try the undocumented `ishita_hi_numbers` persona | Lock the voice and the number-word rendering |
| 10 | Browser fallback | Chrome, Edge, Brave, Firefox and Safari: recognition script and numbers, Hindi voice in `getVoices()`, iOS playback after a fetch | Turn the results into feature-detection branches |

## Sarvam leads the evidence; Gemini is the spare

| Option | Hindi accuracy evidence | Cost / free tier | Signup friction | Browser audio accepted | Hindi TTS | Fit for this build |
|---|---|---|---|---|---|---|
| **Wispr Flow API** | No published Hindi WER; auto-edits cannot be disabled | Private contract, no free tier | Closed: "exclusive access", no new partners | Base64 16 kHz WAV in JSON only | None | Unusable unless organisers hand over a key |
| **Sarvam** (saaras:v4, bulbul:v4-flash, sarvam-105b) | Saaras v3 **#2** on the independent leaderboard; Sarvam Audio 5.0% Hindi WER (Voice of India); v4 vendor claim 5.80% | STT ₹0.49/min; TTS ₹2/1k chars; **₹100 free** | Self-serve, minutes | WebM, OGG/Opus, MP4/M4A, WAV, MP3 | Yes; 48 Hindi voices on v4-flash | **Primary** |
| **Gemini API** (3.5 Transcribe + 3.8 Flash TTS) | #8 independent; 4.0% FLEURS (per Microsoft's card) | Free tier (content used for training); paid $0.003/min | AI Studio key | WebM, Opus, M4A, WAV, OGG | Yes; Flash TTS, auto language detection | **Break-glass backup** |
| **Azure** (MAI-Transcribe-2 + neural TTS) | #6 independent; 3.7% FLEURS (vendor); lists `bho-IN` | $0.10/h offer; F0 tier 5 h STT + 0.5M TTS chars/month (MAI coverage unverified) | Azure subscription | **WAV, MP3 or FLAC only** | 9 hi-IN neural voices | Accurate but needs transcoding and a cloud account |
| **ElevenLabs** (Scribe v2/v3) | Scribe v2 #9; Realtime #31 | Pricing not retrieved | Account | WebM, OGG, MP4, M4A | Strong global TTS ranks (English-centric arena) | Good TTS, no advantage here |
| **OpenAI** gpt-transcribe | #16 independent; 6.2% FLEURS | $0.0045/min; no free speech tier | Prepaid credit | WebM, M4A, WAV, OGG, MP3 | Voices "optimized for English" | Weak fit |
| **Deepgram** Nova-3 multi | #23; keyterms reported failing on Indian names | $200 credit, no card | Easy | Broad | Hindi Aura voices unconfirmed | Poor fit |
| **Groq** Whisper large-v3 | Not on Hindi tables; Whisper weak on Hindi | Free: 20 RPM, 2,000 req/day | Key | WebM, M4A, OGG, WAV | None | Low-key STT spare only |
| **Browser** Web Speech + `speechSynthesis` | Unpublished | Free | None | Direct mic | OS voices; none on Linux | **Zero-key fallback** |
| **Self-hosted** IndicConformer / faster-whisper + Piper | IndicConformer 8.2% Hindi WER | Free compute | Gated HF token | Any, via ffmpeg | Piper hi_IN (robotic) | Stretch only |

Sources: [voiceofindia.ai](https://voiceofindia.ai/), [Voice of India paper](https://arxiv.org/html/2604.19151v3), [MAI-Transcribe-2 model card](https://microsoft.ai/pdf/MAI-Transcribe-2-Model-Card.pdf), [Azure MAI-Transcribe docs](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/mai-transcribe), [Azure language support](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support), [Azure pricing](https://azure.microsoft.com/en-us/pricing/details/speech/), [ElevenLabs STT](https://elevenlabs.io/docs/overview/capabilities/speech-to-text), [Artificial Analysis TTS arena](https://artificialanalysis.ai/text-to-speech/leaderboard/provider-voice), [gpt-transcribe](https://developers.openai.com/api/docs/models/gpt-transcribe), [OpenAI TTS guide](https://developers.openai.com/api/docs/guides/text-to-speech), [Deepgram pricing](https://deepgram.com/pricing), [Deepgram discussion #1208](https://github.com/orgs/deepgram/discussions/1208), [Groq STT](https://console.groq.com/docs/speech-to-text), [Groq rate limits](https://console.groq.com/docs/rate-limits).

The strongest counter-case for a non-Sarvam stack is **Azure**. MAI-Transcribe-2 posts the best vendor FLEURS figure for Hindi (3.7%) and ranks #6 independently, and Azure is the only provider found that lists Bhojpuri (`bho-IN`). But MAI-Transcribe accepts only WAV, MP3 or FLAC, runs only in specific regions, and needs a cloud subscription. That is two days of friction for a gain the readback already covers. **ElevenLabs** probably has the most natural TTS, but that judgement rests on an English-centric arena rather than a Hindi test. Two patterns in the independent rankings hold for every vendor. Streaming siblings score far worse on Hindi than batch models: Scribe v2 ranks #9 but Scribe v2 Realtime #31, and GPT Transcribe #16 but GPT Live Transcribe #20. Push-to-talk with a single upload is therefore the accuracy-optimal design, not just the simplest one. The leaderboard's per-model WER numbers were unreadable, so treat these as ranks only. Saaras v4 itself is not yet on the independent table; v3 is. The #1 system is an open-source model, Bodhan Indic Transcribe Core, which this research did not evaluate for deployment. Bhashini is ruled out because organisation onboarding goes through a government review with "no fixed turnaround time" ([productgrowth.in](https://productgrowth.in/insights/ai-ml/bhashini-api-integration-guide-indian-languages/)).

## Conclusion

The vendor decision turns out to be the easy part. Sarvam wins on evidence, cost, format tolerance and signup speed, and the swap removes a whole build task (the WAV conversion) rather than adding one. The real safety mechanism in Hazri Khata is the README's "read back before saving" loop. No STT API exposes confidence scores or documents Hindi fractional numbers, and the target users are where every benchmarked model performs worst. So the architecture that protects a worker's ₹1,800 is deterministic number code, cross-checked against a schema-bound LLM and confirmed aloud in Devanagari. The judges should see that design argued explicitly in the demo.

Two second-order implications are worth using. Saaras v4 is "optimized for 8KHz telephony audio" ([Saaras model page](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras)), so the same STT call carries straight over to the README's post-prototype missed-call and WhatsApp line. That turns the browser prototype into a credible first step rather than a dead end. And Wispr's best role in this submission is the one the sponsor actually describes: the tool the team visibly builds with. A clean adapter seam keeps the API option open if access ever opens, without staking Monday's build on it.
