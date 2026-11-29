import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SYMPTOMS_EN,
  parseSymptomEn,
  parseYesNoEn,
  parseTimeEn,
  parseMoodEn,
  extractMedNameEn,
  formatTimeEn,
} from '../src/lib/parseEnglish.js'
import { SYMPTOMS } from '../src/lib/parseHindi.js'

test('English symptoms use the same 30 keys as Hindi', () => {
  assert.equal(SYMPTOMS_EN.length, 35)
  assert.deepEqual(
    SYMPTOMS_EN.map((s) => s.key),
    SYMPTOMS.map((s) => s.key),
  )
})

test('English symptom keywords, including multi-word phrases', () => {
  assert.ok(parseSymptomEn('I have a fever').symptoms.some((s) => s.key === 'bukhaar'))
  assert.ok(parseSymptomEn('I have chest pain').symptoms.some((s) => s.key === 'seene-dard'))
  assert.ok(parseSymptomEn('I have difficulty breathing').symptoms.some((s) => s.key === 'saans'))
  assert.ok(parseSymptomEn('I have a headache').symptoms.some((s) => s.key === 'sir-dard'))
  assert.ok(parseSymptomEn('I have a stomach ache').symptoms.some((s) => s.key === 'pet-dard'))
  assert.ok(parseSymptomEn('I cannot sleep').symptoms.some((s) => s.key === 'neend'))
  assert.ok(parseSymptomEn('my sugar is high').symptoms.some((s) => s.key === 'bp-sugar'))
  const chest = parseSymptomEn('I have chest pain')
  assert.equal(chest.redFlag, true)
  const mild = parseSymptomEn('I have a mild cough')
  assert.equal(mild.severity, 'mild')
  assert.equal(mild.redFlag, false)

  // Cold vs Chills logic
  assert.ok(parseSymptomEn('I have a cold').symptoms.some((s) => s.key === 'sardi'))
  assert.ok(!parseSymptomEn('I feel cold').symptoms.some((s) => s.key === 'sardi'))
  assert.ok(parseSymptomEn('I feel cold').symptoms.some((s) => s.key === 'thand'))
  assert.ok(!parseSymptomEn('I am cold').symptoms.some((s) => s.key === 'sardi'))
  assert.ok(parseSymptomEn('I am cold').symptoms.some((s) => s.key === 'thand'))
  assert.ok(parseSymptomEn('I have a runny nose').symptoms.some((s) => s.key === 'sardi'))

  // Hurts coverage
  assert.ok(parseSymptomEn('my back hurts').symptoms.some((s) => s.key === 'kamar-dard'))
  assert.ok(parseSymptomEn('my stomach hurts').symptoms.some((s) => s.key === 'pet-dard'))
  assert.ok(parseSymptomEn('my knee hurts').symptoms.some((s) => s.key === 'ghutne-dard'))
  assert.ok(parseSymptomEn('my leg hurts').symptoms.some((s) => s.key === 'ghutne-dard'))
})

test('English since: today / yesterday / N days / weeks / months, no kal', () => {
  assert.equal(parseSymptomEn('I have a fever since yesterday').since, 'since yesterday')
  assert.equal(parseSymptomEn('I have had a cough for 3 days').since, 'for 3 days')
  assert.equal(parseSymptomEn('I have a headache for 2 weeks').since, 'for 2 weeks')
  assert.equal(parseSymptomEn('I have a fever for 1 month').since, 'for 1 month')
  assert.equal(parseSymptomEn('I have a fever today').since, 'since today')
  const p = parseSymptomEn('I have a fever since yesterday')
  assert.equal(p.kalAmbiguous, false, 'English has no kal ambiguity')
})

test('English yes/no', () => {
  assert.equal(parseYesNoEn('yes, correct'), 'yes')
  assert.equal(parseYesNoEn('yeah'), 'yes')
  assert.equal(parseYesNoEn('yep'), 'yes')
  assert.equal(parseYesNoEn('no, wrong'), 'no')
  assert.equal(parseYesNoEn('nope'), 'no')
  assert.equal(parseYesNoEn('not correct'), 'no')
  assert.equal(parseYesNoEn('I have a fever'), null)
})

test('English times', () => {
  assert.equal(parseTimeEn('8 AM'), '08:00')
  assert.equal(parseTimeEn('9:30'), '09:30')
  assert.equal(parseTimeEn('9:30 PM'), '21:30')
  assert.equal(parseTimeEn('8:30 pm'), '20:30')
  assert.equal(parseTimeEn('half past nine'), '09:30')
  assert.equal(parseTimeEn('quarter past eight'), '08:15')
  assert.equal(parseTimeEn('quarter to nine'), '08:45')
  assert.equal(parseTimeEn("8 o'clock"), '08:00')
  assert.equal(parseTimeEn('9 in the evening'), '21:00')
  assert.equal(parseTimeEn('8 in the morning'), '08:00')
  assert.equal(parseTimeEn('12 in the morning'), '00:00')
  assert.equal(parseTimeEn('12 pm'), '12:00')
  // A stray count is never read as the time.
  assert.equal(parseTimeEn('take 2 tablets at 8 pm'), '20:00')
  assert.equal(parseTimeEn('what time is it'), null)

  // 12-hour-off fix cases
  assert.equal(parseTimeEn("add bp tablet at 8 o'clock in the evening"), '20:00')
  assert.equal(parseTimeEn("8 o'clock at night"), '20:00')
  assert.equal(parseTimeEn('half past eight in the evening'), '20:30')
  assert.equal(parseTimeEn("9 o'clock in the afternoon"), '21:00')
  assert.equal(parseTimeEn("8 o'clock in the morning"), '08:00')
  assert.equal(parseTimeEn('quarter to nine in the evening'), '20:45')
  assert.equal(parseTimeEn("12 o'clock in the evening"), '12:00')
  assert.equal(parseTimeEn("12 o'clock in the morning"), '00:00')
})

test('English medicine name extraction', () => {
  assert.equal(extractMedNameEn('add vitamin tablet at 9 pm'), 'vitamin')
  assert.equal(extractMedNameEn('add BP tablet at 8 in the morning'), 'bp')
})

test('English moods', () => {
  assert.equal(parseMoodEn('today was good'), 'accha')
  assert.equal(parseMoodEn('I feel bad'), 'kharab')
  assert.equal(parseMoodEn('I feel not good'), 'kharab')
  assert.equal(parseMoodEn('I feel not great'), 'kharab')
  assert.equal(parseMoodEn('I feel not so good'), 'kharab')
  assert.equal(parseMoodEn('okay'), 'theek')
  assert.equal(parseMoodEn('not bad'), 'theek')
  assert.equal(parseMoodEn('I have a fever'), null)
})

test('12-hour English time display', () => {
  assert.equal(formatTimeEn('08:00'), '8:00 AM')
  assert.equal(formatTimeEn('14:00'), '2:00 PM')
  assert.equal(formatTimeEn('21:00'), '9:00 PM')
  assert.equal(formatTimeEn('00:30'), '12:30 AM')
  assert.equal(formatTimeEn('12:00'), '12:00 PM')
})
