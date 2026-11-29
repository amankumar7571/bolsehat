import test from 'node:test'
import assert from 'node:assert/strict'
import {
  STRINGS,
  t,
  alertDisplayText,
  medDisplayName,
  labelFor,
  symptomLabelsFor,
  formatTimeFor,
  translateSince,
  translateSeverity,
  localeFor,
  capSpokenNames,
} from '../src/lib/i18n.js'
import { KEYS, loadJSON, saveJSON } from '../src/lib/storage.js'

// Minimal localStorage stub for the language round-trip test.
function mockStorage() {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)) },
    removeItem: (k) => { store.delete(k) },
  }
  return store
}

test('every Hindi string key has an English counterpart and vice versa, none empty', () => {
  const hiKeys = Object.keys(STRINGS.hi)
  const enKeys = Object.keys(STRINGS.en)
  assert.deepEqual([...hiKeys].sort(), [...enKeys].sort(), 'hi/en key sets must match exactly')
  for (const key of hiKeys) {
    assert.equal(typeof STRINGS.hi[key], 'string', `${key} (hi) must be a string`)
    assert.ok(STRINGS.hi[key].length > 0, `${key} (hi) must not be empty`)
    assert.equal(typeof STRINGS.en[key], 'string', `${key} (en) must be a string`)
    assert.ok(STRINGS.en[key].length > 0, `${key} (en) must not be empty`)
  }
})

test('t() interpolates and falls back to Hindi', () => {
  assert.equal(t('hi', 'doseWhichOne', { names: 'A, B' }), 'कौन सी दवाई ली — A, B में से कौन सी? कृपया नाम बोलिए।')
  assert.match(t('en', 'doseWhichOne', { names: 'A, B' }), /A, B/)
  assert.equal(t('en', 'definitely-not-a-key'), t('hi', 'definitely-not-a-key'))
})

test('language key round-trips through storage', () => {
  mockStorage()
  const isLang = (v) => v === 'hi' || v === 'en'
  assert.equal(saveJSON(KEYS.lang, 'en'), true)
  assert.equal(loadJSON(KEYS.lang, 'hi', isLang), 'en')
  assert.equal(saveJSON(KEYS.lang, 'hi'), true)
  assert.equal(loadJSON(KEYS.lang, 'en', isLang), 'hi')
  delete globalThis.localStorage
})

test('seeded medicines translate by id; user medicines show as entered', () => {
  assert.equal(medDisplayName({ id: 'bp', name: 'बीपी की गोली' }, 'en'), 'BP tablet')
  assert.equal(medDisplayName({ id: 'diabetes', name: 'डायबिटीज की दवाई' }, 'en'), 'Diabetes medicine')
  assert.equal(medDisplayName({ id: 'vitamin', name: 'विटामिन की गोली' }, 'en'), 'Vitamin tablet')
  assert.equal(medDisplayName({ id: 'bp', name: 'बीपी की गोली' }, 'hi'), 'बीपी की गोली')
  assert.equal(medDisplayName({ id: 'user-1', name: 'Crocin' }, 'en'), 'Crocin')
  assert.equal(medDisplayName({ id: 'user-1', name: 'Crocin' }, 'hi'), 'Crocin')
})

test('symptom labels derive from the key in the active language', () => {
  assert.equal(labelFor('bukhaar', 'en'), 'Fever')
  assert.equal(labelFor('bukhaar', 'hi'), 'बुखार')
  assert.equal(labelFor('seene-dard', 'en'), 'Chest pain')
  assert.equal(
    symptomLabelsFor([{ key: 'bukhaar' }, { key: 'khaansi' }], 'en'),
    'Fever, Cough',
  )
  assert.equal(
    symptomLabelsFor([{ key: 'bukhaar' }, { key: 'khaansi' }], 'hi'),
    'बुखार, खाँसी',
  )
  // Old stored data without a label still re-labels from the key.
  assert.equal(symptomLabelsFor([{ key: 'bukhaar' }], 'en'), 'Fever')
})

test('stored since/severity phrases translate both ways', () => {
  assert.equal(translateSince('3 दिन से', 'en'), 'for 3 days')
  assert.equal(translateSince('1 दिन से', 'en'), 'for 1 day')
  assert.equal(translateSince('2 हफ्ते से', 'en'), 'for 2 weeks')
  assert.equal(translateSince('1 महीने से', 'en'), 'for 1 month')
  assert.equal(translateSince('आज से', 'en'), 'since today')
  assert.equal(translateSince('कल से', 'en'), 'since yesterday')
  assert.equal(translateSince('आज सुबह से', 'en'), 'since this morning')
  assert.equal(translateSince('for 3 days', 'hi'), '3 दिन से')
  assert.equal(translateSince('since yesterday', 'hi'), 'कल से')
  assert.equal(translateSince('since this morning', 'hi'), 'आज सुबह से')
  assert.equal(translateSeverity('तेज़', 'en'), 'severe')
  assert.equal(translateSeverity('मध्यम', 'en'), 'moderate')
  assert.equal(translateSeverity('हल्का', 'en'), 'mild')
  assert.equal(translateSeverity('severe', 'hi'), 'तेज़')
  assert.equal(translateSeverity('mild', 'hi'), 'हल्का')
})

test('time and locale helpers follow the active language', () => {
  assert.equal(formatTimeFor('en', '14:00'), '2:00 PM')
  assert.equal(formatTimeFor('hi', '14:00'), 'दोपहर 2:00 बजे')
  assert.equal(formatTimeFor('en', '08:00'), '8:00 AM')
  assert.equal(formatTimeFor('hi', '08:00'), 'सुबह 8:00 बजे')
  // An ISO datetime renders as its local time; HH:MM still works.
  const localTwoPm = new Date(2026, 10, 28, 14, 0, 0).toISOString()
  assert.equal(formatTimeFor('en', localTwoPm), '2:00 PM')
  assert.equal(formatTimeFor('hi', localTwoPm), 'दोपहर 2:00 बजे')
  assert.equal(localeFor('en'), 'en-IN')
  assert.equal(localeFor('hi'), 'hi-IN')
})

test('spoken lists cap at 5 names so TTS stays inside its timer', () => {
  assert.equal(capSpokenNames(['A', 'B'], 'en'), 'A, B')
  assert.equal(capSpokenNames(['A', 'B', 'C', 'D', 'E'], 'en'), 'A, B, C, D, E')
  assert.equal(capSpokenNames(['A', 'B', 'C', 'D', 'E', 'F'], 'en'), 'A, B, C, D, E, and 1 more')
  assert.equal(capSpokenNames(['A', 'B', 'C', 'D', 'E', 'F', 'G'], 'hi'), 'A, B, C, D, E, और 2 दवाइयाँ')
})

test('alertDisplayText drops unknown symptom keys, never renders them verbatim', () => {
  const fallback = 'stored summary text'
  const alert = {
    text: fallback,
    i18n: { key: 'redFlagAlert', vars: { symptomKeys: ['bukhaar', 'not-a-symptom'], since: 'today', severity: 'tez' } },
  }
  const out = alertDisplayText(alert, 'hi', [])
  assert.ok(out.includes('बुखार'), 'a known key renders')
  assert.ok(!out.includes('not-a-symptom'), 'an unknown key never renders verbatim')
  const allUnknown = {
    text: fallback,
    i18n: { key: 'redFlagAlert', vars: { symptomKeys: ['nope', 42] } },
  }
  assert.equal(alertDisplayText(allUnknown, 'hi', []), fallback)
})
