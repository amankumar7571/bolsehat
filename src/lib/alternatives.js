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

import { parseSymptom, parseYesNo, parseTimeFromSpeech, extractMedName, findMedBySpeech, isStopCommand, SYMPTOMS, normalizeText, normalizeMedName, MOOD_WORDS_HI } from './parseHindi.js'
import { parseSymptomEn, parseYesNoEn, parseTimeEn, extractMedNameEn, SYMPTOMS_EN, normalizeEn, MOOD_WORDS_EN } from './parseEnglish.js'
import { resolveCheckin } from './checkin.js'
import { parseWithFallback, wordSimilarity, levenshtein } from './parseShared.js'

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
  if (!fuzzyBest) return items[0].text
  // Fix pass 13: rewrite the stuttered tokens to the candidate words
  // they resemble ("bbukhar"→"bukhar", "bps"→"bp") so the downstream
  // exact parsers hear the intended word. The single-alternative case
  // used to return before this point, so a lone stuttered transcript
  // never got the rescue at all. The flows still confirm before
  // acting, so a wrong rescue is caught by "no".
  return fuzzyRewrite(fuzzyBest.text, lang, ctx, mode)
}

// --- Fuzzy matching (fix pass 12) + single-alternative rescue (fix pass 13) ---
// Short tokens (< 4 chars) used to be skipped entirely — "gas"/"bp"
// could never fuzzy-match. Threshold 0.75: "bbukhar"~"bukhar" is 0.86,
// "fevar"~"fever" is 0.80, "diareah"~"diarrhea" is 0.75; unrelated
// words sit well below (checked by the tests, not by gut feel).
// A 3-letter token may only match a 2–3-letter candidate at edit
// distance ≤ 1 ("bps"→"bp", "bap"→"bp"); a 2-letter token is never
// rewritten — "be" would otherwise rewrite to "bp". Cross-script
// fuzzy is dead (Devanagari vs Roman similarity ≈ 0) — both scripts
// are listed as candidates instead of transliterating.
const FUZZY_MIN_LEN = 4
const FUZZY_THRESHOLD = 0.75
const SHORT_CANDIDATES = new Set(['gas', 'bp'])

function tokensOf(text, lang) {
  const norm = lang === 'en' ? normalizeEn(text) : normalizeText(text)
  return norm.split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length >= 3)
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

// Period words for add-medicine fuzzy candidates: a stuttered time
// word ("mornig") rewrites to the real one, so the time parses.
const PERIOD_WORDS = ['morning', 'afternoon', 'evening', 'night', 'सुबह', 'दोपहर', 'शाम', 'रात', 'subah', 'subha', 'dopahar', 'dopehar', 'shaam', 'sham', 'raat']

function candidateWords(mode, lang, ctx) {
  if (mode === 'symptom' || mode === 'remaining') {
    const list = lang === 'en' ? SYMPTOMS_EN : SYMPTOMS
    const words = []
    for (const s of list) {
      for (const w of s.words) words.push(...w.toLowerCase().split(/\s+/))
    }
    if (mode === 'remaining') words.push(...medTokens(ctx.meds))
    return words.filter((w) => w.length >= FUZZY_MIN_LEN || SHORT_CANDIDATES.has(w))
  }
  if (mode === 'dose') return medTokens(ctx.meds)
  if (mode === 'checkin') {
    // Mood words: a stuttered "acchha" still reads as a good day.
    const list = lang === 'en' ? MOOD_WORDS_EN : MOOD_WORDS_HI
    const words = []
    for (const arr of Object.values(list)) {
      for (const w of arr) words.push(...w.toLowerCase().split(/\s+/))
    }
    return words.filter((w) => w.length >= FUZZY_MIN_LEN || SHORT_CANDIDATES.has(w))
  }
  if (mode === 'addmed') {
    // A stuttered existing medicine name ("vitmin") rewrites to the
    // real one, so add-medicine recognises it instead of adding a
    // misspelled duplicate.
    const words = [...medTokens(ctx.meds), ...PERIOD_WORDS]
    return words.filter((w) => w.length >= FUZZY_MIN_LEN || SHORT_CANDIDATES.has(w))
  }
  return []
}

/** Best fuzzy match for one token, or null. Returns { word, sim }. */
function bestMatchForToken(word, cands) {
  const w = word.toLowerCase()
  let best = null
  let bestSim = 0
  for (const c of cands) {
    const cl = c.toLowerCase()
    if (w.length >= FUZZY_MIN_LEN) {
      const sim = wordSimilarity(w, cl)
      if (sim >= FUZZY_THRESHOLD && sim > bestSim) { best = cl; bestSim = sim }
    } else if (w.length === 3 && cl.length >= 2 && cl.length <= 3 && SHORT_CANDIDATES.has(cl)) {
      // Short medical words: one edit is enough ("bps"→"bp"). The
      // candidate set is closed, so the worst case is "gap"→"gas" —
      // and confirm-before-act still catches a wrong rescue.
      if (levenshtein(w, cl) <= 1 && bestSim < 0.8) { best = cl; bestSim = 0.8 }
    }
  }
  return best ? { word: best, sim: bestSim } : null
}

/** Best word-similarity between any transcript token and any candidate word, or 0. */
export function fuzzyScore(text, lang, ctx = {}, mode = 'symptom') {
  const cands = candidateWords(mode, lang, ctx)
  if (cands.length === 0) return 0
  let best = 0
  for (const tok of tokensOf(text, lang)) {
    const m = bestMatchForToken(tok, cands)
    if (m && m.sim > best) best = m.sim
  }
  return best
}

/**
 * Rewrite stuttered tokens to the candidate words they resemble
 * ("bbukhar"→"bukhar", "bps"→"bp") so the downstream exact parsers
 * hear the intended word. Tokens with no match are left untouched.
 */
export function fuzzyRewrite(text, lang, ctx = {}, mode = 'symptom') {
  const cands = candidateWords(mode, lang, ctx)
  if (cands.length === 0) return text
  return String(text).replace(/[\p{L}\p{M}\p{N}]+/gu, (word) => {
    const m = bestMatchForToken(word, cands)
    return m ? m.word : word
  })
}

/**
 * Fuzzy-correct an extracted medicine name against the existing list
 * ("vitmin" → the Vitamin tablet). Returns the matched medicine entry
 * (with its id), or null when nothing is close. Only used in the
 * add-medicine flow, after the exact findMed misses — the exact
 * dedupe in addMed compares stored names, so without this a stuttered
 * name is saved as a misspelled duplicate. The caller resolves the
 * stored name from the id; the confirm step reads the corrected name
 * back, so a wrong rescue is caught by "no".
 */
export function fuzzyMatchMedName(name, meds) {
  const tokens = String(name || '').toLowerCase().split(/\s+/).filter((w) => w.length >= 3)
  if (tokens.length === 0 || !meds || meds.length === 0) return null
  const cands = medTokens(meds)
  if (cands.length === 0) return null
  for (const tok of tokens) {
    const m = bestMatchForToken(tok, cands)
    if (m) {
      const hit = meds.find((med) => medTokens([med]).includes(m.word))
      if (hit) return hit
    }
  }
  return null
}
