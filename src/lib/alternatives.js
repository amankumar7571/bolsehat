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

import { parseSymptom, parseYesNo, parseTimeFromSpeech, extractMedName, findMedBySpeech, isStopCommand } from './parseHindi.js'
import { parseSymptomEn, parseYesNoEn, parseTimeEn, extractMedNameEn } from './parseEnglish.js'
import { resolveCheckin } from './checkin.js'
import { parseWithFallback } from './parseShared.js'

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
 * current mode. Returns '' when there is nothing to try.
 */
export function pickBestAlternative(alternatives, mode, lang, ctx = {}) {
  const list = (alternatives || []).map((a) => String(a || '').trim()).filter(Boolean)
  if (list.length === 0) return ''
  // A stop command on ANY alternative wins before scoring: the picked
  // best used to swallow it ("rukiye" ranked below "bukhar hai", so
  // the stop was lost and the symptom flow ran instead).
  const stop = list.find((a) => isStopCommand(a))
  if (stop) return stop
  if (list.length === 1) return list[0]
  const score = SCORERS[mode] || null
  if (!score) return list[0]
  let best = list[0]
  let bestScore = score(best, lang, ctx)
  for (let i = 1; i < list.length; i++) {
    const s = score(list[i], lang, ctx)
    if (s > bestScore) { best = list[i]; bestScore = s }
  }
  return best
}
