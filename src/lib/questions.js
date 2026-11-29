// ---------- General questions (rule-based, no API, no network) ----------
// Answers basic questions about the user's own medicines, doses and the
// time, in Hindi, English and Hinglish mixes — the small offline layer
// for anything outside the programmed flows (dose log, what's-left,
// symptom intake, check-in, add-medicine). Pure functions on local
// state only: answerGeneralQuestion(text, lang, ctx) with
// ctx = { medicines, todayLog, now }.
//
// Returns { key, vars } (an i18n key + interpolation vars, spoken by
// the caller) or null when the text is not a general question.
//
// Precedence is deliberate, and it is the whole point of this module:
// the matcher only fires on clear question patterns (question words:
// what/when/how many/did / kya/kab/kitni/kaun) and defers to the
// flows — a dose-logging utterance ("le li", a bare medicine name),
// a what's-left question ("kya bacha hai") and a symptom report
// never match here, so they still reach their own handlers first.
// Anything with a question word that matches no intent gets one
// helpful line naming what the app CAN answer (qNotUnderstood)
// instead of looping or repeating a question.

import { hasWord, normalizeText, findMedBySpeech, parseSymptom, parseTimeFromSpeech } from './parseHindi.js'
import { parseSymptomEn, parseTimeEn } from './parseEnglish.js'
import { medDisplayName, formatTimeFor } from './i18n.js'
import { escapeRegExp } from './parseShared.js'

const QUESTION_WORDS = ['what', 'when', 'how', 'did', 'which', 'kya', 'kab', 'kitni', 'kitne', 'kaun', 'kaunsi', 'kaun si']
const MED_WORDS = ['medicine', 'medicines', 'dawai', 'dawa', 'dawaiyaan', 'dawaiyan', 'tablet', 'tablets', 'goli', 'goliyan', 'goliyaan']
const DOSE_WORDS = ['dose', 'dawa', 'dawai', 'medicine', 'tablet', 'goli']
const TAKE_WORDS = ['take', 'took', 'taken', 'liya', 'li', 'lena', 'lene', 'kha', 'khayi', 'pee', 'pi']

// What's-left is its own flow: "kya bacha hai" / "what is left" must
// reach handleRemainingSpeech, never this layer.
const REMAINING_WORDS = ['bacha', 'bache', 'baaki', 'baki', 'बचा', 'बचे', 'बाकी', 'left', 'remaining']

// Words after "my" / "meri" that name no specific medicine — "did I
// take my medicine today" is a list question, not an unknown one.
const UNKNOWN_SKIP = ['medicine', 'medicines', 'tablet', 'tablets', 'dawai', 'dawa', 'dawaiyaan', 'dawaiyan', 'goli', 'dose', 'doses', 'next', 'morning', 'evening', 'afternoon', 'night', 'subah', 'shaam', 'sham', 'raat', 'dopehar']

function hasAny(t, words) {
  return words.some((w) => hasWord(t, w))
}

/** Index of a whole-word (or phrase) match, or -1. Used for word order. */
function wordIndex(t, word) {
  const padded = ` ${t} `
  const re = new RegExp(`[^\\p{L}\\p{M}\\p{N}]${escapeRegExp(word)}(?=[^\\p{L}\\p{M}\\p{N}])`, 'iu')
  const m = padded.match(re)
  return m ? m.index : -1
}

function firstIndex(t, words) {
  let best = -1
  for (const w of words) {
    const i = wordIndex(t, w)
    if (i !== -1 && (best === -1 || i < best)) best = i
  }
  return best
}

function isHelp(t) {
  return hasAny(t, ['help', 'madad']) || hasWord(t, 'kya kar sakte') || hasWord(t, 'what can you do')
}

function isCount(t) {
  // A take-word means the user asks how many they TOOK, not how many
  // they have — that is the taken-today intent, checked after this.
  return hasAny(t, ['how many', 'kitni', 'kitne']) && hasAny(t, MED_WORDS) && !hasAny(t, TAKE_WORDS)
}

function isNextDose(t) {
  return (
    (hasAny(t, ['next', 'agli', 'agle', 'agla']) && hasAny(t, DOSE_WORDS)) ||
    (hasWord(t, 'kab') && hasAny(t, DOSE_WORDS))
  )
}

function isTakenToday(t) {
  // The question word must come BEFORE the take-word: "kya liya" is a
  // question, but "le li kya" is a dose log with a tag question
  // ("right?") — that one still belongs to the dose flow.
  const q = firstIndex(t, QUESTION_WORDS)
  const tk = firstIndex(t, TAKE_WORDS)
  return q !== -1 && tk !== -1 && q < tk
}

function isTimeNow(t) {
  return hasWord(t, 'what time') || hasWord(t, 'kitne baje') || hasWord(t, 'time kya') || hasWord(t, 'samay kya')
}

function isList(t) {
  // A take-word means the sentence is a dose log with a tag question
  // ("BP tablet le li kya"), not a list question — taken-today is
  // checked before this and only passes when the question word comes
  // first, so anything reaching here with a take-word is a log.
  return hasAny(t, MED_WORDS) && hasAny(t, ['what', 'which', 'kaun', 'kaunsi', 'kaun si', 'kya', 'list', 'batao']) && !hasAny(t, TAKE_WORDS)
}

function fmtTime(lang, hhmm) {
  return formatTimeFor(lang, hhmm)
}

/** Find a medicine by spoken name, trying both languages' display names. */
function findNamedMed(text, medicines, lang) {
  const otherLang = lang === 'en' ? 'hi' : 'en'
  const named = medicines.map((m) => ({ ...m, name: medDisplayName(m, lang) }))
  const namedOther = medicines.map((m) => ({ ...m, name: medDisplayName(m, otherLang) }))
  return findMedBySpeech(named, text) || findMedBySpeech(namedOther, text)
}

function nowHHMM(now) {
  const d = now instanceof Date ? now : new Date(now)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function listAnswer(medicines, lang) {
  if (medicines.length === 0) return { key: 'qListMedsEmpty', vars: {} }
  const list = medicines
    .map((m) => `${medDisplayName(m, lang)} — ${fmtTime(lang, m.time)}`)
    .join(', ')
  return { key: 'qListMeds', vars: { list } }
}

function nextDoseAnswer(medicines, todayLog, now, lang) {
  if (medicines.length === 0) return { key: 'qListMedsEmpty', vars: {} }
  const nowStr = nowHHMM(now)
  const takenIds = new Set(Object.keys(todayLog || {}))
  const byTime = (a, b) => a.time.localeCompare(b.time)
  // Next upcoming dose today that has not been taken yet.
  const upcoming = medicines.filter((m) => !takenIds.has(m.id) && m.time >= nowStr).sort(byTime)
  if (upcoming.length > 0) {
    const m = upcoming[0]
    return { key: 'qNextDose', vars: { name: medDisplayName(m, lang), time: fmtTime(lang, m.time) } }
  }
  // Everything left is overdue — the next one to take is the earliest
  // overdue dose, not silence.
  const remaining = medicines.filter((m) => !takenIds.has(m.id)).sort(byTime)
  if (remaining.length > 0) {
    const m = remaining[0]
    return { key: 'qNextDose', vars: { name: medDisplayName(m, lang), time: fmtTime(lang, m.time) } }
  }
  // All taken: the first dose tomorrow is the earliest by time.
  const first = [...medicines].sort(byTime)[0]
  return { key: 'qNextDoseTomorrow', vars: { name: medDisplayName(first, lang), time: fmtTime(lang, first.time) } }
}

function takenTodayAnswer(text, t, medicines, todayLog, lang) {
  const takenIds = Object.keys(todayLog || {})
  // A named medicine? Try the active language's display names, then
  // the other language's — "BP tablet" is asked in Hindi mode too.
  const hit = findNamedMed(text, medicines, lang)
  if (hit) {
    const med = medicines.find((m) => m.id === hit.id)
    const entry = (todayLog || {})[med.id]
    if (entry) {
      return { key: 'qTakenYes', vars: { name: medDisplayName(med, lang), time: fmtTime(lang, entry.time) } }
    }
    return { key: 'qTakenNo', vars: { name: medDisplayName(med, lang), time: fmtTime(lang, med.time) } }
  }
  // "my X" names a specific medicine that is not in the list.
  const myMatch = t.match(/\b(?:my|meri|mere)\s+([a-z\p{L}\p{M}]+)/u)
  if (myMatch && !UNKNOWN_SKIP.includes(myMatch[1].toLowerCase())) {
    return { key: 'qTakenUnknown', vars: { name: myMatch[1] } }
  }
  // Otherwise list everything taken today.
  const taken = medicines.filter((m) => takenIds.includes(m.id))
  if (taken.length === 0) return { key: 'qTakenTodayNone', vars: {} }
  const list = taken
    .map((m) => `${medDisplayName(m, lang)} — ${fmtTime(lang, (todayLog[m.id] || {}).time || m.time)}`)
    .join(', ')
  return { key: 'qTakenToday', vars: { list } }
}

export function answerGeneralQuestion(text, lang, ctx) {
  const medicines = ctx?.medicines || []
  const todayLog = ctx?.todayLog || {}
  const now = ctx?.now || new Date()
  const t = normalizeText(text)
  if (!t) return null
  // Flows win: what's-left and symptom reports never match here.
  if (hasAny(t, REMAINING_WORDS)) return null
  if (parseSymptom(text).symptoms.length > 0 || parseSymptomEn(text).symptoms.length > 0) return null
  // Bare "help" / "madad" is a question even without a question word.
  if (isHelp(t)) return { key: 'qHelp', vars: {} }
  if (!QUESTION_WORDS.some((w) => hasWord(t, w))) return null
  if (isCount(t)) return { key: 'qCount', vars: { count: String(medicines.length) } }
  // Taken-today is checked before next-dose: "kab BP tablet li" asks
  // when it was taken, not when the next one is due.
  if (isTakenToday(t)) return takenTodayAnswer(text, t, medicines, todayLog, lang)
  if (isNextDose(t)) return nextDoseAnswer(medicines, todayLog, now, lang)
  if (isTimeNow(t)) return { key: 'qTimeNow', vars: { time: fmtTime(lang, nowHHMM(now)) } }
  if (isList(t)) return listAnswer(medicines, lang)
  // A clear question the app cannot answer — say so helpfully, once,
  // naming what it CAN answer, instead of looping. But a tag question
  // on a flow input ("8 baje kya", "le li kya") is still the flow's
  // input, not an unrecognised question: if the text parses as a time,
  // names a medicine, or contains a take-word, let the flow handler
  // have it instead.
  if (
    parseTimeFromSpeech(text) !== null ||
    parseTimeEn(text) !== null ||
    hasAny(t, TAKE_WORDS) ||
    findNamedMed(text, medicines, lang)
  ) {
    return null
  }
  return { key: 'qNotUnderstood', vars: {} }
}
