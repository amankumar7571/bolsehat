import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseTimeFromSpeech } from '../src/lib/parseHindi.js'
import { parseTimeEn } from '../src/lib/parseEnglish.js'
import { applyPeriodEn } from '../src/lib/parseShared.js'

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')

// --- Item 1: night hours 1–5 are early morning, not PM ---

// Every hour 1–12 for रात/night, both scripts: 1–5 as-is (AM),
// 6–11 shifted +12 (evening), 12 = midnight.
const NIGHT_EXPECTED = {
  1: '01:00', 2: '02:00', 3: '03:00', 4: '04:00', 5: '05:00',
  6: '18:00', 7: '19:00', 8: '20:00', 9: '21:00', 10: '22:00',
  11: '23:00', 12: '00:00',
}

test('fix14: Hindi रात hours 1–12 — 1–5 AM, 6–11 PM, 12 midnight', () => {
  for (const [h, expected] of Object.entries(NIGHT_EXPECTED)) {
    assert.equal(parseTimeFromSpeech(`रात ${h}`), expected, `रात ${h} must be ${expected}`)
  }
  // Roman spelling takes the same path (translated to Devanagari first).
  assert.equal(parseTimeFromSpeech('raat 3'), '03:00')
  assert.equal(parseTimeFromSpeech('raat 8'), '20:00')
  assert.equal(parseTimeFromSpeech('raat 1 baje'), '01:00')
  // Fractions at night follow the same rule.
  assert.equal(parseTimeFromSpeech('रात डेढ़ बजे'), '01:30', 'रात डेढ़ is 1:30 AM')
  assert.equal(parseTimeFromSpeech('रात साढ़े नौ'), '21:30', 'रात साढ़े नौ stays 9:30 PM')
})

test('fix14: English night hours 1–12 — 1–5 AM, 6–11 PM, 12 midnight', () => {
  for (const [h, expected] of Object.entries(NIGHT_EXPECTED)) {
    assert.equal(parseTimeEn(`night ${h}`), expected, `night ${h} must be ${expected}`)
    assert.equal(parseTimeEn(`${h} at night`), expected, `${h} at night must be ${expected}`)
  }
  assert.equal(applyPeriodEn(3, 'at night'), 3, 'applyPeriodEn must not +12 a 3 AM night hour')
  assert.equal(applyPeriodEn(8, 'at night'), 20, 'applyPeriodEn must +12 an 8 PM night hour')
  assert.equal(applyPeriodEn(12, 'at night'), 0)
  assert.equal(applyPeriodEn(3, 'at night', 'pm'), 15, 'an explicit PM suffix still wins')
  assert.equal(applyPeriodEn(3, 'at night', 'am'), 3, 'an explicit AM suffix still wins')
})

test('fix14: शाम/दोपहर/evening/afternoon still shift +12; सुबह/morning unchanged', () => {
  assert.equal(parseTimeFromSpeech('शाम 5'), '17:00')
  assert.equal(parseTimeFromSpeech('शाम 1'), '13:00')
  assert.equal(parseTimeFromSpeech('दोपहर 3'), '15:00')
  assert.equal(parseTimeFromSpeech('दोपहर 1'), '13:00')
  assert.equal(parseTimeFromSpeech('सुबह 3'), '03:00')
  assert.equal(parseTimeFromSpeech('सुबह 9'), '09:00')
  assert.equal(parseTimeEn('evening five'), '17:00')
  assert.equal(parseTimeEn('afternoon three'), '15:00')
  assert.equal(parseTimeEn('morning three'), '03:00')
  // The old dopahar/night-12 regressions still hold.
  assert.equal(parseTimeFromSpeech('dopahar 3 baje'), '15:00')
  assert.equal(parseTimeEn('night 12'), '00:00')
})

// --- Item 2: wipe resets share consent ---

test('fix14: wipeAllData resets share consent state and the per-session ref', () => {
  const wipe = appSource.slice(appSource.indexOf('function wipeAllData()'), appSource.indexOf('function clearTodayLog()'))
  assert.ok(wipe.includes('function wipeAllData()'), 'wipeAllData must exist')
  assert.ok(wipe.includes('setShareConsent(null)'), 'wipe must clear the share-consent state so the persist effect does not re-save the old record')
  assert.ok(wipe.includes('shareConfirmedRef.current = false'), 'wipe must reset the per-session share ref so the next share re-asks')
  assert.ok(wipe.includes('setShareConfirm(null)'), 'wipe must clear a pending share action (it references pre-wipe data)')
})

test('fix14: gateShare still re-asks when the ref is false', () => {
  // The gate is the only thing standing between a tap and a share:
  // it must check the ref first and only run the action straight
  // through when the ref is set (i.e. consent was given this session).
  assert.ok(appSource.includes('if (shareConfirmedRef.current) { action(); return }'), 'gateShare must run the action only when the ref is set')
  assert.ok(appSource.includes('setShareConfirm(() => action)'), 'gateShare must hold the action for confirm when the ref is not set')
})
