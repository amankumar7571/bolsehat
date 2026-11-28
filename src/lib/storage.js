// ---------- Storage helpers (localStorage, validated, failure-surfaced) ----------
// All BolSehat data lives on this device only, in localStorage. Nothing is
// sent anywhere except when the user explicitly taps Share/Copy.

export const KEYS = {
  meds: 'bolsehat_meds',
  log: 'bolsehat_log',
  symptom: 'bolsehat_symptom',
  checkins: 'bolsehat_checkins',
  alerts: 'bolsehat_alerts',
  onboarded: 'bolsehat_onboarded',
  notif: 'bolsehat_notif',
  reminded: 'bolsehat_reminded',
}

export const SEED_MEDS = [
  { id: 'bp', name: 'बीपी की गोली', time: '08:00', note: 'सुबह' },
  { id: 'diabetes', name: 'डायबिटीज की दवाई', time: '14:00', note: 'दोपहर' },
  { id: 'vitamin', name: 'विटामिन की गोली', time: '21:00', note: 'रात' },
]

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Local-date key (YYYY-MM-DD in the device's local timezone — never UTC). */
export function todayKey(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function isValidMed(m) {
  return (
    m && typeof m === 'object' &&
    typeof m.id === 'string' && m.id.length > 0 &&
    typeof m.name === 'string' && m.name.trim().length > 0 &&
    typeof m.time === 'string' && TIME_RE.test(m.time)
  )
}

export function isValidMeds(v) {
  return Array.isArray(v) && v.every(isValidMed)
}

export function isValidLog(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  return Object.entries(v).every(
    ([date, day]) =>
      DATE_RE.test(date) && day && typeof day === 'object' && !Array.isArray(day) &&
      Object.entries(day).every(
        ([medId, t]) => typeof medId === 'string' && typeof t === 'string' && TIME_RE.test(t),
      ),
  )
}

export function isValidSymptom(v) {
  if (v === null) return true
  return (
    v && typeof v === 'object' &&
    Array.isArray(v.symptoms) &&
    v.symptoms.every((s) => s && typeof s.key === 'string' && typeof s.label === 'string') &&
    typeof v.severity === 'string' && typeof v.since === 'string' &&
    typeof v.redFlag === 'boolean'
  )
}

export function isValidCheckins(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  return Object.entries(v).every(
    ([date, c]) =>
      DATE_RE.test(date) && c && typeof c === 'object' &&
      ['accha', 'theek', 'kharab'].includes(c.mood) &&
      typeof c.time === 'string',
  )
}

export function isValidAlerts(v) {
  return (
    Array.isArray(v) &&
    v.every(
      (a) =>
        a && typeof a === 'object' &&
        typeof a.id === 'string' && typeof a.kind === 'string' &&
        typeof a.text === 'string' && typeof a.time === 'string' &&
        ['pending', 'shared', 'acknowledged'].includes(a.status) &&
        // acknowledgedAt is set when family acknowledgement is marked;
        // old stored alerts (before this field existed) have none.
        (a.acknowledgedAt === undefined || a.acknowledgedAt === null || typeof a.acknowledgedAt === 'string'),
    )
  )
}

/** Load + validate; fall back to `fallback` on any bad shape (never crash). */
export function loadJSON(key, fallback, validator) {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return fallback
    const parsed = JSON.parse(raw)
    if (validator && !validator(parsed)) return fallback
    return parsed
  } catch {
    return fallback
  }
}

/**
 * Save and REPORT failure. Returns true on success, false on failure
 * (private mode, storage full, storage blocked). Callers must NOT announce
 * success when this returns false.
 */
export function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

/** Keep only the last 30 days of dose log (oldest entries pruned). */
export function pruneLog(log, days = 30) {
  if (!log || typeof log !== 'object') return {}
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - days)
  const cutoffKey = todayKey(cutoff)
  const out = {}
  for (const [date, day] of Object.entries(log)) {
    if (date >= cutoffKey) out[date] = day
  }
  return out
}

/** Remove every BolSehat key — used by "clear all my data". */
export function clearAllStoredData() {
  for (const key of Object.values(KEYS)) {
    try { localStorage.removeItem(key) } catch { /* ignore */ }
  }
}

export function newMedId() {
  try {
    return crypto.randomUUID()
  } catch {
    return `m${Date.now()}-${Math.floor(Math.random() * 1e9)}`
  }
}
