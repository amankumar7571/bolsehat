// ---------- Storage helpers (localStorage, validated, failure-surfaced) ----------
// All BolSehat data lives on this device only, in localStorage. Nothing is
// sent anywhere except when the user explicitly taps Share/Copy — except
// voice audio, which goes to Google's speech service in Chrome whenever
// you speak (the mic only hears through that online service; see the
// onboarding privacy box).

export const KEYS = {
  meds: 'bolsehat_meds',
  log: 'bolsehat_log',
  symptom: 'bolsehat_symptom',
  checkins: 'bolsehat_checkins',
  alerts: 'bolsehat_alerts',
  onboarded: 'bolsehat_onboarded',
  // Durable record of the elder's agreement to share (fix pass 13):
  // the first share in a session still asks for a one-line confirm,
  // but the agreement itself is now stored with a timestamp instead
  // of living only in a per-session ref. Same { v, at } record shape
  // as the onboarding consent, same version, same validators.
  shareConsent: 'bolsehat_share_consent',
  notif: 'bolsehat_notif',
  reminded: 'bolsehat_reminded',
  lang: 'bolsehat_lang',
}

/**
 * Privacy-text version the user consented to on onboarding. Bump when
 * the onboarding privacy wording changes, so a stored consent can never
 * be mistaken for agreement to a newer text.
 */
export const CONSENT_VERSION = 1

/**
 * The onboarding consent record: { v, at } — the privacy-text version
 * and the ISO timestamp of the tap. A bare boolean was un-auditable:
 * no record of WHEN consent was given or to WHICH wording. Legacy
 * `true` (pre-record) migrates to { v: CONSENT_VERSION, at: null }
 * (version current, time unknown); `false`/anything else → null.
 */
export function isValidConsent(v) {
  return (
    v && typeof v === 'object' && !Array.isArray(v) &&
    v.v === CONSENT_VERSION &&
    (v.at === null || isISODateString(v.at))
  )
}

export function normalizeConsent(v) {
  if (v === true) return { v: CONSENT_VERSION, at: null }
  if (isValidConsent(v)) return { v: v.v, at: v.at }
  return null
}

export const SEED_MEDS = [
  { id: 'bp', name: 'बीपी की गोली', time: '08:00', note: 'सुबह' },
  { id: 'diabetes', name: 'डायबिटीज की दवाई', time: '14:00', note: 'दोपहर' },
  { id: 'vitamin', name: 'विटामिन की गोली', time: '21:00', note: 'रात' },
]

// One huge stored string can exhaust the ~5 MB localStorage quota and
// block all later saves, and TTS would try to speak it.
export const MAX_MED_NAME_LENGTH = 100
export const MAX_SYMPTOM_FIELD_LENGTH = 100
export const MAX_ALERT_TEXT_LENGTH = 500

/** The three seed medicines are demo data (labelled as such in the app). */
export function isSeedMedId(id) {
  return id === 'bp' || id === 'diabetes' || id === 'vitamin'
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** "HH:MM" (24-hour) or nothing — the single time validator for every path. */
export function isValidTimeString(time) {
  return typeof time === 'string' && TIME_RE.test(time)
}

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
    typeof m.id === 'string' && m.id.length > 0 && m.id.length <= 100 &&
    typeof m.name === 'string' && m.name.trim().length > 0 && m.name.length <= MAX_MED_NAME_LENGTH &&
    typeof m.time === 'string' && TIME_RE.test(m.time)
  )
}

export function isValidMeds(v) {
  return Array.isArray(v) && v.every(isValidMed)
}

/**
 * Keep the valid medicines, drop only the invalid ones (and later
 * duplicates of an id). One bad entry must never nuke the whole list —
 * the old behaviour (whole-list fallback to seeds) silently destroyed
 * user-added medicines on reload.
 */
export function sanitizeMeds(v) {
  if (!Array.isArray(v)) return null
  const seen = new Set()
  const out = []
  for (const m of v) {
    if (!isValidMed(m)) continue
    if (seen.has(m.id)) continue
    seen.add(m.id)
    out.push(m)
  }
  return out
}

/**
 * Keys whose stored blob was DAMAGED (unparseable JSON, or a shape the
 * validator rejected) on this load, so the app fell back to demo/empty
 * data. App.jsx must NOT persist a fallback-loaded key until the user
 * changes it — writing the fallback over the damaged blob would
 * destroy the user's real data (the deterministic data-loss bug).
 * A key that was simply absent (never stored) is NOT corrupt.
 */
export const corruptKeys = new Set()

/**
 * Load the medicine list: stored array → sanitised (bad entries dropped,
 * valid ones kept, even if that leaves an empty list — an empty list is a
 * real state after wipe, not corruption); nothing stored → seeds.
 */
export function loadMeds() {
  try {
    const raw = localStorage.getItem(KEYS.meds)
    if (raw === null) return SEED_MEDS
    const parsed = JSON.parse(raw)
    const clean = sanitizeMeds(parsed)
    if (clean === null) corruptKeys.add(KEYS.meds)
    return clean === null ? SEED_MEDS : clean
  } catch {
    corruptKeys.add(KEYS.meds)
    return SEED_MEDS
  }
}

// ---------- Dose log: { date: { medId: { time, source, createdAt } } } ----------
// source: 'voice' | 'tap' for new entries — it records the INITIATION
// channel (a dose spoken then confirmed by tapping हाँ counts as voice,
// a dose tapped then confirmed by voice counts as tap); 'unknown' only
// for entries migrated from the old bare-string shape ("08:05") —
// never written fresh. createdAt: ISO datetime, or null for migrated
// entries (unknown time).
export const LOG_SOURCES = ['voice', 'tap', 'unknown']

export function normalizeLogEntry(v) {
  if (typeof v === 'string' && TIME_RE.test(v)) {
    return { time: v, source: 'unknown', createdAt: null }
  }
  if (v && typeof v === 'object' && typeof v.time === 'string' && TIME_RE.test(v.time)) {
    return {
      time: v.time,
      source: LOG_SOURCES.includes(v.source) ? v.source : 'unknown',
      createdAt: typeof v.createdAt === 'string' ? v.createdAt : null,
    }
  }
  return null
}

export function normalizeLog(log) {
  if (!log || typeof log !== 'object' || Array.isArray(log)) return {}
  const out = {}
  for (const [date, day] of Object.entries(log)) {
    if (!DATE_RE.test(date) || !day || typeof day !== 'object' || Array.isArray(day)) continue
    const cleanDay = {}
    for (const [medId, entry] of Object.entries(day)) {
      const n = normalizeLogEntry(entry)
      if (n) cleanDay[medId] = n
    }
    out[date] = cleanDay
  }
  return out
}

export function isValidLog(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  return Object.entries(v).every(
    ([date, day]) =>
      DATE_RE.test(date) && day && typeof day === 'object' && !Array.isArray(day) &&
      Object.entries(day).every(
        ([medId, entry]) => typeof medId === 'string' && normalizeLogEntry(entry) !== null,
      ),
  )
}

export function isValidSymptom(v) {
  if (v === null) return true
  return (
    v && typeof v === 'object' &&
    Array.isArray(v.symptoms) &&
    // label is display-only (derived from key + active language); old
    // stored symptoms keep theirs, new ones may omit it — key is required.
    v.symptoms.every((s) =>
      s && typeof s.key === 'string' && s.key.length <= MAX_SYMPTOM_FIELD_LENGTH &&
      (s.label === undefined || (typeof s.label === 'string' && s.label.length <= MAX_SYMPTOM_FIELD_LENGTH))
    ) &&
    typeof v.severity === 'string' && v.severity.length <= MAX_SYMPTOM_FIELD_LENGTH &&
    typeof v.since === 'string' && v.since.length <= MAX_SYMPTOM_FIELD_LENGTH &&
    typeof v.redFlag === 'boolean' &&
    (v.date === undefined || typeof v.date === 'string')
  )
}

/**
 * Field-by-field salvage of a stored symptom summary (fix pass 11b):
 * one bad field must not discard the whole object (the old
 * loadJSON + isValidSymptom path did). Bad symptom entries are
 * dropped, bad scalar fields are repaired (over-long text truncated,
 * a non-boolean redFlag becomes false), a bad date is dropped — an
 * undated summary is kept forever (see pruneSymptom), never guessed
 * away. Returns { symptom, dropped }: dropped is true only when a
 * symptom entry was actually dropped or nothing was salvageable;
 * field repairs are benign migrations, not damage. A stored null is
 * the valid "no symptom" state (dropped: false).
 */
export function salvageSymptom(v) {
  if (v === null) return { symptom: null, dropped: false }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { symptom: null, dropped: true }
  if (!Array.isArray(v.symptoms)) return { symptom: null, dropped: true }
  const symptoms = []
  let dropped = false
  for (const s of v.symptoms) {
    if (s && typeof s === 'object' && typeof s.key === 'string' && s.key.length > 0 && s.key.length <= MAX_SYMPTOM_FIELD_LENGTH) {
      const entry = { key: s.key }
      if (typeof s.label === 'string' && s.label.length <= MAX_SYMPTOM_FIELD_LENGTH) entry.label = s.label
      symptoms.push(entry)
    } else {
      dropped = true
    }
  }
  if (symptoms.length === 0) return { symptom: null, dropped: true }
  const symptom = {
    symptoms,
    severity: typeof v.severity === 'string' ? v.severity.slice(0, MAX_SYMPTOM_FIELD_LENGTH) : '',
    since: typeof v.since === 'string' ? v.since.slice(0, MAX_SYMPTOM_FIELD_LENGTH) : '',
    redFlag: v.redFlag === true,
  }
  if (typeof v.date === 'string' && DATE_RE.test(v.date)) symptom.date = v.date
  return { symptom, dropped }
}

/**
 * Load the confirmed symptom summary with field-by-field salvage.
 * The damage banner shows only when a symptom entry was actually
 * dropped or nothing was salvageable; a key that was simply absent
 * is not corrupt.
 */
export function loadSymptom() {
  try {
    const raw = localStorage.getItem(KEYS.symptom)
    if (raw === null) return null
    const parsed = JSON.parse(raw)
    const { symptom, dropped } = salvageSymptom(parsed)
    if (dropped) corruptKeys.add(KEYS.symptom)
    return symptom
  } catch {
    corruptKeys.add(KEYS.symptom)
    return null
  }
}

/**
 * Keep the valid check-ins, drop only the invalid ones — one bad entry
 * (a mood outside accha/theek/kharab, a bad date) must not discard the
 * whole check-in history (the old all-or-nothing validator did).
 */
export function normalizeCheckins(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  const out = {}
  for (const [date, c] of Object.entries(v)) {
    if (!DATE_RE.test(date) || !c || typeof c !== 'object') continue
    if (!['accha', 'theek', 'kharab'].includes(c.mood)) continue
    if (typeof c.time !== 'string') continue
    out[date] = { mood: c.mood, time: c.time }
  }
  return out
}

// createdAt / acknowledgedAt are always written as toISOString()
// (or null/undefined for legacy alerts), so a string that is not a
// valid ISO 8601 timestamp is damaged data, not a real alert.
const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/
export function isISODateString(v) {
  return typeof v === 'string' && ISO_8601.test(v) && !Number.isNaN(Date.parse(v))
}

/** One alert is valid: id/kind/text/time/status present and in shape. */
export function isValidAlert(a) {
  return (
    a && typeof a === 'object' &&
    typeof a.id === 'string' && a.id.length <= 100 &&
    typeof a.kind === 'string' && a.kind.length <= 100 &&
    typeof a.text === 'string' && a.text.length <= MAX_ALERT_TEXT_LENGTH &&
    typeof a.time === 'string' &&
    ['pending', 'shared', 'acknowledged'].includes(a.status) &&
    // acknowledgedAt is set when family acknowledgement is marked;
    // old stored alerts (before this field existed) have none.
    (a.acknowledgedAt === undefined || a.acknowledgedAt === null || isISODateString(a.acknowledgedAt)) &&
    // sharedVia records HOW it was shared ('share' sheet or 'copy'):
    // copy is not sent, and the UI must never claim otherwise.
    (a.sharedVia === undefined || a.sharedVia === 'share' || a.sharedVia === 'copy') &&
    // createdAt (full datetime) is new; old stored alerts have none.
    (a.createdAt === undefined || a.createdAt === null || isISODateString(a.createdAt)) &&
    // i18n params ({ key, vars }) let an alert re-render in the active
    // language; alerts created before this field existed have none and
    // fall back to their stored `text`.
    (a.i18n === undefined || a.i18n === null ||
      (typeof a.i18n === 'object' && !Array.isArray(a.i18n) &&
        typeof a.i18n.key === 'string' && a.i18n.key.length > 0 &&
        (a.i18n.vars === undefined || (typeof a.i18n.vars === 'object' && a.i18n.vars !== null && !Array.isArray(a.i18n.vars)))))
  )
}

export function isValidAlerts(v) {
  return Array.isArray(v) && v.every(isValidAlert)
}

/**
 * Keep the valid alerts, drop only the unrecoverable ones — and REPAIR
 * legacy fields instead of dropping the alert: a legacy 'HH:MM'
 * acknowledgedAt (pre-ISO) is reset to null (it counts in the ack
 * denominator only, per weeklyAckSummary) instead of discarding a
 * real alert, and a non-ISO createdAt is dropped so stampAlerts can
 * stamp it. One bad entry must never nuke the whole alert list.
 */
export function sanitizeAlerts(v) {
  if (!Array.isArray(v)) return []
  const out = []
  for (const a of v) {
    if (!a || typeof a !== 'object') continue
    if (typeof a.id !== 'string' || a.id.length === 0 || a.id.length > 100) continue
    if (typeof a.kind !== 'string' || a.kind.length === 0 || a.kind.length > 100) continue
    if (typeof a.text !== 'string' || a.text.length > MAX_ALERT_TEXT_LENGTH) continue
    if (typeof a.time !== 'string') continue
    if (!['pending', 'shared', 'acknowledged'].includes(a.status)) continue
    const clean = { ...a }
    if (clean.acknowledgedAt !== undefined && clean.acknowledgedAt !== null && !isISODateString(clean.acknowledgedAt)) clean.acknowledgedAt = null
    if (clean.createdAt !== undefined && clean.createdAt !== null && !isISODateString(clean.createdAt)) delete clean.createdAt
    if (clean.sharedVia !== undefined && clean.sharedVia !== 'share' && clean.sharedVia !== 'copy') delete clean.sharedVia
    if (clean.i18n !== undefined && clean.i18n !== null && (typeof clean.i18n !== 'object' || Array.isArray(clean.i18n) || typeof clean.i18n.key !== 'string' || clean.i18n.key.length === 0)) delete clean.i18n
    out.push(clean)
  }
  return out
}

export function isValidReminded(v) {
  return (
    v && typeof v === 'object' && !Array.isArray(v) &&
    typeof v.date === 'string' && Array.isArray(v.ids) &&
    v.ids.every((id) => typeof id === 'string')
  )
}

/** Load + validate; fall back to `fallback` on any bad shape (never crash). */
export function loadJSON(key, fallback, validator) {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return fallback
    const parsed = JSON.parse(raw)
    if (validator && !validator(parsed)) {
      corruptKeys.add(key)
      return fallback
    }
    return parsed
  } catch {
    corruptKeys.add(key)
    return fallback
  }
}

/**
 * How many entries a stored blob holds, for the corruption check in
 * loadSalvaged: arrays count their items; objects count their
 * entries (a dose-log day counts its medicine entries, a check-in
 * object counts as one entry). A repair that keeps every entry
 * (e.g. sanitizeAlerts resetting a legacy timestamp) changes the
 * JSON text but drops nothing — that is a benign migration, not
 * damage, and must not show the ⚠ banner.
 */
function countEntries(v) {
  if (Array.isArray(v)) return v.length
  if (v && typeof v === 'object') {
    let n = 0
    for (const val of Object.values(v)) {
      if (val && typeof val === 'object' && !Array.isArray(val) && !('mood' in val)) {
        n += Object.keys(val).length
      } else {
        n += 1
      }
    }
    return n
  }
  return 0
}

/**
 * Load + SALVAGE per entry: the stored JSON parses, but some entries
 * are bad — drop only the bad ones (via `normalizeFn`) and keep the
 * rest, instead of the old all-or-nothing fallback that discarded a
 * whole dose log / check-in history / alert list for one bad entry.
 * Marks the key corrupt (so the banner shows and the persist guard
 * holds) only when an entry was actually dropped, the stored value
 * was not a container at all, or the JSON was unparseable; a key
 * that was simply absent is not corrupt. The old JSON.stringify
 * comparison flagged benign repairs (legacy fields sanitized in
 * place) as damage.
 */
export function loadSalvaged(key, fallback, normalizeFn) {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return fallback
    const parsed = JSON.parse(raw)
    const clean = normalizeFn(parsed)
    if (clean === null || clean === undefined) {
      corruptKeys.add(key)
      return fallback
    }
    const parsedIsContainer = Array.isArray(parsed) || (parsed && typeof parsed === 'object')
    if (!parsedIsContainer || countEntries(clean) < countEntries(parsed)) corruptKeys.add(key)
    return clean
  } catch {
    corruptKeys.add(key)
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

// Retention is 90 days everywhere, so a week-1 baseline still exists at
// week 12 (the old 30-day dose-log prune deleted it).
export const RETENTION_DAYS = 90

/** Keep only the last 90 days of dose log (oldest entries pruned). */
export function pruneLog(log, days = RETENTION_DAYS) {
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

/** Keep only the last 90 days of evening check-ins (keyed by date). */
export function pruneCheckins(checkins, days = RETENTION_DAYS) {
  if (!checkins || typeof checkins !== 'object') return {}
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - days)
  const cutoffKey = todayKey(cutoff)
  const out = {}
  for (const [date, c] of Object.entries(checkins)) {
    if (date >= cutoffKey) out[date] = c
  }
  return out
}

/**
 * Keep only the last 90 days of the confirmed symptom summary. The
 * summary carries a `date` (YYYY-MM-DD, set at confirm); an undated
 * summary cannot be aged, so it is kept rather than guessed away.
 */
export function pruneSymptom(symptom, days = RETENTION_DAYS) {
  if (!symptom || typeof symptom !== 'object') return null
  if (typeof symptom.date === 'string' && DATE_RE.test(symptom.date)) {
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - days)
    if (symptom.date < todayKey(cutoff)) return null
  }
  return symptom
}

/**
 * Stamp legacy alerts that have no createdAt (their age is unknown).
 * They are stamped 60 days in the past — not at load time — so an
 * alert of unknown age keeps at most 30 more days of life instead of
 * a fresh 90: age unknown means assume old, not new. The stamp is
 * written back by the normal persist effect, so it happens once per
 * alert.
 */
export function stampAlerts(alerts, now = new Date()) {
  if (!Array.isArray(alerts)) return []
  const stamp = new Date(now.getTime() - 60 * 86400000).toISOString()
  return alerts.map((a) => {
    if (!a || typeof a !== 'object') return a
    if (typeof a.createdAt === 'string' && a.createdAt.length > 0) return a
    return { ...a, createdAt: stamp }
  })
}

/**
 * Keep only the last 90 days of alerts. Alerts with a createdAt date are
 * pruned by it; old alerts without one are kept (their age is unknown)
 * but the app-side cap still bounds the list.
 */
export function pruneAlerts(alerts, days = RETENTION_DAYS, now = new Date()) {
  if (!Array.isArray(alerts)) return []
  const cutoff = new Date(now)
  cutoff.setDate(cutoff.getDate() - days)
  const cutoffKey = todayKey(cutoff)
  return alerts.filter((a) => {
    if (!a || typeof a !== 'object') return false
    if (typeof a.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}/.test(a.createdAt)) {
      return a.createdAt.slice(0, 10) >= cutoffKey
    }
    return true
  })
}

/** Remove every BolSehat key — used by "clear all my data". */
export function clearAllStoredData() {
  for (const key of Object.values(KEYS)) {
    try { localStorage.removeItem(key) } catch { /* ignore */ }
  }
  // The data is gone on purpose: no key is "damaged" any more, so the
  // banner must not survive the wipe.
  corruptKeys.clear()
}

export function newMedId() {
  try {
    return crypto.randomUUID()
  } catch {
    return `m${Date.now()}-${Math.floor(Math.random() * 1e9)}`
  }
}
