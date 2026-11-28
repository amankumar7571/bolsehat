import test from 'node:test'
import assert from 'node:assert/strict'
import { alertDisplayText } from '../src/lib/i18n.js'
import { isValidAlerts } from '../src/lib/storage.js'
import { weeklyAckSummary } from '../src/lib/alerts.js'

const SEED_BP = { id: 'bp', name: 'बीपी की गोली', time: '08:00', note: 'सुबह' }
const USER_MED = { id: 'u1', name: 'Crocin', time: '09:00', note: '' }

// The exact bug: an alert created in Hindi mode, rendered after a
// toggle to English, must come out in English — not frozen Hindi.
const missedHindiFrozen = {
  id: 'a1',
  kind: 'missed:bp:2026-11-28',
  text: 'छूटी हुई दवाई: बीपी की गोली (सुबह 8:00 बजे) — अभी तक नहीं ली गई।',
  i18n: { key: 'missedAlert', vars: { medId: 'bp', time: '08:00' } },
  time: '08:15',
  status: 'pending',
}

test('missed-dose alert re-renders in the active language (seed med, 12-hour time)', () => {
  assert.equal(
    alertDisplayText(missedHindiFrozen, 'en', [SEED_BP]),
    'Missed medicine: BP tablet (8:00 AM) — not taken yet.',
  )
  assert.equal(
    alertDisplayText(missedHindiFrozen, 'hi', [SEED_BP]),
    'छूटी हुई दवाई: बीपी की गोली (सुबह 8:00 बजे) — अभी तक नहीं ली गई।',
  )
})

test('missed-dose alert uses a user-added medicine name as entered, in both languages', () => {
  const alert = {
    id: 'a2',
    kind: 'missed:u1:2026-11-28',
    text: 'छूटी हुई दवाई: Crocin (सुबह 9:00 बजे) — अभी तक नहीं ली गई।',
    i18n: { key: 'missedAlert', vars: { medId: 'u1', time: '09:00' } },
    time: '09:15',
    status: 'pending',
  }
  assert.equal(alertDisplayText(alert, 'en', [USER_MED]), 'Missed medicine: Crocin (9:00 AM) — not taken yet.')
  assert.equal(alertDisplayText(alert, 'hi', [USER_MED]), 'छूटी हुई दवाई: Crocin (सुबह 9:00 बजे) — अभी तक नहीं ली गई।')
})

test('missed-dose alert for a removed seed medicine still translates by id; removed user medicine falls back to stored text', () => {
  assert.equal(
    alertDisplayText(missedHindiFrozen, 'en', []),
    'Missed medicine: BP tablet (8:00 AM) — not taken yet.',
  )
  const goneUser = {
    id: 'a3',
    kind: 'missed:u1:2026-11-28',
    text: 'छूटी हुई दवाई: Crocin (सुबह 9:00 बजे) — अभी तक नहीं ली गई।',
    i18n: { key: 'missedAlert', vars: { medId: 'u1', time: '09:00' } },
    time: '09:15',
    status: 'pending',
  }
  assert.equal(alertDisplayText(goneUser, 'en', []), goneUser.text)
})

test('red-flag alert translates symptom labels, since and severity in both directions', () => {
  const alert = {
    id: 'a4',
    kind: 'red-flag',
    text: 'लाल निशान: बुखार, सिर दर्द, कल से, तेज़ — कृपया तुरंत परिवार को सूचित करें।',
    i18n: { key: 'redFlagAlert', vars: { symptomKeys: ['bukhaar', 'sir-dard'], since: 'कल से', severity: 'तेज़' } },
    time: '10:00',
    status: 'pending',
  }
  assert.equal(
    alertDisplayText(alert, 'en', []),
    'Red flag: Fever, Headache, since yesterday, severe — please tell your family immediately.',
  )
  assert.equal(
    alertDisplayText(alert, 'hi', []),
    'लाल निशान: बुखार, सिर दर्द, कल से, तेज़ — कृपया तुरंत परिवार को सूचित करें।',
  )
  // Stored in English, read in Hindi: the raw since/severity translate back.
  const storedEn = {
    ...alert,
    i18n: { key: 'redFlagAlert', vars: { symptomKeys: ['bukhaar'], since: 'since yesterday', severity: 'severe' } },
  }
  assert.equal(
    alertDisplayText(storedEn, 'hi', []),
    'लाल निशान: बुखार, कल से, तेज़ — कृपया तुरंत परिवार को सूचित करें।',
  )
})

test('check-in alert renders the stored date in the active locale', () => {
  const alert = {
    id: 'a5',
    kind: 'checkin-kharab',
    text: 'शाम की जाँच: आज तबीयत खराब है (28/11/2026) — कृपया परिवार से बात कीजिए।',
    i18n: { key: 'checkinKharabAlert', vars: { date: '2026-11-28' } },
    time: '19:00',
    status: 'pending',
  }
  const enDate = new Date(2026, 10, 28).toLocaleDateString('en-IN')
  const hiDate = new Date(2026, 10, 28).toLocaleDateString('hi-IN')
  assert.equal(
    alertDisplayText(alert, 'en', []),
    `Evening check-in: feeling unwell today (${enDate}) — please talk to your family.`,
  )
  assert.equal(
    alertDisplayText(alert, 'hi', []),
    `शाम की जाँच: आज तबीयत खराब है (${hiDate}) — कृपया परिवार से बात कीजिए।`,
  )
})

test('help alert has no vars and renders in the active language', () => {
  const alert = {
    id: 'a6',
    kind: 'help',
    text: 'मदद चाहिए — आवाज़ समझ नहीं आ रही है। कृपया परिवार से संपर्क कीजिए।',
    i18n: { key: 'fallbackHelpAlert', vars: {} },
    time: '11:00',
    status: 'pending',
  }
  assert.equal(
    alertDisplayText(alert, 'en', []),
    'Help needed — voice is not being understood. Please contact your family.',
  )
  assert.equal(
    alertDisplayText(alert, 'hi', []),
    'मदद चाहिए — आवाज़ समझ नहीं आ रही है। कृपया परिवार से संपर्क कीजिए।',
  )
})

test('legacy alert without i18n params falls back to its stored text in both languages', () => {
  const alert = {
    id: 'a7',
    kind: 'missed:bp:2026-11-28',
    text: 'छूटी हुई दवाई: बीपी की गोली (सुबह 8:00 बजे) — अभी तक नहीं ली गई।',
    time: '08:15',
    status: 'pending',
  }
  assert.equal(alertDisplayText(alert, 'en', [SEED_BP]), alert.text)
  assert.equal(alertDisplayText(alert, 'hi', [SEED_BP]), alert.text)
  // Unknown key or malformed params also fall back, never crash.
  assert.equal(alertDisplayText({ ...alert, i18n: { key: 'nope', vars: {} } }, 'en', []), alert.text)
  assert.equal(alertDisplayText({ ...alert, i18n: { key: 'missedAlert', vars: { medId: 'bp', time: 'bad' } } }, 'en', [SEED_BP]), alert.text)
  assert.equal(alertDisplayText({ ...alert, i18n: { key: 'redFlagAlert', vars: { symptomKeys: [] } } }, 'en', []), alert.text)
})

test('isValidAlerts accepts the optional i18n field and rejects malformed ones', () => {
  const base = { id: 'a1', kind: 'help', text: 'x', time: '11:00', status: 'pending' }
  assert.equal(isValidAlerts([base]), true)
  assert.equal(isValidAlerts([{ ...base, i18n: { key: 'fallbackHelpAlert', vars: {} } }]), true)
  assert.equal(isValidAlerts([{ ...base, i18n: { key: 'missedAlert', vars: { medId: 'bp', time: '08:00' } } }]), true)
  assert.equal(isValidAlerts([{ ...base, i18n: { key: '', vars: {} } }]), false)
  assert.equal(isValidAlerts([{ ...base, i18n: { key: 'missedAlert', vars: 'nope' } }]), false)
  assert.equal(isValidAlerts([{ ...base, i18n: { key: 'missedAlert', vars: [] } }]), false)
  assert.equal(isValidAlerts([{ ...base, i18n: 'missedAlert' }]), false)
  assert.equal(isValidAlerts([{ ...base, i18n: { vars: {} } }]), false)
})

test('weeklyAckSummary returns null for empty list', () => {
  assert.equal(weeklyAckSummary([], new Date()), null)
})

test('weeklyAckSummary returns null when only pending alerts exist in the window', () => {
  const now = new Date('2025-01-01T12:00:00Z')
  const alerts = [{ id: 1, status: 'pending', createdAt: now.toISOString() }]
  assert.equal(weeklyAckSummary(alerts, now), null)
})

test('weeklyAckSummary ignores legacy HH:MM acknowledgement timestamps', () => {
  const now = new Date('2025-01-01T12:00:00Z')
  const alerts = [{ id: 1, status: 'acknowledged', createdAt: now.toISOString(), acknowledgedAt: '14:35' }]
  assert.equal(weeklyAckSummary(alerts, now), null)
})

test('weeklyAckSummary counts an alert acknowledged 5 minutes after creation', () => {
  const now = new Date('2025-01-01T12:00:00Z')
  const created = new Date(now.getTime() - 3600000) // 1 hour ago
  const acked = new Date(created.getTime() + 300000) // 5 mins after
  const alerts = [{ id: 1, status: 'acknowledged', createdAt: created.toISOString(), acknowledgedAt: acked.toISOString() }]
  assert.deepEqual(weeklyAckSummary(alerts, now), { total: 1, measurable: 1, within10: 1, pct: 100 })
})

test('weeklyAckSummary counts an alert acknowledged 30 minutes after creation', () => {
  const now = new Date('2025-01-01T12:00:00Z')
  const created = new Date(now.getTime() - 3600000)
  const acked = new Date(created.getTime() + 1800000) // 30 mins after
  const alerts = [{ id: 1, status: 'acknowledged', createdAt: created.toISOString(), acknowledgedAt: acked.toISOString() }]
  assert.deepEqual(weeklyAckSummary(alerts, now), { total: 1, measurable: 1, within10: 0, pct: 0 })
})

test('weeklyAckSummary includes an alert acknowledged at exactly 10 minutes', () => {
  const now = new Date('2025-01-01T12:00:00Z')
  const created = new Date(now.getTime() - 600000)
  const acked = now
  const alerts = [{ id: 1, status: 'acknowledged', createdAt: created.toISOString(), acknowledgedAt: acked.toISOString() }]
  assert.deepEqual(weeklyAckSummary(alerts, now), { total: 1, measurable: 1, within10: 1, pct: 100 })
})

test('weeklyAckSummary handles mixed measurable and pending alerts', () => {
  const now = new Date('2025-01-01T12:00:00Z')
  const t1 = new Date(now.getTime() - 1000)
  const t2 = new Date(now.getTime() - 2000)
  const alerts = [
    { id: 1, status: 'acknowledged', createdAt: t1.toISOString(), acknowledgedAt: new Date(t1.getTime() + 60000).toISOString() },
    { id: 2, status: 'acknowledged', createdAt: t2.toISOString(), acknowledgedAt: new Date(t2.getTime() + 900000).toISOString() },
    { id: 3, status: 'pending', createdAt: now.toISOString() }
  ]
  assert.deepEqual(weeklyAckSummary(alerts, now), { total: 3, measurable: 2, within10: 1, pct: 50 })
})

test('weeklyAckSummary excludes alerts created more than 7 days ago', () => {
  const now = new Date('2025-01-10T12:00:00Z')
  const old = new Date('2025-01-01T12:00:00Z')
  const alerts = [{ id: 1, status: 'acknowledged', createdAt: old.toISOString(), acknowledgedAt: new Date(old.getTime() + 1000).toISOString() }]
  assert.equal(weeklyAckSummary(alerts, now), null)
})

test('weeklyAckSummary excludes alerts with missing createdAt', () => {
  const now = new Date('2025-01-10T12:00:00Z')
  const alerts = [{ id: 1, status: 'acknowledged', acknowledgedAt: now.toISOString() }]
  assert.equal(weeklyAckSummary(alerts, now), null)
})
