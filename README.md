# HelloPay

## [Try the live HelloPay demo](https://bhudevbhanpuriya.github.io/HelloPay/)

> [!IMPORTANT]
> **Open in Chrome or Edge** to try Hindi voice input, or type a sample entry. Changes to sample records stay in the current browser tab.
>
> [Backup demo](https://hellopay-wage-diary.flowingpalm33.chatgpt.site) · [Docker setup for Sarvam and missed calls](#run-it)

**A wage diary that daily wage workers fill by speaking.**

Every evening the worker can speak two lines to record a day’s work and see what is still owed. HelloPay runs in the browser and supports an optional missed-call line for registered phones.

> **HelloPay:** "Ramesh ji, aaj ka hisaab boliye."
>
> **Ramesh:** "Aaj Sharma thekedar ki Gharaunda wali site pe kaam kiya, chhe sau dihadi thi, teen sau mile."
> *(Today I worked at Sharma thekedar's Gharaunda site. The daily wage was 600, I got 300.)*
>
> **HelloPay:** "Aaj, Sharma ji, Gharaunda site. Dihadi chhe sau, mile teen sau. Sahi hai?"
>
> **Ramesh:** "Haan."
>
> **HelloPay:** "Pakka ho gaya. Sharma ji pe ab kul attharah sau baaki."
> *(Saved. Sharma ji now owes you 1,800 in total.)*

---

## Run it

You need Docker. No API keys and no `.env` file are needed.

```bash
git clone https://github.com/bhudevbhanpuriya/HelloPay.git
cd HelloPay
docker compose up --build
```

Then open **http://localhost:3000** in **Chrome or Edge**.

1. Click **Call karein** and allow the microphone.
2. HelloPay greets you and then listens by itself, like a phone call. Just speak. When you stop, it sends.
3. Say "haan" when it reads your entry back.

You can also tap the mic to speak, hold it down to talk and let go, or tap it while HelloPay is talking to interrupt. Pressing the mic to send always sends what you said. The Space bar works like the mic. A small bar next to the mic shows how loud the mic hears you.

If you can't speak Hindi, tap one of the suggested lines above the mic, or type in the box. For example: `aaj sharma ki gharaunda site pe kaam kiya, 600 dihadi, 300 mile`.

**Demo shuru se** at the top puts the seed data back.

Some notes:

- Use `localhost`, not your LAN IP. Browsers only allow the microphone on `localhost` or HTTPS.
- Without a key, speech recognition is the browser's own Hindi recogniser. It works in Chrome and Edge. In Firefox, Safari and Brave, use the type box.
- Replies are spoken with the browser's Hindi voice when it has one. If it doesn't, read them on the screen.

### Optional: better voice with a Sarvam key

```bash
cp .env.example .env
# put your key from https://dashboard.sarvam.ai after SARVAM_API_KEY=
docker compose up --build
```

With the key set, the app streams your voice live to Sarvam's `saaras:v4` speech-to-text, which is trained on Indian languages and noisy phone audio. Your words appear on screen while you speak, and Sarvam's own speech detector tells the app when you have finished, so the reply starts about 1.5 seconds after you stop talking. Replies come back in Sarvam's Hindi voice (`bulbul:v4-flash`). If live streaming fails, the app sends the recording the ordinary way instead. If Sarvam fails or the credits run out, the app tells you on screen and switches back to the browser.

Voice clips are saved in a Docker volume (`voice-cache`), so a line HelloPay has said once is never paid for again, even after a rebuild.

You can switch between Sarvam, browser and typing with the **Awaaz** menu at the top.

### Lines to try

| Say | What happens |
|---|---|
| "Aaj Sharma thekedar ki Gharaunda wali site pe kaam kiya, chhe sau dihadi thi, teen sau mile" | Reads it back, then saves it on "haan" |
| "Teen sau nahi, chaar sau" (during a readback) | Changes only the paid amount and reads back again |
| "Mera kitna baaki hai?" | Tells you how much each thekedar owes |
| "Sharma paise nahi de raha" | Reads out days, earned, paid and owed, then offers a complaint sheet |
| "Somvaar se budhvaar Verma ke yahan, roz paanch sau" | Makes three entries, then asks how much was paid in total |
| "Aaj Gupta thekedar ke yahan kaam kiya, saat sau dihadi, poore mile" | Adds a new thekedar after you confirm |
| "Naya thekedar jodna hai" | Asks his name, site and phone, reads them back, then adds him |
| "Bas, dhanyavaad" | Thanks you and ends the call |

---

## The problem

Daily wage labourers do the work but many times don't get the full money, and they can't prove what they're owed. The only *hisaab* (account) is in the *thekedar's* (contractor's) diary. If he pays for 5 days when the worker did 8, or keeps saying *"agle hafte de dunga"* (I'll pay you next week), the worker can't do much.

- Wage-recovery helplines say the biggest problem is that **the worker has no record**.
- The **ILO India Employment Report 2024** says **69.5%** of casual construction workers were getting less than minimum wage.

## Who we're building for

- Casual labourers are around **one fifth of India's workers** (PLFS 2025). A man earns about **Rs 455 a day**.
- Construction labourers, masons, helpers and painters in **Karnal**, in Haryana's rice belt. Many of them are migrants from Bihar and eastern Uttar Pradesh. They wait every morning at a labour chowk and change thekedar every few weeks.
- They speak **Hindi mixed with Haryanvi, Bhojpuri or Awadhi**, plus English words like "site", "advance" and "payment".
- Many **can't read or type**. Most have a keypad phone, or one smartphone for the whole family.
- They call **in the evening, often from somewhere noisy**.
- Three days of stuck pay is around **Rs 1,300**, a big hole when the house runs on that week's earning.

## Why voice comes first

- **Workers already keep their hisaab by talking.** After a full day of lifting cement bags, no one is going to open an app and fill a form, but saying two lines on a call is easy.
- **It works on a keypad phone** when the missed-call line is configured and reachable from the worker’s phone.
- **The registered caller number selects the khata** on a callback. The worker can speak in Hindi and use the keypad to confirm.
- **If we make it an app with text boxes, the people losing the most money will never use it.**

---

## What's in the prototype

The screen looks like a bahi khata. On the left is the call, on the right the worker's khata. The names at the top switch between Ramesh, Sunita and Manoj.

**The call**
- It works like a call. After HelloPay speaks, it listens by itself and sends when the worker stops talking. It waits longer for a phone number than for a "haan". If nobody speaks for 7 seconds it stops listening quietly.
- A big mic button: tap to speak, hold to talk, or tap while HelloPay is talking to interrupt it. Each turn has a 25 second limit. The Space bar works the same way.
- With a Sarvam key, the worker's words appear on screen while he is still speaking.
- Each turn shows what the worker said and the reply, in Roman script and in Devanagari. The reply's text appears when its voice starts.
- Every reply has a button to hear it again. If the browser blocks sound or has no Hindi voice, the reply says so instead of staying silent.
- Suggested lines above the mic change with the question (for example "Haan", "Nahi", "300 nahi, 400"). Tapping one sends it.
- **"1 Haan"** and **"2 Nahi"** buttons come up after two failed readbacks.
- A type box for when speech doesn't work.
- "Bas, dhanyavaad" ends the call.

**The khata**
- One ruled page per thekedar with every day's dihadi and what was paid, a **pakka** stamp on confirmed days and a dashed **kachcha** stamp on unconfirmed ones, and the totals at the bottom.
- **Baaki** (owed) for each thekedar and for the whole khata, in red.
- A new entry is highlighted for a moment, so you can see it land.
- Entries recorded with Sarvam have a play button for the recording.
- **+ Naya thekedar** adds a thekedar by name, site and phone. With a key, a name typed in English also gets its Hindi spelling, so the voice says it right.
- Record a late payment by saying “Sharma ji ne aaj 1,000 UPI se diye.” After confirmation it reduces what is owed without adding a workday.
- Correct a saved amount by saying “Kal ki dihadi 700 thi” or selecting the pencil beside an entry. The old and new amounts stay in the entry history.
- Ask “Is hafte ka hisaab batao” for this week’s workdays, earnings, payments and current balance. Weeks follow Indian time and start on Monday.
- Open **Hafte ka hisaab bhejein** to review this week or last week and open WhatsApp or the device’s SMS app with a draft. The worker taps Send in that app. Use **Copy** when the SMS app leaves the draft blank.
- Labelled as the worker's own record. It is not legal proof.

**Shikayat (complaint) sheet**

Opens over the call once HelloPay has finished speaking, so closing it carries the call on.
- Printable, in Hindi and English.
- Worker name, phone and village. Thekedar name, phone, site and address. A box for co-workers' names.
- Totals, a day-wise table, and what the worker said each day with the time.
- **WhatsApp pe bhejein** shares a text summary. **Labourline ko call karein** dials India Labourline (1800 833 9020).

## How a call goes

1. **Greeting.** *"Ramesh ji, aaj ka hisaab boliye."*
2. **Understanding.** The app picks out the intent, the thekedar, the site, the date or dates, the wage, the amount paid and how it was paid (cash, UPI, kharchi or advance). This is plain code, so it works without any key.
3. **Ask only what's missing.** If he didn't say what he got, it asks *"Paise kitne mile?"* and nothing else.
4. **Read back before saving.** Amounts are spoken in words: *"Aaj, Sharma ji, Gharaunda site. Dihadi chhe sau, mile teen sau. Sahi hai?"*
5. **Confirm or correct.**
   - "Haan" (or pressing 1) saves it as **pakka** and says the new total.
   - "Nahi" gets *"Kya galat hai?"*
   - A correction like *"teen sau nahi, chaar sau"* or *"mile chaar sau"* changes only that field and reads back again.
   - If he moves on to something else, the half-done entry is kept as **kachcha**.
6. **Complaint.** On *"Sharma paise nahi de raha"*, it reads out the totals and asks *"Parcha bana doon?"* On "haan" it asks for Sharma's phone number if it doesn't have one, reads it back in 3-3-4 groups, and opens the Shikayat page with the Labourline number.
7. **New thekedar.** On *"Naya thekedar jodna hai"* it asks his name, his site and his phone number (he can say "nahi pata"), reads it all back and adds him on "haan". A new name inside a work sentence, like *"Aaj Gupta ji ke yahan kaam kiya..."*, is added the same way when that entry is saved.
8. **Anything else** gets *"Aaj ka kaam bataiye, ya poochhiye kitna baaki hai."*

## Noise, accents and mishearing

| Situation | What we do |
|---|---|
| Empty or unclear audio | *"Awaaz saaf nahi aayi, ek baar phir boliye."* The second time: *"Shaant jagah se boliye, ya neeche likh kar bhejiye."* With Sarvam, the recording is kept as a kachcha entry so nothing is lost. |
| Hindi number words | sau, hazaar, dedh, dhai, saade, sawa, paune, in Roman or Devanagari, and digits. *"Saade teen sau"* = 350, *"paune do sau"* = 175, *"atthaarah sau"* = 1,800. |
| "Saath" (60) vs "saat" (7) | A dihadi under 150 or over 2,000 is asked again, never saved. |
| Paid more than the wage | Only counts as **advance** or **kharchi** (weekly cash, cut from wages later). |
| Dates | aaj, kal (yesterday), parson, weekday names, and ranges like "Somvaar se Budhvaar". |
| Name spellings | "Sharma", "Sharma ji", "Sharmaji" and "शर्मा" are the same person. A new name is read back once before it is saved. Words like "naye" (new) or "inka naam" (his name) are never taken as a name. |
| "Ke yahan", "ke vahan", "ke paas" | All mean "at his place", so the word before them is the thekedar. |
| A polite "jee" | "जी" on its own counts as yes, but "Sharma ji" is still a name. |
| Site without a name | "Gharaunda wali site" is enough when only one thekedar has a site at Gharaunda. |
| Two failed readbacks | The **1 Haan / 2 Nahi** buttons come up: *"Sahi hai to 1 dabaiye, galat hai to 2."* |
| Recordings | Manoj has said no to recordings, so for him we keep text only. |

Speech-to-text never comes with a reliable confidence score for Hindi, so we don't trust it blindly. Every amount is worked out again in code, checked against limits, and read back before anything is saved.

---

## How it works

Everything runs in one container on port 3000.

```
Browser (React)                                       Node server (port 3000)
  no key:   Chrome/Edge speech, hi-IN  -------- text ------> POST /api/voice
  with key: mic as 16 kHz audio  --- WebSocket /api/listen ---> Sarvam realtime saaras:v4
            live words <------------------------------------   (words while he speaks,
            final words  ------------------------- text ----->  final words when he stops)
                                                              rules parser (numbers, dates, names)
                                                              Sarvam LLM only if the rules can't place it
                                                              dialog: readback, haan/nahi, corrections, complaint
                                                              data/db.json (seeded on first start)
  reply voice  <--- Sarvam bulbul:v4-flash, sentence by sentence (key)  or  browser speechSynthesis (no key)
```

| Part | Choice |
|---|---|
| Frontend | React 19 and Vite |
| Server | Node.js `http` plus the `ws` WebSocket library, bundled into one file with esbuild |
| Storage | A JSON file in `data/`, seeded on first start |
| Speech-to-text, no key | Web Speech API, `hi-IN`, in Chrome and Edge |
| Speech-to-text, with key | Sarvam realtime `saaras:v4` over a WebSocket that our server relays, so the key never reaches the browser. `codemix` mode, with the worker's thekedar and site names sent as `keyterms`. Sarvam's speech detector ends the turn after a short silence, shorter for "haan" and longer for a phone number. A recording is kept alongside, and if streaming fails it is sent to Sarvam's regular `POST /speech-to-text` instead. |
| Understanding | Our rules parser. With a key, Sarvam `sarvam-105b-conversations` is tried only when the rules can't tell what was said, and code checks its answer the same way. |
| Reply voice | With a key, Sarvam `bulbul:v4-flash`. Each reply is split into sentences that are voiced in parallel the moment the reply is known, and played back to back in the browser with Web Audio (`GET /api/tts?text=<sentence>`). Fixed lines and the reply to a likely "haan" are voiced ahead of time, so most replies start within a few milliseconds. Without a key, or if Sarvam fails, the browser's Hindi voice. |
| Speech detection | With a key, Sarvam's realtime speech detector. Without one, a loudness meter on the speech band of the mic, compared with the room's own noise. The meter is also drawn next to the mic so the worker can see it hears him. |
| Container | Two-stage Dockerfile, `node:22-alpine` at runtime |

### Project layout

```
server/
  index.ts     HTTP server, API routes, serves the built app
  dialog.ts    the conversation: readback, corrections, balance, complaint, new thekedar
  tts.ts       Sarvam voice, sentence by sentence, with a cache and two queues
  listen.ts    live listening: relays the browser's audio to Sarvam realtime
  parse.ts     rules parser: intent, thekedar, site, dates, wage, paid
  hindi.ts     Devanagari to Roman, spelling normalisation, number words
  sarvam.ts    Sarvam speech-to-text, voice and LLM calls
  db.ts        JSON store, seed data, totals
  selftest.ts  runs the demo script and tricky inputs (npm test)
src/
  App.tsx, components/   phone panel, khata panel, Shikayat page
  voice.ts               browser speech, recorder, playback
shared/types.ts          types shared by server and app
```

### Run without Docker

```bash
npm install
npm run dev     # app on http://localhost:5173, API on :3000
npm test        # parser, ledger, dialogue, and simulated phone webhooks
npm run check:sarvam   # with a key in .env: tests Sarvam voice, speech-to-text and LLM
```

### Share a public sample demo

```bash
docker compose -f compose.demo.yml up --build -d
docker compose -f compose.demo.yml logs tunnel
```

Open the `https://…trycloudflare.com` URL printed in the tunnel logs. The demo uses a shared sample ledger, browser speech or typing for input, and server-generated Hindi audio for replies. Its Docker instance starts with fresh seed data, resets when the app restarts, and runs without the local ledger, recordings, or API keys. The temporary HTTPS link requires this machine and the tunnel to stay online. [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

Stop sharing with `docker compose -f compose.demo.yml down`.

### Environment variables

| Variable | Needed? | What it does |
|---|---|---|
| `SARVAM_API_KEY` | No | Turns on Sarvam speech-to-text, voice and the LLM fallback. Without it the app uses the browser. |
| `PORT` | No | Port inside the container. Default 3000. |
| `STREAMING` | No | Set to `off` to stop live listening and send each recording after the worker stops talking. |

### Enable missed-call callbacks

1. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_PHONE_NUMBER` for a voice-capable Twilio number. For callers in India, choose a supported non-Indian Twilio number that the workers can dial. Confirm reachability and enable outbound Voice to India on the Twilio account. [Twilio India voice guidelines](https://www.twilio.com/en-us/guidelines/in/voice)
2. Set `HELLOPAY_PHONE_PUBLIC_URL` to the public HTTPS origin, such as `https://phone.example.com`. Route only `/api/phone/incoming`, `/api/phone/answer`, and `/api/phone/turn` to HelloPay from that public origin. Keep the demo dashboard private because its ledger endpoints have no sign-in.
3. Set `HELLOPAY_PHONE_WORKERS` to comma-separated `workerId:phone` pairs. Use the consenting worker’s real E.164 number, such as `ramesh:+91XXXXXXXXXX`, with digits in place of the Xs. Worker IDs come from the ledger.
4. Set the Twilio number’s incoming Voice webhook to `https://phone.example.com/api/phone/incoming` with method `POST`. HelloPay rejects the incoming ring and calls the registered number back. The callback uses Twilio’s Hindi voice and speech recognition. During a readback, press **1** to confirm or **2** to decline. [Twilio call API](https://www.twilio.com/docs/voice/api/call-resource) · [Twilio speech and keypad input](https://www.twilio.com/docs/voice/twiml/gather)

The browser call works with the phone settings left blank. The callback number appears in the footer when the settings are valid. Preserve `/app/data/db.json` and `/app/data/audio` when recreating an existing Docker container to apply new environment settings.

## What it depends on

| Service | Cost | If it stops working or gets costly |
|---|---|---|
| Browser speech (Chrome, Edge) | Free | Typing still works. The optional phone line uses Twilio speech. |
| Sarvam speech-to-text | Rs 0.49 per minute for live and regular use alike, Rs 100 free credit on signup | Live listening falls back to sending the recording, and the app falls back to browser speech on its own. Open Indian-language models like AI4Bharat IndicConformer can be self-hosted later. |
| Sarvam voice | Rs 2 per 1,000 characters | Falls back to the browser's Hindi voice, and the reply is always on screen. |
| Sarvam LLM | Pay per use | Only a fallback. The rules parser handles the main sentences without it. |

Prices are from Sarvam's pricing page on 28 Nov 2026. One evening entry is a few seconds of audio and one short reply, well under a rupee.

## Seed data

- 3 workers (Ramesh, Sunita, Manoj), each with 2 thekedars in Karnal district: Sharma (Gharaunda site) and Verma (Indri site). Ramesh is a mason from Siwan in Bihar, Sunita a helper from Gonda in Uttar Pradesh, and Manoj a painter from Nissing near Karnal.
- **Ramesh** already has **5 days with Sharma at Rs 600**, with **Rs 1,500 paid**.
- After the demo entry (600 dihadi, 300 mile), Sharma has **6 din, Rs 3,600 banta, Rs 1,800 mila, Rs 1,800 baaki**.
- Sharma has no phone number saved, so the complaint flow asks for it.

## Demo script

1. Pick **Ramesh** and click **Call karein**.
2. After the greeting, say: *"Aaj Sharma thekedar ki Gharaunda wali site pe kaam kiya, chhe sau dihadi thi, teen sau mile."*
3. Say **"Haan"** to the readback. You should hear *"Sharma ji pe ab kul attharah sau baaki."*
4. Ask *"Mera kitna baaki hai?"*
5. Say *"Sharma paise nahi de raha"*, then "haan", then any 10-digit number, then "haan". The Shikayat sheet opens.

## Out of scope for the prototype

- Inbound WhatsApp voice notes
- Transferring money
- Login
