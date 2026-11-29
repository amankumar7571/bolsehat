import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseSymptom, parseTimeFromSpeech, isStopCommand, SYMPTOMS } from '../src/lib/parseHindi.js'
import { parseSymptomEn, SYMPTOMS_EN } from '../src/lib/parseEnglish.js'
import { levenshtein, wordSimilarity } from '../src/lib/parseShared.js'
import { pickBestAlternative, fuzzyScore } from '../src/lib/alternatives.js'

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const speechSource = readFileSync(new URL('../src/lib/speech.js', import.meta.url), 'utf8')
const deckSource = readFileSync(new URL('../deck-source.html', import.meta.url), 'utf8')
const readmeSource = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
const dockerfileSource = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8')

// --- Item 1: bare hour + period without बजे ---

test('fix12: bare hour + period parses with the period shift, not the default', () => {
  assert.equal(parseTimeFromSpeech('raat aath'), '20:00')
  assert.equal(parseTimeFromSpeech('subah nau'), '09:00')
  assert.equal(parseTimeFromSpeech('raat nau'), '21:00')
  assert.equal(parseTimeFromSpeech('dopahar teen'), '15:00')
  assert.equal(parseTimeFromSpeech('shaam paanch'), '17:00')
  assert.equal(parseTimeFromSpeech('रात आठ'), '20:00')
  assert.equal(parseTimeFromSpeech('सुबह नौ'), '09:00')
  assert.equal(parseTimeFromSpeech('रात 12'), '00:00')
  assert.equal(parseTimeFromSpeech('दोपहर 12'), '12:00')
  // Regressions: bare period still gives its default; बजे forms unchanged.
  assert.equal(parseTimeFromSpeech('raat'), '21:00')
  assert.equal(parseTimeFromSpeech('subah 8 baje'), '08:00')
  assert.equal(parseTimeFromSpeech('dopahar 3 baje'), '15:00')
  assert.equal(parseTimeFromSpeech('raat sade nau baje'), '21:30')
})

// --- Item 2: Dockerfile comment names the live host ---

test('fix12: Dockerfile names Vercel, not Netlify', () => {
  assert.ok(!dockerfileSource.includes('Netlify'), 'no Netlify mention left in the Dockerfile')
  assert.ok(dockerfileSource.includes('Vercel'), 'the live host must be named Vercel')
})

// --- Item 3: undo reports honestly after midnight ---

test('fix12: undo targets the logged day and reports a miss as a miss', () => {
  assert.ok(appSource.includes('if (!(medId in day)) return false'), 'removeDoseFromLog must return false when the entry is absent')
  assert.ok(appSource.includes('const logged = { medId: med.id, time, dayKey }'), 'writeDose must record the day the dose was written under')
  assert.ok(appSource.includes('removeDoseFromLog(last.medId, last.dayKey)'), 'undoLastDose must target the logged day, not just today')
})

// --- Item 4: check-in red-flag alert dates from now, not the tick ---

test('fix12: check-in alert vars use a fresh date', () => {
  assert.ok(appSource.includes("vars: { date: fmtDate(new Date()) }"), 'checkinKharabAlert vars must date from now')
  assert.ok(!appSource.includes('vars: { date: key }'), 'no alert may date from the stale 30 s tick')
})

// --- Item 5: share confirm gets focus ---

test('fix12: share confirm is a focus-effect target', () => {
  assert.ok(appSource.includes("shareConfirm ? 'share'"), 'focus effect must target the share confirm')
  assert.ok(appSource.includes('[shareConfirm, pendingSymptom'), 'shareConfirm must be a focus-effect dep')
})

// --- Item 6: stop words + symptom gaps ---

test('fix12: band karo / ruk jao stop the loop', () => {
  assert.equal(isStopCommand('band karo'), true)
  assert.equal(isStopCommand('ruk jao'), true)
  assert.equal(isStopCommand('बंद करो'), true)
  assert.equal(isStopCommand('रुक जाओ'), true)
  assert.equal(isStopCommand('mujhe bukhar hai'), false)
})

test('fix12: kapar dard is a headache; the five new symptoms parse in both languages', () => {
  assert.equal(SYMPTOMS.length, 35)
  assert.equal(SYMPTOMS_EN.length, 35)
  const keys = (p) => p.symptoms.map((s) => s.key)
  assert.ok(keys(parseSymptom('kapar dard hai')).includes('sir-dard'))
  assert.ok(keys(parseSymptom('dhundhla dikh raha hai')).includes('drishti'))
  assert.ok(keys(parseSymptom('baar baar peshab aa raha hai')).includes('peshab-baar'))
  assert.ok(keys(parseSymptom('bahut paseena aa raha hai')).includes('paseena'))
  assert.ok(keys(parseSymptom('daant dard hai')).includes('daant-dard'))
  assert.ok(!keys(parseSymptom('daant dard hai')).includes('dard'), 'a specific pain must suppress the generic दर्द')
  assert.ok(keys(parseSymptom('pet me aithan hai')).includes('aithan'))
  const keysEn = (p) => p.symptoms.map((s) => s.key)
  assert.ok(keysEn(parseSymptomEn('I have blurred vision')).includes('drishti'))
  assert.ok(keysEn(parseSymptomEn('I urinate often')).includes('peshab-baar'))
  assert.ok(keysEn(parseSymptomEn('I am sweating a lot')).includes('paseena'))
  assert.ok(keysEn(parseSymptomEn('my tooth hurts')).includes('daant-dard'))
  assert.ok(keysEn(parseSymptomEn('I have stomach cramps')).includes('aithan'))
})

// --- Item 7: saveKey skips stringify for unchanged references ---

test('fix12: saveKey short-circuits on referential equality', () => {
  assert.ok(appSource.includes('const lastValueRef = useRef({})'), 'a last-value ref must exist')
  assert.ok(appSource.includes('if (lastValueRef.current[key] === value) return true'), 'saveKey must skip stringify for an unchanged reference')
})

// --- Item 8: fuzzy matching + confidence ---

test('fix12: levenshtein and wordSimilarity are sane', () => {
  assert.equal(levenshtein('kitten', 'sitting'), 3)
  assert.equal(levenshtein('', 'abc'), 3)
  assert.equal(levenshtein('bukhar', 'bukhar'), 0)
  assert.ok(wordSimilarity('bukhar', 'bukhaar') > 0.8, 'one inserted letter stays close')
  assert.ok(wordSimilarity('fevar', 'fever') >= 0.75, 'one substitution stays close')
  assert.ok(wordSimilarity('bukhar', 'khansi') < 0.75, 'unrelated words stay far')
  assert.ok(wordSimilarity('mujhe', 'mucus') < 0.75, 'short common words stay far')
})

test('fix12: fuzzyScore rescues a stuttered syllable, ignores noise', () => {
  assert.ok(fuzzyScore('bbukhar hai', 'hi', {}, 'symptom') >= 0.75)
  assert.ok(fuzzyScore('fevar hai', 'en', {}, 'symptom') >= 0.75)
  assert.equal(fuzzyScore('xyzqqq', 'hi', {}, 'symptom'), 0)
  assert.equal(fuzzyScore('bbukhar hai', 'hi', {}, 'checkin'), 0, 'no fuzzy candidates outside dose/symptom/remaining')
})

test('fix12: pickBestAlternative uses fuzzy only when nothing parses exactly', () => {
  // Fix pass 13: the fuzzy pick is now REWRITTEN to the candidate
  // word ("bbukhar"→"bukhar"), so the downstream exact parsers hear
  // the intended word.
  assert.equal(pickBestAlternative(['xyzqqq', 'bbukhar hai'], 'symptom', 'hi', {}), 'bukhar hai')
  assert.equal(pickBestAlternative(['mujhe bukhar hai', 'bbukhar hai'], 'symptom', 'hi', {}), 'mujhe bukhar hai', 'an exact parse must beat a fuzzy near-miss')
  assert.equal(pickBestAlternative(['blah', 'mujhe bukhar hai'], 'symptom', 'hi', {}), 'mujhe bukhar hai', 'plain strings still work')
})

test('fix12: confidence breaks an exact-score tie', () => {
  const meds = [{ id: 'v', name: 'Vitamin tablet' }]
  assert.equal(
    pickBestAlternative(
      [{ transcript: 'vitamin', confidence: 0.2 }, { transcript: 'vitamin tablet', confidence: 0.9 }],
      'dose', 'en', { meds },
    ),
    'vitamin tablet',
  )
  assert.equal(
    pickBestAlternative(
      [{ transcript: 'vitamin tablet', confidence: 0.1 }, { transcript: 'vitamin', confidence: 0.95 }],
      'dose', 'en', { meds },
    ),
    'vitamin',
  )
})

// --- Item 9: deck quotes the current ack label and the true count ---

test('fix12: deck quotes the renamed ack button and 35 symptoms', () => {
  assert.ok(deckSource.includes('✅ इस डिवाइस पर देखा गया'), 'deck must quote the current ack label')
  assert.ok(!deckSource.includes('“✅ देखा गया”'), 'the old ack label must not be quoted')
  assert.ok(deckSource.includes('35-symptom'), 'deck must state the true symptom count')
  assert.ok(deckSource.includes('35 symptoms'), 'deck must state the true symptom count in prose too')
  assert.ok(!deckSource.includes('30-symptom') && !deckSource.includes('30 symptoms'), 'no stale 30 count may remain')
  assert.ok(readmeSource.includes('35 लक्षण'), 'README must state the true symptom count')
})

// --- Item 11: TTS cap cancels synthesis before done() ---

test('fix12: the TTS fallback cap cancels synthesis first', () => {
  const cap = speechSource.slice(speechSource.indexOf('if (rearms >= MAX_FALLBACK_REARMS)'))
  const cancelAt = cap.indexOf('window.speechSynthesis.cancel()')
  assert.ok(cancelAt >= 0, 'the cap branch must cancel synthesis')
  assert.ok(cap.indexOf('done()', cancelAt) > cancelAt, 'cancel must come before done()')
})
