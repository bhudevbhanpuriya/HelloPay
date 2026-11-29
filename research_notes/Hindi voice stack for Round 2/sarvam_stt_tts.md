# Sarvam AI STT (Saaras) + TTS (Bulbul) + LLM/Dictate: build-ready reference (verified 28 Nov 2026)

Method note: All docs.sarvam.ai pages below were fetched live on 2026-11-28 through their `.md` endpoints (append `.md` to any docs URL). SDK facts come from the npm registry and PyPI JSON, plus the published package contents (sarvamai 1.1.23 tarball and 0.1.50 wheel). The CORS facts come from my own OPTIONS preflight requests to api.sarvam.ai on 2026-11-28. The docs change several times a week (see changelog), so re-check anything critical on build day.

## Q1. Speech-to-text (Saaras): models, parameters, formats, limits, streaming, response shape, number handling, benchmarks

### Takeaway
Use `POST https://api.sarvam.ai/speech-to-text` (multipart) with `model=saaras:v4`, `language_code=hi-IN` and `mode=transcribe` or `codemix`. Browser WebM/Opus and Safari MP4 are both accepted and auto-detected, and REST has a hard 30 s cap. The earlier 22-23 Nov notes are essentially correct for STT. The only gap is that Saarika has disappeared from the accepted model enum. The Realtime WebSocket only takes raw PCM and is overkill for push-to-talk under 25 s.

### Cited Findings

**Endpoint, auth, models**
- REST endpoint: `POST https://api.sarvam.ai/speech-to-text`, `Content-Type: multipart/form-data`, header `api-subscription-key`. REST is for "quick responses under 30 seconds". Longer audio goes to the Batch API — [STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)
- `Authorization: Bearer <key>` is also accepted on all endpoints. Auth failures return **403, not 401** (`error.code = invalid_api_key_error`) — [Authentication](https://docs.sarvam.ai/api-reference/authentication)
- `model` allowed values are **only `saaras:v3` and `saaras:v4`**. `saaras:v4` = "default, recommended, latest". `saaras:v3` = "legacy; use saaras:v4" — [STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe). The Python SDK enum matches: `SpeechToTextModel = Literal["saaras:v3", "saaras:v4"]` (sarvamai 0.1.50 wheel, `types/speech_to_text_model.py`) — [PyPI sarvamai](https://pypi.org/project/sarvamai/)
- Model history: saaras:v4 was introduced 18 Aug 2026, went GA on Voice Agents 2 Sep 2026, and became the default on REST/Batch/WebSocket when `model` is omitted on **29 Sep 2026** — [Changelog 2026-09-29](https://docs.sarvam.ai/changelog/2026/9/29); [Changelog 2026-08-18](https://docs.sarvam.ai/changelog/2026/8/18). The default moved from `saarika:v2.5` to `saaras:v3` on 29 Jun 2026, when "saarika:v2.5 remains available as a legacy model" — [Changelog 2026-06-29](https://docs.sarvam.ai/changelog/2026/6/29). Saarika no longer appears in the current API enum.
- Saaras v2.5 / `/speech-to-text-translate` is deprecated ("Do not use it"). Use `/speech-to-text` with `mode="translate"` instead — [Saaras model page](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras)

**Request parameters (REST, multipart form fields)**
- `file` (required): "WAV, MP3, AAC, AIFF, OGG, OPUS, FLAC, MP4/M4A, AMR, WMA, WebM, and PCM". Codec is auto-detected except for raw PCM (`pcm_s16le`, `pcm_l16`, `pcm_raw`), which needs `input_audio_codec` and must be 16 kHz. "Works best with audio files sampled at 16kHz". Multi-channel audio is merged to mono — [STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)
- `mode` (default `transcribe`): `transcribe | translate | verbatim | translit | codemix` — [STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)
- `language_code`: `unknown` (auto-detect), `hi-IN`, `bn-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `od-IN`, `pa-IN`, `ta-IN`, `te-IN`, `en-IN`, `gu-IN`, `as-IN`, `ur-IN`, `ne-IN`, `kok-IN`, `ks-IN`, `sd-IN`, `sa-IN`, `sat-IN`, `mni-IN`, `brx-IN`, `mai-IN`, `doi-IN`. **No Bhojpuri or Bundeli code** (Maithili `mai-IN` is the only Bihari-group language) — [STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe). Saaras "includes dialects and accents of the above languages" and supports code-mixed audio — [Saaras model page](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras)
- `with_timestamps` (default false): chunk-level timestamps only (`timestamps.words[]`, `start_time_seconds[]`, `end_time_seconds[]`). Each entry is a sentence or phrase. "Word-level timestamps are not supported." There is no diarization on REST — [STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)
- `input_audio_codec` accepted values in SDK 0.1.50: `aac, aiff, amr, flac, mp3, mp4, mpeg, mpeg3, ogg, opus, pcm_l16, pcm_raw, pcm_s16le, wav, wave, webm, x-aac, x-aiff, x-flac, x-m4a, x-mp3, x-mpeg-3, x-ms-wma, x-wav` (from `types/input_audio_codec.py` in the [sarvamai wheel](https://pypi.org/project/sarvamai/)). **Conflict:** the 1 Jan 2026 changelog says "Removed the `input_audio_codec` parameter ... it will be ignored" — [Changelog 2026-01-01](https://docs.sarvam.ai/changelog/2026/1/1). The current reference still documents it as required for PCM — [STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)
- `keyterms`: "up to 50 domain-specific terms", "up to 64 characters" each, "**Only supported with `model=saaras:v4`**", "Sent as a JSON-encoded array in one multipart form field, e.g. `keyterms=["Sarvam","New Delhi","Vistaar"]`. Do not use the older `keyterm` or `hotwords` fields." Keyterms "bias recognition — they do not guarantee that a term will appear" — [STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe). Using keyterms with any other model returns 400 — [STT REST guide](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api). Sarvam validated keyterms "in the L5 setting where the domain-entity list is provided in native script" — [Saaras V4 blog](https://www.sarvam.ai/blogs/introducing-saaras-v4)
- Python SDK signature (0.1.50): `speech_to_text.transcribe(file, model, mode, language_code, with_timestamps, input_audio_codec, keyterms)` (wheel `speech_to_text/client.py`) — [PyPI sarvamai](https://pypi.org/project/sarvamai/)

**Response shape**
- `{request_id, transcript, language_code, timestamps?, language_probability?}`. `language_code` is the predominant language, or null. `language_probability` (0-1) is present only when `language_code` is omitted or `unknown` — [STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe). The model page example also shows `diarized_transcript: null` (Batch only) — [Saaras model page](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras)
- There is **no per-word or per-utterance confidence** field. The only confidence is `language_probability` — [STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)
- Error body: `{error: {request_id, message, code}}`. Codes: `invalid_request_error, internal_server_error, unprocessable_entity_error, insufficient_quota_error, invalid_api_key_error, authentication_error, not_found_error, rate_limit_exceeded_error, model_call_error, gateway_timeout_error, billing_service_unavailable_error`. HTTP codes: 400/403/429/500/503 — [STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe). STT returns 400 (not 422) for validation errors — [Errors & troubleshooting](https://docs.sarvam.ai/api/getting-started/errors-troubleshooting)

**Limits**
- REST: max 30 s per request. Batch: 2 h per file, 20 files per job, diarization up to 20 speakers — [STT overview](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/overview)
- Exceeding 30 s gives `400 invalid_request_error` "Audio duration exceeds the maximum limit of 30 seconds". An empty or corrupt file gives "Failed to read the file, please check the audio format" — [STT REST guide](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api)
- Accepted MIME variants include `webm`, `mp4`, `x-m4a`, `ogg`, `opus`, `wav`, `mpeg` and others. Streaming endpoints do NOT accept these containers — [STT overview](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/overview)

**Modes and numbers (what Hindi numbers come back as)**
- Documented example for audio "मेरा फोन नंबर है 9840950950":
  - `transcribe` gives `मेरा फोन नंबर है 9840950950` ("proper formatting and number normalization")
  - `translate` gives `My phone number is 9840950950`
  - `verbatim` gives `मेरा फोन नंबर है नौ आठ चार zero नौ पांच zero नौ पांच zero` ("preserving filler words and spoken numbers as-is")
  - `translit` gives `mera phone number hai 9840950950`
  - `codemix` gives `मेरा phone number है 9840950950`
  - Source: [STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe); [Saaras model page](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras)
- The Saaras V4 blog describes the modes this way:
  - transcribe: "Numerals normalized, punctuation restored"
  - translate: "Faithful English translation with numbers normalized"
  - translit: "the whole utterance in English script ... 'WhatsApp language'"
  - codemix: "Transcribe mode plus keeps native english words in english"
  - Source: [Saaras V4 blog](https://www.sarvam.ai/blogs/introducing-saaras-v4)
- `translate` mode "always produces English text" — [Saaras model page](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras)

**Streaming STT**
- Realtime (new, recommended for live audio): `wss://api.sarvam.ai/speech-to-text-realtime/ws`.
  - Query params: `language_code` (**required**; `auto` for detection, NOT `unknown`), `model=saaras:v4`, `stream_type` (`fast | balanced` default | `simulated`), `mode` (applies to the final transcript only; partials are plain transcription), `endpointing` (`vad` default | `manual`), `encoding` (`linear16` default, `linear32`, `mulaw`, `alaw`; mono only), `sample_rate` (8000 or 16000 only), `threshold` 0.3, `silence_duration_ms` 1000, `prefix_padding_ms` 300, `min_speech_duration_ms` 250, `return_timestamps`, `prompt`, `keyterms` (JSON array, v4 only)
  - Events: client sends `audio_input` as base64 JSON. Server sends `transcript.partial`, `transcript.final`, `vad.speech_start/end`, `session.end` (with billed `audio_duration_s`)
  - Closes after 60 s with no audio (1008). Odia uses `or-IN` here, not `od-IN`
  - Source: [Realtime streaming guide](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/realtime-streaming)
- Manual turn control: `endpointing=manual` with client `speech_start` / `speech_end` / `flush` events — [Realtime streaming guide](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/realtime-streaming)
- Realtime formats are "Raw PCM only (`linear16`, `linear32`, `mulaw`, `alaw`)". The legacy WS (`/speech-to-text/ws`) accepts "WAV and raw PCM only" — [STT overview](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/overview). WebSocket messages are "base64 JSON messages, not binary frames". Send ~100 ms chunks; on `fast`, a frame over 500 ms (16,000 bytes) is rejected with `chunk_too_large` — [STT FAQ](https://docs.sarvam.ai/api/speech-to-text/faq)
- Browser auth for Realtime WS: "via the WebSocket subprotocol `api-subscription-key.<key>`" — [Realtime WS reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe/realtime/ws)
- Sarvam's own decision guide lists REST for "voice search, push-to-talk commands, transcribing a short voice note" — [Which STT API](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/which-api-to-use)
- The SDK `connect()` helpers "do not expose `keyterms` yet". Use a raw WebSocket and append the query param — [Keyterms how-to](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/how-to/keyterms)

**Latency and benchmarks (vendor-reported)**
- Saaras V4 blog (dated Sep 25, 2026) claims "time to first token below 150 ms" (context implies streaming) — [Saaras V4 blog](https://www.sarvam.ai/blogs/introducing-saaras-v4)
- Same blog, per-language WER table (dataset name not captured in my extraction):
  - Hindi: **Saaras V4 5.80** vs ElevenLabs Scribe v2 11.53, Deepgram Nova3 23.35, GPT-4o Transcribe 8.63
  - Hindi LLM-WER: Saaras V4 7.57 vs 12.96 / 24.67 / 9.94
  - Overall WER: 11.52 vs 14.34 / 14.39 / 25.42
  - Source: [Saaras V4 blog](https://www.sarvam.ai/blogs/introducing-saaras-v4)
- Same blog, Vistaar overall LLM-WER: Saaras V4 **11.12** vs Scribe v2 14.44, Nova3 23.33, GPT-4o Transcribe 25.89. IndicContextEval (keyterm L5): 16.03% WER. Language-ID error rate: 2.9% across the top 10 Indian languages, 5.22% across 22 — [Saaras V4 blog](https://www.sarvam.ai/blogs/introducing-saaras-v4)
- Saaras v4 is "optimized for 8KHz telephony audio", and the changelog says it "improves ... robustness to noisy, code-mixed audio" — [Saaras model page](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras); [Changelog 2026-09-02](https://docs.sarvam.ai/changelog/2026/9/2)
- Older Saaras v2.5 COMET scores were on the "Vistaar+Indicvoices Benchmark ... including code-mixed content, noisy environments" (legacy section of the docs) — [Saaras model page](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras)
- FAQ generic accuracy claim: "Clear speech: 95-98%; moderate noise: 90-95%; heavy accent or background noise: 85-90%" (no dataset named) — [STT FAQ](https://docs.sarvam.ai/api/speech-to-text/faq)
- Sarvam's own evaluation blog (2 Apr 2026) warns that WER treats "different written forms of numbers as completely unrelated tokens" and penalizes code-mix script mismatches — [Evaluating Indian-language ASR](https://www.sarvam.ai/blogs/evaluating-indian-language-asr)

**Delta vs the team's 22-23 Nov notes (STT)**
- Confirmed: the endpoint, header and multipart format; saaras:v4 as default; all 5 modes; `unknown` for auto-detect (REST); keyterms limits of 50 terms × 64 chars as a JSON array in one field, v4 only; the <30 s REST cap; WebM acceptance; no word-level confidence — sources above.
- Additions:
  - Keyterms also work on both WebSockets (since 22 Sep 2026) — [Changelog 2026-09-22](https://docs.sarvam.ai/changelog/2026/9/22)
  - Realtime WS uses `auto`, not `unknown` — [Realtime streaming guide](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/realtime-streaming)
  - Saarika is no longer in the model enum — [STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)

### Inferences
- For push-to-talk under 25 s, REST with the MediaRecorder blob is the right call. Realtime WS would need an AudioWorklet to downsample to 16 kHz PCM16, base64 framing, and a server-side socket for key safety. That is not worth it in a 2-day build.
- Set `language_code=hi-IN` explicitly rather than `unknown`. Bundeli/Bhojpuri-flavoured Hindi could be mis-detected (as `mai-IN` or `ur-IN`, for example), and a fixed code skips detection. The FAQ also mentions a "+10%" language-detection surcharge (see Q6 conflict).
- `codemix` is probably the best mode for downstream LLM extraction: Devanagari Hindi with English loanwords ("advance", "site", "contractor") kept in Latin, and digits normalized. `translate` (English with digits) is a viable alternative if the extraction step is English-only.
- Number words: every documented mode except `verbatim` emits digits for a spoken digit string. Sarvam does not document how it normalizes Hindi compound or fractional quantity words ("छह सौ" = 600, "साढ़े तीन सौ" = 350, "ढाई हज़ार" = 2500, "सवा", "पौने"). Keep a fallback Hindi number-word parser, and/or let the LLM normalize. Test these phrases on day 1.
- Use keyterms for domain vocabulary in Devanagari: site and locality names around Gwalior, contractor names, and words like "दिहाड़ी", "ठेकेदार", "मज़दूरी", "एडवांस". The blog validated native-script entity lists.
- Safari's `audio/mp4` and Chrome's `audio/webm;codecs=opus` both map to accepted MIME types. Name the multipart file with a matching extension (`.webm` / `.m4a`) and Blob type.

### Gaps
- No published latency for REST STT on a ~10-25 s clip (the 150 ms figure is streaming time-to-first-token). Measure it.
- No documented maximum upload size in bytes for REST `/speech-to-text`. Dictate documents 10,000,000 bytes. A 25 s Opus clip is ~100-200 KB, so this is likely irrelevant.
- No Sarvam-published WER specifically for noisy construction-site audio or for Bundeli/Bhojpuri-accented Hindi. No independent (non-Sarvam) 2026 benchmark found.
- Exact output for Hindi compound/fractional number words in each mode is not documented. Must be tested empirically.
- Whether `saarika:v2.5` still answers requests is not stated. It is absent from the enum, so assume it is unavailable.

## Q2. Text-to-speech (Bulbul): models, Hindi speakers, parameters, limits, numbers and Romanized input, streaming, latency

### Takeaway
`POST https://api.sarvam.ai/text-to-speech` with JSON `{text, language_code:"hi-IN", model, speaker}` returns base64 audio in `audios[]`. `bulbul:v3` is still the default when `model` is omitted, and `bulbul:v4-flash` is the recommended/latest model. **`bulbul:v2` has been removed and returns 400**, which corrects the earlier notes. Write replies in Devanagari, because Romanized Hindi "significantly reduces output quality". Turn on `enable_preprocessing` for numbers and ₹ amounts, and use v4-flash persona IDs such as `aparna_hi_customer` or `shubh_hi_customer` (v3 names like `shubh` are rejected on v4-flash).

### Cited Findings

**Endpoint, models, speakers**
- `POST https://api.sarvam.ai/text-to-speech`, `Content-Type: application/json`. The response is JSON, and "each item in `audios` is base64-encoded audio that you must decode before use. The audio is WAV unless you set `output_audio_codec`" — [TTS API reference](https://docs.sarvam.ai/api-reference/text-to-speech/convert)
- `model` allowed values: `bulbul:v3`, `bulbul:v4-flash`. v4-flash is "the latest model, recommended for new integrations". v3 is "the API default when `model` is omitted" — [TTS API reference](https://docs.sarvam.ai/api-reference/text-to-speech/convert)
- "Removed model `bulbul:v2` — Returns HTTP `400`" — [Choose a model](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/how-to/choose-a-model)
- Speakers are not shared between models. A mismatch returns 400 with a message like "Speaker 'shubh' is not compatible with model bulbul:v4-flash. Available speakers ... are: ..." — [Choose a model](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/how-to/choose-a-model)
- bulbul:v3 has 37 speakers (default `shubh`): shubh, aditya, ritu, priya, neha, rahul, pooja, rohan, simran, kavya, amit, dev, ishita, shreya, ratan, varun, manan, sumit, roopa, kabir, aayan, ashutosh, advait, anand, tanya, tarun, sunny, mani, gokul, vijay, shruti, suhani, mohit, kavitha, rehan, soham, rupali — [TTS API reference](https://docs.sarvam.ai/api-reference/text-to-speech/convert)
- bulbul:v3 recommended Hindi voices: male `shubh`, `ashutosh`; female `priya`, `suhani` — [Bulbul v3 best practices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/bulbul-v3-best-practices)
- bulbul:v4-flash persona naming:
  - IDs follow `<name>_<lang>_<style>`, default `shubh_enhi_ads`
  - 224 persona IDs are live, and Hindi `hi` has 48 voices / 116 speaker IDs ("deepest coverage")
  - `enhi` = English+Hindi code-mixed (6 voices / 13 IDs)
  - Source: [TTS best practices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/best-practices)
- bulbul:v4-flash Hindi "expert picks": customer care, female `aparna_hi_customer` then `aarti_hi_customer`; sales, male `shubh_hi_customer`; appointments, male `shubh_hi_ecomm` then `ratan_hi_customer_expressive`; collections, female `simran_hi_recovery`. For genuinely mixed English-Hindi copy use `simran_enhi_customer`, `ishita_enhi_customer` or `shubh_enhi_banking` — [TTS best practices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/best-practices)
- The v4-flash enum also contains `ishita_hi_numbers`, `shubh_hi_customer`, `ritu_hi_customer`, `ritu_hi_customer_warm`, `sanchita_hi_assistant`, `simran_hi_assistant` and many more Hindi personas — [TTS API reference](https://docs.sarvam.ai/api-reference/text-to-speech/convert)
- TTS `language_code` (required) is one of 11 values: `bn-IN, en-IN, gu-IN, hi-IN, kn-IN, ml-IN, mr-IN, od-IN, pa-IN, ta-IN, te-IN`. **No Bhojpuri/Bundeli** — [TTS API reference](https://docs.sarvam.ai/api-reference/text-to-speech/convert)

**Parameters (same on both models)**
- Ranges and defaults:
  - `text`: 1-2,500 chars
  - `pace`: 0.5-2.0 (default 1.0)
  - `pitch`: -0.5 to 0.5 (default 0.0)
  - `loudness`: 0.1-2.5 (default 1.0)
  - `temperature`: 0.01-1.0 (default 0.6)
  - `speech_sample_rate`: 8000/16000/22050/24000/32000/44100/48000 (default 22050; streaming accepts only ≤24000)
  - Out-of-range values give 400
  - Source: [TTS API reference](https://docs.sarvam.ai/api-reference/text-to-speech/convert)
- `output_audio_codec` (default `wav`): `mp3, linear16, mulaw, alaw, opus, flac, aac, wav`. "`opus` works at 8000, 16000, 24000 and 48000 Hz. At the default 22050 Hz it returns a `400`" — [TTS API reference](https://docs.sarvam.ai/api-reference/text-to-speech/convert)
- `enable_preprocessing` (default **false**) "Normalizes English words and numeric entities (such as numbers and dates) before synthesis" — [TTS API reference](https://docs.sarvam.ai/api-reference/text-to-speech/convert)
- `dict_id` applies a pronunciation dictionary (`p_` + 8 hex characters; an unknown ID gives 404). `enable_cached_responses` is beta and "not guaranteed" — [TTS API reference](https://docs.sarvam.ai/api-reference/text-to-speech/convert)
- Bulbul has no SSML support — [Bulbul model page](https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul)

**Script, numbers, punctuation**
- "Romanised Indic input degrades quality: Transliterated input (e.g., `"Aapka order confirm ho gaya hai"`) significantly reduces output quality. Always use native script for Indic words (e.g., `"आपका order confirm हो गया है"`)" — [Bulbul model page](https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul)
- Numbers: "Set `enable_preprocessing=True` and write numbers, dates and currency the way they appear in print. Standard digit grouping such as `10,000` or `5,00,000` is fine." Example: `"आपका bill ₹5,00,000 है, due date 15/03/2026 है।"`. `language_code` "drives number, date and entity reading rules" — [TTS best practices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/best-practices)
- Punctuation controls pauses: `,` is a short pause, `।` ends a sentence after Indic script, and you should "keep sentences short". Chunk on sentence boundaries — [TTS best practices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/best-practices)
- "Writing the raw base64 string from a REST response to a file produces corrupted audio. Decode first" — [TTS best practices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/best-practices)

**Streaming and latency**
- Three transports:
  - HTTP stream `POST /text-to-speech/stream`: chunked raw bytes, 3,500-char limit, default codec `mp3`, "playable before completion"
  - REST: JSON base64, 2,500 chars, default `wav`
  - WebSocket `wss://api.sarvam.ai/text-to-speech/ws`: base64 chunks, 2,500 chars per message, default `mp3`
  - "If a person is waiting for the first word, use HTTP streaming or WebSocket. REST returns only after the full clip is generated."
  - Source: [TTS best practices](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/best-practices)
- Sarvam's guidance for server-side use: "Generate audio on a server, proxy it to a client, or run on serverless or edge → HTTP stream" — [Which TTS API](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/which-api-to-use)
- Bulbul V4 Flash blog (Oct 13, 2026): "under 250 ms time-to-first-audio" in production, "₹20 per 10,000 characters". No p50/p90 or MOS figures published there — [Bulbul V4 Flash blog](https://www.sarvam.ai/blogs/bulbul-v4-flash)
- Bulbul V3 reaches end of life on **Voice Agents** on 30 Nov 2026 (extended from 10 Nov), but "Bulbul V3 remains available on the Text-to-Speech API" — [Changelog 2026-11-11](https://docs.sarvam.ai/changelog/2026/11/11)

**Delta vs the team's 22-23 Nov notes (TTS)**
- Confirmed: the endpoint and body; base64 `audios`; v3 as default and v4-flash as latest; no Bundeli/Bhojpuri voice.
- Corrections:
  - `bulbul:v2` is removed (400), not "legacy" — [Choose a model](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/how-to/choose-a-model)
  - `shubh` / `priya` work only on v3. On v4-flash you must use persona IDs — [Bulbul model page](https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul)

### Inferences
- Recommended config for short Hindi replies:
  - `model: "bulbul:v4-flash"` (cheaper, see Q3), `speaker: "aparna_hi_customer"` (female) or `"shubh_hi_customer"` (male), `language_code: "hi-IN"`, `enable_preprocessing: true`
  - `output_audio_codec: "mp3"` for smaller payloads to the browser, and `pace` ~0.9 for low-literacy listeners
  - Fall back to `bulbul:v3` + `priya`/`shubh` if a v4 persona sounds off
- Have the LLM produce the spoken reply in Devanagari with digits and ₹ (e.g. "आज की मज़दूरी ₹600 जुड़ गई।"), not Romanized Hindi. If the LLM emits Hinglish in Latin script, transliterate it before TTS (Sarvam has a transliterate API) or prompt for Devanagari output.
- For a 1-2 sentence reply (<200 chars), REST is fine and simplest. Use HTTP stream only if perceived latency is a problem. From an Edge Function you can pipe the stream straight to the browser.
- Bundeli/Bhojpuri users will hear standard Hindi. This is a product-framing point, not a blocker.

### Gaps
- No published REST TTS latency for short Hindi text. The <250 ms is streaming time-to-first-audio. Measure it.
- How Bulbul reads digits with `enable_preprocessing=false` (the default) is not documented. Test "₹600" and "350 रुपये" both ways.
- No independent MOS or listener comparison found for v4-flash Hindi personas vs v3.
- The purpose of the `ishita_hi_numbers` persona is not documented beyond its name.

## Q3. Pricing, free credits, rate limits, signup and credit programs (Nov 2026)

### Takeaway
A new verified account gets **₹100** of free, non-expiring credits (cut from ₹1,000 on 1 May 2026). That covers roughly 200 minutes of STT or ~50,000 characters of Bulbul v4-flash, which is ample for a hackathon demo. Pay-as-you-go limits are 60 req/min for STT REST and for TTS REST/stream. Running out of credits returns **402**, which is distinct from 429. There is a Startup Program (6-12 months of credits, application-based) but no hackathon-specific programme was found.

### Cited Findings
- "Sarvam offers **₹100 worth of free credits** for every verified user on signup ... Credits are universal and never expire." Prices are in ₹ and exclude GST — [Pricing, credits & rate limits](https://docs.sarvam.ai/api/getting-started/pricing)
- "New accounts now receive ₹100 in free credits (previously ₹1,000)" (1 May 2026) — [Changelog 2026-05-01](https://docs.sarvam.ai/changelog/2026/5/1)
- Exhausted credits give `402` (`insufficient_quota_error`), "separate from a `429` rate limit". Adding credits does not change plan or rate limits — [Pricing](https://docs.sarvam.ai/api/getting-started/pricing). For STT/TTS/Chat the SDK raises the base error with `statusCode === 402` (no dedicated exception) — [SDKs](https://docs.sarvam.ai/api/getting-started/sdks)
- Plans: Pay as you go (no fee), Pro ₹9,999/mo, Growth ₹49,999/mo, Business ₹1,99,999/mo, Enterprise — [Pricing](https://docs.sarvam.ai/api/getting-started/pricing)
- Prices (pay as you go):
  - STT (real-time, streaming, batch): **₹0.49/min**, "billed per second"; with diarization ₹0.59
  - TTS per 1,000 chars: **Bulbul v4 Flash ₹2.00**, **Bulbul v3 ₹3.00**
  - Dictate ₹0.50/min
  - Translate ₹2/1k chars, transliteration ₹2/1k chars
  - `sarvam-105b`: ₹10 input / ₹0.25 cached / ₹25 output per 1M tokens ("Introductory pricing ... through the end of 2026")
  - Source: [Pricing](https://docs.sarvam.ai/api/getting-started/pricing)
- STT FAQ billing: audio "rounded up to the nearest second, minimum charge: 1 second" — [STT FAQ](https://docs.sarvam.ai/api/speech-to-text/faq)
- Rate limits (pay as you go / Pro / Growth):
  - STT REST: 60 / 100 / 4,000 req/min
  - STT WebSocket: 20 / 100 / 100 concurrent
  - TTS REST and HTTP stream: 60 / 200 / 1,000 req/min
  - TTS WebSocket: 60 / 200 / 1,000 concurrent
  - sarvam-105b: 60 / 200 / 300 req/min
  - Default open-weight LLMs: 50 / 200 / 1,000 req/min
  - Dictate clip: 60 / 100 / 4,000 req/min
  - Limits are per account (all keys share one pool), token-bucket refill
  - Source: [Pricing](https://docs.sarvam.ai/api/getting-started/pricing)
- Signup and key: create an account on the dashboard (indus.sarvam.ai), then "manually generate your API key". The key value is shown only once at creation. Org-level keys are "not currently supported" — [Authentication](https://docs.sarvam.ai/api-reference/authentication). Docs home: "Create a key and make your first call in a minute" — [Docs home](https://docs.sarvam.ai/llms.txt). Quickstart: "Get started ... in < 5 minutes" — [Quickstart](https://docs.sarvam.ai/api/getting-started/quickstart)
- Startup Program: "Approved startups receive 6–12 months of API credits tailored to their needs". Application form asks for company, funding stage (including "Bootstrapped"/"Pre-Seed"), APIs of interest and expected scale. No approval timeline is stated — [Sarvam Startup Program](https://www.sarvam.ai/startup-program)

### Inferences
- Rough per-turn cost (inference from list prices) comes to ≈₹0.10-0.30 per voice turn, i.e. several hundred demo turns on ₹100:
  - 10 s of STT ≈ ₹0.08
  - A 100-char v4-flash reply ≈ ₹0.20
  - A sarvam-105b call with ~800 input / 150 output tokens ≈ ₹0.012
- Using v4-flash rather than v3 cuts the TTS cost by a third.
- 60 req/min on pay-as-you-go is fine for judging demos. Each team member should have their own account/key if they load-test, because limits are per account.
- Applying to the Startup Program is unlikely to pay out within a 2-day window, since no SLA is published.

### Gaps
- What "verified user" means (phone OTP, email, PAN/KYC?) is not documented in the pages read. No KYC requirement was found, but it was not explicitly ruled out.
- No hackathon-specific Sarvam credit programme was found for "India Runs on Voice". Ask the organisers whether sponsor credits exist.
- Whether the ₹100 free credits can be used while GST or billing details are absent was not stated.

## Q4. SDKs (`sarvamai` npm/pip), Deno/Supabase Edge and browser compatibility, CORS

### Takeaway
The current SDKs are **npm `sarvamai` 1.1.23** and **PyPI `sarvamai` 0.1.50**, both published 27 Nov 2026. The JS SDK claims Deno v1.25+, Cloudflare Workers, Bun and browser-friendly bundling. The API sends permissive CORS headers (`Access-Control-Allow-Origin: *`), so direct browser calls technically work, but that exposes the key. Sarvam offers no short-lived browser tokens, so proxy through the Edge Function. Plain `fetch` + `FormData` in Deno is the lowest-risk path.

### Cited Findings
- npm `sarvamai`: dist-tags `latest: 1.1.23` (published 2026-11-27T10:46Z), `alpha: 1.1.23-alpha.4`. `engines.node >=18.0.0`, single dependency `ws ^8.16.0`, ESM and CJS builds. `browser` field maps `fs`, `os`, `path`, `crypto` and `stream` to false. Subpath exports include `./speechToText`, `./speechToTextRealtimeStreaming`, `./speechToTextStreaming`, `./textToSpeech`, `./textToSpeechStreaming`, `./dictate` and `./chat` — [npm registry: sarvamai](https://registry.npmjs.org/sarvamai) / [npm page](https://www.npmjs.com/package/sarvamai)
- npm README "Runtime Compatibility": "Node.js 18+, Vercel, Cloudflare Workers, Deno v1.25+, Bun 1.0+, React Native". A custom `fetcher` can be supplied for unsupported environments — [npm page](https://www.npmjs.com/package/sarvamai)
- PyPI `sarvamai` latest **0.1.50** (uploaded 2026-11-27T10:43), `requires_python >=3.8,<4.0` — [PyPI sarvamai](https://pypi.org/project/sarvamai/)
- Method names:
  - JS: `new SarvamAIClient({ apiSubscriptionKey })`, then `client.speechToText.transcribe({file, model, mode, keyterms, language_code})`, `client.textToSpeech.convert({text, language_code, model, speaker, enable_preprocessing})` (returns `{audios}`), `client.textToSpeech.convertStream(...)`, `speechToTextStreaming`, `textToSpeechStreaming`
  - Python: `SarvamAI(api_subscription_key=...)` / `AsyncSarvamAI`, then `client.speech_to_text.transcribe(...)`, `client.text_to_speech.convert(...)`, `convert_stream`, `sarvamai.play.save()`
  - Sources: [Saaras model page](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras); [Choose a model](https://docs.sarvam.ai/api/api-guides-tutorials/text-to-speech/how-to/choose-a-model); [SDKs](https://docs.sarvam.ai/api/getting-started/sdks)
- Dictate in the SDK: `client.dictate.transcribe(file=..., language_code="hi-IN", output_rules=...)` — [Dictate structured output](https://docs.sarvam.ai/api/api-guides-tutorials/dictate/how-to/structured-output)
- SDK retries: per-request `max_retries` / `timeout_in_seconds` options. The SDK retries 408, 429 and 5xx up to 2 more times, following `Retry-After` (documented for Dictate) — [SDKs](https://docs.sarvam.ai/api/getting-started/sdks); [Dictate error handling](https://docs.sarvam.ai/api/api-guides-tutorials/dictate/how-to/error-handling)
- CORS (my own preflight test, 2026-11-28): `OPTIONS` with `Origin: http://localhost:5173` to `https://api.sarvam.ai/speech-to-text`, `/text-to-speech` and `/v1/chat/completions` each returned `HTTP/2 200`, `access-control-allow-origin: *`, `access-control-allow-headers: api-subscription-key,content-type`, `access-control-allow-methods: DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT` and `access-control-max-age: 600` (server: uvicorn) — [api.sarvam.ai/speech-to-text](https://api.sarvam.ai/speech-to-text) (empirical test, not a docs statement)
- Sarvam's own browser recipe calls `fetch("https://api.sarvam.ai/speech-to-text", { headers: {"api-subscription-key": ...}, body: formData })` from the page, but warns: "Don't ship your API key in client-side code. In production, upload the recording to your own backend" — [STT FAQ](https://docs.sarvam.ai/api/speech-to-text/faq)
- "Browser tokens. There are no short-lived keys. A browser WebSocket cannot send the key header → Open the socket from your server" — [Dictate limitations](https://docs.sarvam.ai/api/api-guides-tutorials/dictate/limitations)

### Inferences
- In a Supabase Edge Function (Deno), the simplest robust path is native `fetch` with a `FormData` that carries the uploaded Blob plus `model`, `mode`, `language_code` and `keyterms` (`JSON.stringify([...])`). No SDK is needed, which avoids npm-compat edge cases (the `ws` dependency, Node `fs`/`stream` shims). `npm:sarvamai@1.1.23` should also work given the Deno v1.25+ claim, but this was not tested here.
- Do not use `fs.createReadStream` anywhere in Deno or the browser. Pass `Blob`/`File` objects.
- Because CORS is open, a fallback exists: in a pinch, the browser could call TTS directly with a throwaway key. That is acceptable only for a local demo, never a deployed URL.
- Pin the exact SDK version. Alpha releases shipped daily from 23 to 27 Nov 2026, which signals active churn.

### Gaps
- I did not execute the JS SDK inside Deno or Supabase Edge Runtime. Runtime support is the README's claim.
- No official statement in the docs about CORS policy. The finding is empirical and could change.

## Q5. Sarvam LLM for strict-JSON Hinglish field extraction (brief) and Dictate (audio to JSON in one call)

### Takeaway
`sarvam-m` (deprecated June 2026) and `sarvam-30b` (deprecated Aug 2026) are gone. The only Sarvam chat models are `sarvam-105b` (128K context, reasoning on by default) and `sarvam-105b-conversations` (32K, reasoning off, built for voice/real-time). Both are on `POST /v1/chat/completions`, which documents `response_format` with `json_schema` (Structured Outputs) and `json_object`. Separately, **Sarvam Dictate** (`POST /v2/dictate`) takes a ≤30 s clip plus `output_rules` and returns cleaned text and an LLM-generated JSON string in one call (₹0.50/min). It is a candidate to replace a separate STT + LLM hop.

### Cited Findings
- "Sarvam-M (24B) has been deprecated and is no longer available through the Chat Completions API" — [Chat completions](https://docs.sarvam.ai/api/token-factory/chat-completions); `sarvam-m` deprecated 5 Jun 2026 — [Changelog 2026-06-05](https://docs.sarvam.ai/changelog/2026/6/5); `sarvam-30b` deprecated 18 Aug 2026, "Sarvam-105B is now the only supported Sarvam chat model" — [Changelog 2026-08-18](https://docs.sarvam.ai/changelog/2026/8/18)
- Since 22 Nov 2026, `sarvam-105b` and `sarvam-105b-conversations` run on the Sarvam-105B-1711 weights, with no API change — [Changelog 2026-11-22](https://docs.sarvam.ai/changelog/2026/11/22)
- Endpoints:
  - `POST https://api.sarvam.ai/v1/chat/completions` (Sarvam models)
  - `POST /v2/chat/completions` (OpenAI-compatible; Sarvam plus open-weight `glm5.3`, `glm5.3-flash`, `gemma4`, `deepseekv4.1-flash-1017`)
  - Bearer auth is accepted for OpenAI-compatible tooling
  - Sources: [Chat completions V1 reference](https://docs.sarvam.ai/api-reference/chat/chat-completions-v1); [Chat completions](https://docs.sarvam.ai/api/token-factory/chat-completions)
- `response_format`: "`{ "type": "json_schema", "json_schema": {...} }` enables Structured Outputs which guarantees the model generates output matching the supplied JSON Schema. Setting `{ "type": "json_object" }` enables the older JSON mode" — [Chat completions V1 reference](https://docs.sarvam.ai/api-reference/chat/chat-completions-v1)
- Reasoning gotchas:
  - On `sarvam-105b`, "reasoning ... is enabled by default, and reasoning tokens count toward completion tokens, a small `max_tokens` can be consumed entirely by reasoning". Fix by raising `max_tokens` or disabling reasoning (`reasoning_effort=None`)
  - `sarvam-105b-conversations` is "always off" for reasoning and has a 32K context
  - Source: [Sarvam-105B](https://docs.sarvam.ai/api/token-factory/models/sarvam-105b)
  - **Conflict:** the model page says default `reasoning_effort` is `low`, while the V1 reference says "default: medium" — [Chat completions V1 reference](https://docs.sarvam.ai/api-reference/chat/chat-completions-v1)
- Claimed Indic ability: "Trained extensively on native script, romanized, and code-mixed inputs across the 10 most-spoken Indian languages". It "Wins 90% of pairwise comparisons across Indian language benchmarks" (vendor claim) — [Sarvam-105B](https://docs.sarvam.ai/api/token-factory/models/sarvam-105b)
- `n` must be 1 on every model (since 7 Nov 2026), otherwise 400 — [Chat completions](https://docs.sarvam.ai/api/token-factory/chat-completions)
- LLM price history (it has changed three times):
  - ₹29.28/₹73.2 per 1M (from 5 Aug 2026) — [Changelog 2026-08-18](https://docs.sarvam.ai/changelog/2026/8/18)
  - ₹15/₹60 (10 Oct) — [Changelog 2026-10-10](https://docs.sarvam.ai/changelog/2026/10/10)
  - Now ₹10/₹25 introductory through end-2026 — [Pricing](https://docs.sarvam.ai/api/getting-started/pricing)
  - The free ₹100 credits are "universal" across APIs — [Pricing](https://docs.sarvam.ai/api/getting-started/pricing)
- **Dictate** (`POST https://api.sarvam.ai/v2/dictate`):
  - Input: "Audio of 30 seconds or less, up to 10,000,000 bytes", formats including WebM and MP4/M4A
  - Fields: `language_code` (includes `auto`, `hi-IN`), `mode` (`transcribe | verbatim | translit | codemix`, no translate), `vocabulary` (up to 1,000 entries), `context`, `style`, `output_rules` (≤4,000 chars)
  - Response: `transcript` (raw ASR), `text` ("numbers as digits", fillers removed), `output.text` (present when `output_rules` is sent), `degraded`, `usage`
  - Sources: [Dictate clip reference](https://docs.sarvam.ai/api-reference/dictate/clip); [Dictate limitations](https://docs.sarvam.ai/api/api-guides-tutorials/dictate/limitations); `DictateMode` enum in [sarvamai 0.1.50](https://pypi.org/project/sarvamai/)
- Dictate structured output: send a prompt such as "Return only one JSON object with exactly these keys ... Use null for a value that was not said", then `json.loads(res.output.text)` (output is a string you parse). Sarvam's Hindi sales-call example extracts `quantity: 40` and `unit_price_inr: 6800`. Tips: describe each key's type, say what to write when a value is missing, and "write every value in English" for Indic audio — [Dictate structured output](https://docs.sarvam.ai/api/api-guides-tutorials/dictate/how-to/structured-output)
- Dictate soft failures: "A `200` can still be a soft failure ... `text` is the raw transcript and `degraded` says why. A degraded call is not billed." A clip of only background noise gives `200` with empty `text` — [Dictate error handling](https://docs.sarvam.ai/api/api-guides-tutorials/dictate/how-to/error-handling)
- Dictate price is ₹0.50/min, with rate limits the same as STT — [Dictate overview](https://docs.sarvam.ai/api/api-guides-tutorials/dictate/overview). It combines Saaras V4 with a Sarvam 105B model trained for dictation (secondary-source summary) — [ISV World](https://www.isvworld.com/search/news/3023958)

### Inferences
- For strict JSON with a separate LLM call, use `sarvam-105b-conversations` (no reasoning tokens, lower latency) or `sarvam-105b` with `reasoning_effort: null`, plus `response_format: {type: "json_schema", ...}`. Always set `max_tokens` explicitly and validate the JSON server-side.
- Dictate with `output_rules` could collapse STT, extraction and JSON into one request for ₹0.50/min. Keep `transcript` for logging and as an STT fallback. You still need a TTS call for the spoken reply. Because `output.text` is prompt-guided rather than schema-enforced, validate it and fall back to the chat API on parse failure.
- Number words: Dictate's `text` promises "numbers as digits", and an LLM step can also be told to normalize "साढ़े तीन सौ" to 350 explicitly in `output_rules` or the system prompt.

### Gaps
- No independent evaluation of sarvam-105b (or Dictate) on Hinglish/Bundeli field extraction or JSON reliability was found.
- Dictate latency for a ~10-25 s clip is not published. It runs an LLM finishing step after ASR, so expect it to be slower than plain STT. Measure it.
- The V2 feature-support table's checkmarks did not render in the markdown, so per-model `response_format` support on `/v2` for `sarvam-105b` could not be confirmed from the table. It is explicitly documented on `/v1`.

## Q6. Known issues, outages, community complaints and gotchas (2026)

### Takeaway
No major 2026 developer complaints about Saaras/Bulbul were found in reliable sources. The status page shows "fully operational" with 99.97% uptime for STT, TTS and Chat as of 28 Nov 2026. The real risks are integration gotchas: empty WebM blobs, the 30 s cap, the 402-vs-429 distinction, speaker/model mismatches, opus at 22050 Hz, Romanized TTS input, and PCM-only streaming. The docs and APIs are also changing rapidly.

### Cited Findings
- Status on 2026-11-28: "We're fully operational". Speech To Text 99.97% uptime, Text To Speech 99.97%, Chat Completion 99.97% — [Sarvam status page](https://status.sarvam.ai/). A past incident, "Issue Affecting Speech-to-Text Batch Processing", was resolved (date not captured) — [Status incident](https://status.sarvam.ai/incidents/01KP5XG1MM64XXG4CWS9HHVNQH)
- Pipecat open issue: "SarvamSTTService never reconnects after its websocket drops" (relevant only if you use Pipecat or WS STT) — [pipecat-ai/pipecat#6000](https://github.com/pipecat-ai/pipecat/issues/6000)
- Empty WebM blob: "The most common mistake is uploading an **empty WebM blob** (a container header with no audio frames), which the API rejects with 'Failed to read the file, please check the audio format.'" Fix: wait for the final `dataavailable` after `stop()` and check `blob.size > 0` — [STT FAQ](https://docs.sarvam.ai/api/speech-to-text/faq)
- Error taxonomy: `402 insufficient_quota_error` (retrying won't help); 429 can mean `rate_limit_exceeded_error`, `model_rate_limit_exceeded_error` (upstream capacity), `seat_budget_exhausted_error` or `audio_duration_busy_error`; 503 `model_overloaded`, retry with backoff — [Errors & troubleshooting](https://docs.sarvam.ai/api/getting-started/errors-troubleshooting)
- Realtime WS: rate-limit and quota failures also close with code `1003` (the same code as an invalid key) — [Realtime streaming guide](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/realtime-streaming)
- Stale or conflicting docs:
  - The STT FAQ lists "Language detection (+10%)" and "Speaker diarization (+20%)" surcharges and refers to a "Starter" plan, but the current pricing page lists no language-detection surcharge and has no "Starter" plan — [STT FAQ](https://docs.sarvam.ai/api/speech-to-text/faq) vs [Pricing](https://docs.sarvam.ai/api/getting-started/pricing)
  - `input_audio_codec` is "removed" per the Jan 2026 changelog yet still documented — [Changelog 2026-01-01](https://docs.sarvam.ai/changelog/2026/1/1) vs [STT API reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)
  - Default `reasoning_effort` is low vs medium (see Q5)
- Pace of change: the changelog has entries on 23, 22, 18, 16, 11, 9, 7, 6 and 3 Nov 2026 alone. The 11 Nov entry extends Bulbul V3 end-of-life on Voice Agents to 30 Nov 2026, the same day as the hackathon deadline (the API is unaffected) — [Changelog index](https://docs.sarvam.ai/changelog); [Changelog 2026-11-11](https://docs.sarvam.ai/changelog/2026/11/11)
- Community: a Reddit thread questions Sarvam's overall performance, but it is about the company's LLM ambitions rather than API defects — [r/IndiaFinance](https://www.reddit.com/r/IndiaFinance/comments/1xyi20w/the_curious_case_of_sarvam_ai_nationalism_non/). I found no reliable sources documenting specific Saaras/Bulbul API defects in 2026.

### Inferences
- Build-day checklist:
  1. Generate the key and store it immediately (it is shown once).
  2. Hit `/speech-to-text` from the Edge Function with a real Chrome WebM and a real Safari MP4 recording.
  3. Test the Hindi number phrases in `transcribe` and `codemix`.
  4. Test TTS with `enable_preprocessing` on and off for "₹600".
  5. Handle 402 separately in the UI ("credits exhausted"), and add one retry with backoff on 429/5xx.
  6. Pin `sarvamai@1.1.23` if you use the SDK at all.
- Guard the 30 s cap client-side: stop recording at ~25 s, and reject blobs under ~1 KB or under ~0.3 s of duration before upload.
- Noisy sites: there is no server-side noise-suppression parameter on REST STT. Use `getUserMedia({audio:{noiseSuppression:true, echoCancellation:true, autoGainControl:true}})` in the browser (inference; browser-dependent effectiveness).

### Gaps
- No complete 2026 incident history was retrievable from the status page (the scrape returned only the current view).
- No Discord or X threads with concrete Saaras v4 / Bulbul v4-flash complaints were found within the search budget.
- No first-hand reports were found on Safari MP4 uploads to Sarvam specifically. Support is inferred from the documented MIME list (`mp4`, `x-m4a`).
