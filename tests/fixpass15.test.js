import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { findMed, findMedFuzzy, withDisplayNames } from '../src/lib/meds.js'
import { parseSymptom } from '../src/lib/parseHindi.js'
import { answerGeneralQuestion } from '../src/lib/questions.js'

const MEDS = [
  { id: 'bp', name: 'बीपी की गोली', time: '08:00' },
  { id: 'diabetes', name: 'डायबिटीज की दवाई', time: '14:00' },
  { id: 'vitamin', name: 'विटामिन की गोली', time: '21:00' },
]

// --- meds.js: findMed / findMedFuzzy moved out of App.jsx ---

test('fix15: findMed works in both languages from the shared module', () => {
  assert.equal(findMed(MEDS, 'बीपी की गोली ले ली', 'hi').id, 'bp')
  assert.equal(findMed(MEDS, 'I took the BP tablet', 'en').id, 'bp')
  assert.equal(findMed(MEDS, 'विटामिन की गोली', 'en').id, 'vitamin', 'Hindi name works in English mode')
  assert.equal(findMed(MEDS, 'diabetes medicine', 'hi').id, 'diabetes', 'English name works in Hindi mode')
  assert.equal(findMed(MEDS, 'some unknown thing xyz', 'en'), undefined)
})

test('fix15: findMedFuzzy corrects a stuttered name to the stored medicine', () => {
  assert.equal(findMedFuzzy(MEDS, 'vitmin', 'en').id, 'vitamin')
  assert.equal(findMedFuzzy(MEDS, 'vitmin', 'hi').id, 'vitamin')
  assert.equal(findMedFuzzy(MEDS, 'zzzqqq', 'en'), null)
})

test('fix15: withDisplayNames builds each language copy once (no double mapping)', () => {
  const named = withDisplayNames(MEDS, 'en')
  assert.equal(named.length, 3)
  assert.equal(named[0].name, 'BP tablet')
  assert.equal(named[0].id, 'bp')
  assert.equal(named[2].name, 'Vitamin tablet')
})

// --- questions.js dedup: shared MED_WORDS + hasAnyWord, same behaviour ---

test('fix15: general questions still answer after the dedup', () => {
  const ctx = { medicines: MEDS, todayLog: {}, now: new Date('2026-11-29T10:00:00') }
  assert.deepEqual(answerGeneralQuestion('how many medicines do I have', 'en', ctx), { key: 'qCount', vars: { count: '3' } })
  const list = answerGeneralQuestion('what medicines do I have', 'en', ctx)
  assert.equal(list.key, 'qListMeds')
  assert.match(list.vars.list, /BP tablet/)
  // "did I take my medicine today" is a list question, not unknown.
  const taken = answerGeneralQuestion('did I take my medicine today', 'en', ctx)
  assert.equal(taken.key, 'qTakenTodayNone')
})

// --- Dialect: fix-13 set plus the new words ---

test('fix15: dialect words parse to the right symptom', () => {
  assert.deepEqual(parseSymptom('sar dukh raha hai').symptoms.map((s) => s.key), ['sir-dard'])
  assert.deepEqual(parseSymptom('haath me dard hai').symptoms.map((s) => s.key), ['dard'])
  assert.deepEqual(parseSymptom('sir ghum raha hai').symptoms.map((s) => s.key), ['chakkar'])
  assert.deepEqual(parseSymptom('pet kharab hai').symptoms.map((s) => s.key), ['dast'])
  assert.deepEqual(parseSymptom('gale me kharash hai').symptoms.map((s) => s.key), ['gale'])
  assert.deepEqual(parseSymptom('thak gaya hoon').symptoms.map((s) => s.key), ['thakan'])
  assert.deepEqual(parseSymptom('aankh dukh rahi hai').symptoms.map((s) => s.key), ['kaan-aankh'])
  assert.deepEqual(parseSymptom('kamar dukh raha hai').symptoms.map((s) => s.key), ['kamar-dard'])
  assert.deepEqual(parseSymptom('ulti aa rahi hai').symptoms.map((s) => s.key), ['ulti'])
  assert.deepEqual(parseSymptom('neend nahi aati').symptoms.map((s) => s.key), ['neend'])
})

// --- CSP: no unsafe-inline anywhere, error boundary uses classes ---

test('fix15: CSP drops unsafe-inline and no src file uses inline styles', () => {
  const nginx = readFileSync(new URL('../nginx.conf', import.meta.url), 'utf8')
  assert.equal(nginx.includes('unsafe-inline'), false, 'no unsafe-inline left in nginx.conf')
  assert.ok(nginx.includes("style-src 'self'"), 'style-src is self only')
  const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8')
  assert.equal(main.includes('style={{'), false, 'main.jsx must not use inline styles')
  assert.ok(main.includes('className="error-boundary"'), 'error boundary uses the CSS class')
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
  assert.ok(css.includes('.error-boundary'), 'index.css defines the error-boundary class')
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.equal(app.includes('style={{'), false, 'App.jsx must not use inline styles')
})

// --- Nits: explicit min-height, undo double-tap speaks ---

test('fix15: big buttons have an explicit 48px min-height', () => {
  const css = readFileSync(new URL('../src/App.css', import.meta.url), 'utf8')
  const mic = css.slice(css.indexOf('.mic-btn {'), css.indexOf('.mic-btn.secondary'))
  assert.ok(mic.includes('min-height: 48px'), '.mic-btn must declare min-height: 48px')
  const big = css.slice(css.indexOf('.big-btn {'), css.indexOf('.big-btn.yes'))
  assert.ok(big.includes('min-height: 48px'), '.big-btn must declare min-height: 48px')
})

test('fix15: undoDose no longer returns silently on a double-tap', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.equal(app.includes("if (!day[medId]) return"), false, 'the silent return must be gone')
  const undo = app.slice(app.indexOf('function undoDose('), app.indexOf('function handleDoseSpeech('))
  assert.ok(undo.includes("say(L('undoFailed'))"), 'undoDose must speak when the entry is already gone')
})

// --- The split itself: App.jsx shrank, sections live in components ---

test('fix15: the render split survived — App.jsx shrank, sections are components', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  const lines = app.split('\n').length
  assert.ok(lines < 2300, `App.jsx must be under 2,300 lines after the split (got ${lines})`)
  assert.ok(lines > 2000, `App.jsx must still hold the loop + handlers (got ${lines})`)
  for (const file of ['DoseSection', 'RemainingSection', 'SymptomSection', 'CheckinSection', 'AlertsSection', 'AddMedSection', 'LogSection', 'FooterSection', 'OnboardingCard', 'SpokenPanel']) {
    const src = readFileSync(new URL(`../src/components/${file}.jsx`, import.meta.url), 'utf8')
    assert.ok(src.length > 500, `${file}.jsx must exist and hold its section`)
  }
  assert.equal(app.includes('section className="card"'), false, 'no section markup may remain in App.jsx')
  assert.ok(app.includes('<DoseSection'), 'App.jsx must render DoseSection')
  assert.ok(app.includes('<FooterSection'), 'App.jsx must render FooterSection')
})

test('fix15: README quantifies scale costs with real numbers', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  assert.ok(readme.includes('100 GB'), 'README must name the Vercel free-tier bandwidth')
  assert.ok(readme.includes('₹0'), 'README must state the zero-cost cases')
  assert.ok(readme.includes('github.com/amankumar7571/bolsehat/issues'), 'README must give a DPDP contact channel')
})
