# BolSehat — User Guide / उपयोगकर्ता मार्गदर्शिका

BolSehat is a voice-first medicine and symptom companion for elderly Hindi- and English-speaking users. Everything is done by speaking — no typing needed.

बोलसेहत बुजुर्ग हिंदी और अंग्रेज़ी बोलने वाले उपयोगकर्ताओं के लिए आवाज़ से चलने वाला दवाई और लक्षण साथी है। सब कुछ बोलकर होता है — टाइप करने की ज़रूरत नहीं।

## What you need / आपको क्या चाहिए

- Chrome or Edge browser (tested on desktop), **online** — voice recognition needs the internet (audio is recognised by Google's speech service in Chrome; it does not work offline, and Firefox has no speech recognition)
- A microphone — allow it when Chrome asks / माइक की अनुमति दें
- No account, no password, no keys — nothing to sign up for
- No Android app yet — the prototype needs Chrome or Edge with the tab open (tested on desktop); the target user (low-end shared Android phone) has no install path yet

## How to open it / कैसे खोलें

**Option A — Docker (recommended for the judges' check):**

```bash
docker compose up --build
```

Then open http://localhost:8080 in Chrome. To stop: `docker compose down`. Add `-d` to run in the background (`docker compose up --build -d`).

**Option B — Development mode:**

```bash
npm ci
npm run dev
```

Then open http://localhost:5173 in Chrome. (Node ≥ 20.19 is needed — Vite 8 needs Node ≥ 20.19 / 22.12; see the `engines` field in `package.json`. `npm run preview` opens on http://localhost:4173.)

**Option C — Live, no install:**

Open **https://bolsehat.vercel.app/** in Chrome (online). Nothing to install.

## First time / पहली बार

पहली बार ऐप खुलने पर एक छोटा परिचय दिखता है — चार कदम (दवाई दर्ज कीजिए, आज की दवाई पूछिए, तबीयत बताइए, शाम की जाँच) और गोपनीयता की बातें। “मैं सहमत हूँ — शुरू कीजिए” दबाकर शुरू कीजिए। यह परिचय बाद में कभी भी **“? मदद — कैसे इस्तेमाल करें”** बटन से फिर से खोला जा सकता है।

## Language — Hindi or English / भाषा बदलिए: हिंदी या English

- The app opens in **Hindi by default**. To switch to English, tap the **"English"** button in the **header** (top of the screen); tap **"हिंदी"** to switch back. One tap changes the **whole app** — all buttons, messages, voice listening and voice replies.
- ऐप **हिंदी में डिफ़ॉल्ट** खुलता है। English के लिए ऊपर (header) में **"English"** बटन दबाइए; वापस हिंदी के लिए **"हिंदी"** दबाइए। एक बार दबाते ही **पूरा ऐप** बदल जाता है — सारे बटन, संदेश, आवाज़ से सुनना और बोलना।
- Your choice is **remembered** — next time the app opens in the language you picked (saved on this device).
- **In English mode**, everything works the same way, in English: voice recognition and replies use **en-IN**, and symptom, time and yes/no understanding work in English. Try these voice phrases:
  - *"I took my BP tablet"*
  - *"What medicine is left today?"*
  - *"I have a fever"*
- **English mode में** सब कुछ वैसे ही, अंग्रेज़ी में चलता है: आवाज़ की पहचान और जवाब **en-IN** में, और लक्षण, समय व हाँ/नहीं की पहचान अंग्रेज़ी में। ऊपर दिए तीन वाक्य बोलकर आज़माइए।
- The demo medicines are already there in **both languages** — हिंदी: बीपी की गोली / डायबिटीज की दवाई / विटामिन की गोली; English: BP tablet / Diabetes medicine / Vitamin tablet.
- A medicine **you add yourself** keeps the name you typed or spoke — the app does not translate it.
- **Hinglish still works in Hindi mode** — if you slip an English word into a Hindi sentence (like "बीपी की tablet"), the app still understands.

## Your medicines (already added for the demo)

| Medicine | Time |
|---|---|
| बीपी की गोली | सुबह 8:00 बजे |
| डायबिटीज की दवाई | दोपहर 2:00 बजे |
| विटामिन की गोली | रात 9:00 बजे |

These are saved on your device (localStorage). You can add your own medicines by voice or by the form.

## 1. Log a dose by voice / दवाई लेने पर बोलकर दर्ज करें

1. Tap the big mic button / बड़ा माइक बटन दबाएं — **once**. After each reply the app **listens again on its own**, so you can speak → hear the confirmation → speak again without tapping the mic. Tap **रुकिए / Stop** to end listening, or wait for the silence timeout.
2. Say, for example:
   - "मैंने बीपी की गोली ले ली"
   - or in English: "I took my BP tablet"
   - or just "दवाई ले ली" — if several doses are still left, the app asks **which one**: it shows the remaining medicines as big buttons and also listens for the spoken name. If only one dose is left, it confirms that one directly. It never guesses.
3. The app repeats what it heard: "आपने कहा — बीपी की गोली ले ली है। क्या यह सही है?" (in English: the same read-back in English)
4. Tap **हाँ** (or say "हाँ" — in English, "Yes") to confirm (the dose is logged) or **नहीं** ("No") to try again. **No need to tap the mic again** — the app is already listening after its reply.
5. The app speaks a confirmation back, in your language
6. If a dose was logged by mistake, tap **↩ यह खुराक हटाइए** next to that dose — every taken dose has its own undo. Each taken dose also has a **share button** — tap it to send that dose's confirmation to family. Each medicine can also be deleted separately (🗑 हटाइए → ✅ हाँ / ❌ नहीं).

## 2. Ask what is left today / आज की कौन सी दवाई बची है

- Say: "आज की कौन सी दवाई बची है?" — or in English: "What medicine is left today?" — or tap the button
- The app **speaks and shows** the remaining medicines with their times, in large text (12-hour format in your language: सुबह 8:00 बजे, not 14:00; in English: 8:00 AM)
- Doses whose time has passed and were not taken are shown separately as missed
- If no medicine is added yet, the app says so plainly — it does not congratulate you for "all taken"

## 3. Describe a symptom by voice / लक्षण बोलकर बताएं

1. Tap the mic and say, for example:
   - "मुझे बुखार है"
   - "मेरे सिर में दर्द है"
   - "मुझे खाँसी है"
   - or in English: "I have a fever"
   - **Tap the mic once** — after each reply the app listens again on its own, so answer its questions by speaking; do not tap the mic between turns.
2. The app understands **35 common symptoms** (बुखार, खाँसी, सिर दर्द, पेट दर्द, गैस/एसिडिटी, सीने में दर्द, साँस, चक्कर, उल्टी, घुटने/जोड़ों का दर्द, कमर दर्द, सूजन, सुन्नपन, कब्ज, पेशाब में जलन, नींद नहीं आना, धड़कन तेज होना, खुजली/दाने, कान/आँख की तकलीफ, बीपी/शुगर बढ़ना, ठंड लगना, बलगम, छींक, and more — in English too, e.g. fever, cough, chest pain)
3. It usually asks **two** clarifying questions — first "कब से है?" then "कितना तेज़ है?" (हल्का / मध्यम / तेज़). In English mode it asks the same two questions in English. If you said "कल", it asks whether you meant yesterday or tomorrow — then there can be three questions. If your answer does not answer the question, it asks the same question again instead of moving on with a missing answer.
4. It then shows a structured summary in large text — **symptom, कब से, कितना तेज़** — and speaks it back, and asks: "क्या यह सही है?"
5. Tap **हाँ** (or say "हाँ" — in English, "Yes") to confirm. **Share and Copy open only after you confirm.** Tap **Share** or **Copy** to send the summary to family or a doctor — after copying, paste it in WhatsApp to family.

**Red flags:** for chest pain (सीने में दर्द), breathing difficulty (साँस लेने में तकलीफ), very high fever (तेज़ बुखार), fainting/confusion (बेहोशी/भ्रम), or rising BP/sugar (बीपी/शुगर बढ़ना), the app shows a prominent alert: "🚨 कृपया तुरंत परिवार को सूचित करें!" and creates a family alert (see below) — it does **not** diagnose; it only gives general guidance (पानी पीजिए, आराम कीजिए) and tells you to inform family.

## 4. Add a medicine / दवाई जोड़ें

- **By voice:** say the medicine name and time, e.g. "विटामिन की गोली रात 9 बजे जोड़ो" (English: "Add vitamin tablet at 9 PM"). The app repeats the name and time and asks for confirmation. If it did not hear a time, it **asks for the time** — it never silently stores 8:00.
- **By form:** fill the name and time and save — the app confirms before saving. The time field starts empty: a medicine cannot be saved without a time, and the app never assumes 8:00. A medicine with the same name cannot be added twice.

## 5. Evening check-in / शाम की जाँच — आज कैसा रहा?

- Say: "आज अच्छा रहा" / "आज ठीक रहा" / "आज खराब रहा" — or tap the big buttons: 😊 अच्छा / 😐 ठीक-ठाक / 😟 खराब
- The app confirms your mood before saving it — a misheard "खराब" cannot create an alert on its own — and you can correct today's check-in by choosing again. The app answers in your language and saves today's mood, shown in the evening check-in card.
- Saying or tapping **खराब** also creates a family alert (see below).

## 6. Family alerts / परिवार अलर्ट

- A **red-flag symptom** (confirmed by you), a **खराब** evening check-in, a dose that is still not taken **15 minutes after its time**, or tapping **"मदद चाहिए"** (it asks "सच में मदद चाहिए?" first — only "हाँ" creates the alert) creates an alert in the app.
- **Nothing is sent automatically.** Tap **"📤 परिवार को बताइए"** to share it (share sheet, or copy → paste in WhatsApp to family). Copy means copied, not sent — paste it in WhatsApp to actually send it. This is **not SMS or a phone call**.
- After family replies, tap **"✅ इस डिवाइस पर देखा गया"** — the alert is marked acknowledged in the app, together with the time it was acknowledged (shown as, e.g., "✅ इस डिवाइस पर देखा गया — दोपहर 2:35 बजे"). This tap happens on this device — it records that someone holding the phone marked it seen, not a remote read receipt from a family member elsewhere.

## 7. Reminders / याद दिलाना

- While the app is open, it speaks a reminder when a dose is due ("बीपी की गोली का समय हो गया है। कृपया दवाई ले लीजिए।"), once per dose.
- You can also turn on browser notifications with the **"🔔 सूचना चालू कीजिए"** button in the "आज की दवाई" section — tapping it first explains what a notification is (and that it only arrives while the app is open); then it asks the browser for permission; if granted, a notification arrives together with the spoken reminder for the same dose (once per dose, and only while the app is open — nothing arrives while the app is closed). Tap the button again to turn notifications off.
- If permission is denied, or the browser has no notifications, the app stays on voice reminders only, with no errors.
- The app does **not** remind you while it is closed — it has no server.

## If voice does not understand / आवाज़ समझ न आए तो

- After **2 consecutive failed tries** — no speech heard, a recognition error, the 20-second timeout, or speech that matched nothing in the current flow — big buttons appear: **हाँ / नहीं / मदद चाहिए** — tap instead of repeating yourself.
- **हाँ / नहीं** answer whatever confirmation is open at the time (a dose, a symptom summary, a new medicine). If no confirmation is open, **हाँ** means "yes, I took a medicine" and the app asks which one (tap its button). **मदद चाहिए** asks "सच में मदद चाहिए?" first — only "हाँ" creates a family alert; share it from the alert with one tap. Nothing is shared automatically.
- The counter resets as soon as any voice is heard successfully, and **"🔄 फिर से कोशिश कीजिए"** hides the buttons. Tapping **रुकिए** to stop listening does not count as a failure.
- While listening, tap **रुकिए** to stop. Listening stops by itself after 20 seconds of silence. Remember: after the app speaks a reply it **listens again on its own** — you only tap the mic once to start a conversation, not before every reply.
- If the mic was denied, the app tells you how to allow it (tap the lock icon in the address bar) — it does not just say "try again".

## Dose log / दवाई का रिकॉर्ड

The dose-log view shows today's taken and missed doses, so family can see at a glance what was taken and what was missed. Each taken dose has its own undo (↩ यह खुराक हटाइए) and share button. The log keeps 90 days; each logged dose records whether it was logged by voice or by tap, with the time, in 12-hour format.

## Privacy / गोपनीयता

- Your medicines, dose log, symptom summary, check-ins and alerts stay **only on this device** (browser localStorage). No account, no server, no tracking.
- **Health data stays on-device; voice audio goes to Google's speech service when you speak.** स्वास्थ्य जानकारी इसी डिवाइस पर रहती है; आप बोलते हैं तब आवाज़ का ऑडियो Google की स्पीच सेवा को जाता है (ऑनलाइन)। Fonts are system fonts — no Google Fonts request.
- **Shared device, no lock:** anyone holding the phone can see your medicines, symptom summary and alerts, share them, or wipe everything — the app has no PIN or lock.
- **Spoken replies can be heard nearby** — the app answers aloud, so people in the room can hear medicine names and symptoms.
- Nothing is sent to family automatically — only when **you** tap Share, Copy, or "📤 परिवार को बताइए". Copy means copied, not sent — paste it in WhatsApp to actually send it.
- Voice recognition in Chrome sends audio to Google's speech service (online). The app itself records, stores, or sends no audio. Spoken replies may use a network voice — the browser picks the voice; a local voice is not guaranteed. Google may keep the audio it receives under your Google account's Voice & Audio Activity settings — review or delete it there.
- **Lock screen:** a spoken reminder notification shows on the lock screen (title "BolSehat", body "Time for your medicine — open the app."). If the phone is shared, turn notifications off with the "🔔 सूचना चालू कीजिए" button — the spoken reminders still work while the app is open.
- **"मेरी सारी जानकारी मिटाइए"** (a button at the bottom of the app, in the footer) erases everything on this device — medicines too — after two confirmations. This cannot be undone. The dose log is kept for 90 days; symptom summaries, check-ins and alerts stay only on this device and can be erased with "मेरी सारी जानकारी मिटाइए". A symptom summary saved without a date is kept until you erase it — its age cannot be measured, so the app never guesses it away.
- If a family member is setting up the app for the elder, it should be with the elder's consent.
- India's DPDP Act basics: health information is personal information — it is kept only on this device, only for the stated purpose (medicine reminders and symptom summary), with your consent, logged health data is shared with no third party (spoken audio goes to Google's speech service when you speak — see above), and you can erase it at any time.

## Tips / सुझाव

- Speak clearly, one sentence at a time / साफ़ बोलें, एक बार में एक वाक्य (2 सेकंड रुककर बोलिए — जल्दी बोलने पर आवाज़ कट सकती है)
- If the app mishears you, tap **नहीं** and say it again — the read-back ("आपने कहा… सही है?") is there to catch mistakes
- If the mic does not work, check Chrome's microphone permission (lock icon in the address bar)
- If speech recognition is not available in your browser, the big buttons and typing still work
- App speaks its questions, read-backs, confirmations and reminders aloud, but dose log, symptom history and alerts list must be read on screen

## Please note / ध्यान दें

BolSehat is a **prototype, not a medical device**. It does not diagnose illness or replace a doctor. In an emergency, contact family or a doctor immediately.
