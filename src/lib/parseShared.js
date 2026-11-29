// ---------- Shared helpers for the Hindi + English parsers ----------
// The two parsers are mirrors (the same 35 symptom keys); the helpers
// they share live here so a fix lands in both languages at once. The
// language-specific skeletons (hasWord/hasWordEn word boundaries,
// parseSeverity/parseSymptom word lists) stay in their own files —
// their data and boundary rules differ by language.

/** Escape a string for use inside a RegExp. */
export function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Specific pain symptoms whose presence suppresses the generic
 * "दर्द" / "body pain" — one list for both parsers (was byte-identical
 * in parseHindi.js and parseEnglish.js).
 */
export const SPECIFIC_PAIN_KEYS = ['sir-dard', 'pet-dard', 'seene-dard', 'gale', 'ghutne-dard', 'kamar-dard', 'kaan-aankh', 'daant-dard', 'aithan']

/**
 * Red-flag symptom keys — one list for both parsers (was byte-identical
 * as RED_FLAGS in parseHindi.js and RED_FLAGS_EN in parseEnglish.js).
 */
export const RED_FLAGS = ['seene-dard', 'saans', 'behosh', 'bp-sugar']

/**
 * Words that name a medicine in general (not one specific medicine) —
 * one list for the question layer and the parsers, so "did I take my
 * medicine today" is a list question, not an unknown one.
 */
export const MED_WORDS = ['medicine', 'medicines', 'dawai', 'dawa', 'dawaiyaan', 'dawaiyan', 'tablet', 'tablets', 'goli', 'goliyan', 'goliyaan']

/**
 * Default hour for a bare part of the day (no clock time given):
 * morning 08:00, afternoon 14:00, evening 20:00, night 21:00. The
 * default is never saved silently — the add-medicine confirm step
 * reads the time back and asks yes/no before anything is saved.
 */
export const PERIOD_DEFAULTS = { morning: '08:00', afternoon: '14:00', evening: '20:00', night: '21:00' }

/**
 * Classic Levenshtein edit distance between two short words (pure,
 * deterministic). Used for fuzzy alternative scoring: a stuttered or
 * misheard syllable ("bbukhar", "fevar") is one edit from a real
 * symptom/medicine word, so it still gets a second chance instead of
 * only the one cross-language retry. Lengths are UTF-16 code units —
 * fine for a similarity heuristic on short tokens.
 */
export function levenshtein(a, b) {
  const m = a.length, n = b.length
  if (m === 0) return n
  if (n === 0) return m
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    const cur = [i]
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[n]
}

/** 1 − (edit distance / longer length): 1 = identical, 0 = nothing shared. */
export function wordSimilarity(a, b) {
  const max = Math.max(a.length, b.length)
  if (max === 0) return 1
  return 1 - levenshtein(a, b) / max
}

/**
 * Parse with the active language first, fall back to the other one.
 * One helper for App.jsx and checkin.js (they had three copies of the
 * same primary-then-fallback chain for yes/no and mood).
 */
export function parseWithFallback(text, lang, hiFn, enFn) {
  const primary = lang === 'en' ? enFn(text) : hiFn(text)
  if (primary !== null && primary !== undefined) return primary
  return lang === 'en' ? hiFn(text) : enFn(text)
}

/**
 * Apply an English period word (morning/evening/afternoon/night) or an
 * AM/PM suffix to an hour — the single period-adjustment helper for
 * parseTimeEn, mirroring Hindi applyPeriod. 12 o'clock edges: 12 in
 * the morning/night = 00 (midnight — "12 at night" is midnight, like
 * Hindi "रात 12 बजे"), 12 in the evening/afternoon = 12 (noon). Night
 * hours 1–5 are EARLY MORNING (01:00–05:00, no +12) — "night 3" is
 * 3 AM, not 3 PM; only night 6–11 shift to the evening (+12). An
 * hour already past 12 is returned as-is (a bare "14:30" is never
 * guessed).
 */
export function applyPeriodEn(h, text, suffix) {
  if (suffix === 'pm') return h % 12 + 12
  if (suffix === 'am') return h % 12
  if (h > 12) return h
  if (/\bnight\b/.test(text)) return h === 12 ? 0 : h >= 6 && h < 12 ? h + 12 : h
  if (/\bevening\b|\bafternoon\b/.test(text)) return h === 12 ? 12 : h + 12
  if (/\bmorning\b/.test(text)) return h === 12 ? 0 : h
  return h
}
