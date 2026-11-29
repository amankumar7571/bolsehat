import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseMoodEn } from '../src/lib/parseEnglish.js'
import { parseSymptom, parseMood } from '../src/lib/parseHindi.js'
import { STRINGS } from '../src/lib/i18n.js'

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')

// --- Item 2 (J6 HIGH): English mood negation, general "not + filler + positive" rule. ---
test('English mood negation covers adjacent natural phrasings, not just a fixed list', () => {
  for (const bad of [
    'not feeling great', 'not so well', 'not very good', 'not too good',
    'not doing well', 'not doing good', 'not really good', 'not feeling okay',
    'not quite well', 'not that great',
  ]) {
    assert.equal(parseMoodEn(bad), 'kharab', `"${bad}" must be kharab`)
  }
  // Guards: the "not bad" family must stay theek, positives stay accha.
  for (const ok of ['not bad', 'not feeling bad', 'not feeling terrible']) {
    assert.equal(parseMoodEn(ok), 'theek', `"${ok}" must stay theek`)
  }
  assert.equal(parseMoodEn('feeling great'), 'accha')
  assert.equal(parseMoodEn('doing well'), 'accha')
  assert.equal(parseMoodEn('very good'), 'accha')
})

// --- Item 3 (J6 HIGH): Roman Hindi mood negations. ---
test('Roman Hindi mood negations invert, in both parsers', () => {
  for (const bad of ['accha nahi lag raha', 'theek nahi hai', 'achha nahi hai', 'accha nahi']) {
    assert.equal(parseMood(bad), 'kharab', `Hindi "${bad}" must be kharab`)
    assert.equal(parseMoodEn(bad), 'kharab', `English-mode "${bad}" must be kharab`)
  }
  // No false inversion: bare positives and the "not bad" family are untouched.
  assert.equal(parseMood('accha hai'), 'accha')
  assert.equal(parseMood('theek hai'), 'theek')
  assert.equal(parseMood('bura nahi lag raha'), 'theek')
  assert.equal(parseMood('kharab nahi'), 'theek')
})

// --- Item 7 (J6): feel-cold guard in Hindi mode, Roman severity and since. ---
test('Hindi mode: "I feel cold" is chills (thand), not a cold (sardi)', () => {
  const felt = parseSymptom('I feel cold')
  assert.deepEqual(felt.symptoms.map((s) => s.key), ['thand'])
  const am = parseSymptom('I am cold')
  assert.deepEqual(am.symptoms.map((s) => s.key), ['thand'])
  // No over-fire: "cold and cough" is still a cold.
  const cold = parseSymptom('cold and cough')
  assert.deepEqual(cold.symptoms.map((s) => s.key).sort(), ['khaansi', 'sardi'])
})

test('Hindi mode: Roman severity words parse', () => {
  assert.equal(parseSymptom('bahut tez bukhar hai').severity, 'तेज़')
  assert.equal(parseSymptom('tez bukhar hai').severity, 'तेज़')
  assert.equal(parseSymptom('halka bukhar hai').severity, 'हल्का')
  assert.equal(parseSymptom('thoda dard hai').severity, 'हल्का')
  assert.equal(parseSymptom('madhyam bukhar hai').severity, 'मध्यम')
  assert.equal(parseSymptom('beech ka bukhar hai').severity, 'मध्यम')
})

test('Hindi mode: Roman numerals and units parse "since"', () => {
  assert.equal(parseSymptom('teen din se bukhar hai').since, '3 दिन से')
  assert.equal(parseSymptom('ek hafte se khaansi hai').since, '1 हफ्ते से')
  assert.equal(parseSymptom('2 mahine se bukhar hai').since, '2 महीने से')
  assert.equal(parseSymptom('5 din se sardi hai').since, '5 दिन से')
  assert.equal(parseSymptom('do din se bukhar hai').since, '2 दिन से')
  assert.equal(parseSymptom('solah din se bukhar hai').since, '16 दिन से')
  // Devanagari still works exactly as before.
  assert.equal(parseSymptom('तीन दिन से बुखार है').since, '3 दिन से')
  assert.equal(parseSymptom('2 हफ्ते से खाँसी है').since, '2 हफ्ते से')
})

// --- Item 6 (J5): dose-choice "show all" has its own label, not the alerts one. ---
test('doseChoiceShowAll exists in both languages and is not the alerts label', () => {
  assert.ok(STRINGS.hi.doseChoiceShowAll.length > 0)
  assert.ok(STRINGS.en.doseChoiceShowAll.length > 0)
  assert.notEqual(STRINGS.hi.doseChoiceShowAll, STRINGS.hi.alertsShowAll)
  assert.notEqual(STRINGS.en.doseChoiceShowAll, STRINGS.en.alertsShowAll)
  // Fix pass 15: the dose-choice button lives in DoseSection.jsx now.
  const doseSource = readFileSync(new URL('../src/components/DoseSection.jsx', import.meta.url), 'utf8')
  assert.ok(doseSource.includes("L('doseChoiceShowAll')"), 'DoseSection must use the dose-choice label')
  assert.equal(
    (appSource.match(/setShowAllDoseChoice\(true\)\}>\{L\('alertsShowAll'\)\}/g) || []).length,
    0,
    'the dose-choice button must no longer render the alerts label',
  )
})

// --- Item 4 (J4): hard mic error speaks the tap-mic cue. ---
// (Fix pass 5: the error is spoken from the stale listen closure, so it
// renders through Ls() — the CURRENT language — not L(), which would
// speak the tap-time language after a mid-loop toggle.)
test('hard mic errors append the tap-mic cue to the spoken error', () => {
  assert.ok(
    appSource.includes("say(`${Ls('micDenied')} ${Ls('tapMicAgain')}`)"),
    'not-allowed must speak micDenied + tapMicAgain',
  )
  assert.ok(
    appSource.includes("say(`${Ls('micMissing')} ${Ls('tapMicAgain')}`)"),
    'audio-capture must speak micMissing + tapMicAgain',
  )
})

// --- Item 5 (J10): remaining-mic first turn uses the loop handler. ---
test('remaining mic button starts with handleRemainingSpeech, not a transcript-dropping handler', () => {
  assert.ok(
    appSource.includes("startListen('remaining', 'remaining', handleRemainingSpeech)"),
    'the remaining mic must hand the first transcript to handleRemainingSpeech',
  )
  assert.equal(
    (appSource.match(/startListen\('remaining', 'remaining', \(\) => handleRemaining\(\)\)/g) || []).length,
    0,
    'the old one-shot handler that discarded the transcript must be gone',
  )
})
