// ---------- English parsing (rule-based, no API, no network) ----------
// Mirror of parseHindi.js for English mode: the SAME 30 symptom keys, so a
// stored symptom re-labels in the active language. English has NO कल
// ambiguity — "yesterday" and "tomorrow" are distinct words, so there is
// no kal flow in English mode (kalAmbiguous is always false).

import { escapeRegExp, applyPeriodEn, PERIOD_DEFAULTS, SPECIFIC_PAIN_KEYS, RED_FLAGS } from './parseShared.js'

/** Lower-case, collapse whitespace. */
export function normalizeEn(text) {
  return String(text || '').toLowerCase().replace(/['’]/g, "'").replace(/\s+/g, ' ').trim()
}

/** Whole-word / whole-phrase match (ASCII word boundaries work for English). */
export function hasWordEn(text, word) {
  const t = ` ${normalizeEn(text)} `
  const w = normalizeEn(word)
  const re = new RegExp(`[^a-z0-9]${escapeRegExp(w)}(?=[^a-z0-9])`, 'i')
  return re.test(t)
}

export function hasAnyWordEn(text, words) {
  return words.some((w) => hasWordEn(text, w))
}

// ---------- Symptoms: same 35 keys as SYMPTOMS in parseHindi.js ----------
export const SYMPTOMS_EN = [
  { key: 'bukhaar', label: 'Fever', words: ['fever', 'temperature', 'high temperature'] },
  { key: 'khaansi', label: 'Cough', words: ['cough', 'coughing'] },
  { key: 'sardi', label: 'Cold', words: ['cold', 'have a cold', 'have cold', 'caught a cold', 'got a cold', 'runny nose', 'blocked nose', 'stuffy nose'] },
  { key: 'sir-dard', label: 'Headache', words: ['headache', 'head hurts', 'head pain', 'pain in my head'] },
  { key: 'pet-dard', label: 'Stomach pain', words: ['stomach pain', 'stomach ache', 'tummy pain', 'tummy ache', 'pain in my stomach', 'abdominal pain', 'stomach hurts'] },
  { key: 'seene-dard', label: 'Chest pain', words: ['chest pain', 'pain in my chest', 'chest hurts'] },
  { key: 'saans', label: 'Difficulty breathing', words: ['difficulty breathing', 'breathlessness', 'shortness of breath', 'breathing problem', 'trouble breathing', 'cannot breathe', "can't breathe"] },
  { key: 'chakkar', label: 'Dizziness', words: ['dizzy', 'dizziness', 'lightheaded', 'light-headed'] },
  { key: 'ulti', label: 'Vomiting', words: ['vomiting', 'vomit', 'throwing up', 'nausea', 'nauseous', 'feel like vomiting'] },
  { key: 'dast', label: 'Diarrhoea', words: ['diarrhoea', 'diarrhea', 'loose motions', 'loose motion', 'loose stool'] },
  { key: 'thakan', label: 'Weakness / fatigue', words: ['weakness', 'weak', 'tired', 'fatigue', 'tiredness', 'exhausted'] },
  { key: 'dard', label: 'Body pain', words: ['body pain', 'body ache', 'pain all over', 'neck pain', 'pain in my neck', 'neck hurts'] },
  { key: 'gale', label: 'Sore throat', words: ['sore throat', 'throat pain', 'throat hurts'] },
  { key: 'bhukh', label: 'Loss of appetite', words: ['loss of appetite', 'no appetite', 'not hungry', "don't feel hungry", 'no hunger', 'reduced appetite', 'less appetite', 'have less appetite', 'eating less', 'less hungry'] },
  { key: 'ghutne-dard', label: 'Knee / joint pain', words: ['knee pain', 'joint pain', 'pain in my knee', 'knees hurt', 'knee hurts', 'leg hurts', 'leg pain', 'pain in my leg'] },
  { key: 'kamar-dard', label: 'Back pain', words: ['back pain', 'backache', 'pain in my back', 'back hurts'] },
  { key: 'soojan', label: 'Swelling', words: ['swelling', 'swollen', 'puffiness'] },
  { key: 'sunnapan', label: 'Numbness', words: ['numbness', 'numb', 'tingling'] },
  { key: 'kabz', label: 'Constipation', words: ['constipation', 'constipated', 'hard stool'] },
  { key: 'peshab-jalan', label: 'Burning urination', words: ['burning urination', 'burning while urinating', 'pain while urinating', 'burning urine'] },
  { key: 'neend', label: 'Sleeplessness', words: ['sleeplessness', 'cannot sleep', "can't sleep", 'not sleeping', 'insomnia', 'no sleep', 'sleep less', 'less sleep', 'trouble sleeping'] },
  { key: 'dhadkan', label: 'Fast heartbeat', words: ['fast heartbeat', 'heartbeat fast', 'heart beating fast', 'palpitations', 'heart racing'] },
  { key: 'khujli', label: 'Itching / rash', words: ['itching', 'itch', 'rash', 'rashes'] },
  { key: 'kaan-aankh', label: 'Ear / eye trouble', words: ['ear pain', 'eye pain', 'ear trouble', 'eye trouble', 'earache', 'eye irritation'] },
  { key: 'bp-sugar', label: 'High BP / sugar', words: ['high bp', 'high blood pressure', 'bp is high', 'bp high', 'sugar is high', 'sugar high', 'high sugar', 'blood sugar high'] },
  { key: 'thand', label: 'Chills', words: ['chills', 'shivering', 'feeling cold', 'feel cold', 'am cold'] },
  { key: 'balgam', label: 'Phlegm', words: ['phlegm', 'mucus'] },
  { key: 'chheenk', label: 'Sneezing', words: ['sneezing', 'sneeze', 'sneezes'] },
  { key: 'behosh', label: 'Fainting / confusion', words: ['fainting', 'fainted', 'faint', 'confusion', 'confused', 'blackout', 'unconscious'] },
  { key: 'gas', label: 'Gas / acidity', words: ['gas', 'acidity', 'heartburn', 'acid reflux'] },
  { key: 'drishti', label: 'Blurred vision', words: ['blurred vision', 'blurry vision', 'vision blurred', 'cannot see clearly', 'vision is blurry', 'eyesight blurry'] },
  { key: 'peshab-baar', label: 'Frequent urination', words: ['frequent urination', 'urinating frequently', 'pee often', 'need to pee often', 'passing urine often', 'urinate often'] },
  { key: 'paseena', label: 'Excessive sweating', words: ['sweating', 'sweating a lot', 'excessive sweating', 'sweat a lot', 'sweating too much'] },
  { key: 'daant-dard', label: 'Toothache', words: ['toothache', 'tooth pain', 'tooth hurts', 'teeth hurt', 'pain in my tooth'] },
  { key: 'aithan', label: 'Cramps', words: ['cramps', 'cramping', 'stomach cramps', 'muscle cramps', 'leg cramps'] },
]

// Specific pain symptoms whose presence suppresses the generic "body pain".
const SPECIFIC_PAIN_EN = SPECIFIC_PAIN_KEYS

const SEVERITY_STRONG_EN = ['very severe', 'severe', 'very bad', 'really bad', 'terrible', 'unbearable', 'very strong', 'extremely bad']
const SEVERITY_MEDIUM_EN = ['moderate', 'medium', 'a bit bad', 'somewhat bad', 'bad', 'middling']
const SEVERITY_MILD_EN = ['mild', 'slight', 'a little', 'light', 'not much', 'a bit']

function parseSeverityEn(text) {
  if (hasAnyWordEn(text, SEVERITY_STRONG_EN)) return 'severe'
  if (hasAnyWordEn(text, SEVERITY_MEDIUM_EN)) return 'moderate'
  if (hasAnyWordEn(text, SEVERITY_MILD_EN)) return 'mild'
  return ''
}

const NUM_WORDS_EN = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
}

function numValueEn(token) {
  if (/^\d+$/.test(token)) return parseInt(token, 10)
  return NUM_WORDS_EN[token] ?? null
}

const NUM_PATTERN_EN = `(?:\\d+|${Object.keys(NUM_WORDS_EN).join('|')})`

/**
 * Parse "since when": today / yesterday / this morning / N days / weeks /
 * months. No kal ambiguity in English. Returns the stored phrase, e.g.
 * "since today", "for 3 days", "for 2 weeks", "for 1 month".
 */
function parseSinceEn(text) {
  const t = normalizeEn(text)
  if (hasWordEn(t, 'this morning') || hasWordEn(t, 'since this morning')) return 'since this morning'
  // "day before yesterday" contains the word "yesterday" — check it first.
  if (hasWordEn(t, 'day before yesterday') || hasWordEn(t, 'since day before yesterday')) return 'since day before yesterday'
  if (hasWordEn(t, 'today') || hasWordEn(t, 'since today')) return 'since today'
  if (hasWordEn(t, 'yesterday') || hasWordEn(t, 'since yesterday')) return 'since yesterday'
  // "a week" has no numeral, so it needs an explicit branch.
  if (hasWordEn(t, 'for a week') || hasWordEn(t, 'a week')) return 'for 1 week'
  const m = t.match(new RegExp(`(${NUM_PATTERN_EN})\\s*(days?|weeks?|months?)`, 'i'))
  if (m) {
    const n = numValueEn(m[1].toLowerCase())
    if (n === null) return ''
    const unit = m[2].toLowerCase()
    if (unit.startsWith('day')) return `for ${n} day${n === 1 ? '' : 's'}`
    if (unit.startsWith('week')) return `for ${n} week${n === 1 ? '' : 's'}`
    return `for ${n} month${n === 1 ? '' : 's'}`
  }
  return ''
}

export function parseSymptomEn(text) {
  const t = normalizeEn(text)
  // Longest phrases first so "chest pain" wins over any shorter fragment.
  let found = SYMPTOMS_EN.filter((s) => s.words.some((w) => hasWordEn(t, w)))
  if (found.some((s) => SPECIFIC_PAIN_EN.includes(s.key))) {
    found = found.filter((s) => s.key !== 'dard')
  }
  // "I feel cold" / "I am cold" is chills (thand), not a cold (sardi):
  // bare "cold" must not fire sardi when the temperature phrasing is
  // present — "cold and cough" still matches sardi (no feel-cold phrase).
  if (found.some((s) => s.key === 'sardi') && hasAnyWordEn(t, ['feel cold', 'feeling cold', 'am cold'])) {
    found = found.filter((s) => s.key !== 'sardi')
  }
  const severity = parseSeverityEn(t)
  const since = parseSinceEn(t)
  const redFlag =
    found.some((s) => RED_FLAGS.includes(s.key)) ||
    (found.some((s) => s.key === 'bukhaar') && severity === 'severe')
  return { symptoms: found, severity, since, kalAmbiguous: false, redFlag }
}

// ---------- Time parsing ----------
/**
 * Parse a spoken English time → "HH:MM" or null. Handles: "8 AM",
 * "9:30", "9:30 PM", "8 o'clock", "8 in the morning", "night eight"
 * (period before the hour — the mirror of "8 at night"), "half past
 * nine" (9:30), "quarter past eight" (8:15), "quarter to nine" (8:45).
 * A bare "9:30" / "9" with no period word is taken as-is (09:30) —
 * never guessed to PM. A bare part of the day with no number
 * ("morning", "only in the morning") maps to its default hour
 * (PERIOD_DEFAULTS) — the user answered the question, they just did
 * not give a clock time. That default is never saved silently: the
 * add-medicine confirm step reads the time back and asks yes/no
 * before saving (confirm-before-act).
 */
export function parseTimeEn(text) {
  const t = normalizeEn(text)
  // "9:30" / "9:30 pm"
  const colon = t.match(/(\d{1,2})\s*:\s*(\d{1,2})\s*(am|pm)?/)
  if (colon) {
    let h = parseInt(colon[1], 10)
    const mi = parseInt(colon[2], 10)
    if (h > 23 || mi > 59) return null
    h = applyPeriodEn(h, t, colon[3])
    return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`
  }
  // "half past nine", "quarter past eight", "quarter to nine"
  const frac = t.match(new RegExp(`(half past|quarter past|quarter to)\\s+(${NUM_PATTERN_EN})`, 'i'))
  if (frac) {
    let h = numValueEn(frac[2].toLowerCase())
    if (h === null || h > 12) return null
    let mi = 0
    if (frac[1] === 'half past') mi = 30
    else if (frac[1] === 'quarter past') mi = 15
    else { h = h - 1; mi = 45 }
    if (h < 0) return null
    h = applyPeriodEn(h, t)
    return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`
  }
  // "8 o'clock", "8 am", "8 pm" — the number must sit next to its marker,
  // so a stray count ("take 2 tablets at 8 pm") is never read as the time.
  const withMarker = t.match(new RegExp(`(${NUM_PATTERN_EN})\\s*(o'clock|am|pm)`, 'i'))
  if (withMarker) {
    let h = numValueEn(withMarker[1].toLowerCase())
    if (h === null || h > 23) return null
    const marker = withMarker[2].toLowerCase()
    h = applyPeriodEn(h, t, marker === "o'clock" ? undefined : marker)
    return `${String(h).padStart(2, '0')}:00`
  }
  // "8 in the morning" / "8 in the evening" / "9 at night"
  const withPeriod = t.match(new RegExp(`(${NUM_PATTERN_EN})\\s+(?:in\\s+(?:the\\s+)?|at\\s+)?(morning|evening|afternoon|night)`, 'i'))
  if (withPeriod) {
    let h = numValueEn(withPeriod[1].toLowerCase())
    if (h === null || h > 12) return null
    h = applyPeriodEn(h, t)
    return `${String(h).padStart(2, '0')}:00`
  }
  // "night eight" / "morning nine" — period BEFORE the hour, the
  // mirror of "8 at night". Hindi handles both orders; English must
  // too, or "night eight" falls through to the 21:00 night default
  // instead of 20:00 (same class of bug as the old Hindi bare-hour
  // default). Must sit before the bare-period branch below.
  const periodFirst = t.match(new RegExp(`(morning|afternoon|evening|night)\\s+(${NUM_PATTERN_EN})`, 'i'))
  if (periodFirst) {
    let h = numValueEn(periodFirst[2].toLowerCase())
    if (h === null || h > 12) return null
    h = applyPeriodEn(h, t)
    return `${String(h).padStart(2, '0')}:00`
  }
  // A bare part of the day with no number ("morning", "only morning",
  // "only in the morning", "evening") is still an answer: map it to
  // its default hour. Numbered forms above keep priority, so "9
  // morning" is 09:00, not the 08:00 default.
  const barePeriod = ['morning', 'afternoon', 'evening', 'night'].find((p) => hasWordEn(t, p))
  if (barePeriod) return PERIOD_DEFAULTS[barePeriod]
  return null
}

// ---------- Yes / No (voice commands — never symptom text) ----------
const YES_WORDS_EN = [
  'yes', 'yeah', 'yep', 'yup', 'correct', "that's right", 'right', 'sure', 'okay', 'ok',
]
const NO_WORDS_EN = [
  'no', 'nope', 'nah', 'no way', 'wrong', 'not correct', 'incorrect', 'not right',
]

export function parseYesNoEn(text) {
  const t = normalizeEn(text)
  // Longest phrases first: "not correct" must win over "correct".
  const byLength = (a, b) => b.length - a.length
  if ([...NO_WORDS_EN].sort(byLength).some((w) => hasWordEn(t, w))) return 'no'
  if ([...YES_WORDS_EN].sort(byLength).some((w) => hasWordEn(t, w))) return 'yes'
  return null
}

// ---------- Medicine name extraction ----------
const NAME_STRIP_EN = /\b(add|please|tablet|tablets|medicine|pill|pills|capsule|dose|my|the|a|an|at|of|in|the morning|the evening|the afternoon|the night|morning|evening|afternoon|night)\b/g

/** Strip time phrases, verbs and filler words from an add-medicine phrase. */
export function extractMedNameEn(text) {
  let t = normalizeEn(text)
  t = t.replace(/(\d{1,2})\s*:\s*(\d{1,2})\s*(am|pm)?/g, ' ')
  t = t.replace(new RegExp(`(half past|quarter past|quarter to)\\s+(${NUM_PATTERN_EN})`, 'gi'), ' ')
  t = t.replace(new RegExp(`(${NUM_PATTERN_EN})\\s*o'clock`, 'gi'), ' ')
  t = t.replace(new RegExp(`(${NUM_PATTERN_EN})\\s*(am|pm)\\b`, 'gi'), ' ')
  t = t.replace(/\d+/g, ' ')
  t = t.replace(NAME_STRIP_EN, ' ')
  return t.replace(/\s+/g, ' ').trim()
}

// ---------- 12-hour English time display ----------
/** "14:00" → "2:00 PM"; "08:00" → "8:00 AM"; "00:30" → "12:30 AM". */
export function formatTimeEn(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return hhmm || ''
  const [hStr, mStr] = hhmm.split(':')
  const h = parseInt(hStr, 10)
  const mi = mStr || '00'
  if (Number.isNaN(h)) return hhmm
  const suffix = h < 12 ? 'AM' : 'PM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${mi} ${suffix}`
}

// ---------- Evening check-in moods ----------
export function parseMoodEn(text) {
  const t = normalizeEn(text)
  // Negations FIRST: "not fine" contains the whole word "fine" and
  // "not feeling well" contains "well" — checking a bare positive
  // first misheard a bad day as okay/good. "not bad" stays theek.
  if (hasAnyWordEn(t, ['not fine', 'not feeling good', 'not feeling well', 'not feeling fine', 'not good', 'not well', 'not great', 'not so good', 'not ok', 'not okay', 'not alright', 'not happy', 'not feeling ok'])) return 'kharab'
  // Roman-Hindi negations in English mode too: "accha nahi lag raha"
  // and "theek nahi hai" are a bad day, not good/okay. "nahin"/"naahi"
  // are common Roman spellings of नहीं — all must invert.
  if (/\b(accha|achha|theek)\s+na+hi+n?\b/.test(t)) return 'kharab'
  // General rule: "not" + up to two filler words + a positive word.
  // A fixed phrase list cannot enumerate every natural phrasing —
  // "not feeling great", "not so well", "not very good", "not too
  // good", "not doing well" all fell through to accha before this.
  // "not bad" never matches: "bad" is not a positive word.
  // "at"/"all"/"exactly" are fillers too: "not at all well", "not all
  // that great", "not exactly well" are bad days, not good ones.
  if (/\bnot\b(?:\s+(?:so|very|too|really|quite|rather|feeling|doing|that|at|all|exactly))*\s+(fine|good|well|great|ok|okay|alright|happy|nice|wonderful|excellent|fantastic|better)\b/.test(t)) return 'kharab'
  // "not too bad" / "not that bad" / "not so bad" are idioms for "okay",
  // not a bad day — the bare-"bad" branch below would misread them.
  if (/\bnot\b(?:\s+(?:so|very|too|really|quite|rather|feeling|doing|that|at|all|exactly))*\s+(bad|terrible|awful)\b/.test(t)) return 'theek'
  if (hasAnyWordEn(t, ['not bad', 'not feeling bad', 'not feeling terrible', 'not feeling awful', 'so-so', 'okay', 'ok', 'fine', 'alright', 'average', 'decent'])) return 'theek'
  if (hasAnyWordEn(t, ['bad', 'terrible', 'awful', 'unwell', 'sick', 'poorly', 'worst'])) return 'kharab'
  if (hasAnyWordEn(t, ['good', 'great', 'well', 'nice', 'happy', 'wonderful', 'excellent', 'fantastic', 'feeling good', 'felt good'])) return 'accha'
  return null
}

export const MOOD_LABELS_EN = { accha: 'Good', theek: 'Okay', kharab: 'Bad' }
export const MOOD_ACK_EN = {
  accha: 'Wonderful! Today was good — stay healthy like this.',
  theek: 'Okay — rest, drink water. Tell me again tomorrow.',
  kharab: 'I am sorry — please rest, and if you feel worse, tell your family right away.',
}

// Mood words for fuzzy matching (alternatives.js) — see MOOD_WORDS_HI
// in parseHindi.js for the same note.
export const MOOD_WORDS_EN = {
  accha: ['good', 'great', 'well', 'nice', 'happy', 'wonderful', 'excellent', 'fantastic'],
  theek: ['okay', 'ok', 'fine', 'alright', 'average', 'decent'],
  kharab: ['bad', 'terrible', 'awful', 'unwell', 'sick', 'poorly', 'worst'],
}
