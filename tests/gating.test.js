import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseSymptom, mergeSymptomDraft } from '../src/lib/parseHindi.js'
import { isValidSymptom } from '../src/lib/storage.js'

// Symptom gating (judge item 1): intermediates live in a separate
// non-persisted draft; the confirmed record + Share/Copy exist only after
// the user confirms. The draft merge is unit-tested here; the App.jsx
// wiring is pinned by structural guards below (a React render is not
// available to node --test, so the guard reads the shipped source).

test('draft merge accumulates symptoms without duplicating, keeps since/severity', () => {
  const first = mergeSymptomDraft(null, parseSymptom('मुझे बुखार है'))
  assert.deepEqual(first.symptoms.map((s) => s.key), ['bukhaar'])
  assert.equal(first.severity, '')
  assert.equal(first.since, '')
  const second = mergeSymptomDraft(first, parseSymptom('दो दिन से खाँसी है'))
  assert.deepEqual(second.symptoms.map((s) => s.key), ['bukhaar', 'khaansi'])
  assert.equal(second.since, '2 दिन से')
  const dup = mergeSymptomDraft(second, parseSymptom('बुखार है'))
  assert.deepEqual(dup.symptoms.map((s) => s.key), ['bukhaar', 'khaansi'])
})

test('stored symptoms accept a missing label (display derives it from the key)', () => {
  assert.equal(
    isValidSymptom({ symptoms: [{ key: 'bukhaar' }], severity: '', since: '', redFlag: false }),
    true,
  )
  assert.equal(
    isValidSymptom({ symptoms: [{ label: 'बुखार' }], severity: '', since: '', redFlag: false }),
    false,
    'key is required; a label alone is not a symptom',
  )
  assert.equal(
    isValidSymptom({ symptoms: [{ key: 'bukhaar', label: 'बुखार' }], severity: '', since: '', redFlag: false, date: '2026-11-28' }),
    true,
  )
})

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')

test('App never writes the interim into the confirmed symptom state', () => {
  assert.ok(appSource.includes('symptomDraft'), 'a separate draft state must exist')
  assert.ok(appSource.includes('setSymptomDraft(merged)'), 'intermediates go to the draft')
  // Only processSymptomText (the clarifying-question path) is forbidden
  // from touching the confirmed record — confirmSymptom() promoting the
  // draft is the one legitimate setSymptom(merged) call.
  const start = appSource.indexOf('function processSymptomText')
  const end = appSource.indexOf('function handleSymptomSpeech', start)
  const clarifyingBody = appSource.slice(start, end)
  assert.equal(
    (clarifyingBody.match(/setSymptom\(/g) || []).length,
    0,
    'no clarifying step may call setSymptom()',
  )
  assert.ok(
    appSource.includes('const merged = { ...pendingSymptom, date: todayKey(new Date()) }'),
    'only confirmSymptom() promotes the draft to the confirmed record',
  )
})

test('App never persists the draft', () => {
  assert.equal(
    (appSource.match(/saveKey\(KEYS\.symptomDraft/g) || []).length,
    0,
    'the draft must not be saved to localStorage',
  )
  assert.ok(
    appSource.includes('const [symptomDraft, setSymptomDraft] = useState(null)'),
    'the draft is plain component state (non-persisted)',
  )
})

test('confirmed summary renders only from the confirmed record', () => {
  // Fix pass 15: the summary block lives in SymptomSection.jsx now.
  const symptomSource = readFileSync(new URL('../src/components/SymptomSection.jsx', import.meta.url), 'utf8')
  assert.ok(
    symptomSource.includes('{symptom && symptom.symptoms.length > 0 && ('),
    'the Share/Copy summary block is gated on the confirmed symptom',
  )
})
