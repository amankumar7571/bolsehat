import test from 'node:test'
import assert from 'node:assert/strict'
import {
  KEYS,
  loadMeds,
  sanitizeMeds,
  normalizeLog,
  normalizeLogEntry,
  isValidLog,
  isValidMed,
  isValidSymptom,
  isValidAlerts,
  isValidReminded,
  pruneLog,
  pruneCheckins,
  pruneAlerts,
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
