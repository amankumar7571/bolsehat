// ---------- Shared helpers for the Hindi + English parsers ----------
// The two parsers are mirrors (the same 29 symptom keys); the helpers
// they share live here so a fix lands in both languages at once. The
// language-specific skeletons (hasWord/hasWordEn word boundaries,
// parseSeverity/parseSymptom word lists) stay in their own files —
// their data and boundary rules differ by language.

/** Escape a string for use inside a RegExp. */
export function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Apply an English period word (morning/evening/afternoon/night) or an
 * AM/PM suffix to an hour — the single period-adjustment helper for
 * parseTimeEn, mirroring Hindi applyPeriod. 12 o'clock edges: 12 in
 * the morning = 00, 12 in the evening/afternoon/night = 12. An hour
 * already past 12 is returned as-is (a bare "14:30" is never guessed).
 */
export function applyPeriodEn(h, text, suffix) {
  if (suffix === 'pm') return h % 12 + 12
  if (suffix === 'am') return h % 12
  if (h > 12) return h
  if (/\bevening\b|\bnight\b|\bafternoon\b/.test(text)) return h === 12 ? 12 : h + 12
  if (/\bmorning\b/.test(text)) return h === 12 ? 0 : h
  return h
}
