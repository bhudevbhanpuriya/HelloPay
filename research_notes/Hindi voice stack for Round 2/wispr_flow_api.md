# Wispr Flow developer API: access, contract, Hindi capability and gotchas (researched 28 Nov 2026)

Scope note: all Wispr API docs pages were fetched live on 28 Nov 2026 via the Mintlify full-docs dump (https://api-docs.wisprflow.ai/llms-full.txt, 17 pages). The docs pages carry no "last updated" dates, so their age cannot be confirmed. The help-center language article said "Last updated 2 days ago" (about 26 Nov 2026). The Terms of Service say "Last Updated: August 19, 2026". The hackathon page (hackos.scaler.com/wispr) was fetched live on 28 Nov 2026.

## 1. Does Wispr publish a developer/partner API for Flow, and what is its access status?

### Takeaway
Yes. A real, documented "Voice Interface API" exists at https://api-docs.wisprflow.ai, with a dashboard at https://platform.wisprflow.ai. It is closed to the public. The docs say access is "exclusive" and needs the Flow team to approve your organisation, and a site-wide banner says Wispr is "not taking new partnerships at the moment". The README's claim on this point is correct. There is no open signup, waitlist or self-serve key.

### Cited Findings
- The official docs root is https://api-docs.wisprflow.ai/introduction. It is titled "Voice Interface API Documentation - Wispr Flow" and describes Flow's "Voice interface API" that "can convert audio into text with high accuracy across 100+ languages". — [Wispr API docs: Introduction](https://api-docs.wisprflow.ai/introduction)
- Quickstart step 1 says: log in to the Developer Platform (https://platform.wisprflow.ai) and go to "API Keys > Create new key". It then says: "Flow API is only available by exclusive access. Your organization must be approved by the Flow team before you can use access the dashboard. Email us at enterprise@wisprflow.ai if you have any questions." — [Wispr API docs: Quickstart](https://api-docs.wisprflow.ai/quickstart)
- The docs site config holds a non-dismissible banner (`"dismissible":false`) reading: "We have an exclusive set of partners that we work with and aren't taking new partnerships at the moment." This appeared in the indexed page source for the quickstart page. It is a site-wide Mintlify banner, but the date it was indexed is unknown. — [Wispr API docs: Quickstart (page source via search index)](https://api-docs.wisprflow.ai/quickstart)
- The same page source shows a navbar "Contact Us" link to mailto:tanay@wisprflow.com (Tanay Kothari is Wispr's CEO/co-founder), and a "Get Started" button linking to https://platform.wisprflow.ai/app. The docs are built from a private GitHub repo, wispr-ai/dash-docs. — [Wispr API docs (page config)](https://api-docs.wisprflow.ai/rest_api_quickstart)
- https://platform.wisprflow.ai redirects to /login, titled "Flow API | Login" ("Login to the Wispr Flow API"). It offers Google, Microsoft, Apple and SSO login. The page shows no signup, waitlist or "request access" form. — [Wispr Flow API platform login](https://platform.wisprflow.ai/)
- A third-party competitor comparison independently reports that "Wispr Flow's API documentation page is titled 'exclusive access.' To use it, an organization has to be approved by Wispr's team and email enterprise@wisprflow." — [AICHE vs Wispr Flow (competitor site, 2026)](https://aiche.app/comparisons/aiche-vs-wispr-flow)
- https://wisprflow.ai/developers is a marketing page for the dictation app ("Dictation built for developers… understands dev jargon"). It is not an API signup page. — [wisprflow.ai/developers](https://wisprflow.ai/developers)
- An "api-evangelist" GitHub repo and apis.io listing describe a "Wisprflow Ai Internal Api" with 74 operations. These are an "independent third-party profile", not official Wispr material, so I do not rely on them. — [api-evangelist/wisprflow-ai](https://github.com/api-evangelist/wisprflow-ai); [APIs.io listing](https://apis.apievangelist.com/store/wisprflow-ai-internal-api/)

### Inferences
- A hackathon team cannot get an API key by itself in two days. The only routes are an org-level approval from Wispr (enterprise@wisprflow.ai) or a key handed out by the organisers. The public banner says new partnerships are closed.
- Logging in to platform.wisprflow.ai without approval would most likely not show an API Keys page. The docs say approval comes "before you can use access the dashboard". This was not tested, because the brief said not to log in.

### Gaps
- I could not confirm when the "aren't taking new partnerships" banner was added, or whether it is still on the live page today. It came from a search-index copy of the page source, not a live render.
- There is no public statement on whether Wispr makes exceptions for hackathons or students.

## 2. Are hackathon participants (India Runs on Voice, Scaler x Wispr) given API keys or credits?

### Takeaway
I found no public evidence that participants get Wispr API keys or API credits. Every official hackathon source frames Wispr Flow as the consumer dictation app that builders use to create their projects "hands-free" and by talking to AI coding tools. The only Wispr product reward is 12 months of Flow Pro (the consumer subscription) for winners. The README instruction to "get the key from the hackathon organisers" rests on an unverified assumption. The team should ask the organisers directly and plan a non-Wispr STT fallback.

### Cited Findings
- The hackathon page's theme reads: "India Runs on Voice: tools where voice is the main way in, made for how India lives and works, and built hands-free with Wispr Flow." Its tagline reads: "You build them the same way: by talking, not typing." — [hackos.scaler.com/wispr](https://hackos.scaler.com/wispr/)
- Hackathon FAQ #9 says: "Use the editor, terminal and AI tools you like, such as ChatGPT, Claude or Cursor. Wispr Flow types…, so it works with all of them." Flow is described here as a typing/dictation tool, not as a backend API. — [hackos.scaler.com/wispr](https://hackos.scaler.com/wispr/)
- Hackathon FAQ #8 says: "Build in Hindi, English, Tamil, Bengali or whatever your users speak. Flow detects the language you're speaking, so you can switch mid-sentence." This describes the dictation app the builder uses. It says nothing about API access for end users. — [hackos.scaler.com/wispr](https://hackos.scaler.com/wispr/)
- Hackathon FAQ #10 asks "Do I get Flow Pro?" and answers "Yes. The rewards are listed under Rewards." The rewards are "12 months of Flow Pro per member" for winners. The page has no FAQ or text mentioning an API, API keys or credits. Its FAQ #5 and #7 say submission rules and judging criteria "are shared in that round's details when it goes live". — [hackos.scaler.com/wispr](https://hackos.scaler.com/wispr/)
- The official press release (18 Nov 2026) says: "Participants will use Wispr Flow to develop ideas, draft specifications, interact with AI coding tools and document their work through speech. They will also build voice as the primary interface for the solutions they create." It says winners get "12 months of Wispr Flow Pro". It mentions no API access. — [Business Standard / ANI press release, 18 Nov 2026](https://www.business-standard.com/content/press-releases-ani/scaler-and-wispr-flow-launch-india-runs-on-voice-a-nationwide-hackathon-to-build-voice-first-solutions-for-bharat-126111800911_1.html)
- Round 2 per the hackathon page: "27 Nov Problem statement goes live; 30 Nov Submit your build; 2 Dec Shortlist announced". It "Includes an online master class with Wispr". The finale is on 13 Dec on campus. — [hackos.scaler.com/wispr](https://hackos.scaler.com/wispr/)
- Date conflict: the press release says "Problem statements will be released on November 27 and teams have to submit by November 29". The live hackathon page says submit by 30 Nov. Registration close also differs: 27 Nov in the press release, "29 Nov 2026, 11:59 pm IST" on the live page. — [Business Standard press release](https://www.business-standard.com/content/press-releases-ani/scaler-and-wispr-flow-launch-india-runs-on-voice-a-nationwide-hackathon-to-build-voice-first-solutions-for-bharat-126111800911_1.html); [hackos.scaler.com/wispr](https://hackos.scaler.com/wispr/); also repeated by [Big News Network](https://www.bignewsnetwork.com/news/279440753/scaler-and-wispr-flow-launch-india-runs-on-voice-a-nationwide-hackathon-to-build-voice-first-solutions-for-bharat)
- The press release says the masterclass covers "idea identification, followed by a one-hour hands-on build session to take an idea from concept to proof of concept, and guidance on evaluating prototypes". It does not mention API onboarding. — [Business Standard press release](https://www.business-standard.com/content/press-releases-ani/scaler-and-wispr-flow-launch-india-runs-on-voice-a-nationwide-hackathon-to-build-voice-first-solutions-for-bharat-126111800911_1.html)
- Wispr CEO Tanay Kothari's LinkedIn post: "…hackathon in India with Scaler. It's called India Runs on Voice. The rules are simple: build a voice-first app for India, and build it by …". Only a truncated snippet was available. — [Tanay Kothari LinkedIn post](https://www.linkedin.com/posts/tankots_in-ninth-grade-i-went-to-a-hackathon-in-activity-7531935192068861952-Xdqd)

### Inferences
- "Use Wispr Flow" in this hackathon most plausibly means the team should build by dictating with the Flow desktop/mobile app, and judges may look for evidence of that. It does not appear to mean the product must call Wispr's STT. This is inference from wording. The Round 2 problem statement and judging rubric were not publicly readable.
- Unless the Round 2 brief or the masterclass hands out keys, the team should not make the Wispr API a hard dependency. A Hindi-capable STT they can get keys for today is the safer primary, with Wispr behind a feature flag if keys show up.

### Gaps
- I could not access the Round 2 problem statement, submission rules, judging rubric, participant dashboard, Discord, or masterclass recording/notes. These are likely behind registration or login, which the brief ruled out. The Reddit thread could not be scraped.
- There is no public statement from Scaler or Wispr, for or against, on API keys for participants.

## 3. Exact API contract (base URL, endpoints, auth, request/response, errors, limits, latency)

### Takeaway
The base URL is `https://platform-api.wisprflow.ai/api/v1/dash/`. Transcription runs over REST `POST /api` (with an org API key) or `POST /client_api` (with a client JWT), or over WebSocket `/ws` or `/client_ws`, which Wispr recommends. Auth is `Authorization: Bearer <key>`, and org keys look like `fl-xxxxxx`. Only `audio` is required: base64 16 kHz mono PCM WAV, at most 25 MB or 6 minutes. `language` is a list of ISO 639-1 codes, and `context` takes optional fields including `dictionary_context` and `user_first_name`. The response contains `id`, `text`, `detected_language`, `total_time` and `generated_tokens`. No rate limits, latency figures or pricing are published. The README's contract details are essentially correct, but the README omits that REST is the "slower" path and that the API-key REST URL is `/api/v1/dash/api`, not just `/api`.

### Cited Findings
**Endpoints and auth**
- REST, API key: `https://platform-api.wisprflow.ai/api/v1/dash/api`. REST, client auth (recommended): `https://platform-api.wisprflow.ai/api/v1/dash/client_api`. The docs say: "Requests through the REST API are slower than web socket requests. We only recommend using this if web sockets are not available." — [REST API (slower)](https://api-docs.wisprflow.ai/rest_api)
- WebSocket, API key: `wss://platform-api.wisprflow.ai/api/v1/dash/ws?api_key=Bearer%20<YOUR_API_KEY>`. WebSocket, client auth (recommended): `wss://platform-api.wisprflow.ai/api/v1/dash/client_ws?client_key=Bearer%20<CLIENT_KEY>`. — [WebSocket API](https://api-docs.wisprflow.ai/websocket_api)
- The REST sample sends headers `'Content-Type': 'application/json'` and `'Authorization': 'Bearer <YOUR_API_KEY>'`, with a JSON body. — [REST API Quickstart](https://api-docs.wisprflow.ai/rest_api_quickstart)
- Org-level API keys look like `Bearer fl-xxxxxx`. `POST /generate_access_token` takes `{client_id, duration_secs, metadata}` and returns `{access_token: "<JWT>", expires_in: 3600}`. `POST /revoke_token` takes `{access_token}`. `POST /revoke_client_tokens` takes `{client_id}`. Clients send the JWT as `Authorization: Bearer <JWT>` to `/client_api`, or as `?client_key=Bearer%20<JWT>` to the client WebSocket. — [Client Side Auth Basics](https://api-docs.wisprflow.ai/client_side_auth_basics); [Generate Access Token](https://api-docs.wisprflow.ai/generate_access_token); [Revoke Token](https://api-docs.wisprflow.ai/revoke_token); [Revoke Client Tokens](https://api-docs.wisprflow.ai/revoke_client_tokens)
- Warm-up: `GET https://platform-api.wisprflow.ai/api/v1/dash/warmup_dash` with `Authorization: Bearer YOUR_API_KEY` returns `{"status":"warmed"}`. The docs recommend calling it as soon as the user starts dictating and using about 60 s keep-alive. — [Warm Up API](https://api-docs.wisprflow.ai/warm_up_api); [Warm up (REST) overview](https://api-docs.wisprflow.ai/warm_up_rest_api)

**Request body (REST `/api` and `/client_api`, and the WebSocket start message)**
- `audio` (string, the only required field) is "Base64 encoded, 16kHz wav audio… Maximum size is 25MB or 6 minutes of audio." — [Request Schema](https://api-docs.wisprflow.ai/request_schema); [REST with API key auth](https://api-docs.wisprflow.ai/rest_api_transcribe)
- The quickstart says: "Flow accepts audio as a base64 string of with 16kHz PCM wav… Potential gotcha: Web apps by default record .webm and not .wav. Make sure you convert it to wav and encode it as base64 before sending." It recommends the `wavtools` library. The official sample resamples to 16 kHz mono (`targetSampleRate = 16000`). — [Quickstart](https://api-docs.wisprflow.ai/quickstart); [REST API Quickstart](https://api-docs.wisprflow.ai/rest_api_quickstart)
- `language` (array) is an "Optional list of (ISO 639-1) language codes that the user is expected to speak. Setting the list size to 1 forces the transcription into the specified language. Not providing an input attempts autodetection on full list of languages (less accurate)." — [Request Schema](https://api-docs.wisprflow.ai/request_schema)
- `context` (object, all fields optional):
  - `app.name` and `app.type`, where type is one of `email`, `ai` or `other`; it is "used to customize the writing style".
  - `dictionary_context` (array): "uncommon names or words relevant to the context".
  - `user_identifier`, `user_first_name` ("used to make sure Flow spells the speaker's name correctly") and `user_last_name`.
  - `textbox_contents.{before_text, selected_text, after_text}`: used to decide "casing, spacing and punctuation".
  - `screenshot`, `content_text` and `content_html`.
  - `conversation.{id, participants[], messages[{role: user|human|assistant, content}]}`.

  — [Request Schema](https://api-docs.wisprflow.ai/request_schema); [WebSocket API](https://api-docs.wisprflow.ai/websocket_api)
- The legacy `properties` object (language, app type, dictionary, before/after/selected text) is deprecated. "If both `context` and `properties` are provided, `properties` will be ignored." — [Request Schema](https://api-docs.wisprflow.ai/request_schema)

**Response**
- REST 200 example: `{"id": "550e8400-…", "text": "Testing testing 1, 2, 3", "detected_language": "en", "total_time": 432, "generated_tokens": 9}`. The units of `total_time` are not stated. — [REST with API key auth](https://api-docs.wisprflow.ai/rest_api_transcribe); [REST with Client auth](https://api-docs.wisprflow.ai/client_api_transcribe)

**WebSocket protocol**
- The first message is `{type: "auth", access_token, language, context}`, and the server replies `{"status":"auth"}`. Audio then goes in `append` messages: `{type:"append", position, audio_packets:{packets[], volumes[], packet_duration, audio_encoding:"wav", byte_encoding:"base64"|"binary"}}`. The stream ends with `{type:"commit", total_packets:n}`. — [WebSocket API](https://api-docs.wisprflow.ai/websocket_api)
- The docs require "base64-encoded single-channel 16-bit (int16) PCM wav data sampled at 16 KHz", "ideally 1-second chunks", and "Make sure the chunks you send are of the same duration. Varying durations can cause unexpected failures." The `volumes` count must match the `packets` count. `position` is the running packet index ("If you send 4 packets in the first and second append messages, the third append message must have position: 8"). — [WebSocket API](https://api-docs.wisprflow.ai/websocket_api)
- Responses come as `{status:"text", position, final, body:{text, detected_language}}`. Interim results arrive "roughly every 30 seconds". `status:"error"` is "unrecoverable (websocket will close)". The commit acknowledgement is `{status:"info", message:{event:"commit_received"}}`. Optional MessagePack binary mode uses the header `Encoding: 'msgpack'` plus `byte_encoding: "binary"`. — [WebSocket API](https://api-docs.wisprflow.ai/websocket_api)

**Errors, limits, latency**
- Errors are JSON `{"detail": "<message>"}`, with HTTP 401 for auth/token problems, 400 for malformed requests and 500 for server errors. Documented 401 messages: "Authorization header is missing", "Authorization header must start with Bearer", "Invalid token format", "Token has been revoked", "Token has expired" and "Invalid token, client_id mismatch". — [Client Side Auth Basics](https://api-docs.wisprflow.ai/client_side_auth_basics)
- The REST limit is "Make sure the audio you're sending is under 25MB and under 6 minutes at a time." — [REST API (slower)](https://api-docs.wisprflow.ai/rest_api)
- On rate limits: "At this moment we don't have support to add API limits directly in the dashboard, make sure you use the API in your code responsibly." I found no documented request-rate limit or 429 behaviour. — [Usage & Billing](https://api-docs.wisprflow.ai/usage_billing)
- Latency: the docs offer only qualitative claims ("blazing fast"; WebSocket gives "lower latency + streaming response"; client auth is "lower latency"). The only figure is `total_time: 432` in an example response. A competitor blog lists Wispr Flow (the app) at "700ms+" latency. That is a biased, unsourced figure. — [Introduction](https://api-docs.wisprflow.ai/introduction); [Willow Voice blog (competitor)](https://willowvoice.com/blog/ai-voice-dictation-hindi-speak-type)

**Documentation inconsistencies (possible gotchas)**
- The warm-up code samples post to `https://api.flowvoice.ai/api/v1/dash/api`, an older domain, while every other page uses `platform-api.wisprflow.ai`. — [Warm up (REST) overview](https://api-docs.wisprflow.ai/warm_up_rest_api)
- On the WebSocket page, the "Final Transcription" example shows `"final": false`. The prose says to "send a final append message with final: true", but the code sends a `commit`. The message table lists `auth`, `append` and `commit`, while the prose calls the first message "start". — [WebSocket API](https://api-docs.wisprflow.ai/websocket_api)
- The intro says API-key auth "is easier, but is going to be lower latency since the requests can't be generated client-side". This is clearly a typo for "higher". — [Introduction](https://api-docs.wisprflow.ai/introduction)

### Inferences
- Check of the README's contract claims:
  - "REST POST /api with API-key auth": correct. The full URL is `https://platform-api.wisprflow.ai/api/v1/dash/api` with `Authorization: Bearer fl-…`.
  - "base64 16 kHz WAV, max 25 MB or 6 min": correct. Make it mono PCM 16-bit to be safe; the WebSocket requires int16 mono.
  - `language: ["hi"]` or `["hi","en"]`: syntactically valid. See section 4 for what each actually returns.
  - `context.dictionary_context` and `context.user_first_name`: both real, documented fields.
- For utterances under 25 s, WebSocket interim results ("roughly every 30 seconds") will likely never arrive before the final result. The only latency gain from WebSocket would be overlapping upload with speech. With the time left, REST plus warm-up is the simplest correct choice.
- `dictionary_context` is the documented lever for site names, worker names and terms like "advance" and "site". Its effect on Hindi numbers is undocumented.

### Gaps
- No documented supported-language list for the API itself; the help center covers the app.
- No documented maximum length for `dictionary_context`, no rate limits, no latency SLA, and no 413 or 422 codes.
- `total_time` units are unspecified. Milliseconds is likely but unconfirmed.

## 4. Language support: Hindi, script, Hinglish/code-mixing, other Indian languages, accuracy

### Takeaway
Hindi is supported and is one of 23 languages Flow can identify from speech. Flow picks one language per dictation, not per word. In the Flow app, "Hinglish" (Hindi in Latin letters, English formatted normally) is a separate option. Wispr's help center says that "selecting Hindi plus English does not request Latin-script Hindi". The API takes only ISO 639-1 codes and documents no Hinglish code. So via the API, `["hi"]` should be expected to return Devanagari, and `["hi","en"]` will classify each utterance as either Hindi or English. Bundeli and Bhojpuri are not listed anywhere, and I found no published accuracy figures for Hindi or Indian accents.

### Cited Findings
- From the help center: "Flow detects one language per dictation, not per word. Selecting languages narrows what Flow can choose from; selecting just one tells Flow to use that language." — [Help Center: Use Flow with multiple languages (updated about 26 Nov 2026)](https://docs.wisprflow.ai/articles/3191899797-use-flow-with-multiple-languages)
- The same article lists Hinglish with the output "Writes Hindi in Latin letters and formats English normally." It adds: "Select Hinglish explicitly for mixed Hindi-English dictation: Flow does not detect it automatically, and selecting Hindi plus English does not request Latin-script Hindi." It also says Hindi and Hinglish are mutually exclusive variants ("Choosing another option within these groups replaces your previous choice… Hindi / Hinglish"). — [Help Center: Use Flow with multiple languages](https://docs.wisprflow.ai/articles/3191899797-use-flow-with-multiple-languages)
- "Flow can identify these 23 languages from speech: Arabic, Cantonese, Chinese (Simplified), Danish, Dutch, English, Finnish, French, German, Hindi, Indonesian, Italian, Japanese, Korean, Polish, Portuguese, Russian, Spanish, Swedish, Tagalog, Thai, Turkish and Vietnamese." Other languages, "including Urdu… Tamil and Bengali—cannot be identified from speech alone, so select them explicitly." The article also warns: "Select only one language that Flow cannot recognize from speech at a time." — [Help Center: Use Flow with multiple languages](https://docs.wisprflow.ai/articles/3191899797-use-flow-with-multiple-languages)
- On Hindi and Urdu: "when Flow hears Hindi, it checks the language so Urdu speech comes out in Urdu. Hinglish counts as Hindi for this check." — [Help Center: Use Flow with multiple languages](https://docs.wisprflow.ai/articles/3191899797-use-flow-with-multiple-languages)
- Wispr's research post says: "Hindi speakers typically favor the Devanagari script, but prefer a romanized script when speaking Hinglish." It also says: "For Hinglish speakers, Flow now outputs romanized Hindi ('tum kya kar rahe ho') correctly without switching scripts" and describes this as "Ongoing code-mixing experiments". The post lists Hindi (हिन्दी) among supported languages. The post is undated in the snippet, so it may be older than mid-2026. — [Wispr Research: Why supporting 100 languages is hard](https://wisprflow.ai/research/supporting-languages)
- Wispr's India page says: "Flow supports 100+ languages, including हिन्दी, Hinglish, …". — [wisprflow.ai/india](https://wisprflow.ai/india)
- The API takes `language` as "(ISO 639-1) language codes". The legacy field was a "2-digit ISO language code (e.g. 'en', 'es')". — [Request Schema](https://api-docs.wisprflow.ai/request_schema)
- The hackathon page lists a Bhojpuri greeting ("प्रणाम Patna · Bhojpuri") as decoration. The hackathon FAQ says "Flow detects the language you're speaking, so you can switch mid-sentence". This is marketing copy and is in tension with the help-center statement "one language per dictation, not per word". — [hackos.scaler.com/wispr](https://hackos.scaler.com/wispr/); [Help Center](https://docs.wisprflow.ai/articles/3191899797-use-flow-with-multiple-languages)
- Third-party comparisons exist, such as IndianWhisper's claim to be "built for how India actually talks" and Capitt's note that captions need a separate pass after Hinglish dictation. These are competitor marketing and contain no measured accuracy figures. — [IndianWhisper vs Wispr Flow](https://www.indianwhisper.com/blog/wispr-flow-vs-indianwhisper); [Capitt blog](https://capitt.in/blog/wispr-flow-hinglish-dictation-vs-video-captions)

### Inferences
- With `language: ["hi"]`, expect Devanagari output, with English loanwords such as "site" and "advance" likely written in Devanagari (साइट, एडवांस). This follows from Wispr's statement that Hindi speakers favour Devanagari and that Latin-script output needs the separate Hinglish mode. It has not been tested.
- With `language: ["hi","en"]`, each short utterance gets one language. A mostly-English utterance containing a number could come back as English, which risks dropping or translating Hindi words. A mostly-Hindi utterance comes back in Hindi script. The parser downstream must handle both scripts and numerals in both forms.
- The API docs expose no way to request Hinglish (romanized) output. An undocumented code may exist, but none is documented. If romanized output matters, transliterate on your own side.
- Bundeli and Bhojpuri words will be handled, if at all, as Hindi. Rare words could be "corrected" towards standard Hindi or English by the formatting pass (see section 5).

### Gaps
- No published WER or accuracy numbers for Hindi, Hinglish or Indian-accented speech. No data on noisy environments.
- No documentation on how Hindi number words ("chhe sau", "saade teen sau") come out: digits (600, 350), Devanagari numerals (६००) or words.
- Not confirmed whether the API's language set matches the app's (the app has 100+ languages plus variants like Hinglish).

## 5. Behaviour that could break a voice-bookkeeping app (auto-edits, numbers, formatting, fillers)

### Takeaway
The API is not a verbatim transcriber by design. Wispr markets it as applying "auto-edits" (resolving self-corrections), removing fillers, making text "more concise" and "getting names right". The docs expose no flag to turn this off. The only style lever is `context.app.type` (`email`, `ai` or `other`). For bookkeeping, auto-editing "teen sau nahi, chaar sau" to just the final amount may help. But silent rewrites, name "corrections" and numeral formatting cannot be audited, so the app should show the transcript back to the user and parse numbers defensively.

### Cited Findings
- From the docs introduction: "What separates Flow from traditional 'speech-to-text' models is that it's optimized to understand what people say, and output text in their style: with auto-edits, removing filler words, getting names right, making their message more concise while maintaining their tone." — [Introduction](https://api-docs.wisprflow.ai/introduction)
- Examples from the same page:
  - Auto edits: "Let's meet at 6pm, actually let's do 7" becomes "Let's meet at 7pm".
  - Concise output: "Search for, um, what's it called, my flight tickets" becomes "Search for my flight tickets".
  - Getting names right: "Hi Tony, how's it going?" becomes "Hi Tanay, how's it going?".

  — [Introduction](https://api-docs.wisprflow.ai/introduction)
- `app.type` "Information about the application the user is dictating into, used to customize the writing style", with options `email`, `ai` and `other`. The legacy field said "Flow formats appropriately depending on if the user is prompting AI, writing an email, or other tasks." — [Request Schema](https://api-docs.wisprflow.ai/request_schema)
- `textbox_contents` is used to "decide casing, spacing and punctuation". For example, the API adds a trailing space when `after_text` is "man.". — [REST API (slower)](https://api-docs.wisprflow.ai/rest_api)
- The example output "Testing testing 1, 2, 3" shows spoken English numbers turned into digits, with commas added. — [REST with API key auth](https://api-docs.wisprflow.ai/rest_api_transcribe)
- The Terms say "Wispr may use OpenAI or Anthropic LLMs as Third-Party Services to generate Outputs". This suggests an LLM rewriting pass exists in the product. The Terms do not say whether the API path uses it. — [Wispr Flow Terms of Service (updated 19 Aug 2026)](https://wisprflow.ai/terms-of-service)
- The hackathon page's own marketing shows "Filler removed" demos, such as "Road alli pothole ide… ~~um, basically,~~ maathaadi file aagbeku". — [hackos.scaler.com/wispr](https://hackos.scaler.com/wispr/)

### Inferences
- Self-corrections ("teen sau nahi, chaar sau") are likely collapsed to "चार सौ", "400" or similar. That suits bookkeeping, but the user has no trace that a correction happened. Hindi auto-edit behaviour is undocumented.
- "Getting names right" combined with `dictionary_context` may push similar-sounding worker names towards dictionary entries. That is useful when the list is accurate and harmful when it is not.
- `app.type: "other"` is the most neutral documented setting. `ai` may reshape text into prompt-like form, and `email` may add greeting or sign-off formatting. This is inferred from the option descriptions, not tested.
- The parser must accept digits, Devanagari numerals and number words. The app should confirm amounts back to the user, ideally via TTS or an on-screen echo.

### Gaps
- No documented option to disable auto-edits, filler removal, concision or punctuation (no "verbatim" or "raw" mode).
- No Hindi examples for any formatting behaviour.

## 6. Pricing, free tier, terms of use, CORS/browser vs server

### Takeaway
API pricing is private and set by contract ("charged based on usage tokens", billed monthly). There is no public price and no free tier for the API. The consumer Terms (updated 19 Aug 2026) ban using outputs to train or improve AI models and require human review for significant automated decisions. API customers apparently sign a separate contract. For browser use, Wispr's recommended pattern is a backend that mints short-lived JWTs, which the browser then uses on `/client_api` or `/client_ws`. Shipping the org `fl-` key in frontend code would expose it.

### Cited Findings
- "All models are charged based on usage tokens. Once you get started with the API, head on over to Developer Platform's Billing to add in your payment method… Once your credits are over, you will be billed once a month. More details on payment will be outlined in your contract." — [Usage & Billing](https://api-docs.wisprflow.ai/usage_billing)
- The response includes `generated_tokens` (e.g. 9), which presumably relates to token-based billing. — [REST with API key auth](https://api-docs.wisprflow.ai/rest_api_transcribe)
- On auth placement, the docs say: "API-key based auth: Keep your API key securely on your backend… Client side auth (recommended): Generate access tokens for your clients to let them directly access the API." — [Introduction](https://api-docs.wisprflow.ai/introduction)
- The official REST quickstart is a single HTML file that calls `https://platform-api.wisprflow.ai/api/v1/dash/api` from the browser with `fetch` and `Authorization: Bearer <YOUR_API_KEY>`. It is meant to be opened "in a modern web browser" and "requires HTTPS or localhost for microphone access". — [REST API Quickstart](https://api-docs.wisprflow.ai/rest_api_quickstart)
- The WebSocket API-key URL puts the key in the query string (`?api_key=Bearer%20<YOUR_API_KEY>`). — [WebSocket API](https://api-docs.wisprflow.ai/websocket_api)
- The Terms (Last Updated 19 Aug 2026) include "Special Restrictions on Use of AI Features": users may not "use the AI Features or any Output to develop, train or improve any AI or machine learning models", "represent any Output as being approved or vetted by Wispr", or "use the AI Features for automated decision-making that has legal or similarly significant effects on individuals, unless it does so with adequate human review". They also prohibit reverse engineering and "access… by any means other than our publicly supported interfaces". The minimum age is 16 outside the US. — [Wispr Flow Terms of Service](https://wisprflow.ai/terms-of-service)
- The hackathon itself is free to enter. — [hackos.scaler.com/wispr](https://hackos.scaler.com/wispr/)

### Inferences
- The official sample calls the endpoint straight from a browser page with a fetch that triggers a CORS preflight (because of JSON plus an Authorization header). That suggests `platform-api.wisprflow.ai` sends permissive CORS headers. This is not verified with a live preflight, because no key was available.
- For the prototype, the simplest safe pattern is a tiny backend proxy, or a backend `/generate_access_token` call that returns a JWT to the browser. Do not put an `fl-` key in client JS or a public repo.
- Driving the consumer Flow app (e.g. scripting the desktop app as an STT backend) would likely count as accessing the service "by any means other than our publicly supported interfaces". It is not a legitimate fallback.
- Wages and advances are financially significant to workers. Under the Terms' automated decision-making clause, keeping a human confirmation step is prudent. That step is good UX anyway.

### Gaps
- No public per-minute or per-token price, no free credits, and no published API-specific terms (the contract is private).
- CORS headers on `platform-api.wisprflow.ai` were not verified directly.

## 7. Does Wispr offer text-to-speech?

### Takeaway
No. Nothing in Wispr's API docs or product material offers TTS. All 17 documented API pages cover speech-to-text, auth tokens or warm-up, so the README's assumption holds. The team needs a separate TTS provider (or the browser's `speechSynthesis`) for Hindi voice output.

### Cited Findings
- The full API docs index covers: Introduction, Quickstart, Request Schema, REST API, REST API Quickstart, REST with API key auth, REST with Client auth, Client Side Auth Basics, Generate Access Token, Revoke Token, Revoke Client Tokens, Usage & Billing, Warm Up API, Warm up (REST), WebSocket API and WebSocket Quickstart. None is a TTS or audio-output endpoint. — [Wispr API docs full dump (llms-full.txt)](https://api-docs.wisprflow.ai/llms-full.txt)
- Wispr describes itself as "building a faster, more intuitive way to interact with your devices, starting with Flow, its flagship AI voice app… Flow adapts as you speak, removing filler words, structuring your thoughts, and formatting text automatically". That is a voice-to-text product. — [Business Standard press release, 18 Nov 2026](https://www.business-standard.com/content/press-releases-ani/scaler-and-wispr-flow-launch-india-runs-on-voice-a-nationwide-hackathon-to-build-voice-first-solutions-for-bharat-126111800911_1.html)

### Inferences
- Any "voice-first" response loop (reading back amounts or confirmations in Hindi) must come from another vendor or the browser's built-in Hindi voice, if the device has one.

### Gaps
- I did not search exhaustively for an unannounced or beta Wispr TTS product. None appeared in the sources reviewed.
