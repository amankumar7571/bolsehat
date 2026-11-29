// ---------- One-retry policy for an unparseable voice turn ----------
// Fix pass 8. When a turn does not parse for the current flow, the app
// gets exactly ONE extra listen before it may say sorry — either a
// continuation (the user was cut off mid-sentence, same language) or a
// cross-language retry (the user spoke the other language). Never both:
// the budget is one extra listen per turn, so the app can never loop.
//
// The decision is evidence-based and pure, so it is unit-tested here:
//   - Devanagari in the transcript while the UI is English → Hindi.
//   - A Roman-Hindi (Hinglish) word while the UI is English → Hindi.
//   - Latin-only text while the UI is Hindi → English.
//   - In English mode, a transcript with no recognizable word in
//     EITHER language is most likely other-language speech misheard
//     as garbage — retry in Hindi rather than asking an English
//     speaker to continue a sentence that was never English.
//   - Anything else (recognizable English in English mode, Devanagari
//     in Hindi mode) → continuation: the sentence was cut off.

import { hasWord } from './parseHindi.js'

/** Quiet time with no new speech before a turn is accepted as finished. */
export const GRACE_MS = 1500

export function hasDevanagari(text) {
  return /[\u0900-\u097F]/.test(String(text || ''))
}

// Hindi words in Latin script that the Hindi parsers understand —
// time words, medicine words, dose verbs, symptoms, question words.
const HINGLISH_TOKENS = [
  'subah', 'shaam', 'sham', 'raat', 'dopehar', 'baje', 'bajey',
  'dawai', 'dawa', 'dawaiyaan', 'dawaiyan', 'goli', 'goliyan', 'goliyaan',
  'le', 'li', 'liya', 'liye', 'kha', 'khayi', 'khaya', 'pi', 'pee', 'lena', 'lene',
  'bukhaar', 'bukhar', 'khaansi', 'khansi', 'sardi', 'dard', 'chakkar', 'ulti',
  'dast', 'thakan', 'kamzori', 'bhukh', 'bhookh', 'neend', 'khujli', 'soojan',
  'kabz', 'gas', 'thand', 'balgam', 'chheenk', 'behosh', 'sunnapan', 'dhadkan',
  'saans', 'gale', 'ghutne', 'kamar', 'sir', 'pet',
  'kya', 'kab', 'kitni', 'kitne', 'kaun', 'kaunsi', 'meri', 'mere', 'mera',
  'batao', 'mujhe', 'haan', 'han', 'nahi', 'nahin', 'madad', 'tabiyat',
  'accha', 'achha', 'theek', 'kharab', 'aaj', 'kal', 'abhi', 'phir',
]

// Common English words (pronouns, auxiliaries and the app's flow
// words): their presence means the turn really is English, just cut
// off — a continuation, not a language switch.
const ENGLISH_WORDS = [
  'i', 'my', 'me', 'the', 'a', 'an', 'it', 'is', 'did', 'do', 'have', 'has',
  'had', 'was', 'were', 'what', 'when', 'how', 'which', 'please', 'say',
  'tell', 'yes', 'no', 'not', 'today', 'yesterday', 'tomorrow',
  'took', 'taken', 'take', 'medicine', 'medicines', 'tablet', 'tablets',
  'dose', 'doses', 'fever', 'cough', 'cold', 'headache', 'pain', 'morning',
  'evening', 'afternoon', 'night', 'time', 'left', 'remaining', 'help',
  'good', 'okay', 'bad', 'feel', 'feeling',
]

/**
 * True when the unparseable text looks like the OTHER language, so a
 * retry in that language is the better gamble than asking the user to
 * continue in the active one.
 */
export function looksLikeOtherLanguage(text, activeLang) {
  const t = String(text || '')
  if (!t.trim()) return false
  const dev = hasDevanagari(t)
  if (activeLang === 'en') {
    if (dev) return true
    if (HINGLISH_TOKENS.some((w) => hasWord(t, w))) return true
    if (!ENGLISH_WORDS.some((w) => hasWord(t, w))) return true
    return false
  }
  // Active Hindi: Latin-only text that failed to parse is likely English.
  return !dev && /[a-z]/i.test(t)
}

/** 'cross' (re-listen in the other language) or 'continue' (same language). */
export function decideRetryKind(text, activeLang) {
  return looksLikeOtherLanguage(text, activeLang) ? 'cross' : 'continue'
}
