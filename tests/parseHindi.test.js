import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseSymptom, parseTimeFromSpeech, parseYesNo, extractMedName,
  findMedBySpeech, formatTimeHindi, parseMood, normalizeDigits,
} from '../src/lib/parseHindi.js'
import { todayKey, isValidMeds, isValidLog, pruneLog } from '../src/lib/storage.js'

test('Devanagari digits normalise', () => {
  assert.equal(normalizeDigits('९ बजे'), '9 बजे')
  assert.equal(parseTimeFromSpeech('रात ९ बजे'), '21:00')
})

test('time: minutes, fractions and 12 o\'clock edges', () => {
  assert.equal(parseTimeFromSpeech('सुबह 9:30 बजे'), '09:30')
  assert.equal(parseTimeFromSpeech('साढ़े नौ बजे'), '09:30')
  assert.equal(parseTimeFromSpeech('सवा नौ बजे'), '09:15')
  assert.equal(parseTimeFromSpeech('पौने दस बजे'), '09:45')
  assert.equal(parseTimeFromSpeech('नौ बजकर तीस मिनट'), '09:30')
  assert.equal(parseTimeFromSpeech('रात 12 बजे'), '00:00')
  assert.equal(parseTimeFromSpeech('दोपहर 12 बजे'), '12:00')
  assert.equal(parseTimeFromSpeech('दोपहर 2 बजे'), '14:00')
  assert.equal(parseTimeFromSpeech('सुबह 12 बजे'), '00:00')
  assert.equal(parseTimeFromSpeech('समय बताइए'), null)
})

test('symptom: word boundaries stop false positives', () => {
  const a = parseSymptom('घूमने गया था')
  assert.equal(a.symptoms.length, 0, 'walking should not match chakkar')
  const b = parseSymptom('मेरे सिर में दर्द है')
  assert.deepEqual(b.symptoms.map((s) => s.key), ['sir-dard'])
  const c = parseSymptom('पेट में गैस है')
  assert.equal(c.symptoms.length, 0, 'gas is not pet-dard')
  const d = parseSymptom('मुझे कमजोरी है')
  assert.equal(d.severity, '', 'कमजोरी must not auto-label हल्का')
  const e = parseSymptom('मुझे बहुत तेज़ बुखार है')
  assert.equal(e.severity, 'तेज़')
  assert.equal(e.redFlag, true)
})

test('symptom: since parsing with weeks, months and kal ambiguity', () => {
  assert.equal(parseSymptom('तीन हफ्ते से खाँसी है').since, '3 हफ्ते से')
  assert.equal(parseSymptom('एक महीने से बुखार है').since, '1 महीने से')
  assert.equal(parseSymptom('दो दिन से सिर में दर्द है').since, '2 दिन से')
  const kal = parseSymptom('कल से बुखार है')
  assert.equal(kal.kalAmbiguous, true)
  assert.equal(kal.since, '')
})

test('symptom: new entries are recognised', () => {
  assert.ok(parseSymptom('घुटने में दर्द है').symptoms.some((s) => s.key === 'ghutne-dard'))
  assert.ok(parseSymptom('मेरी नींद नहीं आ रही').symptoms.some((s) => s.key === 'neend'))
  assert.ok(parseSymptom('मेरा बीपी बढ़ गया है').symptoms.some((s) => s.key === 'bp-sugar'))
})

test('yes/no parsing (voice commands, incl. Roman)', () => {
  assert.equal(parseYesNo('हाँ, सही है'), 'yes')
  assert.equal(parseYesNo('haan'), 'yes')
  assert.equal(parseYesNo('नहीं, गलत है'), 'no')
  assert.equal(parseYesNo('nahi'), 'no')
  assert.equal(parseYesNo('मुझे बुखार है'), null)
})

test('add-medicine name extraction strips की/का and time', () => {
  assert.equal(extractMedName('विटामिन की गोली रात 9 बजे जोड़ो'), 'विटामिन')
  assert.equal(extractMedName('बीपी की गोली सुबह 8 बजे'), 'बीपी')
})

test('medicine matching by spoken name', () => {
  const meds = [
    { id: 'bp', name: 'बीपी की गोली', time: '08:00' },
    { id: 'vitamin', name: 'विटामिन की गोली', time: '21:00' },
  ]
  assert.equal(findMedBySpeech(meds, 'मैंने बीपी की गोली ले ली').id, 'bp')
  assert.equal(findMedBySpeech(meds, 'विटामिन ले ली').id, 'vitamin')
})

test('12-hour Hindi time display', () => {
  assert.equal(formatTimeHindi('08:00'), 'सुबह 8:00 बजे')
  assert.equal(formatTimeHindi('14:00'), 'दोपहर 2:00 बजे')
  assert.equal(formatTimeHindi('21:00'), 'रात 9:00 बजे')
  assert.equal(formatTimeHindi('00:30'), 'रात 12:30 बजे')
})

test('evening check-in moods', () => {
  assert.equal(parseMood('आज बहुत अच्छा रहा'), 'accha')
  assert.equal(parseMood('आज ठीक रहा'), 'theek')
  assert.equal(parseMood('आज तबीयत खराब है'), 'kharab')
  assert.equal(parseMood('मुझे बुखार है'), null)
})

test('storage: local (not UTC) date key and shape validation', () => {
  const d = new Date(2026, 10, 28, 2, 0, 0) // 02:00 local — UTC date is still 27 Nov
  assert.equal(todayKey(d), '2026-11-28')
  assert.equal(isValidMeds([{ id: 'x', name: 'दवाई', time: '08:00' }]), true)
  assert.equal(isValidMeds([{ id: 'x', name: 'दवाई', time: '25:00' }]), false)
  assert.equal(isValidMeds(null), false)
  assert.equal(isValidMeds('null'), false)
  assert.equal(isValidLog({ '2026-11-28': { bp: '08:05' } }), true)
  assert.equal(isValidLog(null), false)
  assert.equal(isValidLog({ '2026-11-28': null }), false)
})

test('storage: log pruning keeps 30 days', () => {
  const log = { '2026-01-01': { bp: '08:00' }, '2026-11-28': { bp: '08:00' } }
  const pruned = pruneLog(log, 30)
  assert.equal(pruned['2026-01-01'], undefined)
  assert.ok(pruned['2026-11-28'])
})
