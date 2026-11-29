// ---------- Medicine lookup by spoken name (pure functions) ----------
// Moved out of App.jsx (fix pass 15): findMed / findMedFuzzy closed
// over the component's medicines + language, but they are pure — the
// same inputs always give the same medicine. Both try the active
// language's display names first, then the other language's, so
// "BP tablet" works in Hindi mode and "बीपी की गोली" in English mode.
// The two used to build the same two mapped copies each (active +
// other language); withDisplayNames builds each copy once.

import { medDisplayName } from './i18n.js'
import { findMedBySpeech } from './parseHindi.js'
import { fuzzyMatchMedName } from './alternatives.js'

/** Medicines with their display name for one language attached. */
export function withDisplayNames(medicines, lang) {
  return medicines.map((m) => ({ ...m, name: medDisplayName(m, lang) }))
}

/** Exact match by spoken name in either language's display name. */
export function findMed(medicines, text, lang) {
  const hit = findMedBySpeech(withDisplayNames(medicines, lang), text)
  if (hit) return medicines.find((m) => m.id === hit.id)
  const other = lang === 'en' ? 'hi' : 'en'
  const hit2 = findMedBySpeech(withDisplayNames(medicines, other), text)
  if (hit2) return medicines.find((m) => m.id === hit2.id)
  return undefined
}

/**
 * Fuzzy twin of findMed: a stuttered name ("vitmin") that matches no
 * medicine exactly is corrected to the closest existing one, so the
 * add-medicine flow doesn't save a misspelled duplicate. Resolves
 * the STORED medicine by id, so the addMed dedupe (which compares
 * stored names) still fires. The confirm step reads the corrected
 * name back, so a wrong rescue is caught by "no".
 */
export function findMedFuzzy(medicines, name, lang) {
  let hit = fuzzyMatchMedName(name, withDisplayNames(medicines, lang))
  if (hit) return medicines.find((m) => m.id === hit.id) || hit
  const other = lang === 'en' ? 'hi' : 'en'
  hit = fuzzyMatchMedName(name, withDisplayNames(medicines, other))
  if (hit) return medicines.find((m) => m.id === hit.id) || hit
  return null
}
