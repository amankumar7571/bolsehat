import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import {
  SYMPTOMS,
  parseSymptom,
  parseTimeFromSpeech,
  periodDefaultTime,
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
  medSpokenName,
  medNoteDisplay,
  symptomLabelsFor,
  capSymptomLabels,
  moodLabelFor,
  moodAckFor,
  translateSince,
  translateSeverity,
  alertDisplayText,
  capSpokenNames,
  capUtterance,
} from './lib/i18n.js'
import {
  KEYS,
  loadMeds,
  isSeedMedId,
  todayKey,
  loadSymptom,
  isValidReminded,
  isValidTimeString,
  loadJSON,
  loadSalvaged,
  saveJSON,
  normalizeLog,
  normalizeCheckins,
  sanitizeAlerts,
  pruneLog,
  pruneCheckins,
  pruneAlerts,
  pruneSymptom,
  stampAlerts,
  clearAllStoredData,
  newMedId,
  corruptKeys,
  CONSENT_VERSION,
  isValidConsent,
  normalizeConsent,
} from './lib/storage.js'
import { SR, srSupported, speak, warmVoices, voiceStatus, isSpeaking } from './lib/speech.js'
import { loopNext, LOOP_STATES, resumeDecision, turnFailsAfter } from './lib/loop.js'
import { notifSupported, requestNotificationPermission, fireNotification } from './lib/notifications.js'
import { weeklyAckSummary, weeklyVoiceShare, firstWeekVoiceShare, capAlerts } from './lib/alerts.js'
import { pendingQuestionText } from './lib/pendingQuestion.js'
import { resolveCheckin } from './lib/checkin.js'
import { pickBestAlternative, fuzzyMatchMedName } from './lib/alternatives.js'
import { parseWithFallback } from './lib/parseShared.js'
import { answerGeneralQuestion } from './lib/questions.js'
import { decideRetryKind, GRACE_MS } from './lib/retry.js'
import { silentRestartDecision } from './lib/sessionHealth.js'

/**
 * The 20-second listening countdown, isolated in its own component so
 * its 1-second tick does not re-render the whole app. The parent
 * remounts it for EVERY listen session (key={listenSeq}, bumped in
 * listen()), so `left` is fresh at 20 on every session — the old
 * "fresh on remount" claim was wrong: a mode switch or a re-listen
 * without an unmount gap kept the old count, and after a 20 s timeout
 * the next listen opened showing "(0 सेकंड बचे)" while 20 s remained.
 */
function ListenCountdown({ active, lang }) {
  const [left, setLeft] = useState(20)
  useEffect(() => {
    if (!active) return undefined
    const id = setInterval(() => setLeft((p) => Math.max(0, p - 1)), 1000)
    return () => clearInterval(id)
  }, [active])
  if (!active) return null
  return <>{t(lang, 'listeningCountdown', { seconds: left })}</>
}

export default function App() {
  const [lang, setLang] = useState(() => loadJSON(KEYS.lang, 'hi', (v) => v === 'hi' || v === 'en'))
  const [meds, setMeds] = useState(() => loadMeds())
  // Load with per-entry salvage (loadSalvaged): one bad entry drops
  // only itself, never the whole log / check-in history / alert list.
  const [log, setLog] = useState(() => pruneLog(loadSalvaged(KEYS.log, {}, normalizeLog)))
  const [symptom, setSymptom] = useState(() => pruneSymptom(loadSymptom()))
  const [checkins, setCheckins] = useState(() => pruneCheckins(loadSalvaged(KEYS.checkins, {}, normalizeCheckins)))
  const [alerts, setAlerts] = useState(() => pruneAlerts(stampAlerts(loadSalvaged(KEYS.alerts, [], sanitizeAlerts))))
  const [onboarded, setOnboarded] = useState(() => normalizeConsent(loadJSON(KEYS.onboarded, false, (v) => typeof v === 'boolean' || isValidConsent(v))))
  // Durable share-consent record (fix pass 13): the same { v, at }
  // shape as the onboarding consent. The per-session confirm still
  // asks on the first share of each session; this record is the
  // durable proof the elder agreed, so the agreement survives a
  // reload instead of living only in shareConfirmedRef.
  const [shareConsent, setShareConsent] = useState(() => normalizeConsent(loadJSON(KEYS.shareConsent, null, (v) => v === null || typeof v === 'boolean' || isValidConsent(v))))
  const [reminded, setReminded] = useState(() => loadJSON(KEYS.reminded, { date: '', ids: [] }, isValidReminded))
  const [now, setNow] = useState(() => new Date())
  const [listening, setListening] = useState(null) // 'dose' | 'symptom' | 'addmed' | 'remaining' | 'checkin' | null
  // Listen-session counter (fix pass 11b): bumped on every listen()
  // start and used as the ListenCountdown key, so the 20 s countdown
  // is fresh on every session, not only on remount.
  const [listenSeq, setListenSeq] = useState(0)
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
  const [pendingHelp, setPendingHelp] = useState(false) // "मदद चाहिए" asked, awaiting yes/no — never fires an alert unconfirmed
  const [pendingWipe, setPendingWipe] = useState(false)
  const [pendingWipe2, setPendingWipe2] = useState(false) // irreversible erase takes a second confirm
  const [pendingClearLog, setPendingClearLog] = useState(false)
  const [shareConfirm, setShareConfirm] = useState(null) // first-share confirm: the pending share action, or null
  const [notifExplain, setNotifExplain] = useState(false)
  // Symptom clarifying question, stored as a STRING KEY (not rendered
  // text) so it re-renders in the active language after a toggle.
  const [symptomQuestion, setSymptomQuestion] = useState('')
  const [awaitingAnswer, setAwaitingAnswer] = useState(null) // 'since' | 'severity' | 'kal' | 'correct' | null
  const [symptomText, setSymptomText] = useState('')
  const [newMedName, setNewMedName] = useState('')
  const [newMedTime, setNewMedTime] = useState('') // empty on purpose: never a silent 08:00 default
  const [copied, setCopied] = useState(false)
  const [lastLogged, setLastLogged] = useState(null) // { medId, time, dayKey } — for undo
  const [awaitingDoseChoice, setAwaitingDoseChoice] = useState(false)
  const [showAllDoseChoice, setShowAllDoseChoice] = useState(false) // dose-choice list shows 5 + "show all"
  const [voiceFails, setVoiceFails] = useState(0)
  const [showAllAlerts, setShowAllAlerts] = useState(false)
  const [notifOn, setNotifOn] = useState(() => loadJSON(KEYS.notif, false, (v) => typeof v === 'boolean'))
  const recogRef = useRef(null)
  const listenTimerRef = useRef(null)
  const resumeTimerRef = useRef(null)
  // Quiet-grace timer for one listen session (fix pass 8): the turn is
  // only accepted after GRACE_MS with no new speech, so a mid-sentence
  // pause does not end the turn. Cleared with the listen session.
  const graceTimerRef = useRef(null)
  // One-retry budget for the current turn (fix pass 8): a turn that
  // does not parse gets exactly one extra listen (continuation or
  // cross-language), never two. Reset by every fresh (non-retry) listen.
  const turnRetryRef = useRef(false)
  // Silent-restart budget for one turn (fix pass 9): a session that
  // ends or errors with no result restarts silently instead of speaking
  // "speak again". Reset by every fresh (non-retry) listen, with
  // turnRetryRef.
  const silentRestartsRef = useRef(0)
  const resumeAttemptsRef = useRef(0)
  const copyTimerRef = useRef(null)
  const sessionIdRef = useRef(0)
  const loopStateRef = useRef(LOOP_STATES.IDLE)
  const loopModeRef = useRef(null) // conversation mode to resume after TTS
  const listeningRef = useRef(false)
  const voiceFailsRef = useRef(0)
  // Consecutive unparseable time answers inside ONE add-medicine flow
  // (fix pass 7): the flow escalates to a suggested time + confirm on
  // the 2nd miss instead of re-asking forever. Counted per flow AND on
  // the global voiceFails; the escalation resets the global streak
  // (fix pass 8b) because it asks a new question whose confirm turn
  // must work by voice.
  const addMedTimeFailsRef = useRef(0)
  // Live mirrors of the dose log / last dose (fix pass 11a): writeDose
  // and removeDoseFromLog used to read the closure `log`, so two
  // confirms in the same tick both computed from the same stale log
  // and the second setLog overwrote the first dose. The mirrors are
  // updated synchronously on every write AND re-synced after every
  // render, so a rapid second write always sees the first.
  const logRef = useRef(null)
  const lastLoggedRef = useRef(null)
  // In-flight confirm guard (fix pass 11a): confirmPendingDose clears
  // pending only via async setState, so a double-tap (voice + tap)
  // ran the write twice. The ref is set synchronously on entry and
  // cleared when the write returns, so the second call bails.
  const confirmingDoseRef = useRef(null)
  // First-share consent (fix pass 11a): the first share in a session
  // asks for a one-line confirm; later shares go straight through.
  // A ref (not state): it resets on every page load by construction.
  const shareConfirmedRef = useRef(false)
  // --- Latest-state refs for the auto-listen loop (F1) ---
  // Resumed listens are driven by closures registered at mic-tap time
  // (say's onEnd → scheduleResume → tryResume → listen). Those closures
  // see only the tap-time render's state, so a turn-2 "हाँ" hit a handler
  // where pendingDose was still null — no multi-turn voice flow could
  // complete by voice. These refs are re-synced after EVERY render (no
  // dep array), so the loop machinery always reads current state, never
  // tap-time state. The 600 ms resume delay guarantees the sync effect
  // has run before any resumed handler fires.
  const langRef = useRef(lang)
  const convRef = useRef(null)
  const handlersRef = useRef(null)
  const lastSavedRef = useRef({})
  // Last value OBJECT per key, by reference (fix pass 12): the persist
  // effect runs on every state change, and saveKey used to
  // JSON.stringify all 9 values on every run just to learn nothing
  // changed. A referentially-identical value cannot have changed, so
  // the stringify is skipped entirely for it.
  const lastValueRef = useRef({})

  // Language helpers (all user-facing text goes through t()).
  const L = (key, vars) => t(lang, key, vars)
  // Render text for the loop machinery in the CURRENT language: its
  // closures were registered at mic-tap time, so L() would speak the
  // tap-time language after a mid-loop toggle.
  const Ls = (key, vars) => t(langRef.current, key, vars)
  const dispName = (m) => medDisplayName(m, lang)
  // Spoken names tag demo seed medicines out loud (see medSpokenName):
  // every spoken path uses this, never dispName.
  const spokenName = (m) => medSpokenName(m, lang)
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
  // Symptoms and medicine names fall back too (fix pass 8): a Hindi
  // symptom spoken in English mode — or a Hindi name after a
  // cross-language re-listen — must parse, or the retry is wasted.
  // The fallback only runs when the active parser found nothing, so
  // already-parsing inputs are untouched.
  const parseSymptomFor = (text) => {
    const primary = lang === 'en' ? parseSymptomEn(text) : parseSymptom(text)
    if (primary && primary.symptoms && primary.symptoms.length > 0) return primary
    return lang === 'en' ? parseSymptom(text) : parseSymptomEn(text)
  }
  const parseYesNoFor = (text) => parseWithFallback(text, lang, parseYesNo, parseYesNoEn)
  // Time, too: an English answer in Hindi mode ("8 morning") must
  // parse, and vice versa — the other language's parser is the
  // fallback when the active one returns null.
  const parseTimeFor = (text) => parseWithFallback(text, lang, parseTimeFromSpeech, parseTimeEn)
  // The name extractor follows the SCRIPT of the text, not the UI
  // language: a Devanagari name in English mode goes to the Hindi
  // extractor (the English one would keep "सुबह"/"बजे" in the name).
  const extractMedNameFor = (text) => {
    const hasDeva = /[\u0900-\u097F]/.test(text || '')
    const hiFirst = hasDeva || lang !== 'en'
    const primary = hiFirst ? extractMedName(text) : extractMedNameEn(text)
    if (primary && primary.trim()) return primary
    return hiFirst ? extractMedNameEn(text) : extractMedName(text)
  }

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

  // Fuzzy twin of findMed: a stuttered name ("vitmin") that matches no
  // medicine exactly is corrected to the closest existing one, so the
  // add-medicine flow doesn't save a misspelled duplicate. Resolves
  // the STORED medicine by id, so the addMed dedupe (which compares
  // stored names) still fires. The confirm step reads the corrected
  // name back, so a wrong rescue is caught by "no".
  function findMedFuzzy(name) {
    const asActive = meds.map((m) => ({ ...m, name: dispName(m) }))
    let hit = fuzzyMatchMedName(name, asActive)
    if (hit) return meds.find((m) => m.id === hit.id) || hit
    const other = lang === 'en' ? 'hi' : 'en'
    const asOther = meds.map((m) => ({ ...m, name: medDisplayName(m, other) }))
    hit = fuzzyMatchMedName(name, asOther)
    if (hit) return meds.find((m) => m.id === hit.id) || hit
    return null
  }

  // Save one key, but only when its serialized value actually changed
  // since the last save (kills the 10-writes-per-dose amplification).
  // Direct pre-saves in writeDose/addMed/recordCheckin go through here
  // too, so the persist effect below then skips the already-saved key.
  function saveKey(key, value) {
    // Referential shortcut (fix pass 12): the same object reference
    // cannot have changed (React state is immutable — a change is a
    // new object), so skip the stringify entirely for it.
    if (lastValueRef.current[key] === value) return true
    const json = JSON.stringify(value)
    if (lastSavedRef.current[key] === json) { lastValueRef.current[key] = value; return true }
    const ok = saveJSON(key, value)
    if (ok) { lastSavedRef.current[key] = json; lastValueRef.current[key] = value }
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
      [KEYS.shareConsent]: shareConsent,
      [KEYS.reminded]: reminded,
      [KEYS.notif]: notifOn,
      [KEYS.lang]: lang,
    }
    for (const k of corruptKeys) {
      if (!(k in lastSavedRef.current)) lastSavedRef.current[k] = JSON.stringify(currentByKey[k])
      if (!(k in lastValueRef.current)) lastValueRef.current[k] = currentByKey[k]
    }
    // Evaluated as an array so one failed save cannot short-circuit the rest.
    const results = [
      saveKey(KEYS.meds, meds),
      saveKey(KEYS.log, log),
      saveKey(KEYS.symptom, symptom),
      saveKey(KEYS.checkins, checkins),
      saveKey(KEYS.alerts, alerts),
      saveKey(KEYS.onboarded, onboarded),
      saveKey(KEYS.shareConsent, shareConsent),
      saveKey(KEYS.reminded, reminded),
      saveKey(KEYS.notif, notifOn),
      saveKey(KEYS.lang, lang)
    ]
    const ok = results.every(Boolean)
    // setSaveFailed(!ok) is a no-op re-render when the value is unchanged.
    // oxlint-disable-next-line react/set-state-in-effect
    setSaveFailed(!ok)
  }, [meds, log, symptom, checkins, alerts, onboarded, shareConsent, reminded, notifOn, lang])

  // Keep <html lang> in sync so screen readers use the right language.
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  // Keep the failure-count ref in sync for the loop-resume guard.
  useEffect(() => {
    voiceFailsRef.current = voiceFails
  }, [voiceFails])

  // Sync the latest-state refs after EVERY render (no dep array): the
  // loop machinery reads them from stale tap-time closures, so they must
  // never lag a render behind. Assignments only — no setState here.
  // (The handler functions are hoisted function declarations, so they
  // are defined by the time this effect runs after the first commit.)
  useEffect(() => {
    langRef.current = lang
    logRef.current = log
    lastLoggedRef.current = lastLogged
    convRef.current = {
      meds,
      pendingDose,
      pendingTapDose,
      pendingSymptom,
      awaitingAnswer,
      pendingCheckin,
    }
    handlersRef.current = {
      dose: handleDoseSpeech,
      symptom: handleSymptomSpeech,
      addmed: handleAddMedSpeech,
      checkin: handleCheckinSpeech,
      remaining: handleRemainingSpeech,
    }
  })

  // Warm up both TTS voices once; abort any live recognition on unmount.
  useEffect(() => {
    const cleanup = warmVoices()
    return () => {
      if (typeof cleanup === 'function') cleanup()
      if (recogRef.current) { try { recogRef.current.abort() } catch { /* ignore */ } }
      if (graceTimerRef.current) clearTimeout(graceTimerRef.current)
      if (listenTimerRef.current) clearTimeout(listenTimerRef.current)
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
  // Today's check-in is read by askCheckin() and switchLanguage(),
  // which are defined before this point — declare it up here, not at
  // the bottom of the component, so no function reads it before its
  // declaration line.
  const todaysCheckin = checkins[key]
  // One merged dose confirm (pendingDose OR pendingTapDose): the JSX
  // renders a single block for whichever is set.
  const pendingDoseAny = pendingDose || pendingTapDose
  const pendingDoseWasTap = !pendingDose && Boolean(pendingTapDose)
  // Weekly summaries are recomputed on every render without this (the
  // 90-day log scan runs on each 1-second countdown tick); memoize them.
  const pendingAlerts = useMemo(() => alerts.filter((a) => a.status === 'pending'), [alerts])
  const weekAck = useMemo(() => weeklyAckSummary(alerts, now), [alerts, now])
  const weekVoice = useMemo(() => weeklyVoiceShare(log, meds, now), [log, meds, now])
  const weekVoiceFirst = useMemo(() => firstWeekVoiceShare(log, meds), [log, meds])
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
        // The loop died from repeated voice failures: the last message
        // the user heard said "speak again", so ending silently would
        // strand them. Say the tap-again line (the loop is already
        // ended, so nothing resumes from it).
        loopEvent({ type: 'stop' })
        loopModeRef.current = null
        setLoopLive(false)
        if (voiceFailsRef.current >= 2) say(Ls('tapMicAgain'))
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
        say(Ls('tapMicAgain'))
        return
      case 'listen':
        listen(mode, handlerForMode(mode))
        return
    }
  }
  function scheduleResume() {
    if (!loopModeRef.current) return
    if (voiceFailsRef.current >= 2 || loopStateRef.current !== LOOP_STATES.WAITING) {
      const failedOut = voiceFailsRef.current >= 2
      loopEvent({ type: 'stop' })
      loopModeRef.current = null
      setLoopLive(false)
      // Same as the 'end' case above: after the 2nd soft failure the
      // last message said "speak again" — end with the tap-again line,
      // never silently.
      if (failedOut) say(Ls('tapMicAgain'))
      return
    }
    resumeAttemptsRef.current = 0
    clearResumeTimer()
    resumeTimerRef.current = setTimeout(tryResume, 600)
  }

  // A tap-spoken question expects a voice answer (dose-choice confirm,
  // tap what's-left): mark the loop live in this mode and move the state
  // machine to SPEAKING, so the TTS-end resume — the same path as a
  // voice-flow reply — restarts listening instead of going dead. A tap
  // is a successful interaction, so the failure counter resets, like
  // the fallback Yes/No buttons. A live listen session (if any) is
  // aborted first: its 20 s timer would otherwise kill the loop we are
  // about to restart, and the live mic would hear the app's own spoken
  // question ("…ले ली?") as the user's answer.
  function speakThenListen(mode) {
    resetVoiceFails()
    clearResumeTimer()
    if (graceTimerRef.current) { clearTimeout(graceTimerRef.current); graceTimerRef.current = null }
    if (listenTimerRef.current) { clearTimeout(listenTimerRef.current); listenTimerRef.current = null }
    if (recogRef.current) { try { recogRef.current.abort() } catch { /* ignore */ } }
    recogRef.current = null
    sessionIdRef.current += 1 // invalidate the aborted session's handlers
    setListening(null)
    listeningRef.current = false
    loopModeRef.current = mode
    loopEvent({ type: 'speak' })
  }

  function say(text, langOverride, opts = {}) {
    // No override: speak in the CURRENT language, not the tap-time
    // render's (F1) — say() is often invoked from a stale resume-chain
    // closure after a mid-loop language toggle.
    const activeLang = langOverride || langRef.current
    // A new utterance starts: the resume budget resets, so a question
    // re-spoken (or a reminder cutting in) is not cut short by retries
    // spent waiting on the utterance it replaced.
    resumeAttemptsRef.current = 0
    setMessage(text)
    speak(text, activeLang, () => {
      // A terminal answer (opts.endLoop): the conversation is done —
      // end the loop instead of resuming the mic. The user taps the
      // mic for more. Never fires for a superseded utterance: speak()'s
      // epoch guard suppresses stale onEnds.
      if (opts.endLoop) {
        loopEvent({ type: 'stop' })
        loopModeRef.current = null
        setLoopLive(false)
        return
      }
      const action = loopEvent({ type: 'ttsEnd' })
      if (action === 'restart-listen') scheduleResume()
    })
  }

  // Speak a closing line and then end the auto-listen loop (fix pass 8b):
  // dose logged, symptom saved, check-in recorded, medicine added, and
  // the other terminal answers. Mid-flow questions never use this —
  // they need the mic live for the answer.
  function sayAndEnd(text, langOverride) {
    say(text, langOverride, { endLoop: true })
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
    // Cap at 100 without evicting an unshared red flag (capAlerts
    // protects pending + red-flag alerts from a missed-dose burst).
    setAlerts((prev) => capAlerts([alert, ...prev], 100))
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
    // No reminders before onboarding: the seeds are demo data, and a
    // reminder spoken at a stranger's first open is noise, not help.
    if (!onboarded) return

    // Defer reminders if a voice conversation is live to avoid TTS being
    // transcribed as user speech and to avoid truncating an active reply.
    // The tick is deferred, not dropped; it will retry on the next minute.
    if (listeningRef.current || isSpeaking() || loopModeRef.current !== null) return

    // Fresh date at the point of use (fix pass 11b): the 30 s tick `key`
    // can straddle midnight, so a dose due just after midnight would be
    // filed under yesterday.
    const today = todayKey(new Date())
    const todayReminded = reminded.date === today ? reminded.ids : []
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
        if (notifOn) fireNotification(L('notifTitle'), L('notifBodyGeneric'), `dose-${m.id}-${today}`)
      } else if (nowMinutes >= due + 15) {
        newlyReminded.push(m.id)
        const already = alerts.some((a) => a.kind === `missed:${m.id}:${today}`)
        if (!already) {
          // No demo-seed exception: the deck promises a dose 15 minutes
          // overdue creates an in-app alert — for every medicine.
          // The fallback text tags a seed as a demo, like the spoken one.
          // oxlint-disable-next-line react/set-state-in-effect
          createAlert(`missed:${m.id}:${today}`, L('missedAlert', { name: spokenName(m), time: fmtTime(m.time) }), { key: 'missedAlert', vars: { medId: m.id, time: m.time } })
          missedNow.push(m)
        }
      }
    }
    if (dueNow.length > 0 || missedNow.length > 0) {
      // One utterance for the whole tick: speak() cancels the previous
      // one, so two say() calls would swallow the first announcement.
      // Demo seeds are tagged out loud (spokenName), never as real meds.
      const parts = []
      if (dueNow.length > 0) parts.push(L('doseReminder', { name: capSpoken(dueNow.map((m) => spokenName(m))) }))
      if (missedNow.length > 0) parts.push(L('missedSpoken', { name: capSpoken(missedNow.map((m) => spokenName(m))) }))
      // Cap the JOINED utterance (~300 chars): two capped lists plus
      // templates reach ≈ 620 chars ≈ 62 s of TTS, vs the 30 s
      // fallback estimate the loop plans around.
      say(capUtterance(parts.join(' ')))
    }
    if (newlyReminded.length > 0) {
      // Tick-driven reminder state: set once per dose, guarded by the
      // reminded list, so this cannot loop.
      // oxlint-disable-next-line react/set-state-in-effect
      setReminded({ date: today, ids: [...todayReminded, ...newlyReminded] })
    }
    // The data deps above are complete (meds, takenIds, reminded, alerts).
    // The render-scoped helpers (L, dispName, say, fmtTime) are intentionally
    // NOT deps: they are re-created every render, and including them would
    // re-run this tick effect on every render. Same suppression as the
    // confirmed-summary memo below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nowMinutes, onboarded, notifOn, lang, meds, takenIds, reminded, alerts])

  function stopListening(silent) {
    clearResumeTimer()
    if (graceTimerRef.current) { clearTimeout(graceTimerRef.current); graceTimerRef.current = null }
    if (listenTimerRef.current) { clearTimeout(listenTimerRef.current); listenTimerRef.current = null }
    if (recogRef.current) { try { recogRef.current.abort() } catch { /* ignore */ } }
    recogRef.current = null
    sessionIdRef.current += 1 // invalidate any in-flight session handlers
    setListening(null)
    listeningRef.current = false
    loopEvent({ type: 'stop' })
    loopModeRef.current = null
    setLoopLive(false)
    if (!silent) say(Ls('stopOk'))
  }

  // One consecutive-failure counter: +1 on a failed listen (no speech,
  // recognition error, timeout, or speech that matched nothing for the
  // current flow); reset only on a turn the flow actually handled (see
  // turnFailsAfter in loop.js) or when the user taps a fallback button.
  // At 2, the big-button fallback appears and the auto-listen loop stops.
  // The ref is bumped synchronously with the state (the useEffect sync
  // below only covers re-renders): finalize() compares the ref before
  // and after the handler runs, so a failure the handler registered
  // itself (a yes/no re-ask) must be visible immediately.
  function registerVoiceFail() {
    voiceFailsRef.current += 1
    setVoiceFails((prev) => prev + 1)
  }

  // Reset the counter (state + ref together) after a clean handled turn.
  function resetVoiceFails() {
    voiceFailsRef.current = 0
    setVoiceFails(0)
  }

  // Apply the turn's fail accounting after a handled turn (see
  // turnFailsAfter): a clean handled turn resets to 0; a handled turn
  // that registered a failure keeps it. State + ref together.
  function applyTurnFails(handled, failsBefore) {
    const next = turnFailsAfter({ handled, failsBefore, failsAfter: voiceFailsRef.current })
    voiceFailsRef.current = next
    setVoiceFails(next)
  }

  function listen(mode, onResult, opts = {}) {
    if (!srSupported) {
      loopEvent({ type: 'stop' })
      loopModeRef.current = null
      setLoopLive(false)
      say(Ls('srUnsupportedSpoken'))
      return
    }
    clearResumeTimer()
    if (graceTimerRef.current) { clearTimeout(graceTimerRef.current); graceTimerRef.current = null }
    if (recogRef.current) { try { recogRef.current.abort() } catch { /* ignore */ } }
    if (listenTimerRef.current) clearTimeout(listenTimerRef.current)
    const recog = new SR()
    // Recognition language comes from the CURRENT language, not the
    // tap-time render's (F1): after a mid-loop toggle the resumed
    // listen must hear the NEW language, not the old one. A retry may
    // force the OTHER language instead (fix pass 8, cross-language
    // retry) — the UI language never changes with it.
    const recogLang = opts.retryLang || langRef.current
    recog.lang = recogLang === 'en' ? 'en-IN' : 'hi-IN'
    // One-shot recognition (fix pass 10): the pass-7 default, proven
    // on the user's device. Continuous + interim (fix pass 8) never
    // delivered there: Chrome ended the session every few seconds,
    // and each silent restart cleared and re-armed the 8 s fallback
    // timer (so it never fired) and discarded any interim fragment —
    // no session lived long enough to produce a final result. One-shot
    // ends the utterance itself, so no grace is needed; a final result
    // finalizes the turn immediately.
    recog.continuous = false
    recog.interimResults = false
    recog.maxAlternatives = 3
    const sessionId = ++sessionIdRef.current
    resumeAttemptsRef.current = 0
    recogRef.current = recog
    // A fresh (non-retry) listen starts a new turn: the one-retry
    // budget resets. A retry listen keeps the spent budget.
    if (!opts.isRetry) turnRetryRef.current = false
    // Fix pass 9: the per-turn silent-restart budget resets with it.
    // A silent restart is the same turn continuing, never a new turn.
    if (!opts.isRetry) {
      silentRestartsRef.current = 0
    }
    // Every mode joins the loop, including 'remaining': after a
    // what's-left answer the app listens again, as the deck promises.
    // (It was one-shot before, so the mic went dead after the answer.)
    loopModeRef.current = mode
    setLoopLive(loopModeRef.current !== null)
    loopEvent({ type: 'start' })
    setListening(mode)
    setListenSeq((s) => s + 1) // fresh countdown for this session (item 8)
    listeningRef.current = true
    setHeard('')
    // Per-session accumulation: final segments in order and a
    // high-water mark so a final segment is never scored twice. (The
    // interim tail stays empty in one-shot mode.) The session settles
    // exactly once, in finalize().
    const finalParts = []
    let latestInterim = ''
    let processedFinals = 0
    let settled = false
    const clearGrace = () => { if (graceTimerRef.current) { clearTimeout(graceTimerRef.current); graceTimerRef.current = null } }
    const armGrace = () => {
      clearGrace()
      graceTimerRef.current = setTimeout(finalize, GRACE_MS)
    }
    // Accept the turn: join the final segments and the interim tail
    // (plus the first half, for a continuation retry) and run the same
    // final processing the old onresult did. A turn the flow cannot
    // parse gets exactly ONE extra listen — a continuation in the same
    // language, or a re-listen in the other language — and only then
    // the sorry plus the fallback buttons.
    const finalize = () => {
      if (settled) return
      if (sessionIdRef.current !== sessionId) return
      const combined = [...finalParts, latestInterim].join(' ').replace(/\s+/g, ' ').trim()
      const full = opts.accumulateWith ? `${opts.accumulateWith} ${combined}`.trim() : combined
      // Nothing heard yet: re-arm the grace and keep waiting (fix pass
      // 9) — returning silently used to strand the session until the
      // 20 s timer, which still bounds the turn.
      if (!full) { armGrace(); return }
      settled = true
      clearGrace()
      if (listenTimerRef.current) { clearTimeout(listenTimerRef.current); listenTimerRef.current = null }
      // End the session: the abort fires 'aborted'
      // (ignored) and onend (ignored — settled, and the loop is no
      // longer LISTENING by then).
      if (recogRef.current === recog) { try { recog.abort() } catch { /* ignore */ } recogRef.current = null }
      setListening(null)
      listeningRef.current = false
      setHeard(full)
      // Fail accounting (fix pass 8b): the counter resets ONLY on a
      // turn the flow actually handled. Resetting on any bare result
      // let background noise keep the counter at 0 forever, so the
      // loop never ended. Snapshot before handling; a handler that
      // registered its own failure (yes/no re-ask) keeps it.
      const failsBefore = voiceFailsRef.current
      loopEvent({ type: 'heard' })
      // Spoken "रुकिए" / "stop" is a stop command in every flow (the
      // deck promises it): stop the loop instead of treating it as a
      // no-match (+1 toward the fallback).
      if (isStopCommand(full)) {
        stopListening(false)
        return
      }
      // General questions are answered before the flow-specific
      // handler sees the turn (see handleGeneralQuestion): the
      // matcher defers to flow inputs, so dose logs, what's-left and
      // symptoms still reach their own handlers. After the answer,
      // the normal TTS-end resume re-listens in the same mode.
      if (handleGeneralQuestion(full)) { applyTurnFails(true, failsBefore); return }
      const handled = onResult(full)
      // A handled turn settles the fail accounting first, then returns
      // without retrying.
      if (handled !== false) applyTurnFails(true, failsBefore)
      if (handled !== false) return
      // Not understood — one retry per turn, then the sorry.
      if (turnRetryRef.current) {
        registerVoiceFail()
        say(Ls(notUnderstoodKeyFor(mode)))
        return
      }
      turnRetryRef.current = true
      if (decideRetryKind(full, langRef.current) === 'cross') {
        const other = langRef.current === 'en' ? 'hi' : 'en'
        listen(mode, handlerForMode(mode), { isRetry: true, retryLang: other })
        return
      }
      // Continuation: speak the prompt (not via say(), whose TTS-end
      // would schedule the generic resume), then listen again with
      // the first half carried over, so the two halves parse as one
      // turn. A Stop tapped during the prompt bumps the session id,
      // so a stale prompt never restarts the mic after an explicit stop.
      setMessage(Ls('continuePrompt'))
      const promptSession = sessionIdRef.current
      speak(Ls('continuePrompt'), langRef.current, () => {
        if (sessionIdRef.current !== promptSession) return
        if (loopModeRef.current !== mode) return
        listen(mode, handlerForMode(mode), { isRetry: true, accumulateWith: full })
      })
    }
    // No stuck listen: stop after 20 seconds with guidance, and end the loop.
    listenTimerRef.current = setTimeout(() => {
      if (recogRef.current === recog && sessionIdRef.current === sessionId) {
        clearGrace()
        stopListening(true)
        registerVoiceFail()
        say(Ls('tapMicAgain'))
      }
    }, 20000)
    recog.onresult = (e) => {
      if (sessionIdRef.current !== sessionId || settled) return
      // Try the recognition alternatives in order (maxAlternatives 3):
      // the top hypothesis is often a mishearing, and a lower one may
      // be the medicine / symptom / yes-no the user actually said.
      // The listen session outlives its render: the alternatives context
      // comes from the latest-state ref (F1), falling back to this
      // render's values if the ref is somehow unset. A stale context
      // would score a turn-2 "हाँ" as if no confirmation were pending
      // and prefer a worse hypothesis. Scoring uses the RECOGNITION
      // language (recogLang): a cross-language retry transcript is
      // scored in its own language, not the UI language.
      const c = convRef.current || { meds, pendingDose, pendingTapDose, pendingSymptom, awaitingAnswer, pendingCheckin }
      const ctx = {
        meds: c.meds.map((m) => ({ ...m, name: medDisplayName(m, recogLang) })),
        pendingConfirm: Boolean(c.pendingDose || c.pendingTapDose || c.pendingSymptom),
        pendingSymptom: Boolean(c.pendingSymptom),
        awaitingAnswer: c.awaitingAnswer,
        pendingCheckin: c.pendingCheckin || null,
      }
      for (let i = processedFinals; i < e.results.length; i++) {
        const res = e.results[i]
        if (!res || !res.isFinal) break
        const alternatives = []
        for (let j = 0; j < res.length; j++) {
          // Confidence rides along (fix pass 12): the scorer uses it
          // to break exact-score ties and fuzzy ties — Chrome reports
          // it per alternative, and it used to be thrown away here.
          if (res[j] && typeof res[j].transcript === 'string') alternatives.push({ transcript: res[j].transcript, confidence: res[j].confidence })
        }
        const pick = pickBestAlternative(alternatives, mode, recogLang, ctx)
        if (pick) finalParts.push(pick)
        processedFinals = i + 1
      }
      const tail = e.results[processedFinals]
      latestInterim = tail && !tail.isFinal && tail[0] && typeof tail[0].transcript === 'string' ? tail[0].transcript : ''
      // One-shot (fix pass 10): the session already ended the
      // utterance — accept the turn now instead of waiting out the grace.
      if (processedFinals > 0) { finalize(); return }
      // No final yet (should not happen with interimResults off): fall
      // back to the quiet-grace so the session still settles.
      armGrace()
    }
    recog.onerror = (event) => {
      if (sessionIdRef.current !== sessionId || settled) return
      clearGrace()
      if (recogRef.current === recog) recogRef.current = null
      if (listenTimerRef.current) { clearTimeout(listenTimerRef.current); listenTimerRef.current = null }
      setListening(null)
      listeningRef.current = false
      const err = event && event.error ? event.error : ''
      // 'aborted' is not a failed listen — it fires when we (or the user
      // tapping Stop) stop recognition on purpose. Early return, before
      // any message: otherwise it would overwrite the stop/timeout text.
      if (err === 'aborted') return
      // Fix pass 9: 'no-speech' means the session heard nothing —
      // restart silently within the per-turn budget instead of speaking
      // "speak again". The budget is shared with silent session ends
      // (onend). Only when it is spent does the app speak and count a
      // failure. Hard errors below still speak immediately.
      if (err === 'no-speech') {
        if (silentRestartDecision({ restarts: silentRestartsRef.current }) === 'restart') {
          silentRestartsRef.current += 1
          listen(mode, onResult, { ...opts, isRetry: true })
          return
        }
        registerVoiceFail()
        loopEvent({ type: 'error', kind: 'soft' })
        say(Ls('micGeneric'))
        return
      }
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
        // Hard error ends the loop — the spoken error must itself tell
        // the user to tap the mic again, or a voice-only user hears
        // "try again", speaks again, and nothing happens. The mic
        // buttons stay enabled (listening is null), so the tap works.
        say(`${Ls('micDenied')} ${Ls('tapMicAgain')}`)
      } else if (err === 'audio-capture') {
        say(`${Ls('micMissing')} ${Ls('tapMicAgain')}`)
      } else if (err === 'network') {
        say(Ls('micNetwork'))
      } else if (err === 'language-not-supported') {
        say(Ls('micLangUnsupported'))
      } else {
        say(Ls('micGeneric'))
      }
    }
    recog.onend = () => {
      // Session-identity guard: only the current session may clear state.
      // A settled session (finalize already ran and aborted it) is done:
      // its onend must not speak a retry for a turn already answered.
      if (sessionIdRef.current !== sessionId || settled) return
      clearGrace()
      if (recogRef.current === recog) recogRef.current = null
      if (listenTimerRef.current) { clearTimeout(listenTimerRef.current); listenTimerRef.current = null }
      setListening(null)
      listeningRef.current = false
      // A session that ends with the loop still LISTENING produced no
      // result and no error (Chrome ends continuous sessions on its own):
      // restart it SILENTLY within the per-turn budget (fix pass 9).
      // Speaking "speak again" for this stranded the user in a sorry
      // loop — the spoken retry happens only when the budget is spent.
      if (loopStateRef.current === LOOP_STATES.LISTENING && loopModeRef.current) {
        if (silentRestartDecision({ restarts: silentRestartsRef.current }) === 'restart') {
          silentRestartsRef.current += 1
          listen(mode, onResult, { ...opts, isRetry: true })
          return
        }
        registerVoiceFail()
        loopEvent({ type: 'error', kind: 'soft' })
        say(Ls('micGeneric'))
      }
    }
    try {
      recog.start()
    } catch {
      recogRef.current = null
      setListening(null)
      listeningRef.current = false
      loopEvent({ type: 'stop' })
      loopModeRef.current = null
      setLoopLive(false)
      say(Ls('micStartFail'))
    }
  }

  // The handler a resumed listen uses for its mode.
  // CRITICAL (F1): this runs from the tap-time render's resume chain
  // (tryResume), so it must return the LATEST per-mode handler from the
  // ref — never this render's closures. The tap-time handler closes over
  // the tap-time pending state (pendingDose === null), so a turn-2 "हाँ"
  // would skip the confirm branch and fail. The ref is synced after
  // every render; the fallback covers only the first commit, before any
  // listen can exist.
  function handlerForMode(mode) {
    const latest = handlersRef.current
    if (latest) {
      if (mode === 'dose') return latest.dose
      if (mode === 'symptom') return latest.symptom
      if (mode === 'addmed') return latest.addmed
      if (mode === 'checkin') return latest.checkin
      if (mode === 'remaining') return latest.remaining
      // Any other unknown mode is a programming error — fall back to the
      // dose flow, never check-in.
      return latest.dose
    }
    if (mode === 'dose') return handleDoseSpeech
    if (mode === 'symptom') return handleSymptomSpeech
    if (mode === 'addmed') return handleAddMedSpeech
    if (mode === 'checkin') return handleCheckinSpeech
    if (mode === 'remaining') return handleRemainingSpeech
    // Any other unknown mode is a programming error — fall back to the
    // dose flow, never check-in.
    return handleDoseSpeech
  }

  // General questions ("what medicines do I have", "agli dawa kab
  // hai") are answered from anywhere — even mid-flow — via the
  // rule-based layer in src/lib/questions.js. Returns true when it
  // answered; the caller then skips the flow handler, and the normal
  // TTS-end resume re-listens in the same mode, so the flow
  // continues. The language comes from langRef (F1): the answer
  // must be in the CURRENT language, not the tap-time render's.
  function handleGeneralQuestion(text) {
    const answer = answerGeneralQuestion(text, langRef.current, {
      medicines: meds,
      todayLog,
      now: new Date(),
    })
    if (!answer) return false
    say(L(answer.key, answer.vars))
    return true
  }

  // ---------- Dose logging (single helper; save failure is never announced as success) ----------
  // The date key is derived from a fresh Date() on every write, not the
  // render tick (which refreshes every 30 s): a dose at 23:59:50 must
  // land under the new day, not the old one.
  function writeDose(med, source) {
    const time = new Date().toTimeString().slice(0, 5)
    const entry = { time, source: source || 'tap', createdAt: new Date().toISOString() }
    const dayKey = todayKey(new Date())
    // Race-safe (fix pass 11a): the next log is computed from the live
    // ref mirror, not the closure `log` — two confirms in the same tick
    // (voice + tap) used to both read the same stale log, so the second
    // setLog overwrote the first dose. The mirror is updated
    // synchronously here, and setLog merges the same entry functionally,
    // so a concurrent update can never drop it.
    const base = logRef.current || log
    const next = { ...base, [dayKey]: { ...(base[dayKey] || {}), [med.id]: entry } }
    if (!saveKey(KEYS.log, next)) {
      sayAndEnd(L('saveFailDose'))
      return false
    }
    logRef.current = next
    setLog((prev) => ({ ...prev, [dayKey]: { ...(prev[dayKey] || {}), [med.id]: entry } }))
    const logged = { medId: med.id, time, dayKey }
    setLastLogged(logged)
    lastLoggedRef.current = logged
    return time
  }

  // Shared dose-removal for both undos (last-dose and per-dose): delete
  // the entry for today, save, and update state. Returns true only when
  // an entry was actually removed AND saved (fix pass 12): the old
  // version returned true whenever the save succeeded, so an undo
  // after a midnight rollover reported "undone" while yesterday's
  // dose stayed logged. The dayKey param lets undoLastDose target the
  // day the dose was written under, not just today.
  function removeDoseFromLog(medId, dayKey) {
    const key = dayKey || todayKey(new Date())
    const base = logRef.current || log
    const day = { ...(base[key] || {}) }
    if (!(medId in day)) return false
    delete day[medId]
    const next = { ...base, [key]: day }
    if (!saveKey(KEYS.log, next)) return false
    logRef.current = next
    setLog((prev) => {
      const d = { ...(prev[key] || {}) }
      delete d[medId]
      return { ...prev, [key]: d }
    })
    return true
  }

  function undoLastDose() {
    // Read the ref mirror, not the state: a just-written dose may not
    // have re-rendered yet, and the stale state would undo nothing.
    const last = lastLoggedRef.current || lastLogged
    if (!last) return
    if (removeDoseFromLog(last.medId, last.dayKey)) {
      setLastLogged(null)
      lastLoggedRef.current = null
      say(L('undoDone'))
    } else {
      say(L('undoFailed'))
    }
  }

  // Per-dose undo: every taken dose in the log view can be undone on its
  // own (the last-dose undo above stays too). Announced only on save success.
  function undoDose(medId) {
    const dayKey = todayKey(new Date())
    const day = { ...((logRef.current || log)[dayKey] || {}) }
    if (!day[medId]) return
    const med = meds.find((m) => m.id === medId)
    if (removeDoseFromLog(medId)) {
      const last = lastLoggedRef.current || lastLogged
      if (last && last.medId === medId) {
        setLastLogged(null)
        lastLoggedRef.current = null
      }
      say(L('undoDoseDone', { name: med ? spokenName(med) : '' }))
    } else {
      say(L('undoFailed'))
    }
  }

  // ---------- Flow A: log a dose ----------
  // Returns true when the turn was handled (asked a follow-up,
  // confirmed, or re-asked yes/no) and false when it did not parse at
  // all — the caller (listen/finalize) then runs the one-retry policy
  // instead of the sorry. The yes/no re-ask branches stay handled:
  // they re-ask in different words and yes/no already falls back
  // cross-language, so they are not "not understood" turns.
  function handleDoseSpeech(text) {
    // Awaiting a yes/no on a pending dose? Parse it as a command, never as a new dose.
    // One branch for both pendings (voice read-back and tap): they differ
    // only in which state they clear and which "no" line they speak.
    if (pendingDoseAny) {
      const yn = parseYesNoFor(text)
      if (yn === 'yes') { confirmPendingDose('voice'); return true }
      if (yn === 'no') {
        setPendingDose(null)
        setPendingTapDose(null)
        if (pendingDoseWasTap) {
          sayAndEnd(L('tapConfirmNo'))
        } else {
          setAwaitingDoseChoice(false)
          say(L('doseConfirmNo'))
        }
        return true
      }
      registerVoiceFail()
      say(L(pendingDoseWasTap ? 'tapSayYesNo' : 'doseSayYesNo'))
      return true
    }
    let med = findMed(text)
    // Bare "took my medicine" with no name: never guess the first remaining dose.
    // Both languages, whatever the UI language: a Hindi "ले ली" in
    // English mode (or "took" in Hindi mode) is still a dose log.
    const bareTaken = /\b(took|taken)\b|\bhad it\b/i.test(text) || /ले ली|ली है|खा ली/.test(text)
    if (!med && bareTaken) {
      if (remaining.length === 1) {
        med = remaining[0]
      } else if (remaining.length > 1) {
        setAwaitingDoseChoice(true)
        setShowAllDoseChoice(false)
        const names = capSpoken(remaining.map((m) => spokenName(m)))
        say(L('doseWhichOne', { names }))
        return true
      } else {
        sayAndEnd(L('allDosesDone'))
        return true
      }
    }
    if (!med) {
      return false
    }
    setAwaitingDoseChoice(false)
    if (takenIds.has(med.id)) {
      sayAndEnd(L('doseAlreadyTaken', { name: spokenName(med) }))
      return true
    }
    // `via` records the INITIATION channel for the 80% metric: a dose
    // spoken here counts as voice even if the user confirms by tapping.
    setPendingDose({ ...med, via: 'voice' })
    say(L('doseConfirmAsk', { name: spokenName(med) }))
    return true
  }

  // One canonical dose confirm: whichever pending (voice read-back or
  // tap) is set, confirm it. The two old handlers differed only in
  // which state they cleared and which message they spoke.
  function confirmPendingDose(source) {
    const med = pendingDose || pendingTapDose
    if (!med) return
    // In-flight guard (fix pass 11a): a double confirm (voice + tap in
    // the same tick) used to run the write twice — pending clears only
    // via async setState, and the takenIds memo is stale until the next
    // render. The ref is set synchronously here and cleared at the end,
    // so the second call bails instead of double-writing.
    if (confirmingDoseRef.current === med.id) return
    confirmingDoseRef.current = med.id
    const wasTap = !pendingDose && Boolean(pendingTapDose)
    try {
      // Same guard as the voice path: a tap confirm must never overwrite
      // a dose already logged (e.g. by voice) for the same medicine.
      // Read the LIVE log mirror, not the stale takenIds memo.
      const dayKey = todayKey(new Date())
      const alreadyLogged = Boolean((logRef.current || log)[dayKey] && (logRef.current || log)[dayKey][med.id])
      if (alreadyLogged) {
        setPendingDose(null)
        setPendingTapDose(null)
        sayAndEnd(L('doseAlreadyTaken', { name: spokenName(med) }))
        return
      }
      setPendingDose(null)
      setPendingTapDose(null)
      // The log source is the INITIATION channel (med.via), not the
      // confirmation channel: a spoken dose confirmed by tapping हाँ is
      // still a voice confirmation for the weekly metric.
      const time = writeDose(med, med.via || source)
      if (time) sayAndEnd(wasTap ? L('tapDoseLogged', { name: spokenName(med) }) : L('doseLogged', { name: spokenName(med), time: fmtTime(time) }))
    } finally {
      confirmingDoseRef.current = null
    }
  }

  function requestTapDose(med) {
    if (takenIds.has(med.id)) return
    setAwaitingDoseChoice(false)
    setPendingTapDose({ ...med, via: 'tap' })
    say(L('tapDoseAsk', { name: spokenName(med) }))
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
    say(L('medRemoved', { name: spokenName(med) }))
  }

  // ---------- Flow B: what's left today ----------
  function handleRemaining() {
    if (meds.length === 0) {
      sayAndEnd(L('noMedsSpoken'))
      return
    }
    if (remaining.length === 0) {
      sayAndEnd(L('allDoneCongrats'))
      return
    }
    const names = capSpoken(remaining.map((m) => `${spokenName(m)} — ${fmtTime(m.time)}`))
    // The tap path joins the loop too (F4): after the spoken list the
    // mic stays live for a follow-up ("हाँ, बीपी की गोली ले ली"), the
    // same as the mic path. The no-meds / all-done answers above stay
    // one-shot — they are terminal, nothing follows them.
    speakThenListen('remaining')
    say(L('remainingList', { names }))
  }

  // The resumed-listen handler for 'remaining': the mode now joins the
  // loop, so after the what's-left answer the mic stays live. A repeat
  // question re-answers; a dose name logs that dose (dose flow); anything
  // else falls through to the dose handler (which registers the failure).
  function handleRemainingSpeech(text) {
    // Both languages, whatever the UI language: a Hindi "क्या बचा है"
    // in English mode is still a what's-left question.
    const asksAgain = /\b(left|remaining)\b|\bwhat else\b|\bstill to take\b/i.test(text)
      || /बची|बची हुई|कौन सी दवाई|कौनसी दवाई|क्या बचा|बचा है|बाकी|और क्या बचा/.test(text)
    if (asksAgain) {
      handleRemaining()
      return true
    }
    return handleDoseSpeech(text)
  }

  // Show a PENDING symptom summary and ask for confirmation. Nothing is
  // recorded, shared or copied until the user says yes. Used both by
  // the clarifying-question path and by the correction path (a "no" to
  // the summary re-shows the corrected draft, not a blank intake).
  function showSymptomSummary(merged) {
    setAwaitingAnswer(null)
    setSymptomQuestion('')
    setPendingSymptom(merged)
    const names = capSymptomLabels(merged.symptoms, lang)
    const sincePart = merged.since ? `, ${sinceText(merged.since)}` : ''
    const severityPart = merged.severity ? `, ${severityText(merged.severity)}` : ''
    say(L('symptomConfirm', { labels: names, sincePart, severityPart }))
  }

  // ---------- Flow C: symptom intake ----------
  // The draft holds clarifying-question intermediates. It is NEVER written
  // into the confirmed `symptom` state or localStorage — only
  // confirmSymptom() does that, after the user says yes. A "no" to the
  // summary keeps the draft for correction (rejectSymptomSummary);
  // the draft is discarded only when the intake is abandoned or saved.
  function processSymptomText(text, previous) {
    const parsed = parseSymptomFor(text)
    const merged = mergeSymptomDraft(previous, parsed)
    if (merged.symptoms.length === 0) {
      return false
    }
    // A "no" to the summary keeps the draft and re-asks only the
    // disputed part (fix pass 11b): this turn is a correction, not a
    // restart. A newly parsed severity/since OVERRIDES the old one
    // here (mergeSymptomDraft keeps the old one — right for
    // clarifying answers, wrong for corrections); symptoms union.
    // A turn that adds nothing is not understood — re-ask the
    // correction question instead of re-showing the same summary.
    // A "kal" in the correction falls through to the normal kal flow.
    if (awaitingAnswer === 'correct' && !parsed.kalAmbiguous) {
      const addedNothing = parsed.symptoms.length === 0 && !parsed.severity && !parsed.since
      if (addedNothing) {
        setSymptomDraft(previous)
        say(L('symptomCorrectQuestion'))
        return true
      }
      const corrected = mergeSymptomDraft(previous, parsed)
      if (parsed.severity) corrected.severity = parsed.severity
      if (parsed.since) corrected.since = parsed.since
      setSymptomDraft(corrected)
      showSymptomSummary(corrected)
      return true
    }
    // "कल" (Hindi only) means yesterday AND tomorrow — ask, never guess.
    if (parsed.kalAmbiguous && awaitingAnswer !== 'kal' && !merged.since) {
      setSymptomDraft(merged)
      setAwaitingAnswer('kal')
      setSymptomQuestion('kalQuestion')
      say(L('kalQuestion'))
      return true
    }
    if (awaitingAnswer === 'kal') {
      // Roman-Hindi answers too: recognition returns Hinglish, so a
      // "beeta hua kal" / "aane wala kal" must resolve like the
      // Devanagari words — otherwise the since question loops.
      const past = lang === 'en'
        ? /yesterday/i.test(text)
        : /बीता|पिछला|गया|हुआ|बीत|beeta|beeta hua|pichhla|pichla|gaya|hua|beet/.test(text)
      const future = lang === 'en'
        ? /tomorrow/i.test(text)
        : /आने|अगला|आने वाला|aane|aane wala|agla|agle/.test(text)
      if (past) {
        merged.since = lang === 'en' ? 'since yesterday' : 'कल से'
      } else if (future) {
        say(L('kalFuture'))
        setSymptomDraft(merged)
        setSymptomQuestion('kalSinceQuestion')
        setAwaitingAnswer('since')
        return true
      } else {
        // Answer did not resolve कल — ask the since question directly.
        setSymptomDraft(merged)
        setAwaitingAnswer('since')
        setSymptomQuestion('sinceQuestion')
        say(L('sinceQuestion'))
        return true
      }
    }
    // At most two clarifying questions (since, then severity). Re-ask instead
    // of falling through with a missing answer.
    if (!merged.since && awaitingAnswer !== 'severity') {
      setSymptomDraft(merged)
      setAwaitingAnswer('since')
      setSymptomQuestion('sinceQuestion')
      say(L('sinceQuestion'))
      return true
    }
    if (awaitingAnswer === 'since' && !merged.since) {
      // Severity-only reply to the since question: ask since again.
      setSymptomDraft(merged)
      setSymptomQuestion('sinceQuestion')
      say(L('sinceUnclear'))
      return true
    }
    // Severity is asked whenever it is missing — not only as a follow-up
    // to a since-answer (old bug: "दो दिन से बुखार है" was confirmed
    // with severity never asked).
    if (!merged.severity) {
      setSymptomDraft(merged)
      setAwaitingAnswer('severity')
      setSymptomQuestion('severityQuestion')
      say(awaitingAnswer === 'severity' ? L('severityUnclear') : L('severityQuestion'))
      return true
    }
    // All questions done: show a PENDING summary and ask for confirmation.
    // Nothing is recorded, shared or copied until the user says yes.
    showSymptomSummary(merged)
    return true
  }

  // A "no" to the symptom summary keeps the draft and re-asks only the
  // disputed part (fix pass 11b): one misheard word no longer forces a
  // full redo. The draft stays the working copy; the next turn merges
  // the correction into it (the 'correct' branch in
  // processSymptomText). One path for the voice No, the tap No, and
  // the fallback No — not three copies.
  function rejectSymptomSummary() {
    setPendingSymptom(null)
    setAwaitingAnswer('correct')
    setSymptomQuestion('symptomCorrectQuestion')
    say(L('symptomConfirmNo'))
  }

  function handleSymptomSpeech(text) {
    // Confirming a pending symptom summary? yes/no is a command here.
    if (pendingSymptom) {
      const yn = parseYesNoFor(text)
      if (yn === 'yes') { confirmSymptom(); return true }
      if (yn === 'no') { rejectSymptomSummary(); return true }
      registerVoiceFail()
      say(L('symptomConfirmAskYesNo'))
      return true
    }
    if (awaitingAnswer) return processSymptomText(text, symptomDraft)
    return processSymptomText(text, null)
  }

  function confirmSymptom() {
    if (!pendingSymptom) return
    // Fresh date at the point of use (fix pass 11b): the 30 s tick `key`
    // can straddle midnight, so a symptom confirmed just after midnight
    // would be filed under yesterday.
    const merged = { ...pendingSymptom, date: todayKey(new Date()) }
    setPendingSymptom(null)
    setSymptomDraft(null)
    setSymptom(merged)
    if (merged.redFlag) {
      const sincePart = merged.since ? `, ${sinceText(merged.since)}` : ''
      const severityPart = merged.severity ? `, ${severityText(merged.severity)}` : ''
      createAlert('red-flag', L('redFlagAlert', { labels: labelsFor(merged.symptoms), sincePart, severityPart }), { key: 'redFlagAlert', vars: { symptomKeys: merged.symptoms.map((s) => s.key), since: merged.since || '', severity: merged.severity || '' } })
      sayAndEnd(L('symptomSavedRed'))
    } else {
      sayAndEnd(L('symptomSaved'))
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

  // First-share consent (fix pass 11a): the first share in a session
  // asks for a one-line confirm that the elder agreed; later shares go
  // straight through. The confirm box (below, next to the onboarding
  // gate) holds the pending action until Yes runs it or No cancels it.
  // The stored action is a function — wrapped in an updater so React
  // stores the action itself, not its return value.
  function gateShare(action) {
    if (shareConfirmedRef.current) { action(); return }
    setShareConfirm(() => action)
  }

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
    const text = L('doseShareText', { date: fmtDate(new Date()), name: spokenName(med), time: fmtTime(entryTime(entry)) })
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
        // Never repeat the identical question forever (fix pass 7):
        // count per flow instead, and escalate on the 2nd miss:
        // suggest a time (the part of the day the user named, else
        // morning 08:00) and read it back with the confirm prompt —
        // the next turn goes through the yes/no confirm branch, so
        // nothing is saved unconfirmed. A null time counts as a
        // global voice failure too (the per-flow counter is the
        // escalation mechanism, the global counter is the fallback
        // budget). The escalation itself resets the global streak
        // (fix pass 8b): it asks a NEW question, and the confirm
        // turn must work by voice — without the reset, two misses
        // would end the loop just as the confirm is spoken.
        registerVoiceFail()
        addMedTimeFailsRef.current += 1
        if (addMedTimeFailsRef.current >= 2) {
          const suggested = periodDefaultTime(text) || '08:00'
          addMedTimeFailsRef.current = 0
          setPendingMed({ name: pendingMed.name, time: suggested })
          resetVoiceFails()
          say(L('addMedConfirm', { name: pendingMed.name, time: fmtTime(suggested) }))
          return true
        }
        say(L('addMedAskTime', { name: pendingMed.name }))
        return true
      }
      addMedTimeFailsRef.current = 0
      setPendingMed({ name: pendingMed.name, time })
      say(L('addMedConfirm', { name: pendingMed.name, time: fmtTime(time) }))
      return true
    }
    // Confirming a pending medicine?
    if (pendingMed && pendingMed.time) {
      const yn = parseYesNoFor(text)
      if (yn === 'yes') { confirmAddMed(); return true }
      if (yn === 'no') {
        addMedTimeFailsRef.current = 0
        setPendingMed(null)
        sayAndEnd(L('addMedNo'))
        return true
      }
      registerVoiceFail()
      say(L('addMedConfirmAsk'))
      return true
    }
    const time = parseTimeFor(text)
    const name = extractMedNameFor(text)
    if (!name) {
      return false
    }
    // A bare "हाँ" / "yes" is an answer, never a medicine name: without
    // this guard a first-turn "हाँ" in add-medicine mode created a
    // medicine literally called "हाँ" (F1). The same holds for a lone
    // respectful "जी" or "ok"/"okay". Only the whole extracted name
    // being a yes/no word triggers it — "हाँ, बीपी की गोली" still
    // extracts a real name and proceeds.
    const bareYesNo = ['हाँ', 'हां', 'हा', 'हाँ जी', 'जी हाँ', 'जी', 'haan', 'han', 'ha', 'ji haan', 'ji', 'yes', 'ok', 'okay', 'no', 'नहीं', 'नही', 'nahi', 'naahi', 'nahin']
    if (bareYesNo.includes(name.trim().toLowerCase())) {
      return false
    }
    // A stuttered name ("vitmin") would otherwise be saved as a
    // misspelled duplicate — the exact dedupe in addMed can't catch
    // it. Correct it to the closest existing medicine; the confirm
    // step reads the corrected name back, so a wrong rescue is
    // caught by "no".
    const fuzzyHit = findMed(name) ? null : findMedFuzzy(name)
    const finalName = fuzzyHit ? fuzzyHit.name : name
    if (!time) {
      // Never silently default to 08:00 — ask for the time.
      addMedTimeFailsRef.current = 0
      setPendingMed({ name: finalName, time: null })
      say(L('addMedAskTime2', { name: finalName }))
      return true
    }
    addMedTimeFailsRef.current = 0
    setPendingMed({ name: finalName, time })
    say(L('addMedConfirm', { name: finalName, time: fmtTime(time) }))
    return true
  }

  function confirmAddMed() {
    if (!pendingMed || !pendingMed.time) return
    const { name, time } = pendingMed
    addMedTimeFailsRef.current = 0
    setPendingMed(null)
    addMed(name, time)
  }

  function addMed(name, time) {
    const trimmed = name.trim()
    if (!trimmed) return
    // Empty/invalid time is rejected, never stored and never announced
    // as success (an empty time used to wipe the whole list on reload).
    if (!isValidTimeString(time)) {
      sayAndEnd(L('addMedInvalidTime'))
      return
    }
    if (meds.some((m) => normalizeMedName(m.name) === normalizeMedName(trimmed))) {
      sayAndEnd(L('addMedExists', { name: trimmed }))
      return
    }
    // One unbounded input: cap the list at 50 medicines. Past that the
    // reminder tick, the spoken lists and the on-screen scroll all grow
    // without bound; 50 is far above any real daily schedule, and the
    // cap is spoken (and shown) so the user knows to remove one first.
    if (meds.length >= 50) {
      say(L('addMedCap', { max: 50 }))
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
    sayAndEnd(L('addMedAdded', { name: spokenName(med), time: fmtTime(time) }))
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
    const dayKey = todayKey(new Date())
    const next = { ...checkins, [dayKey]: { mood, time: new Date().toTimeString().slice(0, 5) } }
    if (!saveKey(KEYS.checkins, next)) {
      say(L('checkinSaveFail'))
      return
    }
    setCheckins(next)
    if (mood === 'kharab') {
      // Fresh date, not the 30 s tick `key`: the stored vars re-render
      // the alert text in the active language, so a stale tick date
      // would relabel a 00:05 check-in as yesterday.
      createAlert('checkin-kharab', L('checkinKharabAlert', { date: fmtDate(new Date()) }), { key: 'checkinKharabAlert', vars: { date: fmtDate(new Date()) } })
    }
    sayAndEnd(moodAckFor(lang, mood))
  }

  function handleCheckinSpeech(text) {
    // The decision is pure (src/lib/checkin.js) so it is unit-tested;
    // this function only performs the side effects.
    const r = resolveCheckin(text, lang, pendingCheckin)
    if (r.action === 'confirm') {
      const { mood } = pendingCheckin
      setPendingCheckin(null)
      recordCheckin(mood)
      return true
    }
    if (r.action === 'cancel') {
      setPendingCheckin(null)
      sayAndEnd(L('tapConfirmNo'))
      return true
    }
    if (r.action === 'ask') {
      askCheckin(r.mood)
      return true
    }
    return false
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
    if (pendingHelp) {
      setPendingHelp(false)
      createAlert('help', L('fallbackHelpAlert'), { key: 'fallbackHelpAlert', vars: {} })
      say(L('fallbackHelpCreated'))
      return
    }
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
    setShowAllDoseChoice(false)
    say(L('fallbackWhichOne', { names: capSpoken(remaining.map((m) => spokenName(m))) }))
  }

  function fallbackNo() {
    setVoiceFails(0)
    if (pendingSymptom) {
      rejectSymptomSummary()
      return
    }
    // "No" to a clarifying question is not an answer to it — keep the
    // draft and re-ask the question instead of discarding the intake
    // (and the "summary is gone" message is wrong: no summary exists yet).
    if (awaitingAnswer && symptomQuestion) {
      say(L(symptomQuestion))
      return
    }
    if (pendingHelp) { setPendingHelp(false); say(L('helpCancelled')); return }
    if (pendingDose) { setPendingDose(null); setAwaitingDoseChoice(false); say(L('tapConfirmNo')); return }
    if (pendingTapDose) { setPendingTapDose(null); say(L('tapConfirmNo')); return }
    if (pendingMed) { addMedTimeFailsRef.current = 0; setPendingMed(null); say(L('addMedNo')); return }
    if (pendingCheckin) { setPendingCheckin(null); say(L('tapConfirmNo')); return }
    if (pendingDelete) { setPendingDelete(null); say(L('tapConfirmNo')); return }
    say(L('fallbackNoPending'))
  }

  // "I need help" asks first, then creates a family alert — the same
  // confirm-before-act as doses. The first tap (or a Yes while the
  // question is open) creates the alert; sharing stays a separate tap:
  // the alert appears below with its own share button, never auto-opened.
  function fallbackHelp() {
    setVoiceFails(0)
    if (pendingHelp) {
      setPendingHelp(false)
      createAlert('help', L('fallbackHelpAlert'), { key: 'fallbackHelpAlert', vars: {} })
      say(L('fallbackHelpCreated'))
      return
    }
    setPendingHelp(true)
    say(L('helpConfirmAsk'))
  }

  // Pick a remaining dose from the big buttons (bare "took my medicine" choice):
  // still asks for confirmation — nothing is ever logged unconfirmed.
  function chooseDose(med) {
    // The spoken confirm expects a voice answer: join the loop so the
    // mic restarts after the question (N2). Without this, a dose-choice
    // tap after the 20 s timeout strands a voice-only user — the loop
    // is idle, so the TTS-end resume does nothing and the mic stays dead.
    speakThenListen('dose')
    if (takenIds.has(med.id)) {
      setAwaitingDoseChoice(false)
      say(L('doseAlreadyTaken', { name: spokenName(med) }))
      return
    }
    setAwaitingDoseChoice(false)
    // Tap-initiated, like requestTapDose: the log source is 'tap'.
    setPendingDose({ ...med, via: 'tap' })
    say(L('doseConfirmAsk', { name: spokenName(med) }))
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
    setOnboarded(null)
    // Share consent is reset too (fix pass 14): clearAllStoredData
    // already removed the persisted record, but the in-memory state
    // and the per-session ref would otherwise survive — the persist
    // effect would re-save the old record and the next share in the
    // same session would skip the confirm. A pending share action is
    // cleared as well: it references pre-wipe data.
    setShareConsent(null)
    shareConfirmedRef.current = false
    setShareConfirm(null)
    setReminded({ date: '', ids: [] })
    setNotifOn(false)
    setLastLogged(null)
    setPendingDose(null)
    setPendingTapDose(null)
    setPendingSymptom(null)
    setPendingMed(null)
    setPendingCheckin(null)
    setPendingDelete(null)
    setPendingHelp(false)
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
    // The wipe is deliberate: the damaged-data banner goes with it
    // (clearAllStoredData already cleared the corrupt-key set).
    setDataDamaged(false)
    say(L('wipeDone'))
  }

  function clearTodayLog() {
    // Fresh date at the point of use (fix pass 11b): the 30 s tick `key`
    // can straddle midnight — clearing just after midnight must clear
    // today's log, not yesterday's.
    const dayKey = todayKey(new Date())
    const next = { ...log, [dayKey]: {} }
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
    if (graceTimerRef.current) { clearTimeout(graceTimerRef.current); graceTimerRef.current = null }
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
    // An explicit toggle MUST switch (fix pass 8): a pending question
    // is abandoned, not re-spoken in the new language — re-speaking it
    // trapped the user in the same question. The loop stays live in
    // the same mode, so the next turn is heard in the new language.
    if (pendingSection() || pendingHelp) {
      abandonPending()
      say(t(next, 'switchLeaving'), next)
      return
    }
    say(pendingQuestionText({ pendingSymptom, symptomQuestion, pendingHelp, pendingDose, pendingTapDose, pendingMed, pendingCheckin, todaysCheckin, pendingDelete, awaitingDoseChoice, remaining }, next), next)
  }

  // The sorry line for a turn that failed even after its one retry:
  // the same line the flow handler used to speak itself. A pending
  // check-in re-asks yes/no instead (the check-in handler's branch).
  function notUnderstoodKeyFor(mode) {
    if (mode === 'symptom') return 'symptomNotUnderstood'
    if (mode === 'addmed') return 'addMedNotUnderstood'
    if (mode === 'checkin') return (convRef.current && convRef.current.pendingCheckin) ? 'tapSayYesNo' : 'checkinNotUnderstood'
    return 'doseNotUnderstood' // dose + remaining (which delegates to dose)
  }

  // Abandon every UNCONFIRMED pending question (fix pass 8): only an
  // explicit user tap/switch may do this, never the app on its own.
  // Nothing confirmed is ever discarded — a logged dose, a saved
  // symptom or a recorded check-in is already stored, and a delete
  // abandoned here simply does not happen. The per-flow add-med
  // counter resets so the abandoned flow cannot escalate later.
  function abandonPending() {
    setPendingDose(null)
    setPendingTapDose(null)
    setPendingSymptom(null)
    setSymptomDraft(null)
    setSymptomQuestion('')
    setAwaitingAnswer(null)
    setPendingMed(null)
    setPendingCheckin(null)
    setPendingDelete(null)
    setPendingHelp(false)
    setAwaitingDoseChoice(false)
    addMedTimeFailsRef.current = 0
  }

  // ---------- Section guard: a pending confirmation is never orphaned ----------
  // Which collapsible section holds a pending confirmation right now (or
  // null). A mic tap or section toggle that would hide that section is
  // refused: the pending question is re-spoken instead, so the user can
  // answer it by voice (or tap its Yes/No) before moving on. The help
  // confirm lives in the always-visible fallback section, so it is not
  // a section — but it still blocks other mics until answered.
  function pendingSection() {
    if (pendingSymptom || symptomQuestion) return 'symptom'
    if (pendingDose || pendingTapDose || awaitingDoseChoice || pendingDelete) return 'dose'
    if (pendingMed) return 'addmed'
    if (pendingCheckin) return 'checkin'
    return null
  }

  // Toggle a section. Leaving the section that holds a pending confirm
  // — collapsing it, or opening a different one — abandons the
  // unconfirmed question (fix pass 8) instead of re-speaking it: the
  // tap is an explicit switch, and re-speaking trapped the user in the
  // same question. Re-opening the pending section itself keeps it.
  function toggleSection(name) {
    const pending = pendingSection()
    if (pending && (name !== pending || openSection === name)) {
      abandonPending()
      stopListening(true)
      setOpenSection(openSection === name ? null : name)
      say(L('switchLeaving'))
      return
    }
    setOpenSection(openSection === name ? null : name)
  }

  // Start listening in a section. An explicit mic tap on a different
  // option MUST switch (fix pass 8): the pending confirm in the other
  // section is abandoned and the loop restarts cleanly in the new
  // mode, instead of refusing and re-speaking the old question.
  function startListen(section, mode, handler) {
    const pending = pendingSection()
    if (pendingHelp || (pending && pending !== section)) {
      abandonPending()
      setOpenSection(section)
      speakThenListen(mode)
      say(L('switchLeaving'))
      return
    }
    setOpenSection(section)
    listen(mode, handler)
  }

  // Move keyboard focus to a newly appeared confirm/question box so a
  // screen-reader user lands on it (the boxes carry role="alertdialog").
  useEffect(() => {
    const target = shareConfirm ? 'share'
      : pendingSymptom || symptomQuestion ? 'symptom'
      : pendingDose || pendingTapDose ? 'dose'
      : pendingHelp ? 'help'
      : pendingMed ? 'addmed'
      : pendingCheckin ? 'checkin'
      : pendingDelete ? 'delete'
      : pendingClearLog ? 'clearlog'
      : pendingWipe || pendingWipe2 ? 'wipe'
      : notifExplain ? 'notif'
      : null
    if (!target) return
    const el = document.querySelector(`[data-confirm="${target}"]`)
    if (el) el.focus()
  }, [shareConfirm, pendingSymptom, symptomQuestion, pendingDose, pendingTapDose, pendingHelp, pendingMed, pendingCheckin, pendingDelete, pendingClearLog, pendingWipe, pendingWipe2, notifExplain])

  const micLabel = (mode, label) => (listening === mode ? L('listeningMic') : label)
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
          <button className="help-btn" onClick={() => setOnboarded(null)} aria-label={L('helpBtnAria')}>{L('helpBtn')}</button>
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
              <li>{L('onboardPrivacy5')}</li>
            </ul>
            <p>{L('onboardSharedDevice')}</p>
          </div>
          {/* Consent record (fix pass 11a): the start tap stores the
              privacy-text version AND the time, not a bare boolean. */}
          <button className="big-btn yes" onClick={() => setOnboarded({ v: CONSENT_VERSION, at: new Date().toISOString() })}>{L('onboardStart')}</button>
          <button className="small-btn" onClick={() => say(L('onboardSpoken'))}>{L('onboardHearAgain')}</button>
        </section>
      )}

      {/* What the app heard / said — always on screen, very large */}
      <section className="spoken" aria-live="polite">
        <p className="spoken-label">{L('spokenLabel')}</p>
        <p className="spoken-text">{message}</p>
        {heard && <p className="heard">{L('heardPrefix')} “{heard}”</p>}
        {listening && (
          <p className="listening">{L('listeningText')} <ListenCountdown key={listenSeq} active={Boolean(listening)} lang={lang} /></p>
        )}
        {(loopLive || listening) && (
          <button className="stop-btn" onClick={() => stopListening(false)}>{L('stopBtn')}</button>
        )}
      </section>

      {/* Functional sections stay gated until the first-run onboarding
          is dismissed — the box above is an introduction, not a consent
          form the app ignores. */}
      {onboarded && (<>
      {shareConfirm && (
        <div className="confirm" data-confirm="share" tabIndex={-1} role="alertdialog" aria-label={L('shareConfirmAsk')}>
          <p>{L('shareConfirmAsk')}</p>
          <p className="hint">{L('shareConsentNote')}</p>
          <div className="share-row">
            <button className="big-btn yes" onClick={() => { const action = shareConfirm; shareConfirmedRef.current = true; setShareConsent({ v: CONSENT_VERSION, at: new Date().toISOString() }); setShareConfirm(null); action() }}>{L('fallbackYes')}</button>
            <button className="big-btn no" onClick={() => { setShareConfirm(null); say(L('tapConfirmNo')) }}>{L('fallbackNo')}</button>
          </div>
        </div>
      )}
      {/* The help confirm lives OUTSIDE the voice-failure gate (fix pass
          11b): a voice-triggered "मदद चाहिए" used to block other mics
          with no on-screen Yes/No until voice failed twice more. It
          shows whenever a help confirm is pending, with its own
          Yes/No — the fallback section below keeps its buttons. */}
      {pendingHelp && (
        <div className="confirm" data-confirm="help" tabIndex={-1} role="alertdialog" aria-label={L('helpConfirmAsk')}>
          <p>{L('helpConfirmAsk')}</p>
          <div className="share-row">
            <button className="big-btn yes" onClick={fallbackHelp}>{L('fallbackYes')}</button>
            <button className="big-btn no" onClick={() => { setPendingHelp(false); say(L('helpCancelled')) }}>{L('fallbackNo')}</button>
          </div>
        </div>
      )}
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
          <button className="mic-btn" aria-label={L('doseMicAria')} onClick={() => startListen('dose', 'dose', handleDoseSpeech)} disabled={listening === 'dose'}>
            {micLabel('dose', L('doseMic'))}
          </button>
          <button className="section-toggle" onClick={() => toggleSection('dose')} aria-expanded={openSection === 'dose'} aria-label={L('sectionToggleAria', { section: L('doseTitle') })}>{openSection === 'dose' ? '▾' : '▸'}</button>
        </div>
        {openSection === 'dose' && (
          <>
            <p className="hint">{L('doseHint')}</p>
        {awaitingDoseChoice && remaining.length > 0 && (
          <div className="question">
            <p>{L('doseChoiceQ')}</p>
            <div className="share-row">
              {(showAllDoseChoice ? remaining : remaining.slice(0, 5)).map((m) => (
                <button key={m.id} className="big-btn" onClick={() => chooseDose(m)}>{dispName(m)}{isSeedMedId(m.id) ? ` ${L('demoTag')}` : ''} — {fmtTime(m.time)}</button>
              ))}
            </div>
            {remaining.length > 5 && !showAllDoseChoice && (
              <button className="small-btn" onClick={() => setShowAllDoseChoice(true)}>{L('doseChoiceShowAll')} ({remaining.length})</button>
            )}
          </div>
        )}
        {pendingDoseAny && (
          <div className="confirm" data-confirm="dose" tabIndex={-1} role="alertdialog" aria-label={L('confirmDoseAria', { name: dispName(pendingDoseAny) })}>
            <p>{L('confirmDoseBefore')}<strong>{dispName(pendingDoseAny)}</strong>{L('confirmDoseAfter')}</p>
            <button className="big-btn yes" onClick={() => confirmPendingDose('tap')}>{L('yesCorrect')}</button>
            <button className="big-btn no" onClick={() => { const wasTap = pendingDoseWasTap; setPendingDose(null); setPendingTapDose(null); say(wasTap ? L('tapConfirmNo') : L('doseConfirmNoTap')) }}>{L('noWrong')}</button>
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
          <div className="confirm" data-confirm="delete" tabIndex={-1} role="alertdialog" aria-label={L('deleteMedAsk', { name: dispName(pendingDelete) })}>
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
          <button className="mic-btn secondary" aria-label={L('remainingMicAria')} onClick={() => startListen('remaining', 'remaining', handleRemainingSpeech)} disabled={listening === 'remaining'}>
            {micLabel('remaining', L('remainingMic'))}
          </button>
          <button className="section-toggle" onClick={() => toggleSection('remaining')} aria-expanded={openSection === 'remaining'} aria-label={L('sectionToggleAria', { section: L('remainingTitle') })}>{openSection === 'remaining' ? '▾' : '▸'}</button>
        </div>
        {openSection === 'remaining' && (
          <>
            <p className="hint">{L('remainingHint')}</p>
            <button className="big-btn" onClick={handleRemaining}>{L('remainingBtn')}</button>
        <button className="big-btn" onClick={() => { if (notifOn) { setNotifOn(false); say(L('notifOff')) } else { setNotifExplain(true) } }}>
          {notifOn ? L('notifOnBtn') : L('notifOffBtn')}
        </button>
        {notifExplain && !notifOn && (
          <div className="confirm" data-confirm="notif" tabIndex={-1} role="alertdialog" aria-label={L('notifExplain')}>
            <p>{L('notifExplain')}</p>
            <button className="big-btn yes" onClick={() => { setNotifExplain(false); enableNotifications() }}>{L('notifExplainUnderstand')}</button>
            <button className="big-btn no" onClick={() => setNotifExplain(false)}>{L('notifExplainCancel')}</button>
          </div>
        )}
        {missed.length > 0 && (
          <p className="missed">{L('missedText', { names: capSpoken(missed.map((m) => spokenName(m))) })}</p>
        )}
          </>
        )}
      </section>

      {/* Flow C — symptom intake */}
      <section className="card">
        <div className="section-head">
          <h2>{L('symptomTitle')}</h2>
          <button className="mic-btn" aria-label={L('symptomMicAria')} onClick={() => startListen('symptom', 'symptom', handleSymptomSpeech)} disabled={listening === 'symptom'}>
            {micLabel('symptom', L('symptomMic'))}
          </button>
          <button className="section-toggle" onClick={() => toggleSection('symptom')} aria-expanded={openSection === 'symptom'} aria-label={L('sectionToggleAria', { section: L('symptomTitle') })}>{openSection === 'symptom' ? '▾' : '▸'}</button>
        </div>
        {openSection === 'symptom' && (
          <>
            <p className="hint">{L('symptomHint', { count: SYMPTOMS.length })}</p>
        <div className="type-fallback">
          <label htmlFor="symptom-text">{L('symptomInputAria')}</label>
          <input
            id="symptom-text"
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
          <div className="question" data-confirm="symptom" tabIndex={-1} role="alertdialog" aria-label={L(symptomQuestion)}>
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
            <button className="mic-btn secondary" aria-label={L('symptomAnswerMicAria')} onClick={() => startListen('symptom', 'symptom', handleSymptomSpeech)} disabled={listening === 'symptom'}>
              {micLabel('symptom', L('symptomAnswerMic'))}
            </button>
          </div>
        )}

        {pendingSymptom && pendingSymptom.symptoms.length > 0 && (
          <div className="summary pending-summary" data-confirm="symptom" tabIndex={-1} role="alertdialog" aria-label={L('pendingSummaryTitle')}>
            <h3>{L('pendingSummaryTitle')}</h3>
            <p><strong>{L('summarySymptomLabel')}</strong> {labelsFor(pendingSymptom.symptoms)}</p>
            <p><strong>{L('summarySinceLabel')}</strong> {pendingSymptom.since ? sinceText(pendingSymptom.since) : L('notToldSince')}</p>
            <p><strong>{L('summarySeverityLabel')}</strong> {pendingSymptom.severity ? severityText(pendingSymptom.severity) : L('notToldSeverity')}</p>
            <p className="hint">{L('pendingHint')}</p>
            <div className="share-row">
              <button className="big-btn yes" onClick={confirmSymptom}>{L('yesCorrect')}</button>
              <button className="big-btn no" onClick={rejectSymptomSummary}>{L('noWrong')}</button>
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
            <p className="hint">{L('shareConsentNote')}</p>
            <div className="share-row">
              <button className="big-btn yes" onClick={() => gateShare(shareSummary)}>{L('shareBtn')}</button>
              <button className="big-btn" onClick={() => gateShare(copySummary)}>{copied ? L('copiedBtn') : L('copyBtn')}</button>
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
          <button className="mic-btn secondary" aria-label={L('checkinMicAria')} onClick={() => startListen('checkin', 'checkin', handleCheckinSpeech)} disabled={listening === 'checkin'}>
            {micLabel('checkin', L('checkinMic'))}
          </button>
          <button className="section-toggle" onClick={() => toggleSection('checkin')} aria-expanded={openSection === 'checkin'} aria-label={L('sectionToggleAria', { section: L('checkinTitle') })}>{openSection === 'checkin' ? '▾' : '▸'}</button>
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
          <div className="confirm" data-confirm="checkin" tabIndex={-1} role="alertdialog" aria-label={L('checkinConfirmAsk', { mood: moodLabel(pendingCheckin.mood) })}>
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
          <button className="section-toggle" onClick={() => toggleSection('alerts')} aria-expanded={openSection === 'alerts'} aria-label={L('sectionToggleAria', { section: L('alertsTitle') })}>{openSection === 'alerts' ? '▾' : '▸'}</button>
        </div>
        {openSection === 'alerts' && (
          <>
            <p className="hint">{L('alertsHint')}</p>
            <p className="hint">{L('shareConsentNote')}</p>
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
                  {a.status === 'pending' && <button className="small-btn" onClick={() => gateShare(() => shareAlert(a))}>{L('alertShareBtn')}</button>}
                  {/* Acknowledgement needs no share first: a pending alert
                      can be marked seen on this device directly. */}
                  {(a.status === 'pending' || a.status === 'shared') && <button className="small-btn" onClick={() => markAlertAcknowledged(a.id)}>{L('alertMarkSeenBtn')}</button>}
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
          <button className="mic-btn secondary" aria-label={L('addMicAria')} onClick={() => startListen('addmed', 'addmed', handleAddMedSpeech)} disabled={listening === 'addmed'}>
            {micLabel('addmed', L('addMic'))}
          </button>
          <button className="section-toggle" onClick={() => toggleSection('addmed')} aria-expanded={openSection === 'addmed'} aria-label={L('sectionToggleAria', { section: L('addTitle') })}>{openSection === 'addmed' ? '▾' : '▸'}</button>
        </div>
        {openSection === 'addmed' && (
          <>
            <p className="hint">{L('addHint')}</p>
        {pendingMed && (
          <div className="confirm" data-confirm="addmed" tabIndex={-1} role="alertdialog" aria-label={`${L('addConfirmBefore')}${pendingMed.name}${pendingMed.time ? ` — ${fmtTime(pendingMed.time)}` : ''}${L('addConfirmAfter')}`}>
            <p>{L('addConfirmBefore')}<strong>{pendingMed.name}</strong>{pendingMed.time ? ` — ${fmtTime(pendingMed.time)}` : L('addConfirmNoTime')}{L('addConfirmAfter')}</p>
            {pendingMed.time ? (
              <>
                <button className="big-btn yes" onClick={confirmAddMed}>{L('yesCorrect')}</button>
                <button className="big-btn no" onClick={() => { addMedTimeFailsRef.current = 0; setPendingMed(null); say(L('addMedNo')) }}>{L('noWrong')}</button>
              </>
            ) : (
              <button className="mic-btn secondary" aria-label={L('addTimeMicAria')} onClick={() => startListen('addmed', 'addmed', handleAddMedSpeech)} disabled={listening === 'addmed'}>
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
          {(!newMedName.trim() || !newMedTime) && <p className="hint">{L('addNeedBoth')}</p>}
        </div>
          </>
        )}
      </section>

      {/* Dose log */}
      <section className="card">
        <div className="section-head">
          <h2>{L('logTitle', { date: fmtDate(now) })}</h2>
          <button className="section-toggle" onClick={() => toggleSection('log')} aria-expanded={openSection === 'log'} aria-label={L('sectionToggleAria', { section: L('logTitle') })}>{openSection === 'log' ? '▾' : '▸'}</button>
        </div>
        {openSection === 'log' && (
          <>
            <p className="log-line">{L('logTaken', { taken: takenIds.size, total: meds.length })}</p>
        <p className="log-line">{L('logRemaining', { remaining: remaining.length })}</p>
        {weekVoice && (<p className="log-line">{L('weekVoiceShare', { voice: weekVoice.voice, scheduled: weekVoice.scheduled, pct: weekVoice.pct })}</p>)}
        {weekVoiceFirst && (<p className="log-line">{L('weekVoiceFirst', { voice: weekVoiceFirst.voice, scheduled: weekVoiceFirst.scheduled, pct: weekVoiceFirst.pct, start: fmtDate(new Date(`${weekVoiceFirst.start}T00:00:00`)), end: fmtDate(new Date(`${weekVoiceFirst.end}T00:00:00`)) })}{weekVoiceFirst.days < 7 ? ` ${L('weekVoiceFirstPartial', { days: weekVoiceFirst.days })}` : ''}</p>)}
        <p className="hint">{L('shareConsentNote')}</p>
        {meds.map((m) => {
          const taken = takenIds.has(m.id)
          return (
            <p key={m.id} className="log-line">
              {taken
                ? L('logTakenLine', { name: dispName(m), time: fmtTime(entryTime(todayLog[m.id])) })
                : L('logPendingLine', { name: dispName(m), time: fmtTime(m.time) })}
              {isSeedMedId(m.id) ? ` ${L('demoTag')}` : ''}
              {taken && (
                <span className="med-actions">
                  <button className="small-btn" onClick={() => gateShare(() => shareDose(m))}>{L('shareBtn')}</button>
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
          <div className="confirm" data-confirm="clearlog" tabIndex={-1} role="alertdialog" aria-label={L('clearLogConfirmAsk')}>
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
          <div className="confirm" data-confirm="wipe" tabIndex={-1} role="alertdialog" aria-label={L('wipeConfirmAsk')}>
            <p>{L('wipeConfirmAsk')}</p>
            <button className="big-btn yes" onClick={() => { setPendingWipe(false); setPendingWipe2(true) }}>{L('fallbackYes')}</button>
            <button className="big-btn no" onClick={() => setPendingWipe(false)}>{L('fallbackNo')}</button>
          </div>
        )}
        {pendingWipe2 && (
          <div className="confirm" data-confirm="wipe" tabIndex={-1} role="alertdialog" aria-label={L('wipeConfirmAsk2')}>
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
