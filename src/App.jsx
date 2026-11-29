import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import {
  SYMPTOMS,
  parseSymptom,
  parseTimeFromSpeech,
  parseYesNo,
  extractMedName,
  findMedBySpeech,
  normalizeMedName,
  mergeSymptomDraft,
  isStopCommand,
} from './lib/parseHindi.js'
import {
  parseSymptomEn,
  parseYesNoEn,
  parseTimeEn,
  extractMedNameEn,
} from './lib/parseEnglish.js'
import {
  t,
  localeFor,
  formatTimeFor,
  medDisplayName,
  medNoteDisplay,
  symptomLabelsFor,
  moodLabelFor,
  moodAckFor,
  translateSince,
  translateSeverity,
  alertDisplayText,
  capSpokenNames,
} from './lib/i18n.js'
import {
  KEYS,
  loadMeds,
  isSeedMedId,
  todayKey,
  isValidLog,
  isValidSymptom,
  isValidCheckins,
  isValidAlerts,
  isValidReminded,
  isValidTimeString,
  loadJSON,
  saveJSON,
  normalizeLog,
  pruneLog,
  pruneCheckins,
  pruneAlerts,
  pruneSymptom,
  stampAlerts,
  clearAllStoredData,
  newMedId,
  corruptKeys,
} from './lib/storage.js'
import { SR, srSupported, speak, warmVoices, voiceStatus, isSpeaking } from './lib/speech.js'
import { loopNext, LOOP_STATES, resumeDecision } from './lib/loop.js'
import { notifSupported, requestNotificationPermission, fireNotification } from './lib/notifications.js'
import { weeklyAckSummary, weeklyVoiceShare } from './lib/alerts.js'
import { pendingQuestionText } from './lib/pendingQuestion.js'
import { resolveCheckin } from './lib/checkin.js'

export default function App() {
  const [lang, setLang] = useState(() => loadJSON(KEYS.lang, 'hi', (v) => v === 'hi' || v === 'en'))
  const [meds, setMeds] = useState(() => loadMeds())
  const [log, setLog] = useState(() => pruneLog(normalizeLog(loadJSON(KEYS.log, {}, isValidLog))))
  const [symptom, setSymptom] = useState(() => pruneSymptom(loadJSON(KEYS.symptom, null, isValidSymptom)))
  const [checkins, setCheckins] = useState(() => pruneCheckins(loadJSON(KEYS.checkins, {}, isValidCheckins)))
  const [alerts, setAlerts] = useState(() => pruneAlerts(stampAlerts(loadJSON(KEYS.alerts, [], isValidAlerts))))
  const [onboarded, setOnboarded] = useState(() => loadJSON(KEYS.onboarded, false, (v) => typeof v === 'boolean'))
  const [reminded, setReminded] = useState(() => loadJSON(KEYS.reminded, { date: '', ids: [] }, isValidReminded))
  const [now, setNow] = useState(() => new Date())
  const [listening, setListening] = useState(null) // 'dose' | 'symptom' | 'addmed' | 'remaining' | 'checkin' | null
  const [loopLive, setLoopLive] = useState(false) // auto-listen loop live (listening, speaking, or waiting)
  const [openSection, setOpenSection] = useState('dose')
  const [heard, setHeard] = useState('')
  const [message, setMessage] = useState(() => t(lang, 'greeting'))
  const [saveFailed, setSaveFailed] = useState(false)
  // A stored blob was damaged on load (see corruptKeys in storage.js):
  // the banner says so, and the persist effect below must not overwrite
  // the damaged blob with fallback data.
  const [dataDamaged, setDataDamaged] = useState(() => corruptKeys.size > 0)
  const [pendingDose, setPendingDose] = useState(null)
  const [pendingTapDose, setPendingTapDose] = useState(null)
  const [pendingSymptom, setPendingSymptom] = useState(null) // confirmed summary awaiting yes/no
  const [symptomDraft, setSymptomDraft] = useState(null) // unconfirmed interim — NEVER persisted
  const [pendingMed, setPendingMed] = useState(null) // { name, time|null } awaiting confirmation/time
  const [pendingCheckin, setPendingCheckin] = useState(null) // { mood } awaiting confirmation
  const [pendingDelete, setPendingDelete] = useState(null) // medicine awaiting in-app delete confirm
  const [pendingWipe, setPendingWipe] = useState(false)
  const [pendingWipe2, setPendingWipe2] = useState(false) // irreversible erase takes a second confirm
  const [pendingClearLog, setPendingClearLog] = useState(false)
  const [notifExplain, setNotifExplain] = useState(false)
  // Symptom clarifying question, stored as a STRING KEY (not rendered
  // text) so it re-renders in the active language after a toggle.
  const [symptomQuestion, setSymptomQuestion] = useState('')
  const [awaitingAnswer, setAwaitingAnswer] = useState(null) // 'since' | 'severity' | 'kal' | null
  const [symptomText, setSymptomText] = useState('')
  const [newMedName, setNewMedName] = useState('')
  const [newMedTime, setNewMedTime] = useState('') // empty on purpose: never a silent 08:00 default
  const [copied, setCopied] = useState(false)
  const [lastLogged, setLastLogged] = useState(null) // { medId, time } — for undo
  const [awaitingDoseChoice, setAwaitingDoseChoice] = useState(false)
  const [voiceFails, setVoiceFails] = useState(0)
  const [listenLeft, setListenLeft] = useState(20) // seconds left in the 20 s silence timeout, shown while listening
  const [showAllAlerts, setShowAllAlerts] = useState(false)
  const [notifOn, setNotifOn] = useState(() => loadJSON(KEYS.notif, false, (v) => typeof v === 'boolean'))
  const recogRef = useRef(null)
  const listenTimerRef = useRef(null)
  const listenCountdownRef = useRef(null)
  const resumeTimerRef = useRef(null)
  const resumeAttemptsRef = useRef(0)
  const copyTimerRef = useRef(null)
  const sessionIdRef = useRef(0)
  const loopStateRef = useRef(LOOP_STATES.IDLE)
  const loopModeRef = useRef(null) // conversation mode to resume after TTS
  const listeningRef = useRef(false)
  const voiceFailsRef = useRef(0)
  const lastSavedRef = useRef({})

  // Language helpers (all user-facing text goes through t()).
  const L = (key, vars) => t(lang, key, vars)
  const dispName = (m) => medDisplayName(m, lang)
  const dispNote = (m) => medNoteDisplay(m, lang)
  const fmtTime = (hhmm) => formatTimeFor(lang, hhmm)
  const fmtDate = (d) => d.toLocaleDateString(localeFor(lang))
  // Spoken lists cap at 5 names so a 100-medicine day does not become a
  // minutes-long announcement; the rest are counted, not read out.
  const capSpoken = (names) => capSpokenNames(names, lang)
  const labelsFor = (list) => symptomLabelsFor(list, lang)
  const sinceText = (s) => translateSince(s, lang)
  const severityText = (s) => translateSeverity(s, lang)
  const moodLabel = (mood) => moodLabelFor(lang, mood)
  // Render an alert in the ACTIVE language (see alertDisplayText):
  // alerts store structured i18n params, not frozen display text.
  const alertText = (a) => alertDisplayText(a, lang, meds)
  const entryTime = (entry) => (entry && typeof entry === 'object' ? entry.time : entry)

  // Dispatch parsing by active language. Hindi keeps its Hinglish
  // tolerance (parseSymptom already accepts "fever"/"BP"); yes/no and
  // mood fall back to the other language so a stray "haan"/"yes" still
  // answers a confirmation instead of stalling it.
  const parseSymptomFor = (text) => (lang === 'en' ? parseSymptomEn(text) : parseSymptom(text))
  const parseYesNoFor = (text) => {
    const primary = lang === 'en' ? parseYesNoEn(text) : parseYesNo(text)
    if (primary) return primary
    return lang === 'en' ? parseYesNo(text) : parseYesNoEn(text)
  }
  const parseTimeFor = (text) => (lang === 'en' ? parseTimeEn(text) : parseTimeFromSpeech(text))
  const extractMedNameFor = (text) => (lang === 'en' ? extractMedNameEn(text) : extractMedName(text))

  // Find a medicine by spoken name in EITHER language's display name, so
  // "BP tablet" works in Hindi mode and "बीपी की गोली" in English mode.
  function findMed(text) {
    const asActive = meds.map((m) => ({ ...m, name: dispName(m) }))
    const hit = findMedBySpeech(asActive, text)
    if (hit) return meds.find((m) => m.id === hit.id)
    const other = lang === 'en' ? 'hi' : 'en'
    const asOther = meds.map((m) => ({ ...m, name: medDisplayName(m, other) }))
    const hit2 = findMedBySpeech(asOther, text)
    if (hit2) return meds.find((m) => m.id === hit2.id)
    return undefined
  }

  // Save one key, but only when its serialized value actually changed
  // since the last save (kills the 9-writes-per-dose amplification).
  // Direct pre-saves in writeDose/addMed/recordCheckin go through here
  // too, so the persist effect below then skips the already-saved key.
  function saveKey(key, value) {
    const json = JSON.stringify(value)
    if (lastSavedRef.current[key] === json) return true
    const ok = saveJSON(key, value)
    if (ok) lastSavedRef.current[key] = json
    return ok
  }

  // Persist (surface save failures instead of silently swallowing them).
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => {
    // A key loaded from DAMAGED storage must not be overwritten with
    // fallback data on mount: mark the fallback as already-saved, so
    // this first persist is a no-op for that key and only a real user
    // change (which differs from the recorded JSON) saves it later.
    const currentByKey = {
      [KEYS.meds]: meds,
      [KEYS.log]: log,
      [KEYS.symptom]: symptom,
      [KEYS.checkins]: checkins,
      [KEYS.alerts]: alerts,
      [KEYS.onboarded]: onboarded,
      [KEYS.reminded]: reminded,
      [KEYS.notif]: notifOn,
      [KEYS.lang]: lang,
    }
    for (const k of corruptKeys) {
      if (!(k in lastSavedRef.current)) lastSavedRef.current[k] = JSON.stringify(currentByKey[k])
    }
    // Evaluated as an array so one failed save cannot short-circuit the rest.
    const results = [
      saveKey(KEYS.meds, meds),
      saveKey(KEYS.log, log),
      saveKey(KEYS.symptom, symptom),
      saveKey(KEYS.checkins, checkins),
      saveKey(KEYS.alerts, alerts),
      saveKey(KEYS.onboarded, onboarded),
      saveKey(KEYS.reminded, reminded),
      saveKey(KEYS.notif, notifOn),
      saveKey(KEYS.lang, lang)
    ]
    const ok = results.every(Boolean)
    // setSaveFailed(!ok) is a no-op re-render when the value is unchanged.
    // oxlint-disable-next-line react/set-state-in-effect
    setSaveFailed(!ok)
  }, [meds, log, symptom, checkins, alerts, onboarded, reminded, notifOn, lang])

  // Keep <html lang> in sync so screen readers use the right language.
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  // Keep the failure-count ref in sync for the loop-resume guard.
  useEffect(() => {
    voiceFailsRef.current = voiceFails
  }, [voiceFails])

  // Warm up both TTS voices once; abort any live recognition on unmount.
  useEffect(() => {
    const cleanup = warmVoices()
    return () => {
      if (typeof cleanup === 'function') cleanup()
      if (recogRef.current) { try { recogRef.current.abort() } catch { /* ignore */ } }
      if (listenTimerRef.current) clearTimeout(listenTimerRef.current)
      if (listenCountdownRef.current) clearInterval(listenCountdownRef.current)
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current)
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  // First run: speak the onboarding aloud (non-readers hear the four
  // steps) — the functional sections stay gated until "start" is tapped.
  const onboardSpokenRef = useRef(false)
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => {
    if (!onboarded && !onboardSpokenRef.current) {
      onboardSpokenRef.current = true
      say(L('onboardSpoken'))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // ---------- Auto-listen loop ----------
  // The loop state machine (src/lib/loop.js) decides; these refs carry it.
  function loopEvent(event) {
    const next = loopNext(loopStateRef.current, event)
    loopStateRef.current = next.state
    return next.action
  }

  function clearResumeTimer() {
    if (resumeTimerRef.current) { clearTimeout(resumeTimerRef.current); resumeTimerRef.current = null }
  }

  function clearListenCountdown() {
    if (listenCountdownRef.current) { clearInterval(listenCountdownRef.current); listenCountdownRef.current = null }
  }

  // Resume listening ~600ms after TTS ends, guarded: only if the loop is
  // still waiting, nothing is speaking or listening, and voice has not
  // failed twice (then the big tap buttons take over instead).
  function tryResume() {
    resumeTimerRef.current = null
    const mode = loopModeRef.current
    const decision = resumeDecision({
      mode,
      voiceFails: voiceFailsRef.current,
      state: loopStateRef.current,
      speaking: isSpeaking(),
      hasRecog: Boolean(recogRef.current),
      listening: listeningRef.current,
      attempts: resumeAttemptsRef.current
    })

    switch (decision) {
      case 'none':
        return
      case 'end':
        loopEvent({ type: 'stop' })
        loopModeRef.current = null
        setLoopLive(false)
        return
      case 'retry':
        resumeAttemptsRef.current++
        resumeTimerRef.current = setTimeout(tryResume, 500)
        return
      case 'end-message':
        // A newer utterance may have started while we were retrying (a
        // re-spoken question or a reminder cutting in): never cancel
        // live speech to announce the loop ended — give it a fresh
        // budget instead. The TTS fallback timer caps any utterance
        // at 30 s, so this cannot spin forever.
        if (isSpeaking() || listeningRef.current) {
          resumeAttemptsRef.current = 0
          resumeTimerRef.current = setTimeout(tryResume, 500)
          return
        }
        loopEvent({ type: 'stop' })
        loopModeRef.current = null
        setLoopLive(false)
        say(L('tapMicAgain'))
        return
      case 'listen':
        listen(mode, handlerForMode(mode))
        return
    }
  }
  function scheduleResume() {
    if (!loopModeRef.current) return
    if (voiceFailsRef.current >= 2 || loopStateRef.current !== LOOP_STATES.WAITING) {
      loopEvent({ type: 'stop' })
      loopModeRef.current = null
      setLoopLive(false)
      return
    }
    resumeAttemptsRef.current = 0
    clearResumeTimer()
    resumeTimerRef.current = setTimeout(tryResume, 600)
  }

  function say(text, langOverride) {
    const activeLang = langOverride || lang
    // A new utterance starts: the resume budget resets, so a question
    // re-spoken (or a reminder cutting in) is not cut short by retries
    // spent waiting on the utterance it replaced.
    resumeAttemptsRef.current = 0
    setMessage(text)
    speak(text, activeLang, () => {
      const action = loopEvent({ type: 'ttsEnd' })
      if (action === 'restart-listen') scheduleResume()
    })
  }

  function createAlert(kind, text, i18n) {
    const alert = {
      id: newMedId(),
      kind,
      text,
      // Structured i18n params re-render in the active language; `text`
      // stays as the legacy fallback for alerts created before this field.
      ...(i18n ? { i18n } : {}),
      time: new Date().toTimeString().slice(0, 5),
      status: 'pending',
      acknowledgedAt: null,
      createdAt: new Date().toISOString(),
    }
setAlerts((prev) => [alert, ...prev].slice(0, 100))
    return alert
  }

  function markAlertShared(alertId, via) {
    setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, status: 'shared', sharedVia: via || 'share' } : a)))
  }

  function markAlertAcknowledged(alertId) {
    // Acknowledgement is a status flag PLUS the time it was marked — on
    // THIS device, by whoever holds it. The label says exactly that.
    setAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, status: 'acknowledged', acknowledgedAt: new Date().toISOString() } : a)))
  }

  // Spoken dose reminders (app open only) + missed-dose alerts, once per dose.
  // No SMS/backend exists in this prototype: an alert is an on-screen record
  // the user shares with family via the share sheet — the deck says so.
  // All due reminders in one tick are spoken as ONE utterance (speak()
  // cancels the previous one, so speaking per-dose would swallow all but
  // the last). The notification body is generic — no medicine names, so
  // nothing health-related shows on the lock screen.
  useEffect(() => {
    if (meds.length === 0) return

    // Defer reminders if a voice conversation is live to avoid TTS being
    // transcribed as user speech and to avoid truncating an active reply.
    // The tick is deferred, not dropped; it will retry on the next minute.
    if (listeningRef.current || isSpeaking() || loopModeRef.current !== null) return

    const todayReminded = reminded.date === key ? reminded.ids : []
    const newlyReminded = []
    const dueNow = []
    const missedNow = []
    for (const m of meds) {
      const [h, mi] = m.time.split(':').map(Number)
      const due = h * 60 + mi
      if (takenIds.has(m.id) || todayReminded.includes(m.id)) continue
      if (nowMinutes >= due && nowMinutes < due + 15) {
        newlyReminded.push(m.id)
        dueNow.push(m)
        if (notifOn) fireNotification(L('notifTitle'), L('notifBodyGeneric'), `dose-${m.id}-${key}`)
      } else if (nowMinutes >= due + 15) {
        newlyReminded.push(m.id)
        const already = alerts.some((a) => a.kind === `missed:${m.id}:${key}`)
        if (!already) {
          // No demo-seed exception: the deck promises a dose 15 minutes
          // overdue creates an in-app alert — for every medicine.
          // oxlint-disable-next-line react/set-state-in-effect
          createAlert(`missed:${m.id}:${key}`, L('missedAlert', { name: dispName(m), time: fmtTime(m.time) }), { key: 'missedAlert', vars: { medId: m.id, time: m.time } })
          missedNow.push(m)
        }
      }
    }
    if (dueNow.length > 0) say(L('doseReminder', { name: capSpoken(dueNow.map((m) => dispName(m))) }))
    if (missedNow.length > 0) say(L('missedSpoken', { name: capSpoken(missedNow.map((m) => dispName(m))) }))
    if (newlyReminded.length > 0) {
      // Tick-driven reminder state: set once per dose, guarded by the
      // reminded list, so this cannot loop.
      // oxlint-disable-next-line react/set-state-in-effect
      setReminded({ date: key, ids: [...todayReminded, ...newlyReminded] })
    }
    // The data deps above are complete (meds, takenIds, reminded, alerts).
    // The render-scoped helpers (L, dispName, say, fmtTime) are intentionally
    // NOT deps: they are re-created every render, and including them would
    // re-run this tick effect on every render. Same suppression as the
    // confirmed-summary memo below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nowMinutes, key, notifOn, lang, meds, takenIds, reminded, alerts])

  function stopListening(silent) {
    clearResumeTimer()
    clearListenCountdown()
    if (listenTimerRef.current) { clearTimeout(listenTimerRef.current); listenTimerRef.current = null }
    if (recogRef.current) { try { recogRef.current.abort() } catch { /* ignore */ } }
    recogRef.current = null
    sessionIdRef.current += 1 // invalidate any in-flight session handlers
    setListening(null)
    listeningRef.current = false
    loopEvent({ type: 'stop' })
    loopModeRef.current = null
    setLoopLive(false)
    if (!silent) say(L('stopOk'))
  }

  // One consecutive-failure counter: +1 on a failed listen (no speech,
  // recognition error, timeout, or speech that matched nothing for the
  // current flow); reset on any successful listen (onresult) or when the
  // user taps a fallback button. At 2, the big-button fallback appears
  // and the auto-listen loop stops.
  function registerVoiceFail() {
    setVoiceFails((prev) => prev + 1)
  }

  function listen(mode, onResult) {
    if (!srSupported) {
      loopEvent({ type: 'stop' })
      loopModeRef.current = null
      setLoopLive(false)
      say(L('srUnsupportedSpoken'))
      return
    }
    clearResumeTimer()
    if (recogRef.current) { try { recogRef.current.abort() } catch { /* ignore */ } }
    if (listenTimerRef.current) clearTimeout(listenTimerRef.current)
    const recog = new SR()
    recog.lang = lang === 'en' ? 'en-IN' : 'hi-IN'
    recog.interimResults = false
    recog.maxAlternatives = 3
    const sessionId = ++sessionIdRef.current
    resumeAttemptsRef.current = 0
    recogRef.current = recog
    // 'remaining' is a one-shot query: it never joins the loop.
    loopModeRef.current = mode === 'remaining' ? null : mode
    setLoopLive(loopModeRef.current !== null)
    loopEvent({ type: 'start' })
    setListening(mode)
    listeningRef.current = true
    setHeard('')
    // No stuck listen: stop after 20 seconds with guidance, and end the loop.
    listenTimerRef.current = setTimeout(() => {
      if (recogRef.current === recog && sessionIdRef.current === sessionId) {
        stopListening(true)
        registerVoiceFail()
        say(L('tapMicAgain'))
      }
    }, 20000)
    // Listening countdown (seconds left of the 20 s timeout), shown on
    // screen so the user sees the timeout coming instead of being cut off.
    if (listenCountdownRef.current) clearInterval(listenCountdownRef.current)
    setListenLeft(20)
    listenCountdownRef.current = setInterval(() => setListenLeft((p) => Math.max(0, p - 1)), 1000)
    recog.onresult = (e) => {
      if (sessionIdRef.current !== sessionId) return
      if (listenTimerRef.current) { clearTimeout(listenTimerRef.current); listenTimerRef.current = null }
      clearListenCountdown()
      if (recogRef.current === recog) recogRef.current = null
      const best = e.results[0][0].transcript.trim()
      setHeard(best)
      setListening(null)
      listeningRef.current = false
      setVoiceFails(0)
      loopEvent({ type: 'heard' })
      // Spoken "रुकिए" / "stop" is a stop command in every flow (the
      // deck promises it): stop the loop instead of treating it as a
      // no-match (+1 toward the fallback).
      if (isStopCommand(best)) {
        stopListening(false)
        return
      }
      onResult(best)
    }
    recog.onerror = (event) => {
      if (sessionIdRef.current !== sessionId) return
      if (recogRef.current === recog) recogRef.current = null
      if (listenTimerRef.current) { clearTimeout(listenTimerRef.current); listenTimerRef.current = null }
      clearListenCountdown()
      setListening(null)
      listeningRef.current = false
      const err = event && event.error ? event.error : ''
      // 'aborted' is not a failed listen — it fires when we (or the user
      // tapping Stop) stop recognition on purpose. Early return, before
      // any message: otherwise it would overwrite the stop/timeout text.
      if (err === 'aborted') return
      if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture') {
        registerVoiceFail()
        loopEvent({ type: 'error', kind: 'hard' })
        loopModeRef.current = null
        setLoopLive(false)
      } else {
        registerVoiceFail()
        loopEvent({ type: 'error', kind: 'soft' })
      }
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        say(L('micDenied'))
      } else if (err === 'audio-capture') {
        say(L('micMissing'))
      } else if (err === 'network') {
        say(L('micNetwork'))
      } else if (err === 'language-not-supported') {
        say(L('micLangUnsupported'))
      } else {
        say(L('micGeneric'))
      }
    }
    recog.onend = () => {
      // Session-identity guard: only the current session may clear state.
      if (sessionIdRef.current !== sessionId) return
      if (recogRef.current === recog) recogRef.current = null
      if (listenTimerRef.current) { clearTimeout(listenTimerRef.current); listenTimerRef.current = null }
      clearListenCountdown()
      setListening(null)
      listeningRef.current = false
      // A session that ends with the loop still LISTENING produced no
      // result and no error (Chrome can end a session silently): treat
      // it as a soft failure so the loop gets a spoken retry instead of
      // stranding in LISTENING forever. One-shot queries ('remaining')
      // have no loop to strand, so they stay silent.
      if (loopStateRef.current === LOOP_STATES.LISTENING && loopModeRef.current) {
        registerVoiceFail()
        loopEvent({ type: 'error', kind: 'soft' })
        say(L('micGeneric'))
      }
    }
    try {
      recog.start()
    } catch {
      recogRef.current = null
      clearListenCountdown()
      setListening(null)
      listeningRef.current = false
      loopEvent({ type: 'stop' })
      loopModeRef.current = null
      setLoopLive(false)
      say(L('micStartFail'))
    }
  }

  // The handler a resumed listen uses for its mode.
  function handlerForMode(mode) {
    if (mode === 'dose') return handleDoseSpeech
    if (mode === 'symptom') return handleSymptomSpeech
    if (mode === 'addmed') return handleAddMedSpeech
    if (mode === 'checkin') return handleCheckinSpeech
    // 'remaining' never resumes (it is one-shot); any other unknown mode
    // is a programming error — fall back to the dose flow, never check-in.
    return handleDoseSpeech
  }

  // ---------- Dose logging (single helper; save failure is never announced as success) ----------
  function writeDose(med, source) {
    const time = new Date().toTimeString().slice(0, 5)
    const entry = { time, source: source || 'tap', createdAt: new Date().toISOString() }
    const next = { ...log, [key]: { ...(log[key] || {}), [med.id]: entry } }
    if (!saveKey(KEYS.log, next)) {
      say(L('saveFailDose'))
      return false
    }
    setLog(next)
    setLastLogged({ medId: med.id, time })
    return time
  }

  // Shared dose-removal for both undos (last-dose and per-dose): delete
  // the entry for today, save, and update state. Returns true on save.
  function removeDoseFromLog(medId) {
    const day = { ...(log[key] || {}) }
    delete day[medId]
    const next = { ...log, [key]: day }
    if (!saveKey(KEYS.log, next)) return false
    setLog(next)
    return true
  }

  function undoLastDose() {
    if (!lastLogged) return
    if (removeDoseFromLog(lastLogged.medId)) {
      setLastLogged(null)
      say(L('undoDone'))
    } else {
      say(L('undoFailed'))
    }
  }

  // Per-dose undo: every taken dose in the log view can be undone on its
  // own (the last-dose undo above stays too). Announced only on save success.
  function undoDose(medId) {
    const day = { ...(log[key] || {}) }
    if (!day[medId]) return
    const med = meds.find((m) => m.id === medId)
    if (removeDoseFromLog(medId)) {
      if (lastLogged && lastLogged.medId === medId) setLastLogged(null)
      say(L('undoDoseDone', { name: med ? dispName(med) : '' }))
    } else {
      say(L('undoFailed'))
    }
  }

  // ---------- Flow A: log a dose ----------
  function handleDoseSpeech(text) {
    // Awaiting a yes/no on a pending dose? Parse it as a command, never as a new dose.
    if (pendingDose) {
      const yn = parseYesNoFor(text)
      if (yn === 'yes') { confirmPendingDose('voice'); return }
      if (yn === 'no') {
        setPendingDose(null)
        setAwaitingDoseChoice(false)
        say(L('doseConfirmNo'))
        return
      }
      registerVoiceFail()
      say(L('doseSayYesNo'))
      return
    }
    if (pendingTapDose) {
      const yn = parseYesNoFor(text)
      if (yn === 'yes') { confirmPendingDose('voice'); return }
      if (yn === 'no') {
        setPendingTapDose(null)
        say(L('tapConfirmNo'))
        return
      }
      registerVoiceFail()
      say(L('tapSayYesNo'))
      return
    }
    let med = findMed(text)
    // Bare "took my medicine" with no name: never guess the first remaining dose.
    const bareTaken = lang === 'en'
      ? /\b(took|taken)\b|\bhad it\b/i.test(text)
      : /ले ली|ली है|खा ली/.test(text)
    if (!med && bareTaken) {
      if (remaining.length === 1) {
        med = remaining[0]
      } else if (remaining.length > 1) {
        setAwaitingDoseChoice(true)
        const names = capSpoken(remaining.map((m) => dispName(m)))
        say(L('doseWhichOne', { names }))
        return
      } else {
        say(L('allDosesDone'))
        return
      }
    }
    if (!med) {
      registerVoiceFail()
      say(L('doseNotUnderstood'))
      return
    }
    setAwaitingDoseChoice(false)
    if (takenIds.has(med.id)) {
      say(L('doseAlreadyTaken', { name: dispName(med) }))
      return
    }
    setPendingDose(med)
    say(L('doseConfirmAsk', { name: dispName(med) }))
  }

  // One canonical dose confirm: whichever pending (voice read-back or
  // tap) is set, confirm it. The two old handlers differed only in
  // which state they cleared and which message they spoke.
  function confirmPendingDose(source) {
    const med = pendingDose || pendingTapDose
    if (!med) return
    const wasTap = !pendingDose && Boolean(pendingTapDose)
    // Same guard as the voice path: a tap confirm must never overwrite
    // a dose already logged (e.g. by voice) for the same medicine.
    if (takenIds.has(med.id)) {
      setPendingDose(null)
      setPendingTapDose(null)
      say(L('doseAlreadyTaken', { name: dispName(med) }))
      return
    }
    setPendingDose(null)
    setPendingTapDose(null)
    const time = writeDose(med, source)
    if (time) say(wasTap ? L('tapDoseLogged', { name: dispName(med) }) : L('doseLogged', { name: dispName(med), time: fmtTime(time) }))
  }

  function requestTapDose(med) {
    if (takenIds.has(med.id)) return
    setAwaitingDoseChoice(false)
    setPendingTapDose(med)
    say(L('tapDoseAsk', { name: dispName(med) }))
  }

  function deleteMed(med) {
    const next = meds.filter((x) => x.id !== med.id)
    if (!saveKey(KEYS.meds, next)) {
      say(L('deleteMedSaveFail'))
      return
    }
    setMeds(next)
    if (pendingDose && pendingDose.id === med.id) setPendingDose(null)
    if (pendingTapDose && pendingTapDose.id === med.id) setPendingTapDose(null)
    say(L('medRemoved', { name: dispName(med) }))
  }

  // ---------- Flow B: what's left today ----------
  function handleRemaining() {
    if (meds.length === 0) {
      say(L('noMedsSpoken'))
      return
    }
    if (remaining.length === 0) {
      say(L('allDoneCongrats'))
      return
    }
    const names = capSpoken(remaining.map((m) => `${dispName(m)} — ${fmtTime(m.time)}`))
    say(L('remainingList', { names }))
  }

  // ---------- Flow C: symptom intake ----------
  // The draft holds clarifying-question intermediates. It is NEVER written
  // into the confirmed `symptom` state or localStorage — only
  // confirmSymptom() does that, after the user says yes. Rejecting clears
  // the draft AND any interim, so nothing unconfirmed can be shared.
  function processSymptomText(text, previous) {
    const parsed = parseSymptomFor(text)
    const merged = mergeSymptomDraft(previous, parsed)
    if (merged.symptoms.length === 0) {
      registerVoiceFail()
      say(L('symptomNotUnderstood'))
      return
    }
    // "कल" (Hindi only) means yesterday AND tomorrow — ask, never guess.
    if (parsed.kalAmbiguous && awaitingAnswer !== 'kal' && !merged.since) {
      setSymptomDraft(merged)
      setAwaitingAnswer('kal')
      setSymptomQuestion('kalQuestion')
      say(L('kalQuestion'))
      return
    }
    if (awaitingAnswer === 'kal') {
      const past = lang === 'en'
        ? /yesterday/i.test(text)
        : /बीता|पिछला|गया|हुआ|बीत/.test(text)
      const future = lang === 'en'
        ? /tomorrow/i.test(text)
        : /आने|अगला|आने वाला/.test(text)
      if (past) {
        merged.since = lang === 'en' ? 'since yesterday' : 'कल से'
      } else if (future) {
        say(L('kalFuture'))
        setSymptomDraft(merged)
        setSymptomQuestion('kalSinceQuestion')
        setAwaitingAnswer('since')
        return
      } else {
        // Answer did not resolve कल — ask the since question directly.
        setSymptomDraft(merged)
        setAwaitingAnswer('since')
        setSymptomQuestion('sinceQuestion')
        say(L('sinceQuestion'))
        return
      }
    }
    // At most two clarifying questions (since, then severity). Re-ask instead
    // of falling through with a missing answer.
    if (!merged.since && awaitingAnswer !== 'severity') {
      setSymptomDraft(merged)
      setAwaitingAnswer('since')
      setSymptomQuestion('sinceQuestion')
      say(L('sinceQuestion'))
      return
    }
    if (awaitingAnswer === 'since' && !merged.since) {
      // Severity-only reply to the since question: ask since again.
      setSymptomDraft(merged)
      setSymptomQuestion('sinceQuestion')
      say(L('sinceUnclear'))
      return
    }
    // Severity is asked whenever it is missing — not only as a follow-up
    // to a since-answer (old bug: "दो दिन से बुखार है" was confirmed
    // with severity never asked).
    if (!merged.severity) {
      setSymptomDraft(merged)
      setAwaitingAnswer('severity')
      setSymptomQuestion('severityQuestion')
      say(awaitingAnswer === 'severity' ? L('severityUnclear') : L('severityQuestion'))
      return
    }
    // All questions done: show a PENDING summary and ask for confirmation.
    // Nothing is recorded, shared or copied until the user says yes.
    setAwaitingAnswer(null)
    setSymptomQuestion('')
    setPendingSymptom(merged)
    const names = labelsFor(merged.symptoms)
    const sincePart = merged.since ? `, ${sinceText(merged.since)}` : ''
    const severityPart = merged.severity ? `, ${severityText(merged.severity)}` : ''
    say(L('symptomConfirm', { labels: names, sincePart, severityPart }))
  }

  function handleSymptomSpeech(text) {
    // Confirming a pending symptom summary? yes/no is a command here.
    if (pendingSymptom) {
      const yn = parseYesNoFor(text)
      if (yn === 'yes') { confirmSymptom(); return }
      if (yn === 'no') {
        setPendingSymptom(null)
        setSymptomDraft(null)
        setAwaitingAnswer(null)
        setSymptomQuestion('')
        say(L('symptomConfirmNo'))
        return
      }
      registerVoiceFail()
      say(L('symptomConfirmAskYesNo'))
      return
    }
    if (awaitingAnswer) processSymptomText(text, symptomDraft)
    else processSymptomText(text, null)
  }

  function confirmSymptom() {
    if (!pendingSymptom) return
    const merged = { ...pendingSymptom, date: key }
    setPendingSymptom(null)
    setSymptomDraft(null)
    setSymptom(merged)
    if (merged.redFlag) {
      const sincePart = merged.since ? `, ${sinceText(merged.since)}` : ''
      const severityPart = merged.severity ? `, ${severityText(merged.severity)}` : ''
      createAlert('red-flag', L('redFlagAlert', { labels: labelsFor(merged.symptoms), sincePart, severityPart }), { key: 'redFlagAlert', vars: { symptomKeys: merged.symptoms.map((s) => s.key), since: merged.since || '', severity: merged.severity || '' } })
      say(L('symptomSavedRed'))
    } else {
      say(L('symptomSaved'))
    }
  }

  const confirmedSummaryText = useMemo(() => {
    if (!symptom || symptom.symptoms.length === 0) return ''
    return [
      L('summaryTitle'),
      L('summaryDate', { date: fmtDate(symptom.date ? new Date(`${symptom.date}T00:00:00`) : now) }),
      L('summarySymptoms', { labels: labelsFor(symptom.symptoms) }),
      L('summarySince', { since: symptom.since ? sinceText(symptom.since) : L('notToldSince') }),
      L('summarySeverity', { severity: symptom.severity ? severityText(symptom.severity) : L('notToldSeverity') }),
      symptom.redFlag ? L('summaryRed') : '',
      L('summaryNote'),
    ].filter(Boolean).join('\n')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symptom, lang, now])

  async function copySummary() {
    if (!symptom) return
    try {
      await navigator.clipboard.writeText(confirmedSummaryText)
      setCopied(true)
      say(L('summaryCopied'))
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopied(false), 3000)
    } catch {
      say(L('summaryCopyFail'))
    }
  }

  async function shareSummary() {
    if (!symptom) return
    if (navigator.share) {
      try {
        await navigator.share({ title: L('summaryTitle'), text: confirmedSummaryText })
      } catch { /* user cancelled the share sheet — do nothing, never copy */ }
      return
    }
    copySummary()
  }

  function shareAlert(alert) {
    const text = L('alertShareText', { date: fmtDate(new Date()), time: fmtTime(alert.time), text: alertText(alert) })
    const done = (via) => markAlertShared(alert.id, via)
    if (navigator.share) {
      navigator.share({ title: L('alertShareTitle'), text }).then(() => done('share')).catch(() => { /* cancelled */ })
    } else {
      navigator.clipboard.writeText(text).then(() => {
        done('copy')
        say(L('alertCopied'))
      }).catch(() => {
        say(L('alertCopyFail'))
      })
    }
  }

  // Per-dose share: medicine name + time taken today + date, active language.
  function shareDose(med) {
    const entry = todayLog[med.id]
    if (!entry) return
    const text = L('doseShareText', { date: fmtDate(new Date()), name: dispName(med), time: fmtTime(entryTime(entry)) })
    if (navigator.share) {
      navigator.share({ title: L('doseShareTitle'), text }).catch(() => { /* cancelled */ })
    } else {
      navigator.clipboard.writeText(text).then(() => {
        say(L('doseShareCopied'))
      }).catch(() => {
        say(L('doseShareCopyFail'))
      })
    }
  }

  // ---------- Add medicine ----------
  function handleAddMedSpeech(text) {
    // Awaiting a time for a pending medicine?
    if (pendingMed && !pendingMed.time) {
      const time = parseTimeFor(text)
      if (!time) {
        say(L('addMedAskTime', { name: pendingMed.name }))
        return
      }
      setPendingMed({ name: pendingMed.name, time })
      say(L('addMedConfirm', { name: pendingMed.name, time: fmtTime(time) }))
      return
    }
    // Confirming a pending medicine?
    if (pendingMed && pendingMed.time) {
      const yn = parseYesNoFor(text)
      if (yn === 'yes') { confirmAddMed(); return }
      if (yn === 'no') {
        setPendingMed(null)
        say(L('addMedNo'))
        return
      }
      registerVoiceFail()
      say(L('addMedConfirmAsk'))
      return
    }
    const time = parseTimeFor(text)
    const name = extractMedNameFor(text)
    if (!name) {
      registerVoiceFail()
      say(L('addMedNotUnderstood'))
      return
    }
    if (!time) {
      // Never silently default to 08:00 — ask for the time.
      setPendingMed({ name, time: null })
      say(L('addMedAskTime2', { name }))
      return
    }
    setPendingMed({ name, time })
    say(L('addMedConfirm', { name, time: fmtTime(time) }))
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
    // Empty/invalid time is rejected, never stored and never announced
    // as success (an empty time used to wipe the whole list on reload).
    if (!isValidTimeString(time)) {
      say(L('addMedInvalidTime'))
      return
    }
    if (meds.some((m) => normalizeMedName(m.name) === normalizeMedName(trimmed))) {
      say(L('addMedExists', { name: trimmed }))
      return
    }
    const med = { id: newMedId(), name: trimmed, time, note: '' }
    const next = [...meds, med]
    if (!saveKey(KEYS.meds, next)) {
      say(L('addMedSaveFail'))
      return
    }
    setMeds(next)
    setNewMedName('')
    setNewMedTime('')
    say(L('addMedAdded', { name: dispName(med), time: fmtTime(time) }))
  }

  // ---------- Evening check-in (gated on confirmation, like everything else) ----------
  function askCheckin(mood) {
    const question = todaysCheckin
      ? L('checkinReplaceAsk', { old: moodLabel(todaysCheckin.mood), mood: moodLabel(mood) })
      : L('checkinConfirmAsk', { mood: moodLabel(mood) })
    setPendingCheckin({ mood })
    say(question)
  }

  function recordCheckin(mood) {
    const next = { ...checkins, [key]: { mood, time: new Date().toTimeString().slice(0, 5) } }
    if (!saveKey(KEYS.checkins, next)) {
      say(L('checkinSaveFail'))
      return
    }
    setCheckins(next)
    if (mood === 'kharab') {
      createAlert('checkin-kharab', L('checkinKharabAlert', { date: fmtDate(new Date()) }), { key: 'checkinKharabAlert', vars: { date: key } })
    }
    say(moodAckFor(lang, mood))
  }

  function handleCheckinSpeech(text) {
    // The decision is pure (src/lib/checkin.js) so it is unit-tested;
    // this function only performs the side effects.
    const r = resolveCheckin(text, lang, pendingCheckin)
    if (r.action === 'confirm') {
      const { mood } = pendingCheckin
      setPendingCheckin(null)
      recordCheckin(mood)
      return
    }
    if (r.action === 'cancel') {
      setPendingCheckin(null)
      say(L('tapConfirmNo'))
      return
    }
    if (r.action === 'ask') {
      askCheckin(r.mood)
      return
    }
    registerVoiceFail()
    say(r.wasPending ? L('tapSayYesNo') : L('checkinNotUnderstood'))
  }

  // ---------- Notifications (browser, opt-in) ----------
  // Ask permission from a tap only, and only AFTER the in-app explanation
  // (notifications arrive only while the app is open; they show on the
  // lock screen, with a generic body that names no medicine). Denied /
  // unsupported / error → the app simply stays on spoken reminders.
  async function enableNotifications() {
    if (!notifSupported()) {
      say(L('notifUnsupported'))
      return
    }
    const perm = await requestNotificationPermission()
    if (perm === 'granted') {
      setNotifOn(true)
      say(L('notifEnabled'))
    } else {
      setNotifOn(false)
      say(L('notifDenied'))
    }
  }

  // ---------- Voice-failure fallback (after 2 failed tries) ----------
  // yes / no answers whatever confirmation is pending; with nothing
  // pending, yes means "yes, I took a medicine" and opens the dose choice.
  // Priority matches pendingQuestion.js: symptom first, then dose.
  // A Yes tapped during a symptom clarifying question answers the
  // question (re-asks it, with its tap buttons on screen) — it never
  // opens a dose confirm for a medicine never taken.
  function fallbackYes() {
    setVoiceFails(0)
    if (pendingSymptom) { confirmSymptom(); return }
    if (awaitingAnswer && symptomQuestion) { say(L(symptomQuestion)); return }
    if (pendingDose) { confirmPendingDose('tap'); return }
    if (pendingTapDose) { confirmPendingDose('tap'); return }
    if (pendingMed && pendingMed.time) { confirmAddMed(); return }
    if (pendingMed && !pendingMed.time) { say(L('addMedAskTime', { name: pendingMed.name })); return }
    if (pendingCheckin) {
      const { mood } = pendingCheckin
      setPendingCheckin(null)
      recordCheckin(mood)
      return
    }
    if (pendingDelete) {
      const med = pendingDelete
      setPendingDelete(null)
      deleteMed(med)
      return
    }
    if (remaining.length === 0) {
      say(L('allDosesDone'))
      return
    }
    if (remaining.length === 1) { chooseDose(remaining[0]); return }
    setAwaitingDoseChoice(true)
    say(L('fallbackWhichOne', { names: capSpoken(remaining.map((m) => dispName(m))) }))
  }

  function fallbackNo() {
    setVoiceFails(0)
    if (pendingSymptom) {
      setPendingSymptom(null)
      setSymptomDraft(null)
      setAwaitingAnswer(null)
      setSymptomQuestion('')
      say(L('symptomConfirmNo'))
      return
    }
    // "No" to a clarifying question cancels the symptom intake — it is
    // not a yes/no question, so there is nothing to refuse.
    if (awaitingAnswer) {
      setSymptomDraft(null)
      setAwaitingAnswer(null)
      setSymptomQuestion('')
      say(L('symptomConfirmNo'))
      return
    }
    if (pendingDose) { setPendingDose(null); setAwaitingDoseChoice(false); say(L('tapConfirmNo')); return }
    if (pendingTapDose) { setPendingTapDose(null); say(L('tapConfirmNo')); return }
    if (pendingMed) { setPendingMed(null); say(L('addMedNo')); return }
    if (pendingCheckin) { setPendingCheckin(null); say(L('tapConfirmNo')); return }
    if (pendingDelete) { setPendingDelete(null); say(L('tapConfirmNo')); return }
    say(L('fallbackNoPending'))
  }

  // "I need help" does something real: it creates a family alert. The tap
  // itself is the confirmation to record — but sharing stays a tap: the
  // alert appears below with its own share button, never auto-opened.
  function fallbackHelp() {
    setVoiceFails(0)
    createAlert('help', L('fallbackHelpAlert'), { key: 'fallbackHelpAlert', vars: {} })
    say(L('fallbackHelpCreated'))
  }

  // Pick a remaining dose from the big buttons (bare "took my medicine" choice):
  // still asks for confirmation — nothing is ever logged unconfirmed.
  function chooseDose(med) {
    if (takenIds.has(med.id)) {
      setAwaitingDoseChoice(false)
      say(L('doseAlreadyTaken', { name: dispName(med) }))
      return
    }
    setAwaitingDoseChoice(false)
    setPendingDose(med)
    say(L('doseConfirmAsk', { name: dispName(med) }))
  }

  // ---------- Wipe everything (in-app confirm — no native dialog) ----------
  // Storage is cleared AND every piece of state is emptied — the medicine
  // list is genuinely empty afterwards (no demo seeds come back: the
  // persist effect re-saves the empty list, so a reload stays empty too).
  function wipeAllData() {
    clearAllStoredData()
    setMeds([])
    setLog({})
    setSymptom(null)
    setSymptomDraft(null)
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
    setPendingCheckin(null)
    setPendingDelete(null)
    setSymptomQuestion('')
    setAwaitingAnswer(null)
    setAwaitingDoseChoice(false)
    setVoiceFails(0)
    setHeard('')
    setNewMedName('')
    setNewMedTime('')
    setSymptomText('')
    setPendingWipe(false)
    setPendingWipe2(false)
    say(L('wipeDone'))
  }

  function clearTodayLog() {
    const next = { ...log, [key]: {} }
    if (saveKey(KEYS.log, next)) {
      setLog(next)
      setLastLogged(null)
      say(L('clearLogDone'))
    } else {
      say(L('undoFailed'))
    }
    setPendingClearLog(false)
  }

  // ---------- Language switch ----------
  function switchLanguage() {
    const next = lang === 'hi' ? 'en' : 'hi'
    setLang(next)
    // Abort any in-flight recognition WITHOUT killing the loop: do NOT
    // call stopListening() here — it clears loopModeRef and sends 'stop'.
    // Bumping sessionIdRef makes the aborted session's onerror/onend
    // handlers early-return on their session-identity guard.
    if (listenTimerRef.current) { clearTimeout(listenTimerRef.current); listenTimerRef.current = null }
    if (recogRef.current) { try { recogRef.current.abort() } catch { /* ignore */ } }
    recogRef.current = null
    sessionIdRef.current += 1
    clearResumeTimer()
    setListening(null)
    listeningRef.current = false
    // The re-spoken question is a reply, so the machine must be in
    // SPEAKING for say()'s ttsEnd to restart the loop. 'heard' moves
    // LISTENING → SPEAKING and is a no-op from any other state.
    loopEvent({ type: 'heard' })
    say(pendingQuestionText({ pendingSymptom, symptomQuestion, pendingDose, pendingTapDose, pendingMed, pendingCheckin, todaysCheckin, pendingDelete, awaitingDoseChoice, remaining }, next), next)
  }

  const micLabel = (mode, label) => (listening === mode ? L('listeningMic') : label)
  const todaysCheckin = checkins[key]
  const pendingAlerts = alerts.filter((a) => a.status === 'pending')
  const weekAck = weeklyAckSummary(alerts, now)
  const weekVoice = weeklyVoiceShare(log, meds, now)
  const hasSeedMeds = meds.some((m) => isSeedMedId(m.id))
  // voiceStatus() once per render (not three times in one expression).
  const voiceNow = voiceStatus(lang)

  return (
    <div className="app">
      <header className="header">
        <h1>🩺 बोलसेहत</h1>
        <p className="tagline">{L('tagline')}</p>
        <div className="header-actions">
          <button className="lang-btn" onClick={switchLanguage} aria-label={lang === 'hi' ? L('langToggleAriaEn') : L('langToggleAriaHi')}>
            🌐 {lang === 'hi' ? L('langToggleToEnglish') : L('langToggleToHindi')}
          </button>
          <button className="help-btn" onClick={() => setOnboarded(false)} aria-label={L('helpBtnAria')}>{L('helpBtn')}</button>
        </div>
      </header>

      {!srSupported && (
        <div className="warning" role="alert">
          {L('srUnsupported')}
        </div>
      )}

      {saveFailed && (
        <div className="warning" role="alert">
          {L('saveFailed')}
        </div>
      )}

      {dataDamaged && (
        <div className="warning" role="alert">
          {L('dataDamaged')}{' '}
          <button className="small-btn" onClick={() => setDataDamaged(false)}>{L('dataDamagedDismiss')}</button>
        </div>
      )}

      {!onboarded && (
        <section className="card onboard">
          <h2>{L('onboardTitle')}</h2>
          <p className="hint">{L('onboardHint')}</p>
          <p className="log-line">{L('onboardStep1')}</p>
          <p className="log-line">{L('onboardStep2')}</p>
          <p className="log-line">{L('onboardStep3')}</p>
          <p className="log-line">{L('onboardStep4')}</p>
          <p className="log-line">{L('onboardAutoListen')}</p>
          <div className="privacy-box">
            <h3>{L('onboardPrivacyTitle')}</h3>
            <ul>
              <li>{L('onboardPrivacy1')}</li>
              <li>{L('onboardPrivacy2')}</li>
              <li>{L('onboardPrivacy3')}</li>
              <li>{L('onboardPrivacy4')}</li>
            </ul>
            <p>{L('onboardSharedDevice')}</p>
          </div>
          <button className="big-btn yes" onClick={() => setOnboarded(true)}>{L('onboardStart')}</button>
          <button className="small-btn" onClick={() => say(L('onboardSpoken'))}>{L('onboardHearAgain')}</button>
        </section>
      )}

      {/* What the app heard / said — always on screen, very large */}
      <section className="spoken" aria-live="polite">
        <p className="spoken-label">{L('spokenLabel')}</p>
        <p className="spoken-text">{message}</p>
        {heard && <p className="heard">{L('heardPrefix')} “{heard}”</p>}
        {listening && (
          <p className="listening">{L('listeningText')} {L('listeningCountdown', { seconds: listenLeft })}</p>
        )}
        {(loopLive || listening) && (
          <button className="stop-btn" onClick={() => stopListening(false)}>{L('stopBtn')}</button>
        )}
      </section>

      {/* Functional sections stay gated until the first-run onboarding
          is dismissed — the box above is an introduction, not a consent
          form the app ignores. */}
      {onboarded && (<>
      {voiceFails >= 2 && (
        <section className="card fallback" role="alert">
          <h2>{L('fallbackTitle')}</h2>
          <p className="hint">{L('fallbackHint')}</p>
          <div className="share-row">
            <button className="big-btn yes" onClick={fallbackYes}>{L('fallbackYes')}</button>
            <button className="big-btn no" onClick={fallbackNo}>{L('fallbackNo')}</button>
            <button className="big-btn" onClick={fallbackHelp}>{L('fallbackHelp')}</button>
          </div>
          <button className="small-btn" onClick={() => setVoiceFails(0)}>{L('fallbackRetry')}</button>
        </section>
      )}

      {/* Flow A — log a dose */}
      <section className="card">
        <div className="section-head">
          <h2>{L('doseTitle')}</h2>
          <button className="mic-btn" aria-label={L('doseMicAria')} onClick={() => { setOpenSection('dose'); listen('dose', handleDoseSpeech) }} disabled={listening === 'dose'}>
            {micLabel('dose', L('doseMic'))}
          </button>
          <button className="section-toggle" onClick={() => setOpenSection(openSection === 'dose' ? null : 'dose')} aria-expanded={openSection === 'dose'} aria-label={L('sectionToggleAria', { section: L('doseTitle') })}>{openSection === 'dose' ? '▾' : '▸'}</button>
        </div>
        {openSection === 'dose' && (
          <>
            <p className="hint">{L('doseHint')}</p>
        {awaitingDoseChoice && remaining.length > 0 && (
          <div className="question">
            <p>{L('doseChoiceQ')}</p>
            <div className="share-row">
              {remaining.map((m) => (
                <button key={m.id} className="big-btn" onClick={() => chooseDose(m)}>{dispName(m)} — {fmtTime(m.time)}</button>
              ))}
            </div>
          </div>
        )}
        {pendingDose && (
          <div className="confirm">
            <p>{L('confirmDoseBefore')}<strong>{dispName(pendingDose)}</strong>{L('confirmDoseAfter')}</p>
            <button className="big-btn yes" onClick={() => confirmPendingDose('tap')}>{L('yesCorrect')}</button>
            <button className="big-btn no" onClick={() => { setPendingDose(null); say(L('doseConfirmNoTap')) }}>{L('noWrong')}</button>
          </div>
        )}
        {pendingTapDose && (
          <div className="confirm">
            <p>{L('confirmDoseBefore')}<strong>{dispName(pendingTapDose)}</strong>{L('confirmDoseAfter')}</p>
            <button className="big-btn yes" onClick={() => confirmPendingDose('tap')}>{L('yesCorrect')}</button>
            <button className="big-btn no" onClick={() => { setPendingTapDose(null); say(L('tapConfirmNo')) }}>{L('noWrong')}</button>
          </div>
        )}
        {lastLogged && (
          <p className="log-line">
            {L('undoPrefix')}{' '}
            <button className="small-btn" onClick={undoLastDose}>{L('undoBtn')}</button>
          </p>
        )}
        {meds.length === 0 ? (
          <p className="hint">{L('noMeds')}</p>
        ) : (
          <ul className="med-list">
            {meds.map((m) => {
              const taken = takenIds.has(m.id)
              return (
                <li key={m.id} className={`med-item ${taken ? 'taken' : 'pending'}`}>
                  <div className="med-main">
                    <span><strong>{dispName(m)}</strong>{isSeedMedId(m.id) ? ` ${L('demoTag')}` : ''} — {fmtTime(m.time)} {dispNote(m) ? `(${dispNote(m)})` : ''}</span>
                    {taken
                      ? <span className="status">{L('takenStatus', { time: fmtTime(entryTime(todayLog[m.id])) })}</span>
                      : <button className="small-btn" onClick={() => requestTapDose(m)}>{L('takeBtn')}</button>}
                  </div>
                  {!taken && (
                    <div className="med-delete-row">
                      <button className="small-btn danger" aria-label={L('removeAria', { name: dispName(m) })} onClick={() => setPendingDelete(m)}>{L('removeBtn')}</button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {hasSeedMeds && (
          <p className="hint">{L('seedDemoNote')}</p>
        )}
        {pendingDelete && (
          <div className="confirm">
            <p>{L('deleteMedAsk', { name: dispName(pendingDelete) })}</p>
            <button className="big-btn yes" onClick={() => { const med = pendingDelete; setPendingDelete(null); deleteMed(med) }}>{L('fallbackYes')}</button>
            <button className="big-btn no" onClick={() => { setPendingDelete(null); say(L('tapConfirmNo')) }}>{L('fallbackNo')}</button>
          </div>
        )}
          </>
        )}
      </section>

      {/* Flow B — what's left today */}
      <section className="card">
        <div className="section-head">
          <h2>{L('remainingTitle')}</h2>
          <button className="mic-btn secondary" aria-label={L('remainingMicAria')} onClick={() => { setOpenSection('remaining'); listen('remaining', () => handleRemaining()) }} disabled={listening === 'remaining'}>
            {micLabel('remaining', L('remainingMic'))}
          </button>
          <button className="section-toggle" onClick={() => setOpenSection(openSection === 'remaining' ? null : 'remaining')} aria-expanded={openSection === 'remaining'} aria-label={L('sectionToggleAria', { section: L('remainingTitle') })}>{openSection === 'remaining' ? '▾' : '▸'}</button>
        </div>
        {openSection === 'remaining' && (
          <>
            <p className="hint">{L('remainingHint')}</p>
            <button className="big-btn" onClick={handleRemaining}>{L('remainingBtn')}</button>
        <button className="big-btn" onClick={() => { if (notifOn) { setNotifOn(false); say(L('notifOff')) } else { setNotifExplain(true) } }}>
          {notifOn ? L('notifOnBtn') : L('notifOffBtn')}
        </button>
        {notifExplain && !notifOn && (
          <div className="confirm">
            <p>{L('notifExplain')}</p>
            <button className="big-btn yes" onClick={() => { setNotifExplain(false); enableNotifications() }}>{L('notifExplainUnderstand')}</button>
            <button className="big-btn no" onClick={() => setNotifExplain(false)}>{L('notifExplainCancel')}</button>
          </div>
        )}
        {missed.length > 0 && (
          <p className="missed">{L('missedText', { names: capSpoken(missed.map((m) => dispName(m))) })}</p>
        )}
          </>
        )}
      </section>

      {/* Flow C — symptom intake */}
      <section className="card">
        <div className="section-head">
          <h2>{L('symptomTitle')}</h2>
          <button className="mic-btn" aria-label={L('symptomMicAria')} onClick={() => { setOpenSection('symptom'); listen('symptom', handleSymptomSpeech) }} disabled={listening === 'symptom'}>
            {micLabel('symptom', L('symptomMic'))}
          </button>
          <button className="section-toggle" onClick={() => setOpenSection(openSection === 'symptom' ? null : 'symptom')} aria-expanded={openSection === 'symptom'} aria-label={L('sectionToggleAria', { section: L('symptomTitle') })}>{openSection === 'symptom' ? '▾' : '▸'}</button>
        </div>
        {openSection === 'symptom' && (
          <>
            <p className="hint">{L('symptomHint', { count: SYMPTOMS.length })}</p>
        <div className="type-fallback">
          <input
            type="text"
            value={symptomText}
            onChange={(e) => setSymptomText(e.target.value)}
            placeholder={L('symptomInputPlaceholder')}
            aria-label={L('symptomInputAria')}
            maxLength={100}
          />
          <button className="big-btn" onClick={() => { if (symptomText.trim()) { setHeard(symptomText.trim()); handleSymptomSpeech(symptomText.trim()); setSymptomText('') } }}>
            {L('symptomSendBtn')}
          </button>
        </div>

        {symptomQuestion && (
          <div className="question">
            <p>❓ {L(symptomQuestion)}</p>
            {awaitingAnswer === 'since' && (
              <div className="share-row">
                <button className="big-btn" onClick={() => handleSymptomSpeech(L('ansSinceToday'))}>{L('ansSinceToday')}</button>
                <button className="big-btn" onClick={() => handleSymptomSpeech(L('ansSinceYesterday'))}>{L('ansSinceYesterday')}</button>
                <button className="big-btn" onClick={() => handleSymptomSpeech(L('ansSince2Days'))}>{L('ansSince2Days')}</button>
                <button className="big-btn" onClick={() => handleSymptomSpeech(L('ansSince1Week'))}>{L('ansSince1Week')}</button>
              </div>
            )}
            {awaitingAnswer === 'kal' && (
              <div className="share-row">
                <button className="big-btn" onClick={() => handleSymptomSpeech(L('ansKalPast'))}>{L('ansKalPast')}</button>
                <button className="big-btn" onClick={() => handleSymptomSpeech(L('ansKalFuture'))}>{L('ansKalFuture')}</button>
              </div>
            )}
            {awaitingAnswer === 'severity' && (
              <div className="share-row">
                <button className="big-btn mood-btn-accha" onClick={() => handleSymptomSpeech(L('ansSeverityMild'))}>{L('ansSeverityMild')}</button>
                <button className="big-btn mood-btn-theek" onClick={() => handleSymptomSpeech(L('ansSeverityMedium'))}>{L('ansSeverityMedium')}</button>
                <button className="big-btn mood-btn-kharab" onClick={() => handleSymptomSpeech(L('ansSeverityStrong'))}>{L('ansSeverityStrong')}</button>
              </div>
            )}
            <button className="mic-btn secondary" aria-label={L('symptomAnswerMicAria')} onClick={() => listen('symptom', handleSymptomSpeech)} disabled={listening === 'symptom'}>
              {micLabel('symptom', L('symptomAnswerMic'))}
            </button>
          </div>
        )}

        {pendingSymptom && pendingSymptom.symptoms.length > 0 && (
          <div className="summary pending-summary">
            <h3>{L('pendingSummaryTitle')}</h3>
            <p><strong>{L('summarySymptomLabel')}</strong> {labelsFor(pendingSymptom.symptoms)}</p>
            <p><strong>{L('summarySinceLabel')}</strong> {pendingSymptom.since ? sinceText(pendingSymptom.since) : L('notToldSince')}</p>
            <p><strong>{L('summarySeverityLabel')}</strong> {pendingSymptom.severity ? severityText(pendingSymptom.severity) : L('notToldSeverity')}</p>
            <p className="hint">{L('pendingHint')}</p>
            <div className="share-row">
              <button className="big-btn yes" onClick={confirmSymptom}>{L('yesCorrect')}</button>
              <button className="big-btn no" onClick={() => { setPendingSymptom(null); setSymptomDraft(null); setAwaitingAnswer(null); setSymptomQuestion(''); say(L('symptomConfirmNo')) }}>{L('noWrong')}</button>
            </div>
          </div>
        )}

        {symptom && symptom.symptoms.length > 0 && (
          <div className="summary">
            <h3>{L('confirmedTitle')}</h3>
            <p><strong>{L('summarySymptomLabel')}</strong> {labelsFor(symptom.symptoms)}</p>
            <p><strong>{L('summarySinceLabel')}</strong> {symptom.since ? sinceText(symptom.since) : L('notToldSince')}</p>
            <p><strong>{L('summarySeverityLabel')}</strong> {symptom.severity ? severityText(symptom.severity) : L('notToldSeverity')}</p>
            <p className="general-advice">{L('generalAdvice')}</p>
            {symptom.redFlag && (
              <p className="red-flag" role="alert">{L('redFlagBanner')}</p>
            )}
            <pre className="summary-text">{confirmedSummaryText}</pre>
            <div className="share-row">
              <button className="big-btn yes" onClick={shareSummary}>{L('shareBtn')}</button>
              <button className="big-btn" onClick={copySummary}>{copied ? L('copiedBtn') : L('copyBtn')}</button>
            </div>
          </div>
        )}
          </>
        )}
      </section>

      {/* Evening check-in */}
      <section className="card">
        <div className="section-head">
          <h2>{L('checkinTitle')}</h2>
          <button className="mic-btn secondary" aria-label={L('checkinMicAria')} onClick={() => { setOpenSection('checkin'); listen('checkin', handleCheckinSpeech) }} disabled={listening === 'checkin'}>
            {micLabel('checkin', L('checkinMic'))}
          </button>
          <button className="section-toggle" onClick={() => setOpenSection(openSection === 'checkin' ? null : 'checkin')} aria-expanded={openSection === 'checkin'} aria-label={L('sectionToggleAria', { section: L('checkinTitle') })}>{openSection === 'checkin' ? '▾' : '▸'}</button>
        </div>
        {openSection === 'checkin' && (
          <>
            <p className="hint">{L('checkinHint')}</p>
        <div className="share-row">
          <button className="big-btn mood-btn-accha" onClick={() => askCheckin('accha')}>😊 {L('moodLabelAccha')}</button>
          <button className="big-btn mood-btn-theek" onClick={() => askCheckin('theek')}>😐 {L('moodLabelTheek')}</button>
          <button className="big-btn mood-btn-kharab" onClick={() => askCheckin('kharab')}>😟 {L('moodLabelKharab')}</button>
        </div>
        {pendingCheckin && (
          <div className="confirm">
            <p>{todaysCheckin ? L('checkinReplaceAsk', { old: moodLabel(todaysCheckin.mood), mood: moodLabel(pendingCheckin.mood) }) : L('checkinConfirmAsk', { mood: moodLabel(pendingCheckin.mood) })}</p>
            <button className="big-btn yes" onClick={() => { const { mood } = pendingCheckin; setPendingCheckin(null); recordCheckin(mood) }}>{L('fallbackYes')}</button>
            <button className="big-btn no" onClick={() => { setPendingCheckin(null); say(L('tapConfirmNo')) }}>{L('fallbackNo')}</button>
          </div>
        )}
        {todaysCheckin && (
          <p className="log-line">{L('checkinLogged')} <strong>{moodLabel(todaysCheckin.mood)}</strong> ({fmtTime(todaysCheckin.time)})</p>
        )}
          </>
        )}
      </section>

      {/* Family alerts */}
      <section className="card">
        <div className="section-head">
          <h2>{L('alertsTitle')}</h2>
          {pendingAlerts.length > 0 && <span className="alert-badge">{pendingAlerts.length}</span>}
          <button className="section-toggle" onClick={() => setOpenSection(openSection === 'alerts' ? null : 'alerts')} aria-expanded={openSection === 'alerts'} aria-label={L('sectionToggleAria', { section: L('alertsTitle') })}>{openSection === 'alerts' ? '▾' : '▸'}</button>
        </div>
        {openSection === 'alerts' && (
          <>
            <p className="hint">{L('alertsHint')}</p>
            {weekAck.total > 0 ? (
              <p className="log-line">{L('weekAckSummary', { total: weekAck.total, within10: weekAck.within10, pct: weekAck.pct })}</p>
            ) : (
              <p className="log-line">{L('weekAckNone')}</p>
            )}
        {alerts.length === 0 ? (
          <p className="log-line">{L('alertsEmpty')}</p>
        ) : (
          <ul className="med-list">
            {alerts.slice(0, showAllAlerts ? alerts.length : 5).map((a) => (
              <li key={a.id} className="pending">
                <span><strong>{fmtTime(a.time)}</strong> — {alertText(a)}</span>
                <span className="med-actions">
                  {a.status === 'pending' && <button className="small-btn" onClick={() => shareAlert(a)}>{L('alertShareBtn')}</button>}
                  {a.status === 'shared' && <button className="small-btn" onClick={() => markAlertAcknowledged(a.id)}>{L('alertMarkSeenBtn')}</button>}
                  {a.status === 'acknowledged' && <span className="status">{L('alertSeenStatus')}{a.acknowledgedAt ? ` — ${fmtTime(a.acknowledgedAt)}` : ''}</span>}
                  {a.status === 'shared' && <span className="status">{a.sharedVia === 'copy' ? L('alertCopiedStatus') : L('alertSentStatus')}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {alerts.length > 5 && (
          <p className="log-line">
            {L('alertsShowing', { shown: showAllAlerts ? alerts.length : 5, total: alerts.length })}{' '}
            <button className="small-btn" onClick={() => setShowAllAlerts(!showAllAlerts)}>{showAllAlerts ? L('alertsShowLess') : L('alertsShowAll')}</button>
          </p>
        )}
        {pendingAlerts.length > 0 && (
          <p className="missed">{pendingAlerts.length === 1 ? L('alertsPendingOne') : L('alertsPendingMany', { count: pendingAlerts.length })}</p>
        )}
          </>
        )}
      </section>

      {/* Add medicine */}
      <section className="card">
        <div className="section-head">
          <h2>{L('addTitle')}</h2>
          <button className="mic-btn secondary" aria-label={L('addMicAria')} onClick={() => { setOpenSection('addmed'); listen('addmed', handleAddMedSpeech) }} disabled={listening === 'addmed'}>
            {micLabel('addmed', L('addMic'))}
          </button>
          <button className="section-toggle" onClick={() => setOpenSection(openSection === 'addmed' ? null : 'addmed')} aria-expanded={openSection === 'addmed'} aria-label={L('sectionToggleAria', { section: L('addTitle') })}>{openSection === 'addmed' ? '▾' : '▸'}</button>
        </div>
        {openSection === 'addmed' && (
          <>
            <p className="hint">{L('addHint')}</p>
        {pendingMed && (
          <div className="confirm">
            <p>{L('addConfirmBefore')}<strong>{pendingMed.name}</strong>{pendingMed.time ? ` — ${fmtTime(pendingMed.time)}` : L('addConfirmNoTime')}{L('addConfirmAfter')}</p>
            {pendingMed.time ? (
              <>
                <button className="big-btn yes" onClick={confirmAddMed}>{L('yesCorrect')}</button>
                <button className="big-btn no" onClick={() => { setPendingMed(null); say(L('addMedNo')) }}>{L('noWrong')}</button>
              </>
            ) : (
              <button className="mic-btn secondary" aria-label={L('addTimeMicAria')} onClick={() => listen('addmed', handleAddMedSpeech)} disabled={listening === 'addmed'}>
                {micLabel('addmed', L('addTimeMic'))}
              </button>
            )}
          </div>
        )}
        <div className="type-fallback">
          <input type="text" value={newMedName} onChange={(e) => setNewMedName(e.target.value)} placeholder={L('addNamePlaceholder')} aria-label={L('addNameAria')} maxLength={100} />
          <label htmlFor="add-time">{L('addTimeLabel')}</label>
          <input id="add-time" type="time" value={newMedTime} onChange={(e) => setNewMedTime(e.target.value)} aria-label={L('addTimeAria')} required />
          <span className="hint">{L('addTimeChipsLabel')}</span>
          <button className="small-btn" onClick={() => setNewMedTime('08:00')}>{fmtTime('08:00')}</button>
          <button className="small-btn" onClick={() => setNewMedTime('14:00')}>{fmtTime('14:00')}</button>
          <button className="small-btn" onClick={() => setNewMedTime('21:00')}>{fmtTime('21:00')}</button>
          <button className="big-btn" disabled={!newMedName.trim() || !newMedTime} onClick={() => { if (newMedName.trim() && newMedTime) setPendingMed({ name: newMedName.trim(), time: newMedTime }) }}>{L('addBtn')}</button>
        </div>
          </>
        )}
      </section>

      {/* Dose log */}
      <section className="card">
        <div className="section-head">
          <h2>{L('logTitle', { date: fmtDate(now) })}</h2>
          <button className="section-toggle" onClick={() => setOpenSection(openSection === 'log' ? null : 'log')} aria-expanded={openSection === 'log'} aria-label={L('sectionToggleAria', { section: L('logTitle') })}>{openSection === 'log' ? '▾' : '▸'}</button>
        </div>
        {openSection === 'log' && (
          <>
            <p className="log-line">{L('logTaken', { taken: takenIds.size, total: meds.length })}</p>
        <p className="log-line">{L('logRemaining', { remaining: remaining.length })}</p>
        {weekVoice && (<p className="log-line">{L('weekVoiceShare', { voice: weekVoice.voice, scheduled: weekVoice.scheduled, pct: weekVoice.pct })}</p>)}
        {meds.map((m) => {
          const taken = takenIds.has(m.id)
          return (
            <p key={m.id} className="log-line">
              {taken
                ? L('logTakenLine', { name: dispName(m), time: fmtTime(entryTime(todayLog[m.id])) })
                : L('logPendingLine', { name: dispName(m), time: fmtTime(m.time) })}
              {taken && (
                <span className="med-actions">
                  <button className="small-btn" onClick={() => shareDose(m)}>{L('shareBtn')}</button>
                  <button className="small-btn" onClick={() => undoDose(m.id)}>{L('undoDoseBtn')}</button>
                </span>
              )}
            </p>
          )
        })}
        <button className="small-btn danger" onClick={() => setPendingClearLog(true)}>
          {L('clearLogBtn')}
        </button>
        {pendingClearLog && (
          <div className="confirm">
            <p>{L('clearLogConfirmAsk')}</p>
            <button className="big-btn yes" onClick={clearTodayLog}>{L('fallbackYes')}</button>
            <button className="big-btn no" onClick={() => setPendingClearLog(false)}>{L('fallbackNo')}</button>
          </div>
        )}
          </>
        )}
      </section>

      <footer className="footer">
        <p>{L('footerPrivacy')}</p>
        <p>{L('footerMedical')}</p>
        <p>{L('footerSharedDevice')}</p>
        <p><b>{L('footerPrototype')}</b></p>
        <p><button className="small-btn danger" onClick={() => setPendingWipe(true)}>{L('wipeBtn')}</button></p>
        {pendingWipe && (
          <div className="confirm">
            <p>{L('wipeConfirmAsk')}</p>
            <button className="big-btn yes" onClick={() => { setPendingWipe(false); setPendingWipe2(true) }}>{L('fallbackYes')}</button>
            <button className="big-btn no" onClick={() => setPendingWipe(false)}>{L('fallbackNo')}</button>
          </div>
        )}
        {pendingWipe2 && (
          <div className="confirm">
            <p>{L('wipeConfirmAsk2')}</p>
            <button className="big-btn yes" onClick={wipeAllData}>{L('fallbackYes')}</button>
            <button className="big-btn no" onClick={() => setPendingWipe2(false)}>{L('fallbackNo')}</button>
          </div>
        )}
        <p>{L('voicePrefix')}{voiceNow === 'hindi' || voiceNow === 'english' ? L('voiceReady') : voiceNow === 'fallback' ? L('voiceFallback') : L('voiceNone')}</p>
      </footer>
      </>)}
    </div>
  )
}
