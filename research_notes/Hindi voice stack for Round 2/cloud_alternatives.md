# Non-Sarvam cloud speech APIs for Hindi / Hinglish STT and TTS (state as of 28 Nov 2026)

Scope: OpenAI, Google (Gemini API and Google Cloud), Microsoft Azure, Deepgram, ElevenLabs, plus brief notes on AssemblyAI, Gnani, Reverie and Bhashini. Wispr Flow and Sarvam are out of scope. The target is a 2-day hackathon build: short (<25 s) noisy Hindi/Bundeli/Bhojpuri utterances mixed with English words, Hindi number words and local names, recorded in the browser as WebM/Opus or MP4.

Reading key: "Cited Findings" come from pages fetched on 28 Nov 2026 unless a different date is given. Anything from training knowledge or inference sits under "Inferences" or "Gaps" and is labelled as such.

---

## Q1. Which providers have the best published or independent accuracy for Hindi, and especially for code-mixed, noisy or telephony Hindi? (Includes current model names.)

### Takeaway
The most credible independent source is the human-evaluated **voiceofindia.ai** leaderboard (AI4Bharat + IIT Madras + Josh Talks; 21,020 Hindi samples). Among the providers covered here, it ranks them in this order: **Microsoft MAI-Transcribe-2 (#6)** > MAI-Transcribe-1.5 (#7) > **Gemini 3.5 Transcribe (#8)** > **ElevenLabs Scribe v2 (#9)** > Azure Fast Transcription (#10) > Gemini 3.8 Flash (#12) > **OpenAI GPT-Transcribe (#16)** > Gnani Prisma v2.5 (#17) > **Deepgram Nova-3 (#23)**. The older OpenAI gpt-4o-transcribe and gpt-4o-mini-transcribe, and ElevenLabs Scribe v2 Realtime, rank near the bottom. Sarvam Saaras v3 is #2 and AWS Amazon Transcribe is #5. Vendor FLEURS numbers (Microsoft's own model card) point the same way for Hindi: MAI-Transcribe-2 3.7%, Gemini 3.5 Transcribe 4.0%, GPT-Transcribe 6.2%, Scribe v2 9.5%. Scribe v3 and Gemini 3.5 Transcribe Live had not been benchmarked on voiceofindia.ai at the time of the snapshot.

### Cited Findings

**Current model lineup (Nov 2026)**
- **OpenAI.** The recommended file model is `gpt-transcribe`: "Start with `gpt-transcribe`. This is the recommended model for transcribing recorded speech in its original language." The realtime model is `gpt-live-transcribe`. `gpt-4o-transcribe`, `gpt-4o-mini-transcribe`, `whisper-1`, `gpt-4o-transcribe-diarize` and `/v1/audio/translations` are deprecated and "will shut down on **February 26, 2027**." — [OpenAI STT guide](https://developers.openai.com/api/docs/guides/speech-to-text)
- GPT-Transcribe was released on 28 July 2026 (secondary source) — [Spokenly blog](https://spokenly.app/blog/gpt-transcribe); announcement thread: [OpenAI community](https://community.openai.com/t/gpt-live-transcribe-and-gpt-transcribe-two-new-transcription-models-in-the-api/1388318)
- The OpenAI model description says gpt-transcribe "supports unstructured context, keyword hints, and multiple language hints to improve transcription of domain terms, multilingual audio, and code-switching." — [gpt-transcribe model page](https://developers.openai.com/api/docs/models/gpt-transcribe)
- Other OpenAI audio models in the catalogue: `gpt-realtime-whisper` (streaming STT), `gpt-realtime-1.5` ("best voice model for audio in, audio out"), `gpt-audio-1.5` (audio in/out over Chat Completions), `gpt-live-1` and `gpt-live-1.1` ("Full-duplex voice model for multilingual conversations"), `gpt-realtime-translate`. The pricing page also lists `gpt-realtime-2.1` and `gpt-realtime-2.1-mini`. — [OpenAI models catalogue](https://developers.openai.com/api/docs/models); [OpenAI pricing](https://developers.openai.com/api/docs/pricing)
- **Google Gemini API.** `gemini-3.5-transcribe` (batch) and `gemini-3.5-transcribe-live` (Live API streaming). The docs say it "Automatically detects languages across 85+ locales. Handles intra-sentence and inter-sentential code-switching without manual configuration." hi-IN and en-IN are listed. — [Gemini transcribe docs](https://ai.google.dev/gemini-api/docs/transcribe)
- Gemini 3.5 Transcribe was released on 26 Aug 2026. "Google reports that its final transcript arrives 70% faster than with Chirp 3, the model it replaces" (secondary) — [Micdrop, 2026](https://micdrop.dev/blog/top-speech-to-text-apis-voice-agents). The **Google Cloud Chirp 3** STT docs still call it "the latest generation of Google's multilingual ASR-specific generative models", so the "replaces" claim is unconfirmed by Google Cloud docs — [Chirp 3 docs](https://docs.cloud.google.com/speech-to-text/docs/models/chirp-3)
- General Gemini models with audio input: Gemini 3.8 Flash, 3.6 Flash and 3 Flash Preview (all priced for audio input) — [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)
- **Microsoft Azure.** MAI-Transcribe-1.5 and MAI-Transcribe-2 both support `hi`. "For commonly blended language pairs such as Hinglish and Spanglish, handles conversations that move between languages mid-utterance." The page was updated 20–25 Nov 2026. — [Azure MAI-Transcribe docs](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/mai-transcribe)
- Azure Fast Transcription and "Azure LLM Speech transcription" both support `hi-IN` **and `bho-IN` (Bhojpuri)** — [Azure language support](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support)
- **Deepgram.** `flux-general-multi` covers en, es, fr, de, **hi**, ru, pt, ja, it, nl — [Deepgram models overview](https://developers.deepgram.com/docs/models-languages-overview). For Nova-3, Deepgram staff said (Apr 2025) "the only offering we have for Nova-3 Hindi-English support is multilingual" — [Deepgram GitHub discussion #1208](https://github.com/orgs/deepgram/discussions/1208)
- **ElevenLabs.** `scribe_v3` ("most accurate ... successor to scribe_v2") and `scribe_v3_live` ("most accurate real-time ... with turn prediction"). `scribe_v2` and `scribe_v2_realtime` are still current; `scribe_v1` is deprecated. — [ElevenLabs models](https://elevenlabs.io/docs/overview/models). Scribe v3 has "27% fewer word errors than Scribe v2 on FLEURS", and Scribe v3 Live has "44% lower semantic WER than Scribe v2 Realtime on FLEURS" (vendor claims) — [ElevenLabs STT docs](https://elevenlabs.io/docs/overview/capabilities/speech-to-text)
- **AssemblyAI.** "AssemblyAI-STT-3.7" supports `hi`. Universal-2 supports `hi` at the "Good accuracy (>10% to ≤25% WER)" tier — [AssemblyAI supported languages](https://www.assemblyai.com/docs/speech-to-text/pre-recorded-audio/supported-languages). A Universal-3.5 Pro model exists and is marketed with "native code switching" — [Rewindex snapshot of AssemblyAI pricing page, 17 Nov 2026](https://rewindex.com/change/p23659)

**Independent benchmark: voiceofindia.ai (human-powered, blind; Hindi view; 21,020 samples per model; page cached 27 Nov 2026)**
- The leaderboard was developed by AI4Bharat, IIT Madras and Josh Talks. It describes itself as "India's First Human-Powered Multimodal Evaluation" with "No vendor self-evaluation". Filters cover noise, duration, gender, age and income. Bhojpuri and Chhattisgarhi are among its 15 languages. — [voiceofindia.ai](https://voiceofindia.ai/)
- Hindi STT rank order: 1 Bodhan Indic Transcribe Core (open source); 2 Sarvam Saaras v3; 3 Bodhan Indic Transcribe Flex; 4 Murf Finch-1 (streaming, Nov 2026); 5 Amazon Transcribe; **6 Microsoft MAI-Transcribe-2 (Sep 2026)**; 7 MAI-Transcribe-1.5; **8 Gemini 3.5 Transcribe (Aug 2026)**; **9 ElevenLabs Scribe v2**; 10 Microsoft Fast Transcription API (Oct 2026); 11 Maya Transcribe One; 12 Gemini 3.8 Flash; 13 NVIDIA Nemotron 3.5 Transcribe; 14 Microsoft Realtime Transcription API (streaming); 15 Gemini 3 Flash; **16 OpenAI GPT Transcribe**; **17 Gnani Prisma v2.5**; 18 SraVaani (IISc); 19 Grok Voice Transcribe 2.0; **20 OpenAI GPT Live Transcribe (streaming)**; 22 Gemma E4B; **23 Deepgram Nova 3**; 24 Meta OmniASR 7B v2; 25 OpenAI GPT Realtime; 30 GPT-4o mini Transcribe; **31 ElevenLabs Scribe v2 Realtime**; 32 GPT-4o Transcribe — [voiceofindia.ai](https://voiceofindia.ai/); [voiceofindia.ai/stt](https://voiceofindia.ai/stt)
- The headline card shows "Best Overall: Indic Transcribe Core, Bodhan, 3.39% WER". The per-model OI-WER numbers came through garbled in the scrape (negative values), so **only the rank order is reliable here** — [voiceofindia.ai](https://voiceofindia.ai/)

**Vendor benchmarks**
- Microsoft MAI-Transcribe-2 model card (3 Sep 2026; FLEURS plus the Artificial Analysis benchmark). Hindi WER: MAI-Transcribe-2 **3.7%**, Gemini 3.1 Pro 4.3%, Gemini 3.5 Transcribe 4.0%, ElevenLabs Scribe v2 9.5%, Gemini 3.6 Flash 4.7%, GPT-transcribe 6.2%, Whisper v3-large 17.4%. In the PDF text the competitor names render as "Gestint"; they are read here as "Gemini". This is a vendor self-benchmark on read speech (FLEURS), not code-mixed or noisy speech. — [MAI-Transcribe-2 model card](https://microsoft.ai/pdf/MAI-Transcribe-2-Model-Card.pdf)
- ElevenLabs puts Hindi in its "High Accuracy (>5% to ≤10% WER)" tier — [ElevenLabs STT docs](https://elevenlabs.io/docs/overview/capabilities/speech-to-text)
- 60db (a vendor) claims #1 on its own Hindi ASR benchmark, with ElevenLabs at rank 4 and 15.74% WER (84.26% accuracy). This is vendor marketing — [60db Hindi ASR benchmark](https://60db.ai/benchmarks/hindi-asr)
- A blog benchmark reports Sarvam Saaras v3 at 19.31% WER on IndicVoices across 10 languages, "beating GPT-4o Transcribe, Gemini 3 Pro" — [Anurag Wagh blog, 2026](https://anuragwagh.com/blog/sarvam-saaras-v3-vs-whisper-vs-google-stt-benchmark)

**Code-mixed / names evidence**
- A user report dated 30 Jul 2026 says Nova-3 Multilingual "often fails the transcription of Many local Names (Indian) ... Using Keyword Prompting does not help in this case." — [Deepgram GitHub discussion #1208](https://github.com/orgs/deepgram/discussions/1208)
- English-centric WER benchmarks such as AA-WER (Gemini 3.5 Transcribe 2.6%, Whisper Large v3 4.1%, Nova-3 5.2%) are not Hindi results — [Metawhisp, 2026](https://metawhisp.com/blog/gemini-3-5-transcribe-vs-deepgram-whisper/)

### Inferences
- For Hindi accuracy among the providers covered here, the order is roughly: Azure MAI-Transcribe-2 ≈ Gemini 3.5 Transcribe > ElevenLabs Scribe v2/v3 > OpenAI gpt-transcribe >> Deepgram Nova-3. The independent human-rated ranking and Microsoft's FLEURS table agree on this order.
- Streaming models score much worse than their batch siblings on Hindi (Scribe v2 #9 vs Scribe v2 Realtime #31; GPT Transcribe #16 vs GPT Live Transcribe #20). Utterances are under 25 s, so **batch upload after the user stops recording is the better accuracy choice** for this app.
- The dedicated `gemini-3.5-transcribe` (#8) beats general-purpose Gemini 3.8 Flash (#12) on transcription. This matters for the single-call extraction question (Q4).
- Teams still using `gpt-4o-transcribe` or `gpt-4o-mini-transcribe` from older tutorials should switch to `gpt-transcribe`. The old models rank #30–32 for Hindi and shut down on 26 Feb 2027.
- Amazon Transcribe (#5) is a credible alternative that was outside the assigned list.

### Gaps
- No public benchmark was found specifically for **Hindi-English code-mixed + noisy + Bundeli/Bhojpuri-accented short utterances**. voiceofindia.ai has noise and duration filters, but the filtered results could not be extracted.
- The exact voiceofindia.ai OI-WER values per model could not be read (garbled scrape). Rank order only.
- Scribe v3, Scribe v3 Live, Gemini 3.5 Transcribe Live, Deepgram Flux multi, AssemblyAI Universal-3.5 Pro and Google Chirp 3 were not visible on the voiceofindia.ai Hindi table. Their Hindi accuracy is unverified.
- No Reverie Hindi STT accuracy data was found. Gnani appears only as Prisma v2.5 (#17).

---

## Q2. How does each provider handle Hindi number words and output script (Devanagari vs Roman)? Can Roman output be forced?

### Takeaway
No provider documents Hindi-specific inverse text normalisation (for example "saade teen sau" → 350). The documented number features are English examples (Gemini) or a digits-vs-words toggle (ElevenLabs Scribe v3). Default output for hi is Devanagari. Code-switched English words may come back in Latin script inside Devanagari text (ElevenLabs documents this), so downstream parsing must handle mixed script. Forcing Roman output is documented only indirectly: prompts for OpenAI and Gemini, plus a reported Azure `en-Latn-IN` model.

### Cited Findings
- **Gemini 3.5 Transcribe** offers "smart transcription mode featuring disfluency removal and smart formatting". "Formatting and normalization: Applies capitalization, punctuation, and inverse text normalization, such as converting 'twenty six million dollars' to '$26M'." "Automatically structures ... formatted dates, currencies, and numbers." — [Gemini transcribe docs](https://ai.google.dev/gemini-api/docs/transcribe)
- **ElevenLabs Scribe v3**: "Number formatting is available with Scribe v3. Choose whether numbers in the transcript are written as digits (42) or as words (forty-two). If you don't set a format, the model chooses one." There is also a `no_verbatim` mode that removes fillers and false starts. — [ElevenLabs STT docs](https://elevenlabs.io/docs/overview/capabilities/speech-to-text)
- **ElevenLabs realtime script behaviour**: "For realtime audio, multilingual mode transcribes each language in its own script and follows switches in the middle of a sentence." — [ElevenLabs STT docs](https://elevenlabs.io/docs/overview/capabilities/speech-to-text)
- **OpenAI gpt-transcribe**: "Use a prompt to improve recognition of names, acronyms, formatting, or recording-specific vocabulary," combined with `keywords` and `languages` hints. The guide says nothing about Hindi script or transliteration. — [OpenAI STT guide](https://developers.openai.com/api/docs/guides/speech-to-text)
- **Azure** (secondary source): Azure has "a real-time en-Latn-IN model (English, Hindi, Bengali, Kannada, Marathi, Tamil and Telugu, returned in Latin script)" — [Zian.ai, 2026](https://zian.ai/best-speech-to-text-multiple-languages/). This was not confirmed on a Microsoft page during this research.
- **Gemini general models (audio understanding)** accept free-form instructions with audio, for example "Detect the primary language of each segment" and "If not English, provide the English translation". That means output format can be steered by prompt. — [Gemini audio understanding docs](https://ai.google.dev/gemini-api/docs/audio)

### Inferences
- The most reliable way to get amounts out of "chhe sau / saade teen sau / dhai hazaar" is a **post-transcription LLM normalisation step** (or a single-call Gemini extraction, see Q4) with explicit rules: saade = +½, dhai = 2.5, dedh = 1.5, paune = −¼, sava = +¼. Do not rely on vendor ITN, which is documented only for English.
- To get Roman/Hinglish output: (a) prompt `gpt-transcribe` with a Romanised Hinglish example in `prompt`; (b) instruct a Gemini general model to "transcribe in Roman Hinglish"; (c) try Azure's `en-Latn-IN` locale if it is confirmed. A safer pattern is to keep Devanagari output and transliterate or normalise downstream. Approaches (a) and (b) are untested inference.
- Expect mixed-script transcripts such as "साइट पर advance 500 दिया". Regex and keyword matching should check both scripts ("site"/"साइट", "payment"/"पेमेंट").

### Gaps
- No documentation or test was found showing how any of these APIs render Hindi number words (digits vs Devanagari words vs Devanagari numerals ०-९).
- No primary source was found on a documented "force Roman script" parameter for any provider.

---

## Q3. Custom vocabulary / keyword boosting for names (Sharma, Verma, Morar, Thatipur)

### Takeaway
Every major provider now has keyword biasing. Documented limits: Gemini 3.5 Transcribe up to 1,000 terms (best ≤100), ElevenLabs 1,000 batch / 100 realtime, OpenAI gpt-transcribe via `keywords` plus `prompt` (no count published), Azure MAI-Transcribe `phraseList.phrases`, Deepgram keyterm prompting (Nova-3 and Flux, paid add-on). Deepgram has a public report of keyterms failing on Indian names.

### Cited Findings
- **OpenAI gpt-transcribe**: "Use `prompt`, `keywords`, and `languages` with `gpt-transcribe` to improve transcription of domain terms and multilingual audio." Example: `extra_body={"keywords": [...], "languages": ["en","fr"]}`. "Keep each keyword on one line and don't include `<`, `>`, a carriage return, or a line feed. The API rejects the entire request when it encounters one of these characters or when `prompt` exceeds the model's length limit." For `whisper-1`, "prompts have a 224-token limit". — [OpenAI STT guide](https://developers.openai.com/api/docs/guides/speech-to-text)
- **Gemini 3.5 Transcribe**: "Supply up to 1,000 terms in the `custom_vocabulary` array (best results are typically achieved with up to 100 terms)". Passed as `generation_config={"transcription_config": {"custom_vocabulary": [...]}}` — [Gemini transcribe docs](https://ai.google.dev/gemini-api/docs/transcribe). The Live version also "accepts up to 1,000 custom vocabulary terms" — [Micdrop](https://micdrop.dev/blog/top-speech-to-text-apis-voice-agents)
- **Azure MAI-Transcribe**: "`phraseList.phrases` ... Biases recognition toward supplied keywords. Use for domain-specific terminology, abbreviations, product names, and proper nouns ... Terms are hints, not forced output." — [Azure MAI-Transcribe docs](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/mai-transcribe)
- **Deepgram**: "Keyterm Prompting is available for both monolingual and multilingual transcription using the Nova-3 Models, as well as Flux STT" — [Deepgram keyterm docs](https://developers.deepgram.com/docs/keyterm). The add-on costs $0.0013/min pay-as-you-go — [Deepgram pricing](https://deepgram.com/pricing). A user report (30 Jul 2026) says keyterms did not fix Indian-name errors on Nova-3 multi — [GitHub #1208](https://github.com/orgs/deepgram/discussions/1208)
- **ElevenLabs**: "Batch supports up to 1000 keyterms (50 characters each), while realtime supports up to 100 keyterms and 1000 characters in total." "Keyterm prompting ... come[s] at an additional cost." — [ElevenLabs STT docs](https://elevenlabs.io/docs/overview/capabilities/speech-to-text)
- **OpenAI's own fallback recommendation**: after transcribing, run a GPT post-processing pass with a system prompt listing correct spellings — [OpenAI STT guide](https://developers.openai.com/api/docs/guides/speech-to-text)

### Inferences
- For about 20–50 known names and places, list them in **both scripts** (e.g. "Sharma", "शर्मा", "Thatipur", "थाटीपुर", "Morar", "मुरार"), because the output script for Hindi is usually Devanagari. This is inference and should be tested.
- A cheap, robust pattern is biasing plus an LLM spell-correction pass against a known-names list. OpenAI documents this pattern itself.

### Gaps
- Google Cloud Chirp 3 speech adaptation (phrase sets) support for hi-IN was not confirmed in the fetched Chirp 3 page.
- No documented count limit for OpenAI `keywords`.
- No independent test was found of keyword boosting effectiveness for Hindi names on any provider.

---

## Q4. Which can do transcription plus JSON field extraction in one call (Gemini / GPT audio input), and is it accurate enough for amounts and dates?

### Takeaway
Gemini's general audio-understanding models document **audio input + JSON schema output in a single request**, and accept WebM. That makes Gemini the simplest single-call option. OpenAI offers audio-in via `gpt-audio-1.5` (Chat Completions) and the realtime models, but structured-output-with-audio was not verified. On accuracy, the general Gemini Flash models rank below the dedicated `gemini-3.5-transcribe` for Hindi (#12/#15 vs #8 on voiceofindia.ai). For money amounts, a two-step pipeline (best transcriber, then LLM extraction with the transcript shown to the user for confirmation) is likely safer.

### Cited Findings
- Gemini audio understanding supports structured output with audio. The "Transcribe speech to text" example uses `response_format` with `mime_type: application/json` and a `schema`. Audio costs 32 tokens per second (1 min = 1,920 tokens). Inline requests are capped at 20 MB total; larger files go through the Files API. Supported types include `audio/webm`, `audio/ogg`, `audio/opus`, `audio/aac`, `audio/m4a`. — [Gemini audio docs](https://ai.google.dev/gemini-api/docs/audio)
- Gemini 3.8 Flash ranks #12 and Gemini 3 Flash #15 on voiceofindia.ai Hindi STT, against #8 for Gemini 3.5 Transcribe — [voiceofindia.ai](https://voiceofindia.ai/)
- `gemini-3.5-transcribe` is called through `client.interactions.create(model="gemini-3.5-transcribe", input=[audio_file])`, which returns `response.output_text`. The docs describe it as a transcription model, not a general reasoning model. — [Gemini transcribe docs](https://ai.google.dev/gemini-api/docs/transcribe)
- OpenAI `gpt-audio-1.5`: "The best voice model for audio in, audio out with Chat Completions" — [OpenAI models catalogue](https://developers.openai.com/api/docs/models). `gpt-transcribe` does not support Chat Completions or Responses; it supports only `/v1/audio/transcriptions` and Realtime transcription — [gpt-transcribe model page](https://developers.openai.com/api/docs/models/gpt-transcribe)

### Inferences
- Single-call option: Gemini 3.8 Flash (free tier) with the WebM blob inline plus a JSON schema such as `{worker_name, amount_inr, amount_words_as_heard, transaction_type: advance|payment|wage, date, site, confidence}`, and instructions with Hindi number rules. This is quick to build in a hackathon.
- Higher-accuracy option: `gemini-3.5-transcribe` (or MAI-Transcribe-2) → text LLM (any Gemini/GPT) for JSON. This costs one extra round trip, roughly a few hundred ms.
- Asking the model to also return the verbatim heard phrase (e.g. "dhai hazaar") next to the parsed number makes errors visible and supports a spoken confirmation step ("aapne dhai hazaar, yaani 2500 rupaye bola?").

### Gaps
- No published accuracy test was found for Hindi amount or date extraction from audio on any provider.
- Not verified whether OpenAI `gpt-audio-1.5` or the realtime models support strict JSON-schema output together with audio input.
- The Gemini audio docs code samples use a model ID "gemini-4-hydrogen", which does not appear on the pricing page. Its status is unclear.

---

## Q5. Free tiers, trial credits, signup friction, rate limits, pricing and integration gotchas

### Takeaway
Cheapest to start: **Gemini API** (`gemini-3.5-transcribe`, the Gemini TTS models and the Live API are all "free of charge" on the free tier, with the caveat that content is used to improve Google products), **Deepgram** ($200 credit, no card), and **Azure F0** (5 audio hours STT + 0.5M neural TTS chars per month). OpenAI has no free speech tier. Biggest gotcha: **Azure MAI-Transcribe accepts only WAV, MP3 or FLAC**, so browser WebM/Opus must be transcoded. OpenAI, Gemini and ElevenLabs accept WebM directly.

### Cited Findings

**Pricing / free tier**
- **OpenAI**: `gpt-transcribe` $0.0045/min. Rate limits on the Build tier are 5,000 RPM and 2M TPM — [gpt-transcribe model page](https://developers.openai.com/api/docs/models/gpt-transcribe). `gpt-live-transcribe` is $0.017/min (Build tier 2,000 RPM) — [gpt-live-transcribe model page](https://developers.openai.com/api/docs/models/gpt-live-transcribe). `gpt-realtime-2.1`: audio in $32 and audio out $64 per 1M tokens. `gpt-realtime-2.1-mini`: audio in $10 and out $20 per 1M tokens. The only "free" item on the pricing page is 1 GB of file storage — [OpenAI pricing](https://developers.openai.com/api/docs/pricing)
- **Gemini API**: `gemini-3.5-transcribe` free tier "free of charge". Paid is $0.003/min audio in + $0.002/min text out. `gemini-3.5-transcribe-live` paid is $0.005/min in + $0.004/min out. Gemini 3.8 Flash audio input is $0.75/1M tokens until 31 Dec 2026, then $1.50/1M from 1 Jan 2027. Gemini 3.8 Live: audio in $0.005/min, audio out $0.018/min. All of these have a free tier, marked "Content used to improve our products." — [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)
- **Google Cloud STT**: Standard has 0–60 min free per month — [Cloud STT pricing](https://cloud.google.com/speech-to-text/pricing). Chirp 3 costs about $0.000267/s (≈$0.016/min) via OpenRouter — [OpenRouter](https://openrouter.ai/google/chirp-3). New Google Cloud accounts get $300 credit — [TextToLab, 2026](https://texttolab.com/blog/google-cloud-tts-pricing)
- **Azure**: the F0 free tier gives "Real-time Transcription: 5 audio hours free per month" and "Neural: 0.5 million characters free per month". Paid real-time STT is $1/hour; neural TTS is $15/1M chars — [Azure Speech pricing](https://azure.microsoft.com/en-us/pricing/details/speech/). MAI-Transcribe-2 is "$0.10 per hour as a limited-time offer" — [MAI-Transcribe-2 model card](https://microsoft.ai/pdf/MAI-Transcribe-2-Model-Card.pdf)
- **Deepgram**: "$200" free credit, card "No[t]" required. Nova-3 monolingual $0.0048/min, Nova-3 multilingual $0.0058/min, Flux multilingual $0.0078/min, keyterm add-on $0.0013/min, Aura-2 TTS $0.030/1k chars. Pay-as-you-go allows 150 concurrent streams — [Deepgram pricing](https://deepgram.com/pricing)
- **ElevenLabs**: the pricing endpoint could not be fetched (502). A secondary source puts 1,000 hours of streaming STT at "$220 on ElevenLabs" (≈$0.0037/min) — [Micdrop](https://micdrop.dev/blog/top-speech-to-text-apis-voice-agents)
- **Bhashini**: organisations register on the onboarding portal and go through "review by the Digital India BHASHINI Division (DIBD) team before credentials become visible. No fixed turnaround time is published." Verification emails "sometimes land in spam". Keys are `userID`, `ulcaApiKey` and an Inference API key. Config call: `https://meity-auth.ulcacontrib.org/ulca/apis/v0/model/getModelsPipeline`. Compute call: `https://dhruva-api.bhashini.gov.in/services/inference/pipeline`. "Unauthorised commercial use ... strictly prohibited without prior written approval". DPDP Act 2023 consent applies. No latency benchmarks or rate limits are published. — [productgrowth.in, 25 Nov 2026](https://productgrowth.in/insights/ai-ml/bhashini-api-integration-guide-indian-languages/); [Bhashini portal](https://bhashini.gov.in/); [Bhashini API gitbook](https://dibd-bhashini.gitbook.io/bhashini-apis)

**Integration gotchas (formats, endpoints, deprecations)**
- **OpenAI** accepts `flac, mp3, mp4, mpeg, mpga, m4a, ogg, wav, webm`, up to 25 MB. File streaming works with `stream=true`. `whisper-1` does not stream — [OpenAI STT guide](https://developers.openai.com/api/docs/guides/speech-to-text)
- **Gemini 3.5 Transcribe** accepts WAV, MP3, AIFF, AAC, OGG, FLAC, MPEG, M4A, L16, Opus, ALAW, MULAW, WebM. Inline base64 works, as do HTTP URLs up to 15 MB. It uses the `v1beta` `interactions.create` API, not `generateContent` — [Gemini transcribe docs](https://ai.google.dev/gemini-api/docs/transcribe)
- **Azure MAI-Transcribe**: "An audio file in one of these formats: WAV, MP3, or FLAC." It is called through Fast Transcription `enhancedMode` at `https://<resource>.cognitiveservices.azure.com/speechtotext/transcriptions:transcribe?api-version=2025-10-15`, and only in specific regions ("Transcribe with MAI-Transcribe column") — [Azure MAI-Transcribe docs](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/mai-transcribe)
- **Google Cloud Chirp 3** "requires a regional or multi-regional API endpoint, such as `us-speech.googleapis.com`. It isn't available on the `global` endpoint." Sync recognize is "good for audio shorter than one minute" — [Chirp 3 docs](https://docs.cloud.google.com/speech-to-text/docs/models/chirp-3)
- **ElevenLabs STT** accepts `audio/webm`, `audio/ogg`, `audio/opus`, `audio/mp4`, `audio/x-m4a` and more — [ElevenLabs STT docs](https://elevenlabs.io/docs/overview/capabilities/speech-to-text)
- **OpenAI TTS deprecation**: "`tts-1`, `tts-1-hd`, and `gpt-4o-mini-tts` (deprecated and will shut down on January 6, 2027)". Migration path is `gpt-realtime-2.1-mini` — [OpenAI TTS guide](https://developers.openai.com/api/docs/guides/text-to-speech)

### Inferences
- For a 2-day build, signup friction is lowest with a Gemini API key (AI Studio, free tier) and Deepgram (no card). Azure and Google Cloud need a cloud subscription. From training knowledge, not re-verified: these usually require a credit or debit card, and Indian cards can hit e-mandate or 3-D Secure issues. OpenAI needs prepaid credit before audio APIs work (training knowledge, not re-verified).
- Bhashini is unsuitable as a hackathon primary: approval time is unknown and organisation onboarding is required. It is worth registering now as a long-term option.
- If Azure MAI-Transcribe is chosen, record WAV in the browser (e.g. an AudioWorklet or recorder library) or transcode server-side with ffmpeg (`-ar 16000 -ac 1`). Safari's MediaRecorder produces MP4/AAC, which Azure MAI also rejects.
- Free-tier content may be used by Google to improve products, which is relevant for workers' voice data under the DPDP Act. Disclose this in the prototype, or use the paid tier for anything beyond the demo.

### Gaps
- Gemini free-tier rate limits (RPM/RPD) for `gemini-3.5-transcribe` and the TTS models were not on the pricing page.
- ElevenLabs free plan credits per month and Scribe v3 per-hour price were not retrieved (502 error).
- Not verified whether Azure F0 covers MAI-Transcribe or Fast Transcription, or only real-time STT.
- AssemblyAI free credits and pricing for Hindi-capable models were not retrieved.
- Card requirements for India-based Google Cloud, Azure and OpenAI signups as of Nov 2026 were not re-verified.

---

## Q6. Typical latency for a 5–15 s clip (batch) and streaming availability

### Takeaway
Every major provider streams. Published latencies are end-of-speech-to-final-transcript figures for streaming (Gemini 3.5 Transcribe about 370–400 ms; gpt-live-transcribe about 812 ms; Scribe v2/v3 realtime about 30–150 ms; Deepgram about 250 ms). No vendor publishes round-trip batch latency for a 5–15 s clip. For short Hindi clips, batch upload is more accurate (see Q1) and probably adds well under 2 s (inference).

### Cited Findings
- Gemini 3.5 Transcribe (Live) gives a final transcript "371 ms after the end of speech" on Coval, and 395 ms on Artificial Analysis. gpt-live-transcribe takes 812 ms on Artificial Analysis. Soniox, Deepgram, ElevenLabs and AssemblyAI return it in "under 110 ms on Coval". Measured 28 Sep 2026: Gemini about 320 ms median — [Micdrop](https://micdrop.dev/blog/top-speech-to-text-apis-voice-agents)
- Gemini 3.5 Transcribe runs at 78× realtime against Nova-3's 501×, with 0.40 s streaming latency — [Metawhisp](https://metawhisp.com/blog/gemini-3-5-transcribe-vs-deepgram-whisper/)
- ElevenLabs Scribe v2 Realtime: "transcribes speech in 30-80ms" — [ElevenLabs blog](https://elevenlabs.io/blog/scribe-v2-realtime-in-elevenlabs-agents). Others quote about 150 ms — [Bolna](https://www.bolna.ai/integrations/elevenlabs-stt)
- Deepgram Nova-3 "streams the text with 250 ms latency" — [AI Blueprint review](https://neurlcreators.substack.com/p/nova-3-deepgram-review)
- MAI-Transcribe-2: "up to 10× faster processing than competitors ... 1 hour of audio in about 10 secs" (vendor, batch) — [MAI-Transcribe-2 model card](https://microsoft.ai/pdf/MAI-Transcribe-2-Model-Card.pdf)
- OpenAI `gpt-transcribe` supports file streaming (`transcript.text.delta` events) and Realtime transcription sessions over WebSocket. `gpt-live-transcribe` supports "tunable latency" — [OpenAI STT guide](https://developers.openai.com/api/docs/guides/speech-to-text); [gpt-live-transcribe model page](https://developers.openai.com/api/docs/models/gpt-live-transcribe)
- ElevenLabs TTS latency: `eleven_flash_v2_5` about 100 ms, `eleven_v4_turbo` about 100 ms, `eleven_v3_conversational` about 165 ms — [ElevenLabs models](https://elevenlabs.io/docs/overview/models)
- Gemini TTS supports `stream: true` and returns raw 24 kHz 16-bit PCM chunks. Unary requests return WAV at 24 kHz mono — [Gemini TTS docs](https://ai.google.dev/gemini-api/docs/speech-generation)

### Inferences
- A rough end-to-end budget for batch STT, LLM extraction and TTS on a 10 s clip is 1.5–4 s total. This is an inference from the per-component numbers above, not a measurement. Network latency from India to US regions adds about 200–300 ms per hop. Choose Asia regions where possible (Azure Central India; Chirp 3 `asia-southeast1` is mentioned in the docs).
- Streaming STT is unnecessary for push-to-talk under 25 s. Streaming TTS (ElevenLabs Flash, Gemini TTS streaming, OpenAI chunked) is worth using to cut perceived latency.

### Gaps
- No measured batch round-trip latency for 5–15 s Hindi clips was found for any provider.
- No published latency for Bhashini (Dhruva) ASR or TTS.

---

## Q7. Hindi TTS: which voices are well regarded, and do they read Roman-script Hindi ("chhe sau") correctly or need Devanagari?

### Takeaway
Options that explicitly support Hindi: ElevenLabs (`eleven_multilingual_v2` and `eleven_flash_v2_5` list `hi`; v3/v4 cover 70+/90+ languages), Gemini 3.8 Flash / Flash-Lite TTS (hi-IN, free tier, auto language detection), Google Cloud Chirp 3 HD (hi-IN), Azure neural hi-IN voices (9 voices), and OpenAI (Hindi listed, but "voices are currently optimized for English"). No Hindi-specific TTS naturalness benchmark was retrieved. The global Artificial Analysis TTS arena (English-centric) ranks ElevenLabs v4 at the top and Azure HD 2.5 at #35. No source documents correct reading of Roman-script Hindi, so **send Devanagari text to TTS**.

### Cited Findings
- **ElevenLabs**: `eleven_multilingual_v2` languages include `hi` ("lifelike model with rich emotional expression", 10k char limit). `eleven_flash_v2_5` covers all multilingual_v2 languages plus hu, no, vi (about 100 ms). `eleven_v3` covers "70+ languages". `eleven_v4` and `eleven_v4_turbo` cover "90+ languages" — [ElevenLabs models](https://elevenlabs.io/docs/overview/models)
- **Artificial Analysis TTS arena** (global, Elo): Eleven v4 Turbo #2 (1343, $40/1M chars, Sep 2026); Eleven v4 #3 (1340, $80/1M); v3 Conversational #16; Eleven v3 #23; **Azure HD 2.5 #35 ($22/1M)**; ElevenLabs Multilingual v2 #52; Azure Neural #82 ($15/1M); Google Neural2 #101 — [Artificial Analysis TTS leaderboard](https://artificialanalysis.ai/text-to-speech/leaderboard/provider-voice)
- **Gemini TTS**: models are `gemini-3.8-flash-tts`, `gemini-3.8-flash-lite-tts`, `gemini-3.1-flash-tts-preview` and `gemini-2.5-pro-preview-tts`. Hindi is supported by 3.8 Flash and Flash-Lite TTS. There are 30 curated voices plus an extended library. "The TTS models detect the input language automatically." — [Gemini TTS docs](https://ai.google.dev/gemini-api/docs/speech-generation). Pricing: 3.8 Flash TTS $0.50/1M text in and $9/1M audio out; Flash-Lite TTS $6/1M audio out (until 31 Dec 2026, doubling on 1 Jan 2027). Free tier available — [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)
- **Google Cloud TTS**: Chirp 3 HD voices list Hindi (India) `hi-IN` — [Chirp 3 HD docs](https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd). Price is $30/1M chars — [Cloud TTS pricing](https://cloud.google.com/text-to-speech/pricing). The free tier includes 1M Chirp 3 HD chars per month (secondary) — [TextToLab](https://texttolab.com/blog/google-cloud-tts-pricing)
- **Azure**: 9 Hindi (India) neural voices — [json2video Azure Hindi voices](https://json2video.com/ai-voices/azure/languages/hindi/). Neural TTS costs $15/1M chars, with 0.5M chars free per month on F0 — [Azure pricing](https://azure.microsoft.com/en-us/pricing/details/speech/)
- **OpenAI**: Hindi is in the supported list. The 13 voices are alloy, ash, ballad, coral, echo, fable, nova, onyx, sage, shimmer, verse, marin and cedar ("marin" and "cedar" are recommended). "Voices are currently optimized for English." `gpt-4o-mini-tts` shuts down on 6 Jan 2027 — [OpenAI TTS guide](https://developers.openai.com/api/docs/guides/text-to-speech)
- **Deepgram Aura-2** costs $0.030/1k chars, but the pricing page does not say whether Hindi voices exist — [Deepgram pricing](https://deepgram.com/pricing)
- voiceofindia.ai has a separate human-rated TTS leaderboard for Indian languages, but its Hindi TTS rankings were not extracted — [voiceofindia.ai](https://voiceofindia.ai/)

### Inferences
- Best quality for short Hindi replies is probably ElevenLabs (`eleven_flash_v2_5` for latency, or v3/v4 for expressiveness) with an Indian-accent Hindi voice from the voice library. The cheapest decent option is Gemini 3.8 Flash TTS on the free tier. The safest SSML-controllable option is Azure hi-IN neural voices, which allow `<say-as>` for numbers. This ranking is inferred from the English-centric arena plus language-support docs, not from a Hindi test.
- Azure Hindi voice names such as `hi-IN-SwaraNeural` and `hi-IN-MadhurNeural` come from training knowledge (pre-2026). They were not re-verified, but are probably still present among the 9 voices.
- **Use Devanagari for TTS input.** Gemini TTS auto-detects language, so Roman "chhe sau rupaye" may be read with English phonetics. Write amounts as Devanagari words ("छह सौ रुपये", "ढाई हज़ार") rather than digits, so you control the reading of "2500" (otherwise "दो हज़ार पाँच सौ" vs "pachchees sau"). English loanwords can be written in Devanagari ("एडवांस", "पेमेंट", "साइट").

### Gaps
- No Hindi-specific TTS naturalness ranking (MOS or arena) was retrieved for these providers. The voiceofindia.ai TTS tab was not extracted.
- No documentation or test was found of any provider's handling of Roman-script Hindi input.
- Deepgram Aura Hindi voice availability is unconfirmed.
- Reverie and Gnani TTS for Hindi were not researched (no sources found within the time budget).
