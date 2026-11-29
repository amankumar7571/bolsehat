import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseSymptom, parseTimeFromSpeech, parseYesNo, extractMedName,
  findMedBySpeech, normalizeMedName, formatTimeHindi, parseMood, normalizeDigits,
  isStopCommand,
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
  assert.deepEqual(c.symptoms.map((s) => s.key), ['gas'], 'gas is its own symptom, not pet-dard')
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

test('symptom: new entries and compound words are recognised', () => {
  assert.ok(parseSymptom('घुटने में दर्द है').symptoms.some((s) => s.key === 'ghutne-dard'))
  assert.ok(parseSymptom('मेरी नींद नहीं आ रही').symptoms.some((s) => s.key === 'neend'))
  assert.ok(parseSymptom('मेरा बीपी बढ़ गया है').symptoms.some((s) => s.key === 'bp-sugar'))
  // Compound words
  assert.ok(parseSymptom('मुझे सरदर्द है').symptoms.some((s) => s.key === 'sir-dard'))
  assert.ok(parseSymptom('सिरदर्द हो रहा है').symptoms.some((s) => s.key === 'sir-dard'))
  assert.ok(parseSymptom('पेटदर्द है').symptoms.some((s) => s.key === 'pet-dard'))
  assert.ok(parseSymptom('कमरदर्द है').symptoms.some((s) => s.key === 'kamar-dard'))
  const chest = parseSymptom('सीनेदर्द है')
  assert.ok(chest.symptoms.some((s) => s.key === 'seene-dard'))
  assert.equal(chest.redFlag, true, 'सीनेदर्द must be a red flag')
  // Specific pain suppresses generic "दर्द"
  const specific = parseSymptom('मुझे सरदर्द है')
  assert.equal(specific.symptoms.length, 1)
  assert.equal(specific.symptoms[0].key, 'sir-dard')
})

test('symptom: severity handles nukta hole', () => {
  assert.equal(parseSymptom('थोड़ा ज्यादा बुखार है').severity, 'मध्यम')
  assert.equal(parseSymptom('थोड़ा ज़्यादा बुखार है').severity, 'मध्यम')
  assert.equal(parseSymptom('हल्का बुखार है').severity, 'हल्का')
})

test('yes/no parsing (voice commands, incl. polite fillers)', () => {
  assert.equal(parseYesNo('हाँ, सही है'), 'yes')
  assert.equal(parseYesNo('haan'), 'yes')
  assert.equal(parseYesNo('नहीं, गलत है'), 'no')
  assert.equal(parseYesNo('nahi'), 'no')
  // Polite fillers must not guess "yes"
  assert.equal(parseYesNo('अच्छा, विटामिन की गोली ली है'), null)
  assert.equal(parseYesNo('ठीक है, ले ली'), null)
  assert.equal(parseYesNo('theek hai, le li'), null)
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

test('medicine matching strips English generics — the wrong seed must not win', () => {
  const meds = [
    { id: 'bp', name: 'BP tablet', time: '08:00' },
    { id: 'diabetes', name: 'Diabetes medicine', time: '14:00' },
    { id: 'vitamin', name: 'Vitamin tablet', time: '21:00' },
  ]
  // "tablet"/"medicine" are generic: only the distinctive word may match.
  assert.equal(findMedBySpeech(meds, 'I took the vitamin tablet').id, 'vitamin')
  assert.equal(findMedBySpeech(meds, 'I took my BP tablet').id, 'bp')
  assert.equal(findMedBySpeech(meds, 'I took the diabetes medicine').id, 'diabetes')
  assert.equal(normalizeMedName('Vitamin tablet'), 'vitamin')
  assert.equal(normalizeMedName('Diabetes medicine'), 'diabetes')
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

test('mood negations: "अच्छा नहीं" is bad, not good', () => {
  assert.equal(parseMood('आज अच्छा नहीं रहा'), 'kharab')
  assert.equal(parseMood('आज ठीक नहीं रहा'), 'kharab')
  assert.equal(parseMood('आज अच्छा रहा'), 'accha')
  assert.equal(parseMood('आज बहुत बढ़िया रहा'), 'accha')
  assert.equal(parseMood('आज ठीक-ठाक रहा'), 'theek')
})

test('spoken stop command', () => {
  assert.equal(isStopCommand('रुकिए'), true)
  assert.equal(isStopCommand('रुक'), true)
  assert.equal(isStopCommand('रुको'), true)
  assert.equal(isStopCommand('stop'), true)
  assert.equal(isStopCommand('Stop listening'), true)
  assert.equal(isStopCommand('मैंने बीपी की गोली ले ली'), false)
  assert.equal(isStopCommand('मुझे बुखार है'), false)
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

test('numbers 31-59: since counts and minutes no longer read wrong', () => {
  assert.equal(parseSymptom('इकतीस दिन से बुखार है').since, '31 दिन से')
  assert.equal(parseSymptom('बत्तीस दिन से खाँसी है').since, '32 दिन से')
  assert.equal(parseSymptom('उनसठ दिन से बुखार है').since, '59 दिन से')
  assert.equal(parseTimeFromSpeech('नौ बजकर बत्तीस मिनट'), '09:32')
  assert.equal(parseTimeFromSpeech('8 बजे 30 मिनट'), '08:30')
  assert.equal(parseTimeFromSpeech('८ बजे ३० मिनट'), '08:30')
})

test('midnight rule applies in the colon and fraction branches too', () => {
  assert.equal(parseTimeFromSpeech('रात 12:30'), '00:30')
  assert.equal(parseTimeFromSpeech('रात साढ़े बारह बजे'), '00:30')
  assert.equal(parseTimeFromSpeech('रात सवा बारह बजे'), '00:15')
  assert.equal(parseTimeFromSpeech('रात पौने एक बजे'), '00:45')
  assert.equal(parseTimeFromSpeech('दोपहर 12:30'), '12:30')
  assert.equal(parseTimeFromSpeech('रात 12 बजे'), '00:00')
})

test('bare words no longer invert meaning or fire a red flag', () => {
  assert.equal(parseSymptom('मुझे भूख लगी है').symptoms.length, 0, 'hunger is not loss of appetite')
  const heavy = parseSymptom('सीने में भारीपन है')
  assert.equal(heavy.symptoms.length, 0, 'heaviness is not chest pain')
  assert.equal(heavy.redFlag, false, 'and it must not take the red-flag path')
  assert.equal(parseSymptom('मेरा गला सूख रहा है').symptoms.length, 0)
  assert.equal(parseSymptom('पेट फूला हुआ है').symptoms.length, 0)
  assert.equal(parseSymptom('कमर में अकड़न है').symptoms.length, 0)
  // Frequent urination IS a symptom now (fix pass 12): "बार-बार पेशाब"
  // used to match nothing because the list had no such entry.
  assert.ok(parseSymptom('मुझे बार-बार पेशाब आ रहा है').symptoms.some((s) => s.key === 'peshab-baar'))
  // The real phrases still match.
  assert.ok(parseSymptom('मुझे भूख नहीं लग रही').symptoms.some((s) => s.key === 'bhukh'))
  assert.ok(parseSymptom('सीने में दर्द है').symptoms.some((s) => s.key === 'seene-dard'))
  assert.ok(parseSymptom('पेशाब में जलन है').symptoms.some((s) => s.key === 'peshab-jalan'))
})

test('Roman Hinglish symptoms parse like Devanagari', () => {
  assert.ok(parseSymptom('sir me dard hai').symptoms.some((s) => s.key === 'sir-dard'))
  assert.ok(parseSymptom('mujhe bukhar hai').symptoms.some((s) => s.key === 'bukhaar'))
  assert.ok(parseSymptom('mujhe khaasi hai').symptoms.some((s) => s.key === 'khaansi'))
  assert.ok(parseSymptom('pet me dard hai').symptoms.some((s) => s.key === 'pet-dard'))
  assert.ok(parseSymptom('mujhe chakkar aa raha hai').symptoms.some((s) => s.key === 'chakkar'))
  assert.ok(parseSymptom('mujhe ulti aa rahi hai').symptoms.some((s) => s.key === 'ulti'))
})

test('tag-ना does not cancel a confirmation', () => {
  assert.equal(parseYesNo('ले ली ना?'), null, 'tag-question ना is not "no"')
  assert.notEqual(parseYesNo('ले ली ना?'), 'no')
  assert.equal(parseYesNo('नहीं, गलत है'), 'no')
  assert.equal(parseYesNo('हाँ, सही है'), 'yes')
})
