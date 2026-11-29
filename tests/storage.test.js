import test from 'node:test'
import assert from 'node:assert/strict'
import {
  KEYS,
  loadMeds,
  loadJSON,
  sanitizeMeds,
  normalizeLog,
  normalizeLogEntry,
  isValidLog,
  isValidMed,
  isValidSymptom,
  isValidAlerts,
  isValidReminded,
  isISODateString,
  pruneLog,
  pruneCheckins,
  pruneAlerts,
  pruneSymptom,
  stampAlerts,
  clearAllStoredData,
  corruptKeys,
  RETENTION_DAYS,
  todayKey,
} from '../src/lib/storage.js'

// Minimal localStorage stub for loadMeds().
function mockStorage() {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)) },
    removeItem: (k) => { store.delete(k) },
  }
  return store
}

function daysAgo(n) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return todayKey(d)
}

test('log entries migrate from bare strings, keeping the time', () => {
  assert.deepEqual(normalizeLogEntry('08:05'), { time: '08:05', source: 'unknown', createdAt: null })
  assert.deepEqual(
    normalizeLogEntry({ time: '08:05', source: 'voice', createdAt: '2026-11-28T02:35:00.000Z' }),
    { time: '08:05', source: 'voice', createdAt: '2026-11-28T02:35:00.000Z' },
  )
  assert.equal(normalizeLogEntry('25:00'), null)
  assert.equal(normalizeLogEntry({ time: '08:05', source: 'shout' }).source, 'unknown')
  const log = normalizeLog({ '2026-11-28': { bp: '08:05', vitamin: { time: '21:00', source: 'tap', createdAt: 'x' } } })
  assert.equal(log['2026-11-28'].bp.source, 'unknown')
  assert.equal(log['2026-11-28'].vitamin.source, 'tap')
  assert.equal(isValidLog({ '2026-11-28': { bp: '08:05' } }), true)
  assert.equal(isValidLog({ '2026-11-28': { bp: '25:00' } }), false)
})

test('one bad medicine entry does not nuke the whole list', () => {
  const meds = [
    { id: 'a', name: 'Crocin', time: '08:00' },
    { id: 'b', name: 'Broken', time: '' },
    { id: 'a', name: 'Crocin again', time: '09:00' },
    { id: 'c', name: 'Vitamin', time: '21:00' },
  ]
  assert.deepEqual(
    sanitizeMeds(meds).map((m) => m.id),
    ['a', 'c'],
    'bad entry dropped, duplicate id dropped, valid ones kept',
  )
  assert.equal(sanitizeMeds('nope'), null)
})

test('loadMeds keeps user medicines after reload; empty stays empty', () => {
  const store = mockStorage()
  store.set(KEYS.meds, JSON.stringify([
    { id: 'a', name: 'Crocin', time: '08:00' },
    { id: 'b', name: 'Broken', time: '' },
    { id: 'c', name: 'Vitamin', time: '21:00' },
  ]))
  assert.deepEqual(loadMeds().map((m) => m.id), ['a', 'c'])
  store.set(KEYS.meds, JSON.stringify([]))
  assert.deepEqual(loadMeds(), [], 'an empty list is a real state, not corruption')
  store.delete(KEYS.meds)
  assert.equal(loadMeds().length, 3, 'nothing stored → seeds')
  delete globalThis.localStorage
})

test('retention is 90 days, so a week-1 baseline survives to week 12', () => {
  assert.equal(RETENTION_DAYS, 90)
  const log = { [daysAgo(60)]: { bp: '08:00' }, [daysAgo(100)]: { bp: '08:00' } }
  const pruned = pruneLog(log)
  assert.ok(pruned[daysAgo(60)], '60 days old is kept')
  assert.equal(pruned[daysAgo(100)], undefined, '100 days old is pruned')
  const checkins = { [daysAgo(60)]: { mood: 'accha', time: '20:00' }, [daysAgo(100)]: { mood: 'theek', time: '20:00' } }
  const prunedC = pruneCheckins(checkins)
  assert.ok(prunedC[daysAgo(60)])
  assert.equal(prunedC[daysAgo(100)], undefined)
})

test('alerts prune by createdAt; old alerts without one are kept', () => {
  const old = new Date(Date.now() - 100 * 86400000).toISOString()
  const alerts = [
    { id: '1', kind: 'x', text: 't', time: '08:00', status: 'pending', createdAt: old },
    { id: '2', kind: 'x', text: 't', time: '08:00', status: 'pending', createdAt: new Date().toISOString() },
    { id: '3', kind: 'x', text: 't', time: '08:00', status: 'pending' },
  ]
  assert.deepEqual(pruneAlerts(alerts).map((a) => a.id), ['2', '3'])
})

test('alert timestamps must be valid ISO 8601; anything else is damaged data', () => {
  assert.equal(isISODateString('2026-11-28T12:00:00.000Z'), true)
  assert.equal(isISODateString('2026-11-28T12:00:00+05:30'), true)
  assert.equal(isISODateString('2026-11-28 12:00:00'), false)
  assert.equal(isISODateString('2026-13-01T00:00:00.000Z'), false)
  assert.equal(isISODateString('not-a-date'), false)
  assert.equal(isISODateString(null), false)
  const good = [{ id: '1', kind: 'x', text: 't', time: '08:00', status: 'pending', createdAt: '2026-11-28T12:00:00.000Z', acknowledgedAt: null }]
  assert.equal(isValidAlerts(good), true)
  const bad = [{ id: '1', kind: 'x', text: 't', time: '08:00', status: 'acknowledged', createdAt: 'yesterday', acknowledgedAt: '2026-11-28T12:00:00.000Z' }]
  assert.equal(isValidAlerts(bad), false)
})

test('damaged storage is tracked so the app never overwrites it with fallback data', () => {
  const store = mockStorage()
  corruptKeys.clear()
  // Absent key: not corruption — nothing stored yet.
  assert.deepEqual(loadJSON(KEYS.log, {}, isValidLog), {})
  assert.equal(corruptKeys.has(KEYS.log), false)
  // Unparseable JSON: corruption.
  store.set(KEYS.log, '{broken')
  assert.deepEqual(loadJSON(KEYS.log, {}, isValidLog), {})
  assert.equal(corruptKeys.has(KEYS.log), true)
  // Valid JSON, invalid shape: corruption too.
  corruptKeys.clear()
  store.set(KEYS.log, JSON.stringify({ '2026-11-28': { bp: '25:00' } }))
  assert.deepEqual(loadJSON(KEYS.log, {}, isValidLog), {})
  assert.equal(corruptKeys.has(KEYS.log), true)
  // Valid data: not corruption.
  corruptKeys.clear()
  store.set(KEYS.log, JSON.stringify({ '2026-11-28': { bp: '08:05' } }))
  assert.deepEqual(loadJSON(KEYS.log, {}, isValidLog), { '2026-11-28': { bp: '08:05' } })
  assert.equal(corruptKeys.has(KEYS.log), false)
  // loadMeds: unparseable JSON is corruption; an empty list is a real state.
  store.set(KEYS.meds, '{broken')
  assert.deepEqual(loadMeds().map((m) => m.id), ['bp', 'diabetes', 'vitamin'])
  assert.equal(corruptKeys.has(KEYS.meds), true)
  corruptKeys.clear()
  store.set(KEYS.meds, JSON.stringify([]))
  assert.deepEqual(loadMeds(), [])
  assert.equal(corruptKeys.has(KEYS.meds), false)
  corruptKeys.clear()
  delete globalThis.localStorage
})

test('symptom summary prunes after 90 days; undated summaries are kept', () => {
  const old = { symptoms: [], severity: '', since: '', redFlag: false, date: daysAgo(100) }
  assert.equal(pruneSymptom(old), null)
  const recent = { symptoms: [], severity: '', since: '', redFlag: false, date: daysAgo(10) }
  assert.equal(pruneSymptom(recent), recent)
  const undated = { symptoms: [], severity: '', since: '', redFlag: false }
  assert.equal(pruneSymptom(undated), undated)
  assert.equal(pruneSymptom(null), null)
})

test('legacy alerts without createdAt are stamped 60 days back, not at load time', () => {
  const now = new Date('2026-11-28T12:00:00Z')
  const stamped = stampAlerts([
    { id: '1', kind: 'x', text: 't', time: '08:00', status: 'pending' },
    { id: '2', kind: 'x', text: 't', time: '08:00', status: 'pending', createdAt: '2026-11-01T00:00:00.000Z' },
  ], now)
  // Unknown age means assume old: a fresh 90-day life would over-keep it.
  assert.equal(stamped[0].createdAt, '2026-09-29T12:00:00.000Z')
  assert.equal(stamped[1].createdAt, '2026-11-01T00:00:00.000Z')
  // The legacy alert survives the prune today (60 < 90 days old) but is
  // gone 31 days later — at most 30 more days of life.
  assert.deepEqual(pruneAlerts(stamped).map((a) => a.id), ['1', '2'])
  const later = new Date('2026-12-29T12:00:00Z')
  assert.deepEqual(pruneAlerts(stamped, 90, later).map((a) => a.id), ['2'])
  assert.deepEqual(stampAlerts('nope'), [])
})

test('clearAllStoredData removes every BolSehat key', () => {
  const store = mockStorage()
  for (const key of Object.values(KEYS)) store.set(key, 'x')
  clearAllStoredData()
  for (const key of Object.values(KEYS)) assert.equal(store.has(key), false, `${key} must be removed`)
  delete globalThis.localStorage
})

test('reminded shape is validated (the old date:123 hole is closed)', () => {
  assert.equal(isValidReminded({ date: 123, ids: [] }), false)
  assert.equal(isValidReminded({ date: '2026-11-28', ids: ['bp'] }), true)
  assert.equal(isValidReminded({ date: '2026-11-28', ids: [123] }), false)
})

test('isValidSymptom accepts a recorded date', () => {
  assert.equal(
    isValidSymptom({ symptoms: [], severity: '', since: '', redFlag: false, date: '2026-11-28' }),
    true,
  )
})

test('stored strings have length caps', () => {
  assert.equal(isValidMed({ id: 'a', name: 'x'.repeat(100), time: '08:00' }), true)
  assert.equal(isValidMed({ id: 'a', name: 'x'.repeat(101), time: '08:00' }), false)
  assert.equal(isValidMed({ id: 'a', name: 'x'.repeat(1e6), time: '08:00' }), false)
  const sanitized = sanitizeMeds([
    { id: 'a', name: 'Valid', time: '08:00' },
    { id: 'b', name: 'x'.repeat(1e6), time: '09:00' },
  ])
  assert.equal(sanitized.length, 1)
  assert.equal(sanitized[0].id, 'a')

  assert.equal(isValidSymptom({ symptoms: [], severity: 'x'.repeat(100), since: '', redFlag: false }), true)
  assert.equal(isValidSymptom({ symptoms: [], severity: 'x'.repeat(101), since: '', redFlag: false }), false)
  assert.equal(isValidSymptom({ symptoms: [], severity: 'x'.repeat(100000), since: '', redFlag: false }), false)
  assert.equal(isValidSymptom({
    symptoms: [{ key: 'x', label: 'x'.repeat(101) }],
    severity: '', since: '', redFlag: false
  }), false)

  assert.equal(isValidAlerts([{ id: '1', kind: 'x', text: 'x'.repeat(500), time: '08:00', status: 'pending' }]), true)
  assert.equal(isValidAlerts([{ id: '1', kind: 'x', text: 'x'.repeat(501), time: '08:00', status: 'pending' }]), false)
  assert.equal(isValidAlerts([{ id: '1', kind: 'x', text: 'x'.repeat(500000), time: '08:00', status: 'pending' }]), false)
})
