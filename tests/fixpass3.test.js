import test from 'node:test'
import assert from 'node:assert/strict'
import { parseMoodEn, parseSymptomEn } from '../src/lib/parseEnglish.js'
import { parseSymptom, parseTimeFromSpeech, parseYesNo, isStopCommand, parseMood } from '../src/lib/parseHindi.js'
import { pickBestAlternative } from '../src/lib/alternatives.js'
import { loadSalvaged, normalizeLog, normalizeCheckins, sanitizeAlerts, corruptKeys, clearAllStoredData } from '../src/lib/storage.js'
import { capAlerts, firstWeekVoiceShare, weeklyVoiceShare } from '../src/lib/alerts.js'
import { pendingQuestionText } from '../src/lib/pendingQuestion.js'
import { capSpokenNames } from '../src/lib/i18n.js'

// Minimal localStorage stub (same shape as tests/i18n.test.js).
function mockStorage() {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)) },
    removeItem: (k) => { store.delete(k) },
  }
  return store
}

// --- Item 6 (HIGH): English mood negation, checked before the positive. ---
test('English mood negation is checked before the positive word', () => {
  for (const bad of ['not fine', 'not feeling good', 'not feeling well', 'not great', 'not so good', 'today was not good', 'i am not ok', 'not happy']) {
    assert.equal(parseMoodEn(bad), 'kharab', `"${bad}" must be kharab`)
  }
  assert.equal(parseMoodEn('not bad'), 'theek', '"not bad" stays theek')
  assert.equal(parseMoodEn('fine'), 'theek')
  assert.equal(parseMoodEn('feeling good'), 'accha')
  assert.equal(parseMoodEn('today was good'), 'accha')
  assert.equal(parseMoodEn('not feeling bad'), 'theek')
  assert.equal(parseMood('बुरा नहीं लग रहा'), 'theek', 'Hindi "not bad" is theek, not kharab')
  assert.equal(parseMood('अच्छा नहीं लग रहा'), 'kharab')
  assert.equal(parseMood('तबीयत खराब है'), 'kharab')
})

// --- Item 10: Roman Hinglish times and since. ---
test('Roman Hinglish times parse like Devanagari', () => {
  assert.equal(parseTimeFromSpeech('raat 9 baje'), '21:00')
  assert.equal(parseTimeFromSpeech('raat nau baje'), '21:00')
  assert.equal(parseTimeFromSpeech('subah aath baje'), '08:00')
  assert.equal(parseTimeFromSpeech('raat saade nau baje'), '21:30')
  assert.equal(parseTimeFromSpeech('dopehar 2 baje'), '14:00')
  assert.equal(parseTimeFromSpeech('shaam 7 baje'), '19:00')
})

test('Roman since: kal is ambiguous, parson and hafte bhar parse', () => {
  const kal = parseSymptom('kal se bukhar hai')
  assert.equal(kal.since, '')
  assert.equal(kal.kalAmbiguous, true)
  assert.equal(parseSymptom('parson se bukhar hai').since, 'परसों से')
  assert.equal(parseSymptom('hafte bhar se khaansi hai').since, '1 हफ्ते से')
  assert.equal(parseSymptom('हफ्ते भर से खाँसी है').since, '1 हफ्ते से')
})

test('English since: day before yesterday wins over yesterday', () => {
  assert.equal(parseSymptomEn('fever since day before yesterday').since, 'since day before yesterday')
  assert.equal(parseSymptomEn('fever since yesterday').since, 'since yesterday')
  assert.equal(parseSymptomEn('cough for a week').since, 'for 1 week')
})

// --- Item 23: symptom gaps closed in both languages (30 keys). ---
test('gas/acidity, have-cold, reduced appetite/sleep parse in both languages', () => {
  assert.deepEqual(parseSymptom('मुझे गैस है').symptoms.map((s) => s.key), ['gas'])
  assert.deepEqual(parseSymptomEn('i have acidity').symptoms.map((s) => s.key), ['gas'])
  assert.deepEqual(parseSymptomEn('i have cold').symptoms.map((s) => s.key), ['sardi'])
  assert.ok(parseSymptomEn('cold and cough').symptoms.some((s) => s.key === 'sardi'))
  assert.ok(parseSymptomEn('cold and cough').symptoms.some((s) => s.key === 'khaansi'))
  assert.ok(parseSymptom('भूख कम लगती है').symptoms.some((s) => s.key === 'bhukh'))
  assert.ok(parseSymptomEn('i have less appetite').symptoms.some((s) => s.key === 'bhukh'))
  assert.ok(parseSymptom('नींद कम आती है').symptoms.some((s) => s.key === 'neend'))
  assert.ok(parseSymptomEn('i sleep less').symptoms.some((s) => s.key === 'neend'))
  // "I feel cold" is still chills, not a cold.
  assert.ok(!parseSymptomEn('I feel cold').symptoms.some((s) => s.key === 'sardi'))
  assert.ok(parseSymptomEn('I feel cold').symptoms.some((s) => s.key === 'thand'))
})

test('yes/no and stop commands cover casual speech', () => {
  assert.equal(parseYesNo('हम्म'), 'yes')
  assert.equal(parseYesNo('हाँ'), 'yes')
  assert.equal(parseYesNo('नहीं'), 'no')
  assert.equal(isStopCommand('बस करो'), true)
  assert.equal(isStopCommand('बस'), true)
  assert.equal(isStopCommand('रुकिए'), true)
})

// --- Item 10: recognition alternatives are consulted. ---
test('pickBestAlternative tries the alternatives before giving up', () => {
  const meds = [{ id: 'bp', name: 'बीपी की गोली', time: '08:00' }]
  assert.equal(
    pickBestAlternative(['peep tablet', 'बीपी की गोली ले ली'], 'dose', 'hi', { meds }),
    'बीपी की गोली ले ली',
  )
  assert.equal(
    pickBestAlternative(['blah blah', 'बची हुई दवाई कौन सी है'], 'remaining', 'hi', { meds }),
    'बची हुई दवाई कौन सी है',
  )
  // A dose name inside a what's-left answer also scores (loop stays live).
  assert.equal(
    pickBestAlternative(['blah', 'बीपी की गोली ले ली'], 'remaining', 'hi', { meds }),
    'बीपी की गोली ले ली',
  )
  assert.equal(pickBestAlternative(['mujhe bukhar hai', 'blah'], 'symptom', 'hi', {}), 'mujhe bukhar hai')
  assert.equal(pickBestAlternative(['nothing here'], 'dose', 'hi', { meds }), 'nothing here')
  assert.equal(pickBestAlternative([], 'dose', 'hi', {}), '')
})

// --- Item 4: one bad entry no longer discards the whole record. ---
test('loadSalvaged keeps the good entries and marks only the damaged key', () => {
  mockStorage()
  corruptKeys.clear()
  localStorage.setItem(
    'bolsehat_checkins_v1',
    JSON.stringify({
      '2026-11-28': { mood: 'accha', time: '20:00' },
      '2026-11-29': { mood: 'terrible', time: '20:00' },
      'not-a-date': { mood: 'theek', time: '20:00' },
    }),
  )
  const out = loadSalvaged('bolsehat_checkins_v1', {}, normalizeCheckins)
  assert.deepEqual(out, { '2026-11-28': { mood: 'accha', time: '20:00' } })
  assert.ok(corruptKeys.has('bolsehat_checkins_v1'), 'damaged key is flagged for the banner')
  clearAllStoredData()
  assert.equal(corruptKeys.size, 0, 'wipe clears the corrupt-key set too')
})

test('sanitizeAlerts repairs legacy fields instead of dropping the alert', () => {
  const legacy = {
    id: 'a1', kind: 'red-flag', text: 'x', time: '10:00', status: 'pending',
    acknowledgedAt: '10:05', createdAt: 'yesterday', sharedVia: 'sms',
  }
  const [clean] = sanitizeAlerts([legacy, null, { id: '', kind: 'x' }])
  assert.equal(clean.acknowledgedAt, null, 'legacy HH:MM ack becomes null (denominator-only)')
  assert.equal(clean.createdAt, undefined, 'bad createdAt is dropped for re-stamping')
  assert.equal(clean.sharedVia, undefined, 'unknown sharedVia is dropped')
})

test('normalizeLog salvages the good days', () => {
  const out = normalizeLog({
    '2026-11-28': { bp: { time: '08:05', source: 'voice' }, diabetes: 'garbage' },
    'bad-date': { bp: '08:05' },
  })
  assert.deepEqual(Object.keys(out), ['2026-11-28'])
  assert.deepEqual(Object.keys(out['2026-11-28']), ['bp'])
})

// --- Item 11 (partial): capAlerts protects pending/red-flag alerts. ---
test('capAlerts evicts the oldest unprotected alert first', () => {
  const mk = (id, status, kind) => ({ id, kind, status, text: id, time: '10:00' })
  const list = [
    mk('new-pending', 'pending', 'missed'),
    mk('red', 'pending', 'red-flag'),
    ...Array.from({ length: 99 }, (_, i) => mk(`old-${i}`, 'acknowledged', 'missed')),
  ]
  const capped = capAlerts(list, 100)
  assert.equal(capped.length, 100)
  assert.ok(capped.some((a) => a.id === 'new-pending'), 'pending alert survives')
  assert.ok(capped.some((a) => a.id === 'red'), 'red-flag alert survives')
  assert.ok(!capped.some((a) => a.id === 'old-98'), 'oldest unprotected alert evicted first')
})

// --- Item 3: help button is confirm-first. ---
test('pending help asks before creating a family alert', () => {
  const state = {
    pendingSymptom: null, symptomQuestion: '', pendingDose: null, pendingTapDose: null,
    pendingMed: null, pendingCheckin: null, todaysCheckin: null, pendingDelete: null,
    awaitingDoseChoice: false, remaining: [], pendingHelp: true,
  }
  assert.strictEqual(pendingQuestionText(state, 'hi'), 'सच में मदद चाहिए? “हाँ” दबाइए — परिवार के लिए अलर्ट बनेगा।')
  assert.strictEqual(pendingQuestionText(state, 'en'), 'Do you really need help? Tap “Yes” — it will create a family alert.')
})

// --- Item 27: spoken lists cap by characters as well as count. ---
test('capSpokenNames caps at ~260 characters, not just 5 names', () => {
  const long = Array.from({ length: 5 }, (_, i) => `Very long medicine name number ${i} with extra words and more`)
  const spoken = capSpokenNames(long, 'en')
  assert.ok(spoken.length <= 300, `spoken list stays short: ${spoken.length} chars`)
  assert.match(spoken, /more/, 'the truncated names are counted as "more"')
  assert.equal(capSpokenNames(['A', 'B'], 'en'), 'A, B', 'short lists are unchanged')
})

// --- Item 7(a): first-week baseline for the 80% pilot target. ---
test('firstWeekVoiceShare measures the first 7 days the same way as the current week', () => {
  const log = {
    '2026-11-20': { bp: { time: '08:05', source: 'voice' }, diabetes: { time: '14:00', source: 'tap' } },
    '2026-11-21': { bp: { time: '08:05', source: 'voice' } },
    '2026-11-27': { bp: { time: '08:05', source: 'voice' } },
  }
  const meds = [{ id: 'bp' }, { id: 'diabetes' }]
  const first = firstWeekVoiceShare(log, meds)
  assert.equal(first.start, '2026-11-20')
  assert.equal(first.end, '2026-11-26')
  assert.equal(first.voice, 2, 'only the first-week window counts (27 Nov is week 2)')
  assert.equal(first.scheduled, 14, 'same denominator definition as weeklyVoiceShare')
  assert.equal(first.pct, 14)
  assert.equal(firstWeekVoiceShare({}, meds), null, 'empty log has no baseline')
  assert.equal(firstWeekVoiceShare(log, []), null, 'no medicines, no baseline')
  // Current-week metric on the same log (now = 27 Nov): the last 7 days
  // cover the 20th, 21st and 27th — all three voice entries.
  const current = weeklyVoiceShare(log, meds, new Date('2026-11-27T12:00:00'))
  assert.equal(current.voice, 3)
})
