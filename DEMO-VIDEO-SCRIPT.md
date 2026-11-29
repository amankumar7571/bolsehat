# BolSehat — Demo Video Shooting Script

**Scaler × Wispr Flow, Round 2 — Healthcare track**
**Submit by: 29 Nov 2026** (official deadline 30 Nov 2026)
**Total runtime: 2 minutes 52 seconds** (172 s — inside the ≤ 3-minute limit)
**Format:** Aman on camera (voiceover) + screen recording of the app. Aman reads the Hindi lines aloud, slowly, while doing each step on screen — plus one English flow in Shot 8. One continuous screen recording is ideal; cuts between shots are fine — never fake a step the app did not do.

**Hands-free rule for every voice shot:** tap the mic **once** at the start of each flow. After each reply the app listens again on its own — speak the next line without tapping. Tap **रुकिए / Stop** only to end listening.

**Repo:** https://github.com/amankumar7571/bolsehat

---

## Before you record — checklist

- [ ] **Chrome or Edge, tested on desktop, online.** Voice recognition works only in Chrome/Edge **online** (audio goes to Google's speech service). Firefox will not work for voice. Do not record offline.
- [ ] **Quiet room.** No fan/TV in the background. Speak slowly, one sentence at a time, pausing ~2 seconds after each line so the app's spoken reply finishes before you speak again.
- [ ] **Microphone allowed.** Open the app, click the lock icon in the address bar if needed, allow the microphone.
- [ ] **Fresh start so all three doses show as left.** Open the app in a **fresh Chrome profile** (or clear site data for localhost once) before recording, so the seeded medicines load and today's log is empty. Do **not** press "मेरी सारी जानकारी मिटाइए" — that wipes everything and the seeded list does **not** come back.
- [ ] **App open on the dose screen.** Run it with `npm ci` → `npm run dev` → http://localhost:5173 (or `docker compose up --build` → http://localhost:8080). Dismiss the first-run onboarding ("मैं सहमत हूँ — शुरू कीजिए").
- [ ] **Seeded medicines visible on screen before Shot 1:** बीपी की गोली — सुबह 8:00 बजे · डायबिटीज की दवाई — दोपहर 2:00 बजे · विटामिन की गोली — रात 9:00 बजे. All three must show as not yet taken.
- [ ] **Screen recording on, app window full-screen, font large.** Keep the mouse still while the app is speaking. Do one full rehearsal without recording first — the timings below assume you already know the clicks.
- [ ] **Do not log any dose before Shot 2.** Shot 3 ("what's left") only works if doses are still left after Shot 2 logs exactly one. Shot 8 logs the diabetes dose in English — it must still be left, so do not log it earlier either.
- [ ] **Language toggle visible:** the header shows the "English" / "हिंदी" toggle before Shot 8. Do a rehearsal tap once to confirm the UI switches to English — then switch back to Hindi before recording Shot 1.

---

## The shots

### Shot 1 — The problem (0:00–0:10 · 10 s)

| | |
|---|---|
| **On screen** | App home screen, the three seeded medicines visible. Your face in a small corner (or voiceover only). |
| **Aman says** | "गाँव में रहने वाले बुज़ुर्ग माता-पिता अक्सर दवाई लेना भूल जाते हैं — और शहर में रहने वाले बेटे-बेटी को पता ही नहीं चलता।" |
| **Aman does** | Nothing on the app yet. Just the line, then a beat of silence. |
| **Time** | 10 s |

### Shot 2 — Dose log by voice, with read-back + हाँ (0:10–0:35 · 25 s)

| | |
|---|---|
| **On screen** | Dose section ("दवाई दर्ज कीजिए"). The big mic button. |
| **Aman says** | "बोलसेहत में दवाई बोलकर दर्ज होती है। देखिए —" |
| **Aman does** | Tap the big mic button **once**, then say clearly: **"मैंने बीपी की गोली ले ली"** |
| **App does (wait for it)** | App repeats back: *"आपने कहा — बीपी की गोली ले ली है। क्या यह सही है? हाँ या नहीं बोलिए।"* Wait until it finishes speaking. |
| **Aman says** | **"हाँ, सही है"** — no tap needed; the app is already listening again after its reply (or tap the **हाँ** button if you prefer) |
| **On screen** | बीपी की गोली shows as taken (✓); the other two still show as left. App speaks its confirmation. |
| **Time** | 25 s (say 5 s · wait for read-back ~8 s · "हाँ" + confirmation ~8 s · hold the taken tick on screen ~4 s) |

> Why this matters: the dose is logged **only after** the read-back and your "हाँ". Nothing is logged on a bare voice command.

### Shot 3 — What's left today (0:35–0:50 · 15 s)

| | |
|---|---|
| **On screen** | "आज की दवाई" section. |
| **Aman says** | "अब पूछते हैं — आज की कौन सी दवाई बची है?" |
| **Aman does** | Tap the mic **once** and say: **"आज की कौन सी दवाई बची है?"** (or tap the "आज की दवाई बताइए" button) |
| **App does (wait for it)** | App speaks and shows the remaining medicines in large text with 12-hour Hindi times — डायबिटीज की दवाई, दोपहर 2:00 बजे; विटामिन की गोली, रात 9:00 बजे. (बीपी की गोली is gone from the list — it was logged in Shot 2.) |
| **Time** | 15 s |

### Shot 4 — Symptom intake: questions, summary, confirm, Share (0:50–1:22 · 32 s)

| | |
|---|---|
| **On screen** | "तबीयत बताइए" section. |
| **Aman says** | "तबीयत खराब हो तो बोलकर बताइए —" |
| **Aman does** | Tap the mic **once** and say: **"मुझे बुखार है"** — then do **not** tap the mic again: after each reply the app listens again by itself, so just speak each answer |
| **App does** | App asks: *"कब से है?"* |
| **Aman says** | **"आज सुबह से"** |
| **App does** | App asks: *"कितना तेज़ है?"* |
| **Aman says** | **"हल्का है"** |
| **App does** | App shows and speaks the summary — लक्षण: बुखार · कब से: आज सुबह से · कितना तेज़: हल्का — and asks *"क्या यह सही है?"* |
| **Aman says** | **"हाँ, सही है"** — no tap; the app is already listening (or tap **हाँ**) |
| **On screen** | Only now do the **📤 शेयर कीजिए** and **📋 कॉपी कीजिए** buttons appear. Tap **📤 शेयर कीजिए**. If no share sheet opens on desktop, tap **📋 कॉपी कीजिए** instead and say the line below. |
| **Aman says** | "पुष्टि के बाद ही शेयर खुलता है — अब यह सारांश WhatsApp पर परिवार या डॉक्टर को भेजा जा सकता है।" |
| **Time** | 32 s (symptom 4 s · two questions ~12 s · summary + "हाँ" ~9 s · Share/Copy ~7 s) |

> Do not skip the two questions — they are the feature. Answer "आज सुबह से", not "कल से": "कल" means both yesterday and tomorrow, so the app would have to ask which one you meant.

### Shot 5 — Evening check-in (1:22–1:34 · 12 s)

| | |
|---|---|
| **On screen** | "🌆 शाम की जाँच — आज कैसा रहा?" section. |
| **Aman says** | "शाम को एक सवाल — आज कैसा रहा?" |
| **Aman does** | Tap the mic **once** and say: **"आज अच्छा रहा"** (or tap the **😊 अच्छा** button) |
| **App does** | App answers in Hindi and saves today's mood in today's log. Show the saved mood on screen for a beat. |
| **Time** | 12 s |

### Shot 6 — Family alert: red flag → share → acknowledged (1:34–2:06 · 32 s)

| | |
|---|---|
| **On screen** | Back in "तबीयत बताइए". |
| **Aman says** | "और अगर लक्षण गंभीर हो — जैसे सीने में दर्द — तो ऐप खुद अलर्ट बनाता है।" |
| **Aman does** | Tap the mic **once** and say: **"मुझे सीने में दर्द है"** |
| **App does** | Red-flag warning appears on screen: **"🚨 कृपया तुरंत परिवार को सूचित करें!"** App asks for confirmation of the symptom — say **"हाँ, सही है"** (no tap; the app is already listening). A family alert now appears in the alert panel. |
| **Aman says** | "कुछ भी अपने आप नहीं भेजा जाता — मैं खुद भेजता हूँ।" |
| **Aman does** | Scroll to the alert panel, tap **📤 परिवार को बताइए**. Share sheet opens (or Copy fallback — same as Shot 4). Then tap **✅ इस डिवाइस पर देखा गया**. |
| **On screen** | Alert status changes to **"✅ इस डिवाइस पर देखा गया — [समय]"** with the acknowledgement time stamped next to it. Hold this on screen for ~4 seconds. |
| **Time** | 32 s (symptom + confirm ~12 s · alert panel + share ~12 s · acknowledge + hold ~8 s) |

> This alert is a **shareable message, not an SMS or a call**. Say so in the line above ("मैं खुद भेजता हूँ") — never say the app "sent an SMS" or "called the family".

### Shot 7 — THE MISHEARING CATCH (2:06–2:26 · 20 s)

*Deliberately show the safety net working. This is the strongest moment in the video — do not skip it.*

| | |
|---|---|
| **On screen** | Dose section again. The taken/left counts must be visible before and after. |
| **Aman says** | "और अगर ऐप गलत सुने, तो क्या होता है? देखिए —" |
| **Aman does** | Tap the mic **once** and say, deliberately, a wrong name: **"मैंने डीपी की गोली ले ली"** ("डीपी" — a medicine that does not exist in the list) |
| **App does** | The app cannot match "डीपी की गोली" to any medicine, so it asks again which medicine you took — it does **not** guess and log the wrong one. (If instead the read-back shows a wrong medicine name, say **"नहीं, गलत है"** — no tap; the app is already listening — and it re-asks instead of logging.) |
| **Aman says** | "गलत सुना, तो ऐप ने दर्ज नहीं किया — पहले पूछा। यही इस ऐप की सबसे ज़रूरी बात है।" |
| **On screen** | Point at (or hold on) the dose list: the counts are **unchanged** — no wrong dose was logged. |
| **Time** | 20 s |

> If the app happens to hear "डीपी" as "बीपी" on the day, use Plan B: let the read-back come up, then clearly say **"नहीं, गलत है"** and let the app re-ask. Either way the on-screen proof is the same — **no dose is logged without a correct "हाँ"**. Do not re-record until it "works perfectly"; the re-ask IS the demo.

### Shot 8 — English toggle: the same flow, in English (2:26–2:42 · 16 s)

*One shot proves the bilingual build: tap the toggle, the whole UI switches to English, and one English voice command logs a dose with an English confirmation.*

| | |
|---|---|
| **On screen** | App home screen in Hindi. The header toggle ("English" / "हिंदी") must be visible. |
| **Aman says** | "और यही सब English में भी चलता है — देखिए —" |
| **Aman does** | Tap the **"English"** toggle in the header. The whole UI switches to English (buttons, medicines, times — BP tablet, Diabetes medicine, Vitamin tablet). Then tap the mic **once** and say: **"I took my diabetes medicine"** |
| **App does (wait for it)** | App repeats back in English: *"You said — you took Diabetes medicine. Is that correct? Say yes or no."* Wait until it finishes speaking. |
| **Aman says** | **"Yes"** — no tap; the app is already listening again after its reply |
| **On screen** | Diabetes medicine shows as taken (✓); Vitamin tablet still shows as left. App speaks its English confirmation. |
| **Time** | 16 s (toggle + switch ~4 s · say 3 s · read-back ~5 s · "Yes" + confirmation ~4 s) |

> Use the **diabetes** dose here because the BP tablet was already logged in Shot 2 — "I took my BP tablet" is the same flow when the BP dose is still left. Do not tap the mic between the read-back and "Yes": the hands-free rule from Shot 2 applies in English too.

### Shot 9 — Close (2:42–2:52 · 10 s)

| | |
|---|---|
| **On screen** | App home screen, or a plain end card with the repo URL. |
| **Aman says** | "बोलसेहत — बोलकर दवाई, बोलकर सेहत। कोई खाता नहीं, कोई सर्वर नहीं, सब कुछ आपके फ़ोन पर। चलाइए — docker compose up — github.com/amankumar7571/bolsehat" |
| **Time** | 10 s |

---

## Runtime check

| Shot | Time |
|---|---|
| 1 Problem | 0:10 |
| 2 Dose log by voice | 0:25 |
| 3 What's left | 0:15 |
| 4 Symptom intake + Share | 0:32 |
| 5 Evening check-in | 0:12 |
| 6 Family alert | 0:32 |
| 7 Mishearing catch | 0:20 |
| 8 English toggle | 0:16 |
| 9 Close | 0:10 |
| **Total** | **2:52 (172 s)** |

Buffer: 8 seconds under the 3-minute limit. If any shot runs long, trim the hold-on-screen beats (Shots 2, 5, 6), never the spoken lines — and never the mishearing-catch shot.

## Video description (paste under the video)

- Try it live: https://bolsehat.vercel.app/ (Chrome, online, nothing to install)
- Voice works in Chrome/Edge online; buttons and typing always work as a fallback.
- Tap the mic once — the app keeps listening after each reply until you tap Stop.

## Do NOT say (on camera, in captions, or in the video description)

- ❌ Never claim the app **sends SMS or calls** family. Family alerts are shareable messages (share sheet / copy → WhatsApp) sent only when the user taps. Nothing is auto-sent.
- ❌ Never claim **clinic booking, ASHA setup, or a doctor's appointment** — the app has none of these.
- ❌ Never claim **offline voice**. Voice works only in Chrome/Edge **online** (audio goes to Google's speech service). If the video description mentions voice, add "Chrome/Edge, online".
- ❌ Never claim a **Wispr Flow API integration**. Wispr Flow was used to draft/build by voice; there is **no** Flow API inside the app.
- ❌ Never state **80% / 90% as results**. They are pilot targets, not measured outcomes. Do not quote them at all in the video.
- ❌ Never claim the app **diagnoses** or gives medicine advice. It only gives general guidance (पानी पीजिए, आराम कीजिए) and tells the user to inform family / see a doctor. It is a prototype, not a medical device.
- ❌ Never claim reminders work when the app is closed. Spoken reminders work only while the app is open (+ optional browser notifications, also only while open).
- ❌ Do not show the "मेरी सारी जानकारी मिटाइए" button being pressed — it wipes the seeded medicines and they do not come back.

## Honest one-liners (use if a judge asks, or in the description)

- "Voice works in Chrome/Edge online; buttons and typing always work as a fallback."
- "Tap the mic once — the app keeps listening after each reply until you tap Stop."
- "Family alerts are shared by the user — nothing is sent automatically, and there is no SMS or calling."
- "Everything stays on the device — no account, no server, no keys."
- "BolSehat is a prototype, not a medical device — it never diagnoses."
