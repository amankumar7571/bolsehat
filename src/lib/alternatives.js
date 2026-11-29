// ---------- Recognition alternatives ----------
// Chrome's SpeechRecognition returns up to maxAlternatives hypotheses
// (App.jsx sets 3) — but the top hypothesis is often a mishearing
// ("BP tablet" heard as "peep tablet"). Before a flow declares
// not-understood, try the alternatives in order and keep the first one
// the current mode can actually parse. When none parses better than the
// first, the first wins (unchanged behaviour).
//
// Scoring is mode-specific and uses the same pure parsers the flows
// use, so an alternative is only preferred when it genuinely parses:
// a dose name found, a yes/no heard, a symptom found, a mood heard,
// a remaining-question asked, or a medicine name + time extracted.
// ctx carries what the mode needs: meds, pendingConfirm (a yes/no
// is expected), pendingSymptom, awaitingAnswer, pendingCheckin.

import { parseSymptom, parseYesNo, parseTimeFromSpeech, extractMedName, findMedBySpeech, isStopCommand, SYMPTOMS, normalizeText, normalizeMedName } from './parseHindi.js'
import { parseSymptomEn, parseYesNoEn, parseTimeEn, extractMedNameEn, SYMPTOMS_EN, normalizeEn } from './parseEnglish.js'
import { resolveCheckin } from './checkin.js'
import { parseWithFallback, wordSimilarity } from './parseShared.js'

function parseYesNoFor(text, lang) {
  // One shared primary-then-fallback chain (parseShared.js) instead of
  // a local copy: yes/no answers fall back cross-language either way.
  return parseWithFallback(text, lang, parseYesNo, parseYesNoEn)
}

function parseSymptomFor(text, lang) {
  return lang === 'en' ? parseSymptomEn(text) : parseSymptom(text)
}

function scoreDose(text, lang, ctx) {
  if (ctx.pendingConfirm) return parseYesNoFor(text, lang) ? 2 : 0
  if (ctx.meds && findMedBySpeech(ctx.meds, text)) return 2
  const bareTaken = lang === 'en'
    ? /\b(took|taken)\b|\bhad it\b/i.test(text)
    : /ले ली|ली है|खा ली/.test(text)
  return bareTaken ? 2 : 0
}

function scoreSymptom(text, lang, ctx) {
  if (ctx.pendingSymptom) return parseYesNoFor(text, lang) ? 2 : 0
  // Score grows with the number of matched symptoms (1 + count): a
  // fuller transcript wins the tie-break, so "bukhar aur khansi"
  // (2 symptoms) beats "bukhar" (1) instead of the flat 2-if-any
  // silently dropping the cough. A yes/no answer still scores 1, so
  // a symptom always beats a bare yes/no in the clarifying flow.
  if (ctx.awaitingAnswer) {
    const parsed = parseSymptomFor(text, lang)
    if (parsed.symptoms.length > 0) return parsed.symptoms.length + 1
    return parseYesNoFor(text, lang) ? 1 : 0
  }
  const count = parseSymptomFor(text, lang).symptoms.length
  return count > 0 ? count + 1 : 0
}

function scoreRemaining(text, lang, ctx) {
  const remaining = lang === 'en'
    ? /\b(left|remaining)\b|\bwhat else\b|\bstill to take\b/i.test(text) ? 2 : 0
    : /बची|बची हुई|कौन सी दवाई|कौनसी दवाई|क्या बचा|बचा है|बाकी|और क्या बचा/.test(text) ? 2 : 0
  // After the what's-left answer the loop stays live and a dose name
  // logs that dose (handleRemainingSpeech delegates) — so a dose-like
  // alternative scores too, or a misheard dose name never gets a
  // second chance.
  if (remaining > 0) return remaining
  return scoreDose(text, lang, ctx)
}

function scoreCheckin(text, lang, ctx) {
  return resolveCheckin(text, lang, ctx.pendingCheckin || null).action !== 'not-understood' ? 2 : 0
}

function scoreAddmed(text, lang) {
  const name = lang === 'en' ? extractMedNameEn(text) : extractMedName(text)
  const time = lang === 'en' ? parseTimeEn(text) : parseTimeFromSpeech(text)
  return (name ? 1 : 0) + (time ? 1 : 0)
}

const SCORERS = {
  dose: scoreDose,
  symptom: scoreSymptom,
  remaining: scoreRemaining,
  checkin: scoreCheckin,
  addmed: scoreAddmed,
}

/**
 * Pick the best transcript from the recognition alternatives for the
 * current mode. Alternatives may be plain strings (tests, old callers)
 * or { transcript, confidence } objects (Chrome's
 * SpeechRecognitionAlternative — App.jsx passes them through).
 * Returns '' when there is nothing to try.
 */
export function pickBestAlternative(alternatives, mode, lang, ctx = {}) {
  const items = (alternatives || []).map((a) => {
    if (typeof a === 'string') return { text: a.trim(), conf: null }
    if (a && typeof a.transcript === 'string') {
      const conf = typeof a.confidence === 'number' && Number.isFinite(a.confidence) ? a.confidence : null
      return { text: a.transcript.trim(), conf }
    }
    return { text: String(a || '').trim(), conf: null }
  }).filter((x) => x.text)
  if (items.length === 0) return ''
  // A stop command on ANY alternative wins before scoring: the picked
  // best used to swallow it ("rukiye" ranked below "bukhar hai", so
  // the stop was lost and the symptom flow ran instead).
  const stop = items.find((x) => isStopCommand(x.text))
  if (stop) return stop.text
  if (items.length === 1) return items[0].text
  const score = SCORERS[mode] || null
  if (!score) return items[0].text
  // Exact scoring first; on a tie the higher-confidence hypothesis
  // wins (Chrome reports confidence per alternative — previously
  // ignored, so a confident second hypothesis lost to a shaky first).
  let best = items[0]
  let bestScore = score(best.text, lang, ctx)
  for (let i = 1; i < items.length; i++) {
    const s = score(items[i].text, lang, ctx)
    if (s > bestScore || (s === bestScore && items[i].conf !== null && (best.conf === null || items[i].conf > best.conf))) {
      best = items[i]; bestScore = s
    }
  }
  if (bestScore > 0) return best.text
  // Nothing parsed exactly: fuzzy second chance — a stuttered or
  // misheard syllable one edit from a real symptom/medicine word
  // ("bbukhar", "fevar") still gets heard. Only runs when every
  // exact score is 0, so a fuzzy near-miss can never outrank a
  // genuine parse; confidence breaks fuzzy ties the same way.
  let fuzzyBest = null
  let fuzzyBestScore = 0
  for (const item of items) {
    const f = fuzzyScore(item.text, lang, ctx, mode)
    if (f > fuzzyBestScore || (f === fuzzyBestScore && f > 0 && item.conf !== null && fuzzyBest && (fuzzyBest.conf === null || item.conf > fuzzyBest.conf))) {
      fuzzyBest = item; fuzzyBestScore = f
    }
  }
  return fuzzyBest ? fuzzyBest.text : items[0].text
}

// --- Fuzzy matching (fix pass 12): confidence-aware second chance ---
// Short tokens (< 4 chars) are skipped — "le", "hai", "bp" would match
// everything. Threshold 0.75: "bbukhar"~"bukhar" is 0.86, "fevar"~
// "fever" is 0.80, "diareah"~"diarrhea" is 0.75; unrelated words sit
// well below (checked by the tests, not by gut feel).
const FUZZY_MIN_LEN = 4
const FUZZY_THRESHOLD = 0.75

function tokensOf(text, lang) {
  const norm = lang === 'en' ? normalizeEn(text) : normalizeText(text)
  return norm.split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length >= FUZZY_MIN_LEN)
}

function medTokens(meds) {
  const out = []
  for (const m of meds || []) {
    for (const w of normalizeMedName(m.name || '').split(/\s+/)) {
      if (w.length >= FUZZY_MIN_LEN) out.push(w)
    }
  }
  return out
}

function candidateWords(mode, lang, ctx) {
  if (mode === 'symptom' || mode === 'remaining') {
    const list = lang === 'en' ? SYMPTOMS_EN : SYMPTOMS
    const words = []
    for (const s of list) {
      for (const w of s.words) words.push(...w.toLowerCase().split(/\s+/))
    }
    if (mode === 'remaining') words.push(...medTokens(ctx.meds))
    return words.filter((w) => w.length >= FUZZY_MIN_LEN)
  }
  if (mode === 'dose') return medTokens(ctx.meds)
  return []
}

/** Best word-similarity between any transcript token and any candidate word, or 0. */
export function fuzzyScore(text, lang, ctx = {}, mode = 'symptom') {
  const cands = candidateWords(mode, lang, ctx)
  if (cands.length === 0) return 0
  let best = 0
  for (const tok of tokensOf(text, lang)) {
    for (const c of cands) {
      const sim = wordSimilarity(tok, c)
      if (sim > best) best = sim
    }
  }
  return best >= FUZZY_THRESHOLD ? best : 0
}
