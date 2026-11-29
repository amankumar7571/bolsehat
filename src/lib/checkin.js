// ---------- Evening check-in voice dispatch (pure, unit-testable) ----------
// The App-level logic of handleCheckinSpeech, extracted so it is
// testable without React (tests/checkin.test.js): given the transcript,
// the active language and any pending confirmation, decide what
// happens — without touching state. App.jsx performs the side effects
// (confirm / cancel / ask / speak the not-understood reply).
//
// Returns { action: 'confirm'|'cancel'|'ask'|'not-understood',
//           mood?, wasPending? }.
//   confirm: pending confirmation + yes → record pendingCheckin.mood.
//   cancel:  pending confirmation + no → drop it.
//   ask:     a mood was heard → ask for confirmation first.
//   not-understood: no mood and no yes/no — wasPending tells the caller
//     which reply to speak (tapSayYesNo while a confirmation is open,
//     checkinNotUnderstood otherwise).

import { parseMood, parseYesNo } from './parseHindi.js'
import { parseMoodEn, parseYesNoEn } from './parseEnglish.js'

// Yes/no and mood fall back to the other language, exactly as App.jsx
// does, so a stray "haan"/"yes" still answers a confirmation.
function parseYesNoFor(text, lang) {
  const primary = lang === 'en' ? parseYesNoEn(text) : parseYesNo(text)
  if (primary) return primary
  return lang === 'en' ? parseYesNo(text) : parseYesNoEn(text)
}

function parseMoodFor(text, lang) {
  const primary = lang === 'en' ? parseMoodEn(text) : parseMood(text)
  if (primary) return primary
  return lang === 'en' ? parseMood(text) : parseMoodEn(text)
}

export function resolveCheckin(text, lang, pendingCheckin) {
  if (pendingCheckin) {
    const yn = parseYesNoFor(text, lang)
    if (yn === 'yes') return { action: 'confirm', mood: pendingCheckin.mood }
    if (yn === 'no') return { action: 'cancel' }
    return { action: 'not-understood', wasPending: true }
  }
  const mood = parseMoodFor(text, lang)
  if (!mood) return { action: 'not-understood', wasPending: false }
  return { action: 'ask', mood }
}
