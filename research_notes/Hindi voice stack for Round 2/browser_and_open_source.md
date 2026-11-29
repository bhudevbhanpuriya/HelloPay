# Browser-native and open-source / self-hostable Hindi STT + TTS, and browser audio-capture gotchas (as of 28 Nov 2026)

Scope: zero-key browser fallbacks (Web Speech API recognition + synthesis), browser audio capture/playback, open-source Hindi STT/TTS models runnable in Docker Compose, and free hosted Whisper endpoints. Cloud primaries (Wispr Flow, Sarvam) are covered by other researchers. Research was done 28 Nov 2026; where a source is older than 2025 it is flagged.

## Q1. Web Speech API `SpeechRecognition` with `lang = "hi-IN"`: browser support, cloud vs on-device, HTTPS, Linux, output, bugs

### Takeaway
Chrome/Edge (desktop and Android) are the only reliable zero-key Hindi recognizers. By default they send audio to Google's servers. Since Chrome 139, `processLocally` plus `SpeechRecognition.available()`/`install()` give on-device recognition, and **hi-IN is on Chrome's on-device language list**. Firefox 160 desktop now ships fully on-device recognition with a ~785 MB multilingual model that includes Hindi. Safari supports only the prefixed `webkitSpeechRecognition` with no on-device API. Brave (and probably de-Googled Chromium builds) expose the API but fail with a `network` error. Build feature detection and a server-STT fallback.

### Cited Findings
**Browser support matrix (MDN browser-compat data, read 28 Nov 2026)**
- `SpeechRecognition` interface: Chrome 139, Edge 139, Firefox 160, Opera 123 (unprefixed); Safari 14.1 desktop and Safari iOS 14.5 **prefix only** (`webkitSpeechRecognition`); Chrome Android 139; Samsung Internet 30; WebView Android 139; **Firefox for Android: no support** — [MDN SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)
- `continuous`: Chrome 33, Edge 79, Firefox 160, Safari 17 / iOS 17; **Chrome Android: No (footnote)**, Samsung Internet: No, WebView Android: No — [MDN SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)
- `interimResults` and `lang`: Chrome 33, Edge 79, Firefox 160, Safari 14.1, iOS 14.5, Chrome Android 33 — [MDN SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)
- `processLocally`, `available()`, `install()`: Chrome 139, Edge 139, Firefox 160, Opera 123; **Safari, iOS, Chrome Android, Samsung, WebView: No** — [MDN SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition); [MDN install()](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/install_static)
- `phrases` (contextual biasing): Chrome 142, Edge 142, Opera 126; Firefox 160 partial; Safari/mobile: No — [MDN SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)
- MDN note, verbatim: "On some browsers, speech recognition uses a server-based recognition engine by default. Your audio is sent to a web service for recognition processing, so recognition won't work offline unless you require on-device recognition using processLocally." — [MDN SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)

**Spec details (W3C/WebAudio CG draft)**
- `SpeechRecognition` is declared `[SecureContext, Exposed=Window]`, so it needs HTTPS (or localhost). It has `start()` and `start(MediaStreamTrack audioTrack)`, `processLocally`, `phrases` (`SpeechRecognitionPhrase(phrase, boost)`), and static `available(options)` / `install(options)` — [Web Speech API spec](https://webaudio.github.io/web-speech-api/)
- `SpeechRecognitionOptions { required sequence<DOMString> langs; boolean processLocally = false; SpeechRecognitionQuality quality = "command"; }`, where the quality values are `"command" | "dictation" | "conversation"`. Availability status values: `"unavailable" | "downloadable" | "downloading" | "available"` — [Web Speech API spec](https://webaudio.github.io/web-speech-api/)
- Error codes: `no-speech`, `aborted`, `audio-capture`, `network`, `not-allowed`, `service-not-allowed`, `language-not-supported`, `phrases-not-supported` — [Web Speech API spec](https://webaudio.github.io/web-speech-api/)

**On-device recognition, and Hindi specifically**
- Explainer, verbatim: "The availability of on-device speech recognition languages is user-agent dependent. As an example, Google Chrome supports the following languages for on-device recognition: de-DE, en-US, es-ES, fr-FR, **hi-IN (Hindi, India)**, id-ID, it-IT, ja-JP, ko-KR, pl-PL, pt-BR, ru-RU, th-TH, tr-TR, vi-VN, zh-CN, zh-TW" — [WebAudio explainer: on-device speech recognition](https://github.com/WebAudio/web-speech-api/blob/main/explainers/on-device-speech-recognition.md)
- On-device "requires a one-time language pack download for each language you want to recognize; once installed, the functionality will be available offline." MDN's sample calls `SpeechRecognition.available({langs:[...], processLocally:true})`, then `install()` if the status is not `available`. It falls back to `processLocally=false` when the result is `unavailable` (including for `quality:"dictation"`) — [MDN Using the Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API)
- "Chrome 139 added an on-device mode through processLocally, which needs the user to download a language pack first." Chrome has had `webkitSpeechRecognition` since Chrome 25 and the unprefixed name since 139 — [Micdrop blog](https://micdrop.dev/blog/web-speech-api)
- Chrome's on-device backend is SODA. If the language-pack download fails, check `chrome://components` for the "SODA ... Models" entry — [Chromium issue 40286514](https://issues.chromium.org/issues/40286514)

**Firefox (new in 2026)**
- "Firefox 160 introduces local speech recognition via the Web Speech API" — [Linux Adictos](https://en.linuxadictos.com/Firefox-160-introduces-local-voice-recognition-and-improves-MKV-playback.html)
- Mozilla support: "When a website uses Firefox's built-in speech recognition, your audio never leaves your device." English model ~140 MB. Other languages use "a larger multilingual model of approximately 785 MB" covering ~40 languages, **including Hindi**. "Firefox asks for your permission before downloading a new model," and the site also needs microphone permission. It works offline once the model is downloaded — [Mozilla Support: Use speech recognition in Firefox](https://support.mozilla.org/en-US/kb/speech-recognition-firefox)

**Brave / Chromium / Linux**
- In Brave, `SpeechRecognition || webkitSpeechRecognition` is truthy but `start()` emits a `network` error. Brave's explanation: "When a site calls this API in Chrome, Chrome sends the raw audio to a Google server for transcription... Brave doesn't have access to that Google transcription service. It's a paid service from Google which Chrome gets to use for free." — [Stack Overflow 74113965](https://stackoverflow.com/questions/74113965/speechrecognition-emitting-network-error-event-in-brave-browser); [Brave Community (2022)](https://community.brave.app/t/years-of-brave-failing-google-voice-search-with-no-internet-connection-error/395749)
- Older Linux reports (flag as possibly outdated): "on (my) Linux, Chromium exposes the API but no sound is ever heard" (this is about synthesis), "MS Edge [on Linux] can speak but it crashes when attempting to use the mic", and "Brave browser refuses to implement the SpeechRecognition API" — [Andrea Giammarchi, "Taming the Web Speech API"](https://webreflection.medium.com/taming-the-web-speech-api-ef64f5a245e1)
- Self-built Chromium needs Google API keys for the speech service. This is an old Raspberry Pi thread, so treat it as historical — [Raspberry Pi forums](https://forums.raspberrypi.com/viewtopic.php?t=161296)

**Known failure modes**
- Google tracker: speech recognition returns "No results or 'network' error" in some countries, attributed to Google speech-server problems — [Google Issue Tracker 538651953](https://issuetracker.google.com/issues/538651953)
- Older Chromium bug: recognition stalls and a "network error" appears after about one minute of continuous use — [Chromium issue 41229480](https://issues.chromium.org/41229480)
- A robust one-shot pattern from Giammarchi: set `interimResults=true`, debounce `result` by ~750 ms, call `stop()` on `audioend`, and take the first `isFinal` alternative. His iOS demo force-stops after 10 s with `setTimeout` (article age unknown, probably pre-2024) — [webreflection Medium](https://webreflection.medium.com/taming-the-web-speech-api-ef64f5a245e1)

### Inferences
- **Judge-proof fallback:** feature-detect `window.SpeechRecognition || window.webkitSpeechRecognition`. On Chrome/Edge 139+, try `SpeechRecognition.available({langs:['hi-IN'], processLocally:true})`. If the result is `available`, use on-device; if it is `downloadable`, either call `install()` (which needs a user gesture plus download time, so it is risky during a live demo) or use the cloud default. On Firefox 160+ the model download prompt (~785 MB for Hindi) makes it unsuitable for a judge's first run. On Brave, treat a `network` error as "unsupported" and switch to server STT.
- **Press-and-hold:** Chrome Android has no `continuous`, so recognition may end at the first pause. For a <25 s hold, call `start()` on pointerdown and `stop()` on pointerup, then collect the final result in `onresult`/`onend`. Also handle `onend` firing before release, either by restarting or by accepting the partial result.
- **Hindi number words:** `phrases` (Chrome 142+) could, in principle, boost "छह सौ", "साढ़े तीन सौ" and similar phrases. Whether Chrome honours `phrases` for hi-IN, and whether it does so only on-device, is not verified (see Gaps). The safe plan is to normalize numbers server-side after recognition.
- Because the API is `[SecureContext]`, the deployed link must be HTTPS. `http://localhost` works for development, but a LAN IP over http will not.

### Gaps
- No primary source found on the **output script for hi-IN** (expected Devanagari; whether English loanwords come back in Latin or Devanagari) or on how Google's recognizer renders Hindi numbers (digits vs words). From practitioner experience (unverified in this session), Chrome's hi-IN recognizer returns Devanagari and often converts spoken numbers to digits. Test this on day 1.
- Found no current (2025–2026) source on **maximum session length** or silence auto-stop timing in Chrome's cloud recognizer. The only evidence is the old ~60 s "network error" Chromium bug.
- Not verified: whether `phrases` works with hi-IN or with server-based recognition, and how large the Chrome hi-IN SODA pack is.
- Exact release date of Firefox 160 not confirmed. The Mozilla support page does not state the version or platforms (Linux/Windows/macOS). MDN marks Firefox Android as unsupported.
- Not verified whether Linux Google Chrome (as opposed to Chromium) can use the cloud recognizer today. Also not verified for Edge: whether it routes to Microsoft's or Google's service, and whether Edge supports hi-IN on-device.

## Q2. `speechSynthesis` with Hindi: voices by OS/browser, quality, script, async loading, the ~15 s Chrome bug

### Takeaway
Hindi voices exist on most platforms: "Google हिन्दी" in desktop Chrome (a network voice), Microsoft Hemant/Kalpana on Windows, and Lekha on macOS/iOS. Android Chrome uses the system Google TTS. Linux and Docker have little or nothing beyond espeak-ng. Voices load asynchronously. Chrome cuts long utterances after ~15 s (~200–250 characters). iOS and mobile Chrome require `speak()` inside a user gesture. Keep replies short and in Devanagari, chunk the text, and call `speak()` from the release or tap handler.

### Cited Findings
- Voice tables: iOS has "Lekha, Female, Hindi, hi-IN". Chrome desktop has "Google हिन्दी, Female, Hindi" (the page lists the locale as `hi-HI`). The same source says "speechSynthesis.speak() without user activation is no longer allowed since M71, around December 2018" ([chromestatus 5687444770914304](https://www.chromestatus.com/feature/5687444770914304)). On Chrome for Android you should "Always set the utterance language to the utterance voice's language" (`utterance.lang = utterance.voice.lang`) — [talkrapp "Lessons learned using speechSynthesis"](https://talkrapp.com/speechSynthesis.html) (undated; probably pre-2024)
- The macOS `say` voice list includes "Lekha hi_IN # नमस्कार, मेरा नाम लेखा है... मै हिंदी मे बोलने वाली आवाज़ हूँ" — [gist: macOS say voices](https://gist.github.com/mculp/4b95752e25c456d425c6)
- Hindi voices on Windows: "Google हिन्दी" (via Chrome) and "Microsoft Hindi (Hemant)", "Microsoft Hindi (Kalpana)" — [Voice Out: Hindi](https://voiceout.app/languages/hindi/)
- Known issues (May 2026): "Chrome cancels long utterances after roughly 15 seconds: Single SpeechSynthesisUtterance objects longer than about 200 to 250 characters get cut off mid-sentence on desktop Chrome. Split text into shorter utterances and queue them in order." Also: "iOS Safari requires a user gesture: WebKit only lets speak() run inside a click, tap, or keypress handler," and "Background tab playback is unreliable: Chrome and Safari throttle or stop synthesis when the tab loses focus." `voice.localService` distinguishes offline voices from network voices — [TestMu AI: Speech Synthesis API support](https://www.testmuai.com/learning-hub/speech-synthesis-api-browser-support/)
- The same page says "Firefox for Android has no synthesis support" and that it "exposes SpeechRecognition but not SpeechSynthesis" — [TestMu AI](https://www.testmuai.com/learning-hub/speech-synthesis-api-browser-support/). This **conflicts with MDN**, which marks Firefox Android SpeechRecognition as unsupported — [MDN](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)
- Async loading: `getVoices()` "populates asynchronously, so a call made during page load can arrive before the list is ready." Fix it by checking once and then listening for `voiceschanged` with `{once:true}`, keeping an early return because "on a warm page... voiceschanged will never fire again." In Docker/CI/headless the list "is empty and stays empty" because no speech engine is installed. Installing espeak-ng gives Linux voice names such as `espeak-ng mb-en1` — [invisible_playwright docs (Aug 2026)](https://github.com/feder-cr/invisible_playwright/blob/cccef5dadb665dafea1bda842f87de66f11ef65f/docs/speech-synthesis-voices.md)
- The reason given for Chrome's empty first call: "Chrome requests a list of voices from Google's servers" — [Stack Overflow 62892023](https://stackoverflow.com/questions/62892023/why-speechsynthesis-getvoices-in-google-chrome-returns-an-empty-list)
- Android Chrome (old thread): a user gesture is needed, and the first `getVoices()` returns 0 before `onvoiceschanged` fires — [Stack Overflow 33889107](https://stackoverflow.com/questions/33889107/speech-synthesis-in-chrome-for-android-not-loading-voices) (2015, flag)
- The spec defines `speechSynthesis.cancel()`, `pause()` and `resume()`, plus error codes including `interrupted`, `canceled`, `text-too-long`, `not-allowed`, `language-unavailable` and `voice-unavailable` — [Web Speech API spec](https://webaudio.github.io/web-speech-api/)
- Appwrite's production code waits up to 250 ms for `voiceschanged`, then speaks anyway, and splits text into chunks (`speakChunkAt`) — [appwrite speech-synthesis.ts](https://github.com/appwrite/appwrite/blob/b1439605ffa44f272b87b988e87a20c56314c26b/apps/console/src/lib/assistant/speech-synthesis.ts)

### Inferences
- Select voices by `v.lang.replace('_','-').toLowerCase().startsWith('hi')`, not by name, because names and locale strings vary (for example `hi-HI` vs `hi-IN`, `hi_IN`). If no Hindi voice exists (Linux, a bare Docker image, some Firefox installs), the app should show the text and fall back to server TTS audio.
- Network voices ("Google हिन्दी" is not `localService`) can fail offline or behind restrictive networks. Prefer a `localService` Hindi voice when one exists.
- **Barge-in:** call `speechSynthesis.cancel()` on the next pointerdown, before starting recognition. Expect an `error` event with `interrupted`/`canceled`, and ignore it.
- Keep replies under ~200 characters per utterance and split on "।" or "," to stay under Chrome's ~15 s cutoff.

### Gaps
- No primary source found for Edge's online neural Hindi voices (e.g., "Microsoft Swara Online (Natural)", "Microsoft Madhur Online (Natural)"). It is widely believed that Edge exposes Azure neural voices through `getVoices()`, but this was not verified here.
- No source tested how hi-IN voices handle **Roman-script Hindi** ("chhe sau"). The inference is that they will read Latin text with English letter-to-sound rules or skip it, so generate replies in Devanagari.
- No quality comparisons (MOS) of browser Hindi voices, and no current list of the Android Google TTS Hindi voice names.

## Q3. Browser audio capture: MediaRecorder formats, 16 kHz mono WAV, permissions/HTTPS, iOS playback, barge-in

### Takeaway
Use `MediaRecorder` with feature detection: `audio/webm;codecs=opus` works in Chrome, Edge and Firefox (Firefox's default is Ogg/Opus) and in Safari 18.4+; older Safari falls back to `audio/mp4` (AAC). Most server STT (Groq, faster-whisper via ffmpeg) accepts webm/ogg/mp4 directly, so a client-side WAV is optional. If you need 16 kHz WAV, capture at the device rate and resample, because Firefox throws if the AudioContext rate differs from the mic rate.

### Cited Findings
- Safari 18.4 (March 2025; macOS Sequoia 15.4, iOS 18.4, iPadOS 18.4) added MediaRecorder WebM with Opus/VP8/VP9, plus Ogg, fragmented MP4, ALAC and PCM. Safari 14.1–18.3 records only MP4. The recommended detection is `MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/mp4'`. Also: "WebM containing Opus audio... behaved inconsistently on iOS" for playback — [TestMu AI: MediaRecorder support](https://www.testmuai.com/learning-hub/mediarecorder-browser-support/)
- "Chromium writes WebM with Opus, Firefox Ogg with Opus, Safari MP4 with AAC" by default. Lossless options are PCM in WebM (Chromium) and PCM/ALAC in MP4 (Safari 18.4+). Also: "Firefox 153 knows no `sampleRate`, so `{ exact: 16000 }` passes there without a word", meaning a sampleRate constraint is silently ignored — [audio.js.org recording lab](https://audio.js.org/lab/recording/)
- "All browsers do now support recording audio as Opus packaged in a WebM container" (from the author of extendable-media-recorder) — [media-codings.com](https://media-codings.com/articles/recording-cross-browser-compatible-media)
- Pre-18.4 Safari accepted only `audio/mp4`/`video/mp4` (outdated now, but relevant for iOS < 18.4 devices) — [Stack Overflow 66902406](https://stackoverflow.com/questions/66902406/which-mime-types-are-supported-by-mediarecorder-on-safari)
- In Firefox, `new AudioContext({sampleRate:16000})` plus `createMediaStreamSource(micStream)` throws "NotSupportedError: AudioContext.createMediaStreamSource: Connecting AudioNodes from AudioContexts with different sample-rate is currently not supported" — [MDN BCD issue 16213](https://github.com/mdn/browser-compat-data/issues/16213); [Bugzilla 1674892](https://bugzilla.mozilla.org/show_bug.cgi?id=1674892)
- Firefox does not report the track `sampleRate` in `getSettings()`. A workaround is to connect to a default AudioContext and read `audioContext.sampleRate` — [Stack Overflow 67378379](https://stackoverflow.com/questions/67378379/how-to-get-the-sample-rate-from-a-mediadevices-getusermedia-stream)
- Google's LiteRT-LM web recorder: "The AudioContext is requested at 16 kHz, but browsers are free to ignore that hint, so the WAV header always carries the rate the context actually ran at." It packages mono 16-bit PCM into WAV and uses the deprecated but universally supported `ScriptProcessorNode`, because an AudioWorklet needs a separately served module file — [google-ai-edge/litert-lm audio_recorder.ts](https://github.com/google-ai-edge/litert-lm/blob/5731d7c07c4f6fbfc975068d0cba74b4ebc5a701/js/apps/embedding_search/src/utils/audio_recorder.ts)
- Groq STT accepts `flac, mp3, mp4, mpeg, mpga, m4a, ogg, wav, webm`. "Our speech-to-text models will downsample audio to 16KHz mono before transcribing" — [Groq Speech-to-Text docs](https://console.groq.com/docs/speech-to-text)
- `speechSynthesis.speak()` requires user activation (Chrome M71+, iOS WebKit) — [talkrapp](https://talkrapp.com/speechSynthesis.html); [TestMu AI](https://www.testmuai.com/learning-hub/speech-synthesis-api-browser-support/)

### Inferences
- **Simplest robust path:** send the MediaRecorder blob (webm/opus or mp4/aac) as-is to the backend. Groq accepts both, and faster-whisper/IndicConformer containers can decode with ffmpeg/torchaudio to 16 kHz mono. Do client-side WAV only if a target API strictly requires it (e.g., some Sarvam/Wispr endpoints; check with the other researchers).
- **If you need 16 kHz WAV:** use a default `AudioContext()` (device rate, usually 48 kHz), capture Float32 via AudioWorklet or ScriptProcessor, then resample with `OfflineAudioContext(1, n*16000/srcRate, 16000)` and write a 44-byte WAV header. This avoids the Firefox mismatch error. Libraries that do this include `extendable-media-recorder` + `extendable-media-recorder-wav-encoder` (by Christoph Guttandin), `recorder-js` and `wavtools`. None of these were individually verified here.
- `getUserMedia` (like SpeechRecognition) needs a secure context. Deploy over HTTPS and request the mic on the first press, not on page load. iOS re-prompts per session in some configurations (unverified).
- **iOS reply playback:** call `audioContext.resume()` or a silent `audio.play()` inside the press/release gesture to "unlock" audio, then play the server TTS through that context or element when it arrives. Playing an `<audio>` element from a later fetch callback without that unlock may be blocked (this matches WebKit's long-standing user-gesture policy but was not re-verified this session).
- **Barge-in:** on the next pointerdown, call `audio.pause(); audio.currentTime = 0`, or `sourceNode.stop()` for Web Audio, plus `speechSynthesis.cancel()`, and abort any in-flight TTS fetch with `AbortController`.
- Use `getUserMedia({audio:{channelCount:1, echoCancellation:true, noiseSuppression:true, autoGainControl:true}})` for noisy construction sites. The effectiveness of these constraints was not verified.

### Gaps
- The WebKit autoplay policy for `<audio>` on iOS 18/26 was not fetched from a primary WebKit source in this session.
- No 2026 source verified for `wavtools` or `recorder-js` maintenance status.
- Not verified: whether iOS Safari's prefixed `webkitSpeechRecognition` and `getUserMedia` can run at the same time (it is commonly reported that they cannot share the mic).

## Q4. Open-source Hindi STT models: accuracy, availability, CPU feasibility in Docker

### Takeaway
**AI4Bharat IndicConformer-600M (MIT)** is the strongest open model with published 2026 numbers on real Indian speech: Hindi WER 8.2 on the Voice of India benchmark (June 2026), close to Gemini 3 Flash (8.3) and well ahead of Meta's OmniASR (13.7–14.9). It runs through HF `trust_remote_code` with ONNX Runtime and expects 16 kHz audio. **faster-whisper** (CTranslate2, int8 on CPU) is the easiest Docker option. CPU speed is fine for small/medium models, but Whisper's raw Hindi accuracy is clearly worse than Indic-specific models. Dialects are hard for all models: Bhojpuri WER is 20–35 even for the best systems.

### Cited Findings
**IndicConformer**
- `ai4bharat/indic-conformer-600m-multilingual`: MIT license. Gated ("you have to accept the conditions to access its files"). 600M parameters, 22 official Indian languages. Usage: `AutoModel.from_pretrained(..., trust_remote_code=True)`, resample to `target_sample_rate = 16000`, then `model(wav, "hi", "ctc")` or `model(wav, "hi", "rnnt")`. Requires `transformers`, `torchaudio`, `onnxruntime==1.20.1`, `onnx==1.20.1` (and `onnxruntime-gpu`). The card reports Hindi WER 13.2 in its evaluation results (Vaani-Benchmark link) — [HF model card](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual)
- The HF repo is tagged "Automatic Speech Recognition, ONNX, custom_code". The collection listing shows the model "Updated Oct 8" with ~215k downloads (the collection itself shows "Updated Mar 2"; year not displayed). The HF model tree lists 20 quantizations and 1 finetune — [HF collection](https://huggingface.co/collections/ai4bharat/indicconformer); [HF repo tree pr/18](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual/tree/refs%2Fpr%2F18); [HF card](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual)
- A community example converts the model to ONNX, quantizes it to 16-bit, and runs RNNT inference from a live mic — [HF discussion #5](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual/discussions/5). There is a community quantized build — [atharva-again/indic-conformer-600m-quantized](https://huggingface.co/atharva-again/indic-conformer-600m-quantized). Another discussion thread reports GPU deployment trouble — [HF discussion #4](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual/discussions/4)
- NeMo checkpoints: multilingual hybrid RNNT 600M (`indicconformer_stt_multi_hybrid_rnnt_600m.nemo`) and a **Hindi-only hybrid RNNT large** (`indicconformer_stt_hi_hybrid_rnnt_large.nemo`) — [AI4Bharat/IndicConformerASR GitHub](https://github.com/AI4Bharat/IndicConformerASR)

**2026 benchmark: Voice of India (arXiv 2604.19151 v3)**
- Dataset: 536 h, 306K utterances, 36.6K speakers, 675 districts, 15 languages, 139 regional clusters. It includes Bhojpuri (bho), Chhattisgarhi (hne) and code-mixed spontaneous speech. Dated 20 Jun 2026 — [Voice of India, arXiv](https://arxiv.org/html/2604.19151v3)
- **Hindi WER (%)**: Sarvam Audio 5.0; Gemini 3 Pro 6.0; Saarika 2.5 6.2; Amazon Transcribe 6.8; ElevenLabs Scribe v2 7.7; **IndicConformer 8.2**; Gemini 3 Flash 8.3; Microsoft STT 11.4; Deepgram Nova 3 13.0; **OmniASR LLM 7B 13.7; OmniASR LLM 1B 14.9**; AssemblyAI Universal 19.3; GPT-4o Mini Transcribe 19.6; GPT-4o Transcribe 33.9 — [Voice of India, arXiv](https://arxiv.org/html/2604.19151v3)
- **Bhojpuri WER (%)**: Gemini 3 Pro 18.4; Sarvam Audio 20.9; ElevenLabs 23.5; Saarika 2.5 29.6; OmniASR 7B 31.4; IndicConformer 35.4; Amazon 36.0. **Chhattisgarhi**: Sarvam Audio 17.6; IndicConformer 31.6 — [Voice of India, arXiv](https://arxiv.org/html/2604.19151v3)
- Conclusions: low-resource languages such as Bhojpuri and Maithili "suffer WERs 4-5× higher than Hindi"; "a systematic 3.1–4.3% male-speaker penalty persists across all architectures"; models "fail catastrophically for out-of-region migrants". IndicConformer WER also follows a U-shape with speaking rate (27.6% slow, 27.5% very fast vs 24.8% moderate, all languages) — [Voice of India, arXiv](https://arxiv.org/html/2604.19151v3)
- Whisper is not among the models in that table.

**Whisper family / IndicWhisper**
- IndicWhisper (Whisper fine-tuned on Vistaar) "has the lowest WER in 39 out of the 59 benchmarks, with an average reduction of 4.1 WER". Inference uses a transformers `pipeline` with a Hindi checkpoint (`whisper-medium-hi_alldata_multigpu`) and forced `language=hi, task=transcribe` — [AI4Bharat/vistaar GitHub](https://github.com/AI4Bharat/vistaar); [AI4Bharat ASR page](https://ai4bharat.iitm.ac.in/areas/asr/)
- Hindi WER gotcha: "Whisper's BasicTextNormalizer strips Devanagari vowel signs and would corrupt Hindi WER" — [Samyak005/whisper-large-v3-hindi](https://huggingface.co/Samyak005/whisper-large-v3-hindi)
- In one 2026 offline speech-translation system, Hindi WER with a "Whisper-only baseline" was 48.37%, falling to 7.80% with their confidence-aware router to Indic models. This is a specific test set, so it is indicative only — [Scientific Reports 2026](https://www.nature.com/articles/s41598-026-67788-0)
- Groq's published WER for its hosted models (aggregate, not Hindi): whisper-large-v3 10.3%, whisper-large-v3-turbo 12% — [Groq docs](https://console.groq.com/docs/speech-to-text)
- "Whisper Large V3 Turbo delivers roughly 6x faster inference than the full model while staying within 1-2% WER of it" (blog) — [Anurag Wagh 2026 benchmark](https://anuragwagh.com/blog/sarvam-saaras-v3-vs-whisper-vs-google-stt-benchmark). Turbo ran "5.4 times faster LOCALLY than Whisper V3 Large on M1 Pro" (Reddit) — [r/speechtech](https://www.reddit.com/r/speechtech/comments/1utpb5z/whisper_largev3_vs_turbo_vs_small_wer_on_10/)

**CPU speed (faster-whisper README, v1.2.1)**
- 13 min of audio, **small** model, on an Intel i7-12700K with 8 threads, beam 5: openai/whisper fp32 6m58s; whisper.cpp fp32 2m05s; whisper.cpp OpenVINO 1m45s; faster-whisper fp32 2m37s; **faster-whisper int8 1m42s (1477 MB RAM)**; faster-whisper int8 `batch_size=8` 51s — [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper)
- GPU (RTX 3070 Ti), large-v2, 13 min of audio: faster-whisper fp16 1m03s; int8 `batch_size=8` 16s — [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper)
- `WhisperModel(size, device="cpu", compute_type="int8")`. Built-in Silero VAD (`vad_filter=True`) by default removes only silences longer than 2 s, tunable with `vad_parameters=dict(min_silence_duration_ms=500)` — [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper)

### Inferences
- From the README numbers, small int8 runs at ~0.13× real time on a desktop CPU, so **a 10 s clip takes about 1.3 s**, plus model load. Large-v3-turbo shares large-v3's full-size encoder, so it should be several times slower on CPU. Expect a few seconds to over 10 s per 10 s clip on a laptop. This is not measured; benchmark it before relying on it.
- IndicConformer-600M CTC decoding with ONNX Runtime on CPU is likely near or faster than real time for <25 s clips on a modern laptop, but no measured CPU latency was found. Its gating means the Docker image must be built with an `HF_TOKEN` env var (list it in the README) or pre-download the weights.
- For Docker Compose: an `stt` service with faster-whisper (`small` or `medium` int8, `language="hi"`) is the lowest-risk build. Add IndicConformer as the "accuracy" option if time allows. Neither will handle Bundeli/Bhojpuri well. Post-correct number words with a deterministic normalizer ("saade teen sau" → 350).
- Whisper without `language="hi"` may output Urdu or Romanized script for Hindi audio (practitioner-reported, not verified here). Always force `language="hi"`.

### Gaps
- No 2025–2026 source found giving Whisper large-v3 / turbo **Hindi** WER on Vistaar, IndicVoices or Voice of India. The 2024 Vistaar paper numbers were not re-fetched.
- Not checked: `vasista22/whisper-hindi-large-v2` model card and WER, and any newer Hindi Whisper fine-tunes.
- No measured CPU latency for IndicConformer, OmniASR or whisper.cpp large-v3-turbo on a 10 s Hindi clip.
- Meta Omnilingual ASR licensing and Docker packaging were not researched. Only its Hindi WER from Voice of India is known.

## Q5. Open-source Hindi TTS models: Indic Parler-TTS, IndicF5, Indic-TTS, Piper, Kokoro, XTTS-v2

### Takeaway
For a CPU-only Docker demo, **Piper `hi_IN` (pratham male, priyamvada female; ~64 MB ONNX)** is the practical choice: tiny, fast and MIT-family tooling. Quality is robotic-ish but intelligible. **Indic Parler-TTS (0.9B, Apache-2.0)** and **IndicF5 (0.4B, voice-cloning, 24 kHz)** sound much better but are GPU-oriented, gated, and reported to be flaky in production. Kokoro's Hindi voices are graded only "C".

### Cited Findings
- **Indic Parler-TTS** (`ai4bharat/indic-parler-tts`): Apache 2.0. Gated (accept conditions). 0.9B parameters. Supports 20+ Indic languages plus English (Hindi included). Recommended Hindi speakers are "Rohit" and "Divya". Generation is steered by a text description (e.g., "A female speaker delivers a slightly expressive and animated speech with a moderate speed and pitch..."). The example input is Devanagari ("अरे, तुम आज कैसे हो?"). Hindi NSS is 83.43 ± 1.53 (pretrained) and 84.79 ± 2.09 (finetuned). The card points to an inference guide ("SDPA, torch.compile, batching and streaming") for speed — [HF model card](https://huggingface.co/ai4bharat/indic-parler-tts)
- A practitioner deploying Indic Parler-TTS reports "Reproducibility, Word Skipping, and 'Robotic' Loops in Production" — [r/learnmachinelearning](https://www.reddit.com/r/learnmachinelearning/comments/1stmi7i/scaling_indic_parler_tts_struggling_with/)
- Training data is 10,000 hours, 938M parameters, 20 Indic languages, with emotional synthesis (secondary source) — [LinkedIn post](https://www.linkedin.com/posts/imohitmayank_use-indic-parler-tts-for-indian-audio-activity-7270097079287373825-EIgd)
- **IndicF5** (`ai4bharat/IndicF5`): 0.4B parameters, gated, 11 languages including Hindi, trained on 1417 hours. It needs three inputs: the text, "a reference prompt audio" and the "text spoken in the reference prompt audio" (prompt-based voice cloning). Output is `samplerate=24000`. Install with `pip install git+https://github.com/ai4bharat/IndicF5.git`, then `AutoModel.from_pretrained("ai4bharat/IndicF5", trust_remote_code=True)`. The license and CPU speed are not stated on the card — [HF model card](https://huggingface.co/ai4bharat/IndicF5)
- **Piper**: there are `hi_IN` voices **pratham** (medium) and **priyamvada** (medium), with model and config links under `rhasspy/piper-voices` v1.0.0 — [Piper VOICES.md](https://github.com/rhasspy/piper/blob/master/VOICES.md); [HF rhasspy/piper-voices hi_IN](https://huggingface.co/rhasspy/piper-voices/tree/main/hi/hi_IN). The sherpa-onnx bundles are 64 MB each (Pratham male, Priyamvada female) — [4-alokk/piper-voices mirror](https://huggingface.co/4-alokk/piper-voices). A 2026 blog mentions a third Piper Hindi voice, "rohan" — [quick-tts blog](https://quick-tts.com/hi/blog/best-hindi-tts-voices-2026.html). There is an example Hindi Piper app — [anmol-shrivastav/tts-hindi](https://github.com/anmol-shrivastav/tts-hindi/blob/main/README.md)
- **Kokoro-82M**: Hindi uses `lang_code='h'` via misaki with espeak-ng `hi`. Voices are `hf_alpha`, `hf_beta` (female) and `hm_omega`, `hm_psi` (male), all "Target Quality B, Overall Grade **C**" — [Kokoro VOICES.md](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md)
- **AI4Bharat Indic-TTS** (FastPitch/HiFiGAN, Coqui-based) has an active GitHub repo with Hindi training issues — [AI4Bharat/Indic-TTS issues](https://github.com/AI4Bharat/Indic-TTS/issues)
- A Reddit thread from Hindi TTS practitioners compares options for edge cases — [r/speechtech "best TTS for Hindi"](https://www.reddit.com/r/speechtech/comments/1xd6a40/finding_the_best_tts_for_hindi_audio_generation/)

### Inferences
- **Docker CPU pick:** a `tts` service with Piper (`hi_IN-priyamvada-medium.onnx`) returning WAV. VITS-class models like Piper typically synthesize short sentences in well under 1 s on a laptop CPU (not measured here). Feed it Devanagari, and write numbers as words ("छह सौ रुपये") because Piper's espeak-based phonemizer may mishandle digits.
- Indic Parler-TTS (0.9B, autoregressive) on CPU will likely take multiple seconds per short sentence. Use it only with a GPU or for pre-generating fixed prompts (greetings, confirmations) as static audio files.
- IndicF5 needs a clean Hindi reference clip plus its transcript. It could produce a consistent "brand voice" for pre-rendered prompts.

### Gaps
- No measured CPU latency (RTF) found for Indic Parler-TTS, IndicF5, Piper Hindi or Kokoro Hindi.
- **Coqui XTTS-v2 Hindi** was not researched in this session. From memory (unverified): it supports `hi`, uses the non-commercial Coqui Public Model License, and Coqui the company shut down in early 2024.
- Not checked: the license of the Piper Hindi voices (per-voice MODEL_CARD) and IndicF5's license.
- Not tested: how the Indic Parler/IndicF5 tokenizers handle Roman-script or code-mixed input.

## Q6. Free hosted inference for Hindi (Groq, Cloudflare Workers AI, Hugging Face)

### Takeaway
**Groq** (free tier, API key required) gives Whisper large-v3 / large-v3-turbo with Hindi via `language="hi"`. Limits are 20 req/min, 2,000 req/day, 7,200 audio-s/hour and 28,800 audio-s/day, with each request billed as at least 10 s. **Cloudflare Workers AI** offers `@cf/openai/whisper-large-v3-turbo` with a `language` parameter, covered by 10,000 free Neurons/day. Both need keys, so they are not "zero-key" for judges, but either is a cheap backend fallback behind your own server.

### Cited Findings
- Groq models: `whisper-large-v3` ($0.111/h, transcription and translation, 189× real time, WER 10.3%) and `whisper-large-v3-turbo` ($0.04/h, transcription only, 216×, WER 12%). Max file 25 MB (free) or 100 MB (dev). Minimum file length 0.01 s. **"Minimum Billed Length 10 seconds."** Accepted formats: flac, mp3, mp4, mpeg, mpga, m4a, ogg, wav, webm. Supplying the language in ISO-639-1 "will improve accuracy and latency". `prompt` is "limited to 224 tokens" — [Groq Speech-to-Text docs](https://console.groq.com/docs/speech-to-text)
- Groq free-tier limits for whisper-large-v3-turbo: 20 RPM, 2K RPD, 7.2K audio seconds/hour, 28.8K audio seconds/day — [Groq Rate Limits](https://console.groq.com/docs/rate-limits). A September 2026 summary corroborates this: both Whisper models have 20 req/min and 2,000/day, "capped at 7,200 audio seconds per hour and 28,800 per day" — [klymentiev.com](https://klymentiev.com/blog/groq-pricing)
- Cloudflare Workers AI: "10,000 Neurons per day at no charge" on Free and Paid plans, then $0.011 per 1,000 Neurons — [Cloudflare Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/). `whisper-large-v3-turbo` costs $0.000513 per audio minute and has a `language` parameter — [Cloudflare whisper-large-v3-turbo](https://developers.cloudflare.com/workers-ai/models/whisper-large-v3-turbo/). The free allowance resets at 00:00 UTC — [Kompozy review 2026](https://kompozy.io/reviews/cloudflare-whisper)

### Inferences
- Groq at 28,800 audio-s/day with a 10 s minimum billed per request gives at least 2,880 short utterances/day; the 2,000 RPD cap binds first. That is ample for a demo plus judging.
- Cloudflare: $0.000513/min ÷ $0.011 per 1k Neurons ≈ 47 Neurons per audio minute, so 10,000 free Neurons ≈ **~210 audio minutes/day** of turbo transcription. This is derived arithmetic, not a published figure.
- Whisper-family Hindi accuracy on these hosts should match self-hosted large-v3/turbo, which is worse than Indic-specific models (Q4) and weak on Bundeli/Bhojpuri. Use `language="hi"` and a `prompt` seeded with domain words ("मज़दूरी, दिहाड़ी, ठेकेदार, सौ, हज़ार").
- Pattern that works without judges needing keys: the backend holds a Groq/Cloudflare key (listed as env vars in the README) and the deployed link works as-is. Locally, `docker compose up` falls back to faster-whisper/Piper when the keys are empty, and the browser falls back to Web Speech when even the backend is unreachable.

### Gaps
- The free tier of Hugging Face Inference Providers (monthly credits, which ASR providers serve Whisper or IndicConformer) was not researched.
- No published Hindi-specific WER for Groq- or Cloudflare-hosted Whisper.
- Not verified: Cloudflare's per-request audio size limit, and whether the turbo endpoint accepts webm/opus directly or needs base64 WAV/MP3.
