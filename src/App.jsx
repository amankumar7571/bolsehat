import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import {
  SYMPTOMS,
  parseSymptom,
  symptomLabels,
  parseTimeFromSpeech,
  parseYesNo,
  extractMedName,
  findMedBySpeech,
  normalizeMedName,
  formatTimeHindi,
  parseMood,
  MOOD_LABELS,
  MOOD_ACK,
} from './lib/parseHindi.js'
import {
  KEYS,
  SEED_MEDS,
  todayKey,
  isValidMeds,
  isValidLog,
  isValidSymptom,
  isValidCheckins,
  isValidAlerts,
  loadJSON,
  saveJSON,
  pruneLog,
  clearAllStoredData,
  newMedId,
} from './lib/storage.js'
import { SR, srSupported, speak, warmVoices, voiceStatus } from './lib/speech.js'
import { notifSupported, requestNotificationPermission, fireNotification } from './lib/notifications.js'

// Strip a parsed symptom to {key,label} pairs for storage (no keyword lists).
function stripSymptoms(list) {
  return (list || []).map((s) => ({ key: s.key, label: s.label }))
}

function stripSymptomObj(obj) {
  if (!obj) return null
  return { ...obj, symptoms: stripSymptoms(obj.symptoms) }
}

export default function App() {
  const [meds, setMeds] = useState(() => loadJSON(KEYS.meds, SEED_MEDS, isValidMeds))
  const [log, setLog] = useState(() => pruneLog(loadJSON(KEYS.log, {}, isValidLog)))
  const [symptom, setSymptom] = useState(() => loadJSON(KEYS.symptom, null, isValidSymptom))
  const [checkins, setCheckins] = useState(() => loadJSON(KEYS.checkins, {}, isValidCheckins))
  const [alerts, setAlerts] = useState(() => loadJSON(KEYS.alerts, [], isValidAlerts))
  const [onboarded, setOnboarded] = useState(() => loadJSON(KEYS.onboarded, false, (v) => typeof v === 'boolean'))
  const [reminded, setReminded] = useState(() => {
    const v = loadJSON(KEYS.reminded, { date: '', ids: [] }, null)
    return v && typeof v === 'object' && Array.isArray(v.ids) ? v : { date: '', ids: [] }
  })
  const [now, setNow] = useState(() => new Date())
  const [listening, setListening] = useState(null) // 'dose' | 'symptom' | 'addmed' | 'remaining' | 'checkin' | null
  const [heard, setHeard] = useState('')
  const [message, setMessage] = useState('नमस्ते! मैं बोलसेहत हूँ। बोलकर दवाई दर्ज कीजिए, या लक्षण बताइए।')
  const [saveFailed, setSaveFailed] = useState(false)
  const [pendingDose, setPendingDose] = useState(null)
  const [pendingTapDose, setPendingTapDose] = useState(null)
  const [pendingSymptom, setPendingSymptom] = useState(null) // unconfirmed summary
  const [pendingMed, setPendingMed] = useState(null) // { name, time|null } awaiting confirmation/time
  const [symptomQuestion, setSymptomQuestion] = useState('')
  const [awaitingAnswer, setAwaitingAnswer] = useState(null) // 'since' | 'severity' | 'kal' | null
  const [symptomText, setSymptomText] = useState('')
  const [newMedName, setNewMedName] = useState('')
  const [newMedTime, setNewMedTime] = useState('08:00')
  const [copied, setCopied] = useState(false)
  const [lastLogged, setLastLogged] = useState(null) // { medId, time } — for undo
  const [awaitingDoseChoice, setAwaitingDoseChoice] = useState(false)
  const [voiceFails, setVoiceFails] = useState(0)
  const [notifOn, setNotifOn] = useState(() => loadJSON(KEYS.notif, false, (v) => typeof v === 'boolean'))
  const recogRef = useRef(null)
  const listenTimerRef = useRef(null)

  // Persist (surface save failures instead of silently swallowing them).
  // This effect synchronises state with localStorage (an external system);
  // setSaveFailed only ever flips false → true, so there is no render loop.
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => {
    const ok =
      saveJSON(KEYS.meds, meds) &&
      saveJSON(KEYS.log, log) &&
      saveJSON(KEYS.symptom, symptom) &&
      saveJSON(KEYS.checkins, checkins) &&
      saveJSON(KEYS.alerts, alerts) &&
      saveJSON(KEYS.onboarded, onboarded) &&
      saveJSON(KEYS.reminded, reminded) &&
      saveJSON(KEYS.notif, notifOn)
    if (!ok) {
      // oxlint-disable-next-line react/set-state-in-effect
      setSaveFailed(true)
    }
  }, [meds, log, symptom, checkins, alerts, onboarded, reminded, notifOn])

  // Warm up the Hindi TTS voice once; abort any live recognition on unmount.
  useEffect(() => {
    const cleanup = warmVoices()
    return () => {
      if (typeof cleanup === 'function') cleanup()
      if (recogRef.current) { try { recogRef.current.abort() } catch { /* ignore */ } }
      if (listenTimerRef.current) clearTimeout(listenTimerRef.current)
    }
  }, [])

  // 30-second clock tick: "today", missed list and spoken reminders stay fresh.
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(id)
  }, [])

  const key = todayKey(now)
  const todayLog = useMemo(() => log[key] || {}, [log, key])
  const takenIds = useMemo(() => new Set(Object.keys(todayLog)), [todayLog])
  const remaining = useMemo(() => meds.filter((m) => !takenIds.has(m.id)), [meds, takenIds])
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const missed = useMemo(
    () => meds.filter((m) => {
      const parts = String(m.time || '').split(':')
      if (parts.length !== 2) return false
      const [h, mi] = parts.map(Number)
      if (Number.isNaN(h) || Number.isNaN(mi)) return false
      return !takenIds.has(m.id) && h * 60 + mi < nowMinutes
    }),
    [meds, takenIds, nowMinutes],
  )

  function say(text) {
    setMessage(text)
    speak(text)
  }

  function createAlert(kind, text) {
    const alert = {
      id: newMedId(),
      kind,
      text,
      time: new Date().toTimeString().slice(0, 5),
      status: 'pending',
      acknowledgedAt: null,
    }
    setAlerts((prev) => [alert, ...prev].slice(0, 20))
    return alert
  }

  function markAlertShared(alertId) {
    setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, status: 'shared' } : a)))
  }

  function markAlertAcknowledged(alertId) {
    // Acknowledgement is a status flag PLUS the time it was marked.
    setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, status: 'acknowledged', acknowledgedAt: new Date().toTimeString().slice(0, 5) } : a)))
  }

  // Spoken dose reminders (app open only) + missed-dose alerts, once per dose.
  // No SMS/backend exists in this prototype: an alert is an on-screen record
  // the user shares with family via the share sheet — the deck says so.
  useEffect(() => {
    if (meds.length === 0) return
    const todayReminded = reminded.date === key ? reminded.ids : []
    const newlyReminded = []
    for (const m of meds) {
      const [h, mi] = m.time.split(':').map(Number)
      const due = h * 60 + mi
      if (takenIds.has(m.id) || todayReminded.includes(m.id)) continue
      if (nowMinutes >= due && nowMinutes < due + 15) {
        newlyReminded.push(m.id)
        speak(`${m.name} का समय हो गया है। कृपया दवाई ले लीजिए।`)
        // Optional extra, same once-per-dose rule as the spoken reminder:
        // fires only while the app is open; silently skipped when
        // notifications are off, denied, or unsupported.
        if (notifOn) fireNotification('बोलसेहत — दवाई का समय', `${m.name} का समय हो गया है। कृपया दवाई ले लीजिए।`, `dose-${m.id}-${key}`)
      } else if (nowMinutes >= due + 15) {
        newlyReminded.push(m.id)
        const already = alerts.some((a) => a.kind === `missed:${m.id}:${key}`)
        if (!already) {
          // oxlint-disable-next-line react/set-state-in-effect
          createAlert(`missed:${m.id}:${key}`, `छूटी हुई दवाई: ${m.name} (${formatTimeHindi(m.time)}) — अभी तक नहीं ली गई।`)
          speak(`${m.name} छूट गई है। कृपया ध्यान दीजिए, और परिवार को बताइए।`)
        }
      }
    }
    if (newlyReminded.length > 0) {
      // Tick-driven reminder state: set once per dose, guarded by the
      // reminded list, so this cannot loop.
      // oxlint-disable-next-line react/set-state-in-effect
      setReminded({ date: key, ids: [...todayReminded, ...newlyReminded] })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nowMinutes, key, notifOn])

  function stopListening(silent) {
    if (listenTimerRef.current) { clearTimeout(listenTimerRef.current); listenTimerRef.current = null }
    if (recogRef.current) { try { recogRef.current.abort() } catch { /* ignore */ } }
    recogRef.current = null
    setListening(null)
    if (!silent) say('ठीक है, रुक गए। जब तैयार हों, फिर से बोलिए।')
  }

  // One consecutive-failure counter: +1 on a failed listen (no speech,
  // recognition error, timeout, or speech that matched nothing for the
  // current flow); reset on any successful listen (onresult) or when the
  // user taps a fallback button. At 2, the big-button fallback appears.
  function registerVoiceFail() {
    setVoiceFails((prev) => prev + 1)
  }

  function listen(mode, onResult) {
    if (!srSupported) {
      say('माफ़ कीजिए, इस ब्राउज़र में आवाज़ से बोलना नहीं चलता। कृपया Chrome या Edge ब्राउज़र इस्तेमाल करें — और आवाज़ के लिए इंटरनेट चाहिए। नीचे बटन से भी काम चल जाएगा।')
      return
    }
    if (recogRef.current) { try { recogRef.current.abort() } catch { /* ignore */ } }
    if (listenTimerRef.current) clearTimeout(listenTimerRef.current)
    const recog = new SR()
    recog.lang = 'hi-IN'
    recog.interimResults = false
    recog.maxAlternatives = 3
    recogRef.current = recog
    setListening(mode)
    setHeard('')
    // No stuck listen: stop after 20 seconds with guidance.
    listenTimerRef.current = setTimeout(() => {
      if (recogRef.current === recog) {
        stopListening(true)
        registerVoiceFail()
        say('समय हो गया — आवाज़ सुनाई नहीं दी। कृपया फिर से बोलिए, या नीचे बटन दबाइए।')
      }
    }, 20000)
    recog.onresult = (e) => {
      if (listenTimerRef.current) { clearTimeout(listenTimerRef.current); listenTimerRef.current = null }
      const best = e.results[0][0].transcript.trim()
      setHeard(best)
      setListening(null)
      setVoiceFails(0)
      onResult(best)
    }
    recog.onerror = (event) => {
      if (listenTimerRef.current) { clearTimeout(listenTimerRef.current); listenTimerRef.current = null }
      setListening(null)
      const err = event && event.error ? event.error : ''
      // 'aborted' is not a failed listen — it fires when we (or the user
      // tapping रुकिए) stop recognition on purpose. Never count it:
      // otherwise one timeout (stop + abort) would count as two failures.
      if (err !== 'aborted') registerVoiceFail()
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        say('माइक की अनुमति नहीं मिली है। कृपया ब्राउज़र के पते वाले हिस्से में ताले के निशान पर जाकर माइक को अनुमति दीजिए, फिर दोबारा कोशिश कीजिए।')
      } else if (err === 'audio-capture') {
        say('माइक नहीं मिला — कृपया जाँचिए कि माइक जुड़ा है या नहीं। नीचे बटन और लिखने का विकल्प काम करेंगे।')
      } else if (err === 'network') {
        say('आवाज़ पहचानने के लिए इंटरनेट चाहिए — अभी कनेक्शन नहीं मिल रहा। कृपया इंटरनेट जाँचकर फिर कोशिश कीजिए।')
      } else if (err === 'language-not-supported') {
        say('इस ब्राउज़र में हिंदी आवाज़ नहीं चलती। कृपया Chrome या Edge इस्तेमाल करें।')
      } else {
        say('माफ़ कीजिए, आवाज़ सुनाई नहीं दी। कृपया फिर से बोलिए, या नीचे बटन दबाइए।')
      }
    }
    recog.onend = () => {
      if (listenTimerRef.current) { clearTimeout(listenTimerRef.current); listenTimerRef.current = null }
      setListening(null)
    }
    try {
      recog.start()
    } catch {
      setListening(null)
      say('आवाज़ शुरू नहीं हो पाई। कृपया फिर से कोशिश कीजिए।')
    }
  }

  // ---------- Dose logging (single helper; save failure is never announced as success) ----------
  function writeDose(med) {
    const time = new Date().toTimeString().slice(0, 5)
    const next = { ...log, [key]: { ...(log[key] || {}), [med.id]: time } }
    if (!saveJSON(KEYS.log, next)) {
      say('दवाई दर्ज नहीं हो पाई — आपके ब्राउज़र में जानकारी सहेजी नहीं जा रही है। कृपया प्राइवेट मोड से बाहर आकर फिर कोशिश कीजिए।')
      return false
    }
    setLog(next)
    setLastLogged({ medId: med.id, time })
    return time
  }

  function undoLastDose() {
    if (!lastLogged) return
    const { medId } = lastLogged
    const day = { ...(log[key] || {}) }
    delete day[medId]
    const next = { ...log, [key]: day }
    if (saveJSON(KEYS.log, next)) setLog(next)
    setLastLogged(null)
    say('ठीक है, पिछली दवाई का हिसाब हटा दिया गया है।')
  }

  // ---------- Flow A: log a dose ----------
  function handleDoseSpeech(text) {
    // Awaiting a yes/no on a pending dose? Parse it as a command, never as a new dose.
    if (pendingDose) {
      const yn = parseYesNo(text)
      if (yn === 'yes') { confirmDose(); return }
      if (yn === 'no') {
        setPendingDose(null)
        setAwaitingDoseChoice(false)
        say('ठीक है, दर्ज नहीं किया। कृपया दवाई का नाम फिर से बोलिए।')
        return
      }
      registerVoiceFail()
      say('कृपया हाँ या नहीं बोलिए — क्या आपने यह दवाई ले ली है?')
      return
    }
    if (pendingTapDose) {
      const yn = parseYesNo(text)
      if (yn === 'yes') { confirmTapDose(); return }
      if (yn === 'no') {
        setPendingTapDose(null)
        say('ठीक है, दर्ज नहीं किया।')
        return
      }
      registerVoiceFail()
      say('कृपया हाँ या नहीं बोलिए।')
      return
    }
    let med = findMedBySpeech(meds, text)
    // Bare "दवाई ले ली" with no name: never guess the first remaining dose.
    if (!med && /ले ली|ली है|खा ली/.test(text)) {
      if (remaining.length === 1) {
        med = remaining[0]
      } else if (remaining.length > 1) {
        setAwaitingDoseChoice(true)
        const names = remaining.map((m) => m.name).join(', ')
        say(`कौन सी दवाई ली — ${names} में से कौन सी? कृपया नाम बोलिए।`)
        return
      } else {
        say('आज की सारी दवाइयाँ पहले ही दर्ज हो चुकी हैं।')
        return
      }
    }
    if (!med) {
      registerVoiceFail()
      say('माफ़ कीजिए, कौन सी दवाई ली, यह समझ नहीं आया। कृपया दवाई का नाम बोलिए, जैसे — बीपी की गोली ले ली।')
      return
    }
    setAwaitingDoseChoice(false)
    if (takenIds.has(med.id)) {
      say(`${med.name} आज पहले ही दर्ज हो चुकी है।`)
      return
    }
    setPendingDose(med)
    say(`आपने कहा — ${med.name} ले ली है। क्या यह सही है? हाँ या नहीं बोलिए।`)
  }

  function confirmDose() {
    if (!pendingDose) return
    const med = pendingDose
    if (takenIds.has(med.id)) {
      setPendingDose(null)
      say(`${med.name} आज पहले ही दर्ज हो चुकी है।`)
      return
    }
    setPendingDose(null)
    const time = writeDose(med)
    if (time) say(`बहुत बढ़िया! ${med.name} दर्ज हो गई है। समय ${time}। स्वस्थ रहिए।`)
  }

  function requestTapDose(med) {
    if (takenIds.has(med.id)) return
    setAwaitingDoseChoice(false)
    setPendingTapDose(med)
    say(`क्या आपने ${med.name} ले ली है? हाँ या नहीं दबाइए।`)
  }

  function confirmTapDose() {
    if (!pendingTapDose) return
    const med = pendingTapDose
    setPendingTapDose(null)
    const time = writeDose(med)
    if (time) say(`${med.name} दर्ज हो गई है।`)
  }

  function deleteMed(med) {
    setMeds((prev) => prev.filter((x) => x.id !== med.id))
    if (pendingDose && pendingDose.id === med.id) setPendingDose(null)
    if (pendingTapDose && pendingTapDose.id === med.id) setPendingTapDose(null)
    say(`${med.name} सूची से हटा दी गई है।`)
  }

  // ---------- Flow B: what's left today ----------
  function handleRemaining() {
    if (meds.length === 0) {
      say('सूची में कोई दवाई नहीं है। पहले नीचे से एक दवाई जोड़िए।')
      return
    }
    if (remaining.length === 0) {
      say('बधाई हो! आज की सारी दवाइयाँ ले ली गई हैं।')
      return
    }
    const names = remaining.map((m) => `${m.name} — ${formatTimeHindi(m.time)}`).join(', ')
    say(`आज की बची हुई दवाइयाँ: ${names}।`)
  }

  // ---------- Flow C: symptom intake ----------
  function processSymptomText(text, previous) {
    const parsed = parseSymptom(text)
    const merged = stripSymptomObj({
      symptoms: [...(previous?.symptoms || []), ...stripSymptoms(parsed.symptoms)].filter(
        (s, i, arr) => arr.findIndex((x) => x.key === s.key) === i,
      ),
      severity: previous?.severity || parsed.severity,
      since: previous?.since || parsed.since,
      redFlag: Boolean(previous?.redFlag || parsed.redFlag),
    })
    if (merged.symptoms.length === 0) {
      registerVoiceFail()
      say('माफ़ कीजिए, लक्षण समझ नहीं आया। कृपया बताइए — जैसे, मुझे बुखार है।')
      return
    }
    // "कल" means yesterday AND tomorrow — ask, never guess.
    if (parsed.kalAmbiguous && awaitingAnswer !== 'kal' && !merged.since) {
      setSymptom(merged)
      setAwaitingAnswer('kal')
      const q = 'कल से मतलब — बीता हुआ कल, या आने वाला कल? कृपया बताइए।'
      setSymptomQuestion(q)
      say(q)
      return
    }
    if (awaitingAnswer === 'kal') {
      if (/बीता|पिछला|गया|हुआ|बीत/.test(text)) {
        merged.since = 'कल से'
      } else if (/आने|अगला|आने वाला/.test(text)) {
        say('आने वाला कल अभी आया नहीं है — लक्षण कब से है, यह बीते हुए समय से ही बताया जा सकता है। कृपया बताइए: आज से है, या बीते कल से?')
        setSymptom(merged)
        setSymptomQuestion('लक्षण कब से है — आज से, या बीते कल से?')
        setAwaitingAnswer('since')
        return
      } else {
        // Answer did not resolve कल — ask the since question directly.
        setSymptom(merged)
        setAwaitingAnswer('since')
        const q = 'यह कब से है? आज से, कल से, या कितने दिन से?'
        setSymptomQuestion(q)
        say(q)
        return
      }
    }
    // At most two clarifying questions (since, then severity). Re-ask instead
    // of falling through with a missing answer.
    if (!merged.since && awaitingAnswer !== 'severity') {
      setSymptom(merged)
      setAwaitingAnswer('since')
      const q = 'यह कब से है? आज से, कल से, या कितने दिन से?'
      setSymptomQuestion(q)
      say(q)
      return
    }
    if (!merged.severity && awaitingAnswer === 'since' && !parsed.severity) {
      setSymptom(merged)
      setAwaitingAnswer('severity')
      const q = 'यह कितना तेज़ है — हल्का, मध्यम, या तेज़?'
      setSymptomQuestion(q)
      say(q)
      return
    }
    if (awaitingAnswer === 'since' && !merged.since) {
      // Severity-only reply to the since question: ask since again.
      setSymptom(merged)
      setSymptomQuestion('यह कब से है? आज से, कल से, या कितने दिन से?')
      say('कब से है, यह अभी साफ़ नहीं हुआ — कृपया बताइए: आज से, कल से, या कितने दिन से?')
      return
    }
    if (awaitingAnswer === 'severity' && !merged.severity) {
      setSymptom(merged)
      setSymptomQuestion('यह कितना तेज़ है — हल्का, मध्यम, या तेज़?')
      say('कितना तेज़ है, यह अभी साफ़ नहीं हुआ — कृपया बताइए: हल्का, मध्यम, या तेज़?')
      return
    }
    // All questions done: show a PENDING summary and ask for confirmation.
    // Nothing is shared or copied until the user says हाँ.
    setAwaitingAnswer(null)
    setSymptomQuestion('')
    setPendingSymptom(merged)
    const names = symptomLabels(merged.symptoms)
    const confirmText = `आपने कहा — ${names} है${merged.since ? `, ${merged.since}` : ''}${merged.severity ? `, ${merged.severity}` : ''}। क्या यह सही है? हाँ या नहीं बोलिए।`
    say(confirmText)
  }

  function handleSymptomSpeech(text) {
    // Confirming a pending symptom summary? हाँ/नहीं is a command here.
    if (pendingSymptom) {
      const yn = parseYesNo(text)
      if (yn === 'yes') { confirmSymptom(); return }
      if (yn === 'no') {
        setPendingSymptom(null)
        say('ठीक है, यह सारांश हट गया। कृपया लक्षण फिर से बोलिए।')
        return
      }
      registerVoiceFail()
      say('कृपया हाँ या नहीं बोलिए — क्या यह सारांश सही है?')
      return
    }
    if (awaitingAnswer) processSymptomText(text, symptom)
    else processSymptomText(text, null)
  }

  function confirmSymptom() {
    if (!pendingSymptom) return
    const merged = pendingSymptom
    setPendingSymptom(null)
    setSymptom(merged)
    if (merged.redFlag) {
      createAlert('red-flag', `लाल निशान: ${symptomLabels(merged.symptoms)}${merged.since ? `, ${merged.since}` : ''}${merged.severity ? `, ${merged.severity}` : ''} — कृपया तुरंत परिवार को सूचित करें।`)
      say('सारांश दर्ज हो गया है। यह लक्षण गंभीर हो सकता है — कृपया तुरंत परिवार को सूचित करें।')
    } else {
      say('सारांश दर्ज हो गया है।')
    }
  }

  const confirmedSummaryText = symptom && symptom.symptoms.length > 0
    ? [
        'बोलसेहत — लक्षण सारांश',
        `तारीख: ${new Date().toLocaleDateString('hi-IN')}`,
        `लक्षण: ${symptomLabels(symptom.symptoms)}`,
        `कब से: ${symptom.since || 'बताया नहीं'}`,
        `कितना तेज़: ${symptom.severity || 'बताई नहीं'}`,
        symptom.redFlag ? '⚠ ज़रूरी: कृपया तुरंत परिवार को सूचित करें।' : '',
        'नोट: यह निदान नहीं है। कृपया डॉक्टर से सलाह लें।',
      ].filter(Boolean).join('\n')
    : ''

  async function copySummary() {
    if (!symptom) return
    try {
      await navigator.clipboard.writeText(confirmedSummaryText)
      setCopied(true)
      say('सारांश कॉपी हो गया है। अब आप इसे परिवार या डॉक्टर को भेज सकते हैं — जैसे WhatsApp पर।')
      setTimeout(() => setCopied(false), 3000)
    } catch {
      say('कॉपी नहीं हो पाया। कृपया नीचे लिखा सारांश खुद लिख लीजिए।')
    }
  }

  async function shareSummary() {
    if (!symptom) return
    if (navigator.share) {
      try {
        await navigator.share({ title: 'बोलसेहत — लक्षण सारांश', text: confirmedSummaryText })
        return
      } catch { /* user cancelled — fall through to copy */ }
    }
    copySummary()
  }

  function shareAlert(alert) {
    const text = `बोलसेहत — अलर्ट (${new Date().toLocaleDateString('hi-IN')} ${alert.time})\n${alert.text}\nनोट: यह निदान नहीं है। कृपया डॉक्टर से सलाह लें।`
    const done = () => markAlertShared(alert.id)
    if (navigator.share) {
      navigator.share({ title: 'बोलसेहत — अलर्ट', text }).then(done).catch(() => { /* cancelled */ })
    } else {
      navigator.clipboard.writeText(text).then(() => {
        done()
        say('अलर्ट कॉपी हो गया है — अब इसे परिवार को भेज दीजिए, जैसे WhatsApp पर।')
      }).catch(() => {
        say('कॉपी नहीं हो पाया। कृपया अलर्ट नीचे से पढ़कर परिवार को बता दीजिए।')
      })
    }
  }

  // ---------- Add medicine ----------
  function handleAddMedSpeech(text) {
    // Awaiting a time for a pending medicine?
    if (pendingMed && !pendingMed.time) {
      const time = parseTimeFromSpeech(text)
      if (!time) {
        say(`कृपया ${pendingMed.name} का समय बोलिए — जैसे, सुबह 8 बजे।`)
        return
      }
      setPendingMed({ name: pendingMed.name, time })
      say(`आपने कहा — ${pendingMed.name}, ${formatTimeHindi(time)}। क्या यह सही है? हाँ या नहीं बोलिए।`)
      return
    }
    // Confirming a pending medicine?
    if (pendingMed && pendingMed.time) {
      const yn = parseYesNo(text)
      if (yn === 'yes') { confirmAddMed(); return }
      if (yn === 'no') {
        setPendingMed(null)
        say('ठीक है, दवाई नहीं जोड़ी गई।')
        return
      }
      registerVoiceFail()
      say('कृपया हाँ या नहीं बोलिए — क्या यह दवाई और समय सही है?')
      return
    }
    const time = parseTimeFromSpeech(text)
    const name = extractMedName(text)
    if (!name) {
      registerVoiceFail()
      say('दवाई का नाम समझ नहीं आया। कृपया नाम बोलिए, जैसे — बीपी की गोली सुबह 8 बजे।')
      return
    }
    if (!time) {
      // Never silently default to 08:00 — ask for the time.
      setPendingMed({ name, time: null })
      say(`आपने कहा — ${name}। इसका समय क्या है? कृपया बोलिए, जैसे सुबह 8 बजे।`)
      return
    }
    setPendingMed({ name, time })
    say(`आपने कहा — ${name}, ${formatTimeHindi(time)}। क्या यह सही है? हाँ या नहीं बोलिए।`)
  }

  function confirmAddMed() {
    if (!pendingMed || !pendingMed.time) return
    const { name, time } = pendingMed
    setPendingMed(null)
    addMed(name, time)
  }

  function addMed(name, time) {
    const trimmed = name.trim()
    if (!trimmed) return
    if (meds.some((m) => normalizeMedName(m.name) === normalizeMedName(trimmed))) {
      say(`${trimmed} पहले से सूची में है।`)
      return
    }
    const med = { id: newMedId(), name: trimmed, time, note: '' }
    const next = [...meds, med]
    if (!saveJSON(KEYS.meds, next)) {
      say('दवाई जोड़ी नहीं जा पाई — आपके ब्राउज़र में जानकारी सहेजी नहीं जा रही है।')
      return
    }
    setMeds(next)
    setNewMedName('')
    say(`${med.name} जोड़ दी गई है, समय ${formatTimeHindi(time)}।`)
  }

  // ---------- Evening check-in ----------
  function recordCheckin(mood) {
    const next = { ...checkins, [key]: { mood, time: new Date().toTimeString().slice(0, 5) } }
    if (!saveJSON(KEYS.checkins, next)) {
      say('आज का हाल दर्ज नहीं हो पाया — जानकारी सहेजी नहीं जा रही है।')
      return
    }
    setCheckins(next)
    if (mood === 'kharab') {
      createAlert('checkin-kharab', `शाम की जाँच: आज तबीयत खराब है (${new Date().toLocaleDateString('hi-IN')}) — कृपया परिवार से बात कीजिए।`)
    }
    say(MOOD_ACK[mood])
  }

  function handleCheckinSpeech(text) {
    const mood = parseMood(text)
    if (!mood) {
      registerVoiceFail()
      say('माफ़ कीजिए, समझ नहीं आया। कृपया बताइए — आज अच्छा, ठीक-ठाक, या खराब रहा?')
      return
    }
    recordCheckin(mood)
  }

  // ---------- Notifications (browser, opt-in) ----------
  // Ask permission from a tap only. Denied / unsupported / error → the
  // app simply stays on spoken reminders; nothing throws, nothing breaks.
  async function enableNotifications() {
    if (!notifSupported()) {
      say('इस ब्राउज़र में सूचना नहीं चलती। आवाज़ वाला रिमाइंडर ऐप खुला हो तब भी काम करेगा।')
      return
    }
    const perm = await requestNotificationPermission()
    if (perm === 'granted') {
      setNotifOn(true)
      say('सूचना चालू हो गई है। दवाई का समय होने पर सूचना भी आएगी।')
    } else {
      setNotifOn(false)
      say('सूचना की अनुमति नहीं मिली — कोई बात नहीं, आवाज़ वाला रिमाइंडर ऐप खुला हो तब काम करेगा।')
    }
  }

  // ---------- Voice-failure fallback (after 2 failed tries) ----------
  // हाँ / नहीं answer whatever confirmation is pending; with nothing
  // pending, हाँ means "हाँ, मैंने दवाई ले ली" and opens the dose choice.
  function fallbackYes() {
    setVoiceFails(0)
    if (pendingDose) { confirmDose(); return }
    if (pendingTapDose) { confirmTapDose(); return }
    if (pendingSymptom) { confirmSymptom(); return }
    if (pendingMed && pendingMed.time) { confirmAddMed(); return }
    if (remaining.length === 0) {
      say('आज की सारी दवाइयाँ पहले ही दर्ज हो चुकी हैं।')
      return
    }
    if (remaining.length === 1) { chooseDose(remaining[0]); return }
    setAwaitingDoseChoice(true)
    say(`कौन सी दवाई ले ली है? ${remaining.map((m) => m.name).join(', ')} में से नीचे बटन दबाकर चुनिए।`)
  }

  function fallbackNo() {
    setVoiceFails(0)
    if (pendingDose) { setPendingDose(null); setAwaitingDoseChoice(false); say('ठीक है, दर्ज नहीं किया।'); return }
    if (pendingTapDose) { setPendingTapDose(null); say('ठीक है, दर्ज नहीं किया।'); return }
    if (pendingSymptom) { setPendingSymptom(null); say('ठीक है, यह सारांश हट गया।'); return }
    if (pendingMed) { setPendingMed(null); say('ठीक है, दवाई नहीं जोड़ी गई।'); return }
    say('ठीक है — बटन से काम चलाइए, या फिर से बोलिए।')
  }

  // "मदद चाहिए" does something real: it opens the family-alert share
  // flow — an unsent alert is shared, otherwise a "मदद चाहिए" alert is
  // created and shared right away (share sheet, else copy for WhatsApp).
  function fallbackHelp() {
    setVoiceFails(0)
    const pending = alerts.find((a) => a.status === 'pending')
    if (pending) {
      say('परिवार को अलर्ट भेज रहे हैं — शेयर शीट से परिवार को भेज दीजिए, या परिवार को फोन कीजिए।')
      shareAlert(pending)
      return
    }
    const alert = createAlert('help', 'मदद चाहिए — आवाज़ समझ नहीं आ रही है। कृपया परिवार से संपर्क कीजिए।')
    say('मदद के लिए अलर्ट बन गया है — इसे परिवार को भेज दीजिए, या परिवार को फोन कीजिए।')
    shareAlert(alert)
  }

  // Pick a remaining dose from the big buttons (bare "दवाई ले ली" choice):
  // still asks for confirmation — nothing is ever logged unconfirmed.
  function chooseDose(med) {
    if (takenIds.has(med.id)) {
      setAwaitingDoseChoice(false)
      say(`${med.name} आज पहले ही दर्ज हो चुकी है।`)
      return
    }
    setAwaitingDoseChoice(false)
    setPendingDose(med)
    say(`आपने कहा — ${med.name} ले ली है। क्या यह सही है? हाँ या नहीं बोलिए।`)
  }

  // ---------- Wipe everything ----------
  // Storage is cleared AND every piece of state is emptied — the medicine
  // list is genuinely empty afterwards (no demo seeds come back: the
  // persist effect re-saves the empty list, so a reload stays empty too).
  function wipeAllData() {
    if (!window.confirm('सारी जानकारी (दवाइयाँ, हिसाब, लक्षण, अलर्ट) इस ब्राउज़र से मिटानी है? यह वापस नहीं आएगी।')) return
    clearAllStoredData()
    setMeds([])
    setLog({})
    setSymptom(null)
    setCheckins({})
    setAlerts([])
    setOnboarded(false)
    setReminded({ date: '', ids: [] })
    setNotifOn(false)
    setLastLogged(null)
    setPendingDose(null)
    setPendingTapDose(null)
    setPendingSymptom(null)
    setPendingMed(null)
    setSymptomQuestion('')
    setAwaitingAnswer(null)
    setAwaitingDoseChoice(false)
    setVoiceFails(0)
    setHeard('')
    setNewMedName('')
    setSymptomText('')
    say('आपकी सारी जानकारी मिटा दी गई है। दवाई की सूची अब खाली है — नई दवाई नीचे से जोड़िए।')
  }

  const micLabel = (mode, label) => (listening === mode ? 'सुन रहे हैं… कृपया बोलिए' : label)
  const todaysCheckin = checkins[key]
  const pendingAlerts = alerts.filter((a) => a.status === 'pending')

  return (
    <div className="app">
      <header className="header">
        <h1>🩺 बोलसेहत</h1>
        <p className="tagline">बोलकर दवाई, बोलकर सेहत — बुज़ुर्गों के लिए आवाज़ वाला साथी</p>
      </header>

      {!srSupported && (
        <div className="warning" role="alert">
          ⚠ इस ब्राउज़र में आवाज़ से बोलना (Speech Recognition) नहीं चलता।
          आवाज़ के लिए कृपया <strong>Chrome या Edge</strong> ब्राउज़र इस्तेमाल करें — और आवाज़ के लिए इंटरनेट चाहिए।
          फिर भी नीचे दिए बटन और लिखने का विकल्प काम करेंगे।
        </div>
      )}

      {saveFailed && (
        <div className="warning" role="alert">
          ⚠ जानकारी इस ब्राउज़र में सहेजी नहीं जा रही है (प्राइवेट मोड हो सकता है)। दवाई दर्ज करने पर भी वह सहेजी नहीं जाएगी — कृपया सामान्य मोड में खोलिए।
        </div>
      )}

      {!onboarded && (
        <section className="card onboard">
          <h2>पहली बार? यह बहुत आसान है</h2>
          <p className="hint">बोलसेहत में सब कुछ बोलकर होता है — टाइप करने की ज़रूरत नहीं।</p>
          <p className="log-line">1️⃣ दवाई ली हो तो माइक दबाकर बोलिए — “बीपी की गोली ले ली”</p>
          <p className="log-line">2️⃣ आज की बची हुई दवाई पूछिए — “कौन सी दवाई बची है?”</p>
          <p className="log-line">3️⃣ तबीयत खराब लगे तो बोलिए — “मुझे बुखार है”</p>
          <p className="log-line">4️⃣ शाम को बताइए — आज अच्छा, ठीक-ठाक, या खराब रहा</p>
          <p className="hint">आवाज़ के लिए Chrome या Edge और इंटरनेट चाहिए। आपकी जानकारी सिर्फ़ इसी ब्राउज़र में रहती है — कहीं नहीं भेजी जाती, और आप इसे कभी भी मिटा सकते हैं। यह ऐप डॉक्टर की जगह नहीं लेता — गंभीर लक्षण पर तुरंत परिवार या डॉक्टर से संपर्क करें।</p>
          <button className="big-btn yes" onClick={() => setOnboarded(true)}>समझ गया — शुरू कीजिए</button>
        </section>
      )}

      {/* What the app heard / said — always on screen, very large */}
      <section className="spoken" aria-live="polite">
        <p className="spoken-label">बोलसेहत कह रही है:</p>
        <p className="spoken-text">{message}</p>
        {heard && <p className="heard">आपने कहा: “{heard}”</p>}
        {listening && (
          <p className="listening">🎙 सुन रहे हैं… कृपया बोलिए</p>
        )}
        {listening && (
          <button className="stop-btn" onClick={() => stopListening(false)}>✋ रुकिए</button>
        )}
      </section>

      {voiceFails >= 2 && (
        <section className="card onboard" role="alert">
          <h2>आवाज़ दो बार समझ नहीं आई</h2>
          <p className="hint">कोई बात नहीं — नीचे बड़े बटन से काम चलाइए, बार-बार बोलने की ज़रूरत नहीं।</p>
          <div className="share-row">
            <button className="big-btn yes" onClick={fallbackYes}>✅ हाँ</button>
            <button className="big-btn no" onClick={fallbackNo}>❌ नहीं</button>
            <button className="big-btn" onClick={fallbackHelp}>🙏 मदद चाहिए</button>
          </div>
          <button className="small-btn" onClick={() => setVoiceFails(0)}>🔄 फिर से कोशिश कीजिए</button>
        </section>
      )}

      {/* Flow A — log a dose */}
      <section className="card">
        <h2>1️⃣ दवाई ले ली — दर्ज कीजिए</h2>
        <p className="hint">बोलिए: “मैंने बीपी की गोली ले ली” या “दवाई ले ली”</p>
        <button className="mic-btn" aria-label="दवाई दर्ज करने के लिए बोलिए" onClick={() => listen('dose', handleDoseSpeech)} disabled={listening === 'dose'}>
          {micLabel('dose', '🎤 बोलिए — दवाई ले ली')}
        </button>
        {awaitingDoseChoice && remaining.length > 0 && (
          <div className="question">
            <p>❓ कौन सी दवाई ली? नीचे से चुनिए — या नाम बोलिए:</p>
            <div className="share-row">
              {remaining.map((m) => (
                <button key={m.id} className="big-btn" onClick={() => chooseDose(m)}>{m.name} — {formatTimeHindi(m.time)}</button>
              ))}
            </div>
          </div>
        )}
        {pendingDose && (
          <div className="confirm">
            <p>क्या आपने <strong>{pendingDose.name}</strong> ले ली है?</p>
            <button className="big-btn yes" onClick={confirmDose}>✅ हाँ, सही है</button>
            <button className="big-btn no" onClick={() => { setPendingDose(null); say('ठीक है, दर्ज नहीं किया। फिर से बोलिए।') }}>❌ नहीं, गलत है</button>
          </div>
        )}
        {pendingTapDose && (
          <div className="confirm">
            <p>क्या आपने <strong>{pendingTapDose.name}</strong> ले ली है?</p>
            <button className="big-btn yes" onClick={confirmTapDose}>✅ हाँ, सही है</button>
            <button className="big-btn no" onClick={() => { setPendingTapDose(null); say('ठीक है, दर्ज नहीं किया।') }}>❌ नहीं, गलत है</button>
          </div>
        )}
        {lastLogged && (
          <p className="log-line">
            पिछली दवाई गलत दर्ज हो गई हो तो{' '}
            <button className="small-btn" onClick={undoLastDose}>↩ वापस लीजिए</button>
          </p>
        )}
      </section>

      {/* Flow B — what's left today */}
      <section className="card">
        <h2>2️⃣ आज की दवाई</h2>
        <p className="hint">बोलिए: “आज की कौन सी दवाई बची है?”</p>
        <button className="big-btn" onClick={handleRemaining}>📋 आज की दवाई बताइए</button>
        <button className="mic-btn secondary" aria-label="बची हुई दवाई पूछने के लिए बोलिए" onClick={() => listen('remaining', () => handleRemaining())} disabled={listening === 'remaining'}>
          {micLabel('remaining', '🎤 बोलिए — कौन सी दवाई बची है?')}
        </button>
        <button className="big-btn" onClick={() => { if (notifOn) { setNotifOn(false); say('सूचना बंद कर दी गई है — आवाज़ वाला रिमाइंडर चलता रहेगा।') } else { enableNotifications() } }}>
          {notifOn ? '🔔 सूचना चालू है — बंद कीजिए' : '🔔 सूचना चालू कीजिए'}
        </button>
        {meds.length === 0 ? (
          <p className="hint">सूची में कोई दवाई नहीं है — नीचे से एक दवाई जोड़िए।</p>
        ) : (
          <ul className="med-list">
            {meds.map((m) => {
              const taken = takenIds.has(m.id)
              return (
                <li key={m.id} className={taken ? 'taken' : 'pending'}>
                  <span><strong>{m.name}</strong> — {formatTimeHindi(m.time)} {m.note ? `(${m.note})` : ''}</span>
                  {taken
                    ? <span className="status">✅ ली गई ({todayLog[m.id]})</span>
                    : (
                      <span className="med-actions">
                        <button className="small-btn" onClick={() => requestTapDose(m)}>ले ली ✓</button>
                        <button className="small-btn danger" aria-label={`${m.name} हटाइए`} onClick={() => { if (window.confirm(`${m.name} सूची से हटानी है?`)) deleteMed(m) }}>हटाइए</button>
                      </span>
                    )}
                </li>
              )
            })}
          </ul>
        )}
        {missed.length > 0 && (
          <p className="missed">⏰ छूटी हुई दवाई: {missed.map((m) => m.name).join(', ')} — कृपया ध्यान दीजिए।</p>
        )}
      </section>

      {/* Flow C — symptom intake */}
      <section className="card">
        <h2>3️⃣ तबीयत बताइए</h2>
        <p className="hint">बोलिए: “मुझे बुखार है” या “सिर में दर्द है” — ऐप {SYMPTOMS.length} लक्षण समझता है</p>
        <button className="mic-btn" aria-label="लक्षण बताने के लिए बोलिए" onClick={() => listen('symptom', handleSymptomSpeech)} disabled={listening === 'symptom'}>
          {micLabel('symptom', '🎤 बोलिए — तबीयत बताइए')}
        </button>
        <div className="type-fallback">
          <input
            type="text"
            value={symptomText}
            onChange={(e) => setSymptomText(e.target.value)}
            placeholder="यहाँ लिखिए: मुझे बुखार है"
            aria-label="लक्षण लिखिए"
          />
          <button className="big-btn" onClick={() => { if (symptomText.trim()) { setHeard(symptomText.trim()); handleSymptomSpeech(symptomText.trim()); setSymptomText('') } }}>
            भेजिए
          </button>
        </div>

        {symptomQuestion && (
          <div className="question">
            <p>❓ {symptomQuestion}</p>
            <button className="mic-btn secondary" aria-label="सवाल का जवाब बोलकर दीजिए" onClick={() => listen('symptom', handleSymptomSpeech)} disabled={listening === 'symptom'}>
              {micLabel('symptom', '🎤 बोलिए — जवाब दीजिए')}
            </button>
          </div>
        )}

        {pendingSymptom && pendingSymptom.symptoms.length > 0 && (
          <div className="summary pending-summary">
            <h3>📝 क्या यह सही है?</h3>
            <p><strong>लक्षण:</strong> {symptomLabels(pendingSymptom.symptoms)}</p>
            <p><strong>कब से:</strong> {pendingSymptom.since || 'बताया नहीं'}</p>
            <p><strong>कितना तेज़:</strong> {pendingSymptom.severity || 'बताई नहीं'}</p>
            <p className="hint">सही होने पर ही यह दर्ज होगा — गलत हो तो “नहीं” बोलिए या दबाइए।</p>
            <div className="share-row">
              <button className="big-btn yes" onClick={confirmSymptom}>✅ हाँ, सही है</button>
              <button className="big-btn no" onClick={() => { setPendingSymptom(null); say('ठीक है, यह सारांश हट गया। कृपया लक्षण फिर से बोलिए।') }}>❌ नहीं, गलत है</button>
            </div>
          </div>
        )}

        {symptom && symptom.symptoms.length > 0 && (
          <div className="summary">
            <h3>📝 लक्षण सारांश — दर्ज हो गया</h3>
            <p><strong>लक्षण:</strong> {symptomLabels(symptom.symptoms)}</p>
            <p><strong>कब से:</strong> {symptom.since || 'बताया नहीं'}</p>
            <p><strong>कितना तेज़:</strong> {symptom.severity || 'बताई नहीं'}</p>
            <p className="general-advice">💧 सामान्य सलाह: पानी पीजिए, आराम कीजिए। यह निदान या इलाज नहीं है — डॉक्टर से सलाह लें।</p>
            {symptom.redFlag && (
              <p className="red-flag" role="alert">🚨 कृपया तुरंत परिवार को सूचित करें! यह लक्षण गंभीर हो सकता है — तुरंत मदद लीजिए।</p>
            )}
            <pre className="summary-text">{confirmedSummaryText}</pre>
            <div className="share-row">
              <button className="big-btn yes" onClick={shareSummary}>📤 शेयर कीजिए</button>
              <button className="big-btn" onClick={copySummary}>{copied ? '✅ कॉपी हो गया' : '📋 कॉपी कीजिए'}</button>
            </div>
          </div>
        )}
      </section>

      {/* Evening check-in */}
      <section className="card">
        <h2>🌆 शाम की जाँच — आज कैसा रहा?</h2>
        <p className="hint">बोलिए: “आज अच्छा रहा” — या नीचे एक बटन दबाइए</p>
        <button className="mic-btn secondary" aria-label="शाम की जाँच के लिए बोलिए" onClick={() => listen('checkin', handleCheckinSpeech)} disabled={listening === 'checkin'}>
          {micLabel('checkin', '🎤 बोलिए — आज कैसा रहा?')}
        </button>
        <div className="share-row">
          <button className="big-btn yes" onClick={() => recordCheckin('accha')}>😊 अच्छा</button>
          <button className="big-btn" onClick={() => recordCheckin('theek')}>😐 ठीक-ठाक</button>
          <button className="big-btn no" onClick={() => recordCheckin('kharab')}>😟 खराब</button>
        </div>
        {todaysCheckin && (
          <p className="log-line">आज की जाँच दर्ज है: <strong>{MOOD_LABELS[todaysCheckin.mood]}</strong> ({todaysCheckin.time})</p>
        )}
      </section>

      {/* Family alerts */}
      <section className="card">
        <h2>🚨 परिवार के लिए अलर्ट</h2>
        <p className="hint">लाल निशान या छूटी हुई दवाई पर यहाँ अलर्ट बनता है। इसे शेयर करके परिवार को बताइए — इस ऐप में SMS नहीं है, अलर्ट शेयर से ही परिवार तक पहुँचता है।</p>
        {alerts.length === 0 ? (
          <p className="log-line">अभी कोई अलर्ट नहीं है।</p>
        ) : (
          <ul className="med-list">
            {alerts.slice(0, 5).map((a) => (
              <li key={a.id} className="pending">
                <span><strong>{a.time}</strong> — {a.text}</span>
                <span className="med-actions">
                  {a.status === 'pending' && <button className="small-btn" onClick={() => shareAlert(a)}>📤 परिवार को बताइए</button>}
                  {a.status === 'shared' && <button className="small-btn" onClick={() => markAlertAcknowledged(a.id)}>✅ परिवार ने देख लिया</button>}
                  {a.status === 'acknowledged' && <span className="status">✅ परिवार ने देखा{a.acknowledgedAt ? ` — ${formatTimeHindi(a.acknowledgedAt)}` : ''}</span>}
                  {a.status === 'shared' && <span className="status">📤 भेजा गया</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {pendingAlerts.length > 0 && (
          <p className="missed">{pendingAlerts.length} अलर्ट अभी परिवार को नहीं बताया गया है।</p>
        )}
      </section>

      {/* Add medicine */}
      <section className="card">
        <h2>➕ नई दवाई जोड़िए</h2>
        <p className="hint">बोलिए: “विटामिन की गोली रात 9 बजे जोड़ो” — समय न बोलें तो ऐप पूछेगा, अंदाज़ा नहीं लगाएगा</p>
        <button className="mic-btn secondary" aria-label="नई दवाई जोड़ने के लिए बोलिए" onClick={() => listen('addmed', handleAddMedSpeech)} disabled={listening === 'addmed'}>
          {micLabel('addmed', '🎤 बोलिए — दवाई जोड़िए')}
        </button>
        {pendingMed && (
          <div className="confirm">
            <p>क्या <strong>{pendingMed.name}</strong>{pendingMed.time ? ` — ${formatTimeHindi(pendingMed.time)}` : ' — समय बताइए'} जोड़नी है?</p>
            {pendingMed.time ? (
              <>
                <button className="big-btn yes" onClick={confirmAddMed}>✅ हाँ, सही है</button>
                <button className="big-btn no" onClick={() => { setPendingMed(null); say('ठीक है, दवाई नहीं जोड़ी गई।') }}>❌ नहीं, गलत है</button>
              </>
            ) : (
              <button className="mic-btn secondary" aria-label="दवाई का समय बोलिए" onClick={() => listen('addmed', handleAddMedSpeech)} disabled={listening === 'addmed'}>
                {micLabel('addmed', '🎤 बोलिए — समय बताइए')}
              </button>
            )}
          </div>
        )}
        <div className="type-fallback">
          <input type="text" value={newMedName} onChange={(e) => setNewMedName(e.target.value)} placeholder="दवाई का नाम" aria-label="दवाई का नाम" />
          <input type="time" value={newMedTime} onChange={(e) => setNewMedTime(e.target.value)} aria-label="समय" />
          <button className="big-btn" onClick={() => newMedName.trim() && addMed(newMedName.trim(), newMedTime)}>जोड़िए</button>
        </div>
      </section>

      {/* Dose log */}
      <section className="card">
        <h2>📅 आज का हिसाब ({new Date().toLocaleDateString('hi-IN')})</h2>
        <p className="log-line">✅ ली गई: {takenIds.size} / {meds.length}</p>
        <p className="log-line">⏳ बची हुई: {remaining.length}</p>
        {meds.map((m) => (
          <p key={m.id} className="log-line">
            {takenIds.has(m.id)
              ? (`✅ ${m.name} — ${todayLog[m.id]} बजे ली`)
              : (`⬜ ${m.name} — ${formatTimeHindi(m.time)}`)}
          </p>
        ))}
        <button
          className="small-btn danger"
          onClick={() => { if (window.confirm('क्या आज का हिसाब मिटाना है?')) { const next = { ...log, [key]: {} }; if (saveJSON(KEYS.log, next)) { setLog(next); setLastLogged(null); say('आज का हिसाब मिटा दिया गया है।') } } }}
        >
          आज का हिसाब मिटाइए
        </button>
      </section>

      <footer className="footer">
        <p>बोलसेहत — कोई खाता नहीं, कोई कुंजी नहीं। आपकी जानकारी सिर्फ़ आपके इसी ब्राउज़र में रहती है, कहीं नहीं भेजी जाती। आवाज़ पहचानने के लिए Chrome आपकी आवाज़ Google की सेवा को भेजता है — ऐप खुद कोई आवाज़ कहीं नहीं भेजता।</p>
        <p>यह ऐप डॉक्टर की जगह नहीं लेता। गंभीर लक्षण पर तुरंत परिवार या डॉक्टर से संपर्क करें।</p>
        <p><button className="small-btn danger" onClick={wipeAllData}>🗑 मेरी सारी जानकारी मिटाइए</button></p>
        <p>आवाज़: {voiceStatus() === 'hindi' ? 'हिंदी आवाज़ तैयार है' : voiceStatus() === 'fallback' ? 'हिंदी आवाज़ नहीं मिली — ब्राउज़र की डिफ़ॉल्ट आवाज़ इस्तेमाल होगी' : 'आवाज़ जवाब (TTS) इस ब्राउज़र में नहीं है'}</p>
      </footer>
    </div>
  )
}
