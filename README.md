# HelloPay

**A voice-first diary of work and wages for daily wage labourers.**

Every evening the worker speaks two lines, and Hazri Khata keeps a record of every day he worked and every rupee he is still owed. Real use is a missed call or a WhatsApp voice note. This repo is a **working web prototype** that simulates that call in the browser.

Built for the **Wispr Flow hackathon**. Speech-to-text runs on the **Wispr Flow API**.

> **Hazri Khata:** "Ramesh ji, aaj ka hisaab boliye."
>
> **Ramesh:** "Aaj Sharma thekedar ki Morar wali site pe kaam kiya, chhe sau dihadi thi, teen sau mile."
> *(Today I worked at Sharma thekedar's Morar site. The daily wage was 600, I got 300.)*
>
> **Hazri Khata:** "Aaj, Sharma ji, Morar site. Dihadi chhe sau, mile teen sau. Sahi hai?"
>
> **Ramesh:** "Haan."
>
> **Hazri Khata:** "Sharma ji pe ab kul attharah sau baaki."
> *(Sharma ji now owes you 1,800 in total.)*

---

## The problem

Daily wage labourers do the work but many times don't get the full money, and they can't prove what they're owed. The only *hisaab* (account) is in the *thekedar's* (contractor's) diary. If he pays for 5 days when the worker did 8, or keeps saying *"agle hafte de dunga"* (I'll pay you next week), the worker can't do much.

- Wage-recovery helplines say the biggest problem is that **the worker has no record**.
- The **ILO India Employment Report 2024** says **69.5%** of casual construction workers were getting less than minimum wage.

## Who we're building for

- Casual labourers are around **one fifth of India's workers** (PLFS 2025). A man earns about **Rs 455 a day**.
- Construction labourers, masons, helpers and painters around **Gwalior**, many of them migrants. They wait every morning at the labour chowk near our college and change thekedar every few weeks.
- They speak **Hindi mixed with Bundeli, Bhojpuri or Marwari**, plus English words like "site", "advance" and "payment".
- Many **can't read or type**. Most have a keypad phone, or one smartphone for the whole family.
- They call **in the evening, often from somewhere noisy**.
- Three days of stuck pay is around **Rs 1,300**, a big hole when the house runs on that week's earning.

## Why voice comes first

- **Workers already keep their hisaab by talking.** After a full day of lifting cement bags, no one is going to open an app and fill a form, but saying two lines on a call is easy.
- **It works on a Rs 1,200 keypad phone**, with no internet or app install.
- **It works in whatever he speaks.** The phone number is the login; there's nothing to type.
- **If we make it an app with text boxes, the people losing the most money will never use it.**

---

## The prototype

The screen shows **a phone on a call (left)** and **the worker's khata (right)**. A dropdown switches between the seeded workers.

### Screens

**Phone panel**
- Big hold-to-talk button: **"Dabaa ke boliye"**, with a 25-second timer
- Live transcript of what the worker said, and the reply text
- Pressing the button while a reply is playing stops the reply

**Khata panel**
- One card per thekedar showing **din** (days), **banta** (earned), **mila** (received, kharchi included) and **baaki** (owed) in big red numbers
- Dated entries under each card, with site, wage, amount paid, a play button for the recording, and a tag: green **pakka** (confirmed) or yellow **kachcha** (not confirmed)
- Labelled **"aapka apna record"** (your own record), not legal proof

**Shikayat (complaint) page**
- Printable, in Hindi and English
- Worker name, phone and home village; thekedar name and phone; site address; co-workers
- Day-wise table, totals, and each day's transcript with timestamp
- Buttons: **"WhatsApp pe bhejein"** (send on WhatsApp) and **"Labourline ko call karein"** (a `tel:` link)

### Voice flow

1. **First call.** *"Namaste, Hazri Khata mein swagat hai. Aapki awaaz sirf aapke hisaab ke liye record hogi, theek hai?"* If he says "nahi", we keep text only and no audio. Then: *"Apna naam boliye."*
2. **Every call after that.** *"Ramesh ji, aaj ka hisaab boliye."*
3. **Understanding.** Speech-to-text, then **one LLM call** (temperature 0) that returns strict JSON: an intent plus a list of entries. *"Somvaar se budhvaar Verma ke yahan, roz paanch sau"* becomes three entries. Plain code then checks every field.
4. **Read back before saving**, with amounts in words: *"Aaj, Sharma ji, Morar site. Dihadi chhe sau, mile teen sau. Sahi hai?"*
5. **Confirm or correct.**
   - "Haan" saves the entry as **pakka** and says the new total: *"Sharma ji pe ab kul attharah sau baaki."*
   - "Nahi" gets *"Kya galat hai?"*
   - A correction like *"teen sau nahi, chaar sau"* changes only that field and reads back again.

### What he can say

| Intent | Example | What happens |
|---|---|---|
| Log work | "Aaj Sharma ki Morar wali site pe kaam kiya, chhe sau dihadi, teen sau mile" | Read back, then save on "haan" |
| Ask what he's owed | "Mera kitna baaki hai?" | Speaks the top 3 thekedars by baaki; the rest are on screen |
| Complaint | "Sharma paise nahi de raha" / "Shikayat karni hai" | *"Sharma ji ke yahan 6 din, 3,600 banta, 1,800 mila, 1,800 baaki. Parcha bana doon?"* On "haan", asks for Sharma's number (read back as 3-3-4 digits) and the site address if missing, opens the Shikayat page and says *"India Labourline: 1800 833 9020."* |
| Anything else | — | *"Aaj ka kaam bataiye, ya poochiye kitna baaki hai."* |

### Reply rules

- Under **15 words**, simple Hindi, in **his words** (baaki, dihadi, thekedar). Never "pending" or "balance".
- Amounts are always read out **in words**.
- **Never mark an entry pakka** without a "haan" or a press of 1.

### Noise, accents and mishearing

| Situation | What we do |
|---|---|
| Audio under 1 second, or empty transcript | *"Awaaz saaf nahi aayi, ek baar phir boliye."* The second time: *"Shaant jagah se boliye, ya voice note bhejiye."* The audio is kept as a kachcha entry. |
| A field is missing | Ask only for that field, e.g. *"Paise kitne mile?"* |
| Hindi number words | Understand sau, hazaar, dedh, dhai, saade, sawa, paune. *"Saade teen sau"* = 350. |
| "Saath" (60) vs "saat" (7) | A dihadi under 150 or over 2,000 is asked again. |
| Paid more than the wage | Only counts as **advance** or **kharchi** (weekly kharcha cash, cut from wages later). |
| Dates | aaj, kal (past tense means yesterday), parson, weekday names, "pichhle hafte" |
| Name spellings | "Sharma", "Sharma ji" and "Sharmaji" are one person. A new name is confirmed once. |
| Two thekedars could match | Ask by site: *"Morar wale Sharma ya Thatipur wale?"* |
| Two failed readbacks | Show **"1 Haan"** and **"2 Nahi"** buttons: *"Sahi hai to 1 dabaiye."* |

---

## Architecture

All voice logic lives in **one Supabase Edge Function: `POST /voice`**.

```
React app (phone panel + khata panel)
   │  MediaRecorder → converted to 16 kHz mono WAV in the browser  — or fallback text
   ▼
POST /voice  (Supabase Edge Function)
   ├─ Speech-to-text ........ Wispr Flow API
   ├─ Understand ............ one LLM call, temperature 0, strict JSON
   ├─ Check fields .......... plain code (numbers, dates, names, limits)
   ├─ Save .................. Supabase Postgres + audio in Supabase Storage
   └─ Reply voice ........... Sarvam bulbul:v3
   ▼
Reply audio + reply text + updated khata
```

**In:** recorded audio, or fallback text when audio isn't available.
**Out:** reply audio, reply text and the updated khata.

**LLM output shape:** an `intent` plus `entries`, where each entry has
`date`, `thekedar`, `site`, `work_type`, `wage`, `paid` and `paid_type` (`cash` / `UPI` / `kharchi` / `advance`).

### Tech stack

| Part | Choice |
|---|---|
| Frontend | React |
| Recording | Browser MediaRecorder, converted to **16 kHz mono WAV** before upload. Capped at 25 seconds. |
| Backend | One Supabase Edge Function (`POST /voice`), Deno / TypeScript |
| Database | Supabase Postgres |
| Audio storage | Supabase Storage |
| Speech-to-text | **Wispr Flow API**, REST `POST /api` with API-key auth from the Edge Function |
| Speech-to-text fallback | Browser Web Speech API, `hi-IN` |
| Understanding | One LLM call, temperature 0, strict JSON |
| Text-to-speech | Sarvam **bulbul:v3**, `hi-IN` (Wispr Flow has no text-to-speech) |
| Secrets | Wispr Flow, Sarvam and LLM keys stored as Edge Function secrets, never in the repo |

### Wispr Flow settings

| Field | Value |
|---|---|
| `audio` | Base64-encoded 16 kHz WAV (max 25 MB or 6 minutes) |
| `language` | `["hi"]` to force Hindi, or `["hi", "en"]` for mixed words like "site" and "advance" |
| `context.dictionary_context` | The worker's thekedar and site names, e.g. `["Sharma", "Verma", "Morar", "Thatipur"]` |
| `context.user_first_name` | The worker's name, e.g. `"Ramesh"` |

**Test these early with real Hindi recordings, including noisy ones:**
- **Output script.** The docs don't say whether Hindi comes back in Devanagari or Roman letters. The LLM step must handle whichever one it is.
- **Auto-edits.** Wispr Flow removes self-corrections ("6pm, actually 7" becomes "7pm"), so *"teen sau nahi, chaar sau"* may come back as just *"chaar sau"*. During a readback, treat any new amount as a correction to that field.
- **Dialects.** Check how it handles Bundeli, Bhojpuri and Marwari.
- **API access.** Wispr Flow's public docs say they aren't taking new API partners right now, so get the key from the hackathon organisers.

### Database tables

| Table | Holds |
|---|---|
| `workers` | Worker details; the phone number is the login |
| `thekedars` | Name, **aliases** and phone |
| `entries` | Each day's work and payment, with **status** (pakka / kachcha), **transcript** and **audio_url** |

### Seed data

- **3 workers** and **2 thekedars**: Sharma (Morar site) and Verma (Thatipur site).
- **Ramesh** already has **5 days with Sharma at Rs 600**, with **Rs 1,500 paid**.
- So after the demo entry (600 dihadi, 300 mile), Sharma has **6 din, 3,600 banta, 1,800 mila, 1,800 baaki**.

## Demo script

1. Pick **Ramesh** from the dropdown.
2. Hold **"Dabaa ke boliye"** and say: *"Aaj Sharma thekedar ki Morar wali site pe kaam kiya, chhe sau dihadi thi, teen sau mile."*
3. Say **"Haan"** to the readback. You should hear *"Sharma ji pe ab kul attharah sau baaki."*
4. Ask *"Mera kitna baaki hai?"*
5. Say *"Sharma paise nahi de raha"*, then "haan", and give a phone number to open the Shikayat page.

## Out of scope for the prototype

- Real phone calls and WhatsApp
- Sending SMS
- Payments
- Login

**After the prototype:** a real missed-call callback and WhatsApp voice-note line, and a weekly SMS to the thekedar with the days and amount, so he can't later say *"itne din kaam hi nahi kiya"*.

## Build checklist

- [ ] Supabase tables (`workers`, `thekedars`, `entries`) and seed data
- [ ] Get the Wispr Flow API key and test it on Hindi recordings
- [ ] Convert recordings to 16 kHz mono WAV in the browser
- [ ] `POST /voice` Edge Function: speech-to-text with the Wispr Flow API
- [ ] LLM call returning intent + entries as strict JSON
- [ ] Field checks: number words, dates, name aliases, wage limits, paid above wage
- [ ] Readback, "haan"/"nahi" and single-field corrections
- [ ] Balance, complaint and fallback intents
- [ ] Reply voice with Sarvam bulbul:v3
- [ ] Phone panel: hold-to-talk, 25-second timer, transcript, stop on press
- [ ] Khata panel: thekedar cards and pakka/kachcha entries with playback
- [ ] Shikayat page: printable, Hindi + English, WhatsApp and call buttons
- [ ] Browser Web Speech API fallback
- [ ] Worker switcher dropdown
