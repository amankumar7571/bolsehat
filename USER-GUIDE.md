# BolSehat — User Guide / उपयोगकर्ता मार्गदर्शिका

BolSehat is a voice-first medicine and symptom companion for elderly Hindi-speaking users. Everything is done by speaking — no typing needed.

बोलसेहत बुजुर्ग हिंदी बोलने वाले उपयोगकर्ताओं के लिए आवाज़ से चलने वाला दवाई और लक्षण साथी है। सब कुछ बोलकर होता है — टाइप करने की ज़रूरत नहीं।

## What you need / आपको क्या चाहिए

- Chrome or Edge browser (on laptop/desktop), **online** — voice recognition needs the internet (audio is recognised by Google's speech service in Chrome; it does not work offline, and Firefox has no speech recognition)
- A microphone — allow it when Chrome asks / माइक की अनुमति दें
- No account, no password, no keys — nothing to sign up for

## How to open it / कैसे खोलें

**Option A — Docker (recommended for the judges' check):**

```bash
docker compose up --build
```

Then open http://localhost:8080 in Chrome. To stop: `docker compose down`.

**Option B — Development mode:**

```bash
npm install
npm run dev
```

Then open http://localhost:5173 in Chrome.

## First time / पहली बार

पहली बार ऐप खुलने पर एक छोटा परिचय दिखता है — चार कदम (दवाई दर्ज कीजिए, आज की दवाई पूछिए, तबीयत बताइए, शाम की जाँच) और गोपनीयता की बातें। “समझ गया — शुरू कीजिए” दबाकर शुरू कीजिए।

## Your medicines (already added for the demo)

| Medicine | Time |
|---|---|
| बीपी की गोली | सुबह 8:00 बजे |
| डायबिटीज की दवाई | दोपहर 2:00 बजे |
| विटामिन की गोली | रात 9:00 बजे |

These are saved on your device (localStorage). You can add your own medicines by voice or by the form.

## 1. Log a dose by voice / दवाई लेने पर बोलकर दर्ज करें

1. Tap the big mic button / बड़ा माइक बटन दबाएं
2. Say, for example:
   - "मैंने बीपी की गोली ले ली"
   - or just "दवाई ले ली" — if several doses are still left, the app asks **which one**: it shows the remaining medicines as big buttons and also listens for the spoken name. If only one dose is left, it confirms that one directly. It never guesses.
3. The app repeats what it heard: "आपने कहा — बीपी की गोली ले ली है। क्या यह सही है?"
4. Tap **हाँ** (or say "हाँ") to confirm (the dose is logged) or **नहीं** to try again
5. The app speaks a Hindi confirmation back
6. If the **last** dose was logged by mistake, tap **↩ वापस लीजिए** under section 1 — this undoes only the last dose, not any earlier dose. Each medicine can also be deleted separately (🗑 हटाइए → पक्का हटाएँ?).

## 2. Ask what is left today / आज की कौन सी दवाई बची है

- Say: "आज की कौन सी दवाई बची है?" — or tap the button
- The app **speaks and shows** the remaining medicines with their times, in large text (12-hour Hindi: सुबह 8:00 बजे, not 14:00)
- Doses whose time has passed and were not taken are shown separately as missed
- If no medicine is added yet, the app says so plainly — it does not congratulate you for "all taken"

## 3. Describe a symptom by voice / लक्षण बोलकर बताएं

1. Tap the mic and say, for example:
   - "मुझे बुखार है"
   - "मेरे सिर में दर्द है"
   - "मुझे खाँसी है"
2. The app understands **29 common symptoms** (बुखार, खाँसी, सिर दर्द, पेट दर्द, सीने में दर्द, साँस, चक्कर, उल्टी, घुटने/जोड़ों का दर्द, कमर दर्द, सूजन, सुन्नपन, कब्ज, पेशाब में जलन, नींद नहीं आना, धड़कन तेज होना, खुजली/दाने, कान/आँख की तकलीफ, बीपी/शुगर बढ़ना, ठंड लगना, बलगम, छींक, and more)
3. It may ask **at most two** clarifying questions — first "कब से है?" then "कितना तेज़ है?" (हल्का / मध्यम / तेज़). If your answer does not answer the question, it asks the same question again instead of moving on with a missing answer. ("कल" means both yesterday and tomorrow, so the app asks which one you meant.)
4. It then shows a structured summary in large text — **symptom, कब से, कितना तेज़** — and speaks it back, and asks: "क्या यह सही है?"
5. Tap **हाँ** (or say "हाँ") to confirm. **Share and Copy open only after you confirm.** Tap **Share** or **Copy** to send the summary to family or a doctor — after copying, paste it in WhatsApp to family.

**Red flags:** for chest pain (सीने में दर्द), breathing difficulty (साँस लेने में तकलीफ), very high fever (तेज़ बुखार), fainting/confusion (बेहोशी/भ्रम), or rising BP/sugar (बीपी/शुगर बढ़ना), the app shows a prominent alert: "🚨 कृपया तुरंत परिवार को सूचित करें!" and creates a family alert (see below) — it does **not** diagnose; it only gives general guidance (पानी पीजिए, आराम कीजिए) and tells you to inform family.

## 4. Add a medicine / दवाई जोड़ें

- **By voice:** say the medicine name and time, e.g. "विटामिन की गोली रात 9 बजे जोड़ो". The app repeats the name and time and asks for confirmation. If it did not hear a time, it **asks for the time** — it never silently stores 8:00.
- **By form:** fill the name and time and save. A medicine with the same name cannot be added twice.

## 5. Evening check-in / शाम की जाँच — आज कैसा रहा?

- Say: "आज अच्छा रहा" / "आज ठीक रहा" / "आज खराब रहा" — or tap the big buttons: 😊 अच्छा / 😐 ठीक-ठाक / 😟 खराब
- The app answers in Hindi and saves today's mood, shown in today's log.
- Saying or tapping **खराब** also creates a family alert (see below).

## 6. Family alerts / परिवार अलर्ट

- A **red-flag symptom** (confirmed by you), a **खराब** evening check-in, or a dose that is still not taken **15 minutes after its time** creates an alert in the app.
- **Nothing is sent automatically.** Tap **"परिवार को अलर्ट भेजिए"** to share it (share sheet, or copy → paste in WhatsApp to family). This is **not SMS or a phone call**.
- After family replies, tap **"परिवार ने देख लिया"** — the alert is marked acknowledged in the app, together with the time it was acknowledged (shown as, e.g., "परिवार ने देखा — दोपहर 2:35 बजे").

## 7. Reminders / याद दिलाना

- While the app is open, it speaks a reminder when a dose is due ("बीपी की गोली का समय हो गया है — दवाई ले ली?"), once per dose.
- You can also turn on browser notifications with the **"🔔 सूचना चालू कीजिए"** button in the "आज की दवाई" section — it asks the browser for permission; if granted, a notification arrives together with the spoken reminder for the same dose (once per dose, and only while the app is open — nothing arrives while the app is closed). Tap the button again to turn notifications off.
- If permission is denied, or the browser has no notifications, the app stays on voice reminders only, with no errors.
- The app does **not** remind you while it is closed — it has no server.

## If voice does not understand / आवाज़ समझ न आए तो

- After **2 consecutive failed tries** — no speech heard, a recognition error, the 20-second timeout, or speech that matched nothing in the current flow — big buttons appear: **हाँ / नहीं / मदद चाहिए** — tap instead of repeating yourself.
- **हाँ / नहीं** answer whatever confirmation is open at the time (a dose, a symptom summary, a new medicine). If no confirmation is open, **हाँ** means "yes, I took a medicine" and the app asks which one (tap its button). **मदद चाहिए** opens the family-alert share flow: if an alert is still unsent, that alert is shared; otherwise a "मदद चाहिए" alert is created and shared right away (share sheet, or copy → paste in WhatsApp).
- The counter resets as soon as any voice is heard successfully, and **"🔄 फिर से कोशिश कीजिए"** hides the buttons. Tapping **रुकिए** to stop listening does not count as a failure.
- While listening, tap **रुकिए** to stop. Listening stops by itself after 20 seconds.
- If the mic was denied, the app tells you how to allow it (tap the lock icon in the address bar) — it does not just say "try again".

## Dose log / दवाई का रिकॉर्ड

The dose-log view shows today's taken and missed doses, so family can see at a glance what was taken and what was missed. The log keeps only the last 30 days.

## Privacy / गोपनीयता

- Your medicines, dose log, symptom summary, check-ins and alerts stay **only on this device** (browser localStorage). No account, no server, no tracking.
- Nothing is sent to family automatically — only when **you** tap Share, Copy, or "परिवार को अलर्ट भेजिए".
- Voice recognition in Chrome sends audio to Google's speech service (online). The app itself records, stores, or sends no audio.
- **"मेरी सारी जानकारी मिटाइए"** (in the app, under 🔒 मेरी जानकारी) erases everything on this device — medicines too — after one confirmation. This cannot be undone.
- India's DPDP Act basics: health information is personal information — it is kept only on this device, only for the stated purpose (medicine reminders and symptom summary), with your consent, shared with no third party, and you can erase it at any time.

## Tips / सुझाव

- Speak clearly, one sentence at a time / साफ़ बोलें, एक बार में एक वाक्य (2 सेकंड रुककर बोलिए — जल्दी बोलने पर आवाज़ कट सकती है)
- If the app mishears you, tap **नहीं** and say it again — the read-back ("आपने कहा… सही है?") is there to catch mistakes
- If the mic does not work, check Chrome's microphone permission (lock icon in the address bar)
- If speech recognition is not available in your browser, the big buttons and typing still work
- Everything you see on screen is also spoken aloud

## Please note / ध्यान दें

BolSehat is a **prototype, not a medical device**. It does not diagnose illness or replace a doctor. In an emergency, contact family or a doctor immediately.
