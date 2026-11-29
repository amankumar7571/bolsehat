import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseSymptom, parseTimeFromSpeech } from '../src/lib/parseHindi.js'
import { parseSymptomEn, parseTimeEn } from '../src/lib/parseEnglish.js'
import { applyPeriodEn } from '../src/lib/parseShared.js'
import { pickBestAlternative, fuzzyScore, fuzzyRewrite, fuzzyMatchMedName } from '../src/lib/alternatives.js'
import { resolveCheckin } from '../src/lib/checkin.js'
import { KEYS, normalizeConsent, isValidConsent } from '../src/lib/storage.js'

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const appCss = readFileSync(new URL('../src/App.css', import.meta.url), 'utf8')
const readmeSource = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
const guideSource = readFileSync(new URL('../USER-GUIDE.md', import.meta.url), 'utf8')
const deckSource = readFileSync(new URL('../deck-source.html', import.meta.url), 'utf8')
const dockerfileSource = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8')
const videoScript = readFileSync(new URL('../DEMO-VIDEO-SCRIPT.md', import.meta.url), 'utf8')

// --- Item 1: no Netlify URL anywhere in the shipped docs ---

test('fix13: no Netlify mention left in any shipped doc', () => {
  for (const [name, src] of [['README', readmeSource], ['USER-GUIDE', guideSource], ['deck-source', deckSource], ['Dockerfile', dockerfileSource], ['DEMO-VIDEO-SCRIPT', videoScript]]) {
    assert.ok(!/netlify/i.test(src), `${name} must not mention Netlify`)
  }
  assert.ok(videoScript.includes('https://bolsehat.vercel.app/'), 'video script must publish the Vercel live link')
})

// --- Item 2: old ack label gone from the docs ---

test('fix13: docs quote the current ack label, not the old one', () => {
  for (const [name, src] of [['README', readmeSource], ['USER-GUIDE', guideSource], ['DEMO-VIDEO-SCRIPT', videoScript]]) {
    assert.ok(!src.includes('✅ देखा गया”') && !src.includes('✅ देखा गया**') && !src.includes('"✅ देखा गया"'), `${name} must not quote the old ack label`)
    assert.ok(src.includes('✅ इस डिवाइस पर देखा गया'), `${name} must quote the current ack label`)
  }
})

// --- Item 3: English period-before-hour ---

test('fix13: English reversed period+hour parses with the period shift', () => {
  assert.equal(parseTimeEn('night eight'), '20:00')
  assert.equal(parseTimeEn('morning nine'), '09:00')
  assert.equal(parseTimeEn('afternoon three'), '15:00')
  assert.equal(parseTimeEn('evening five'), '17:00')
  assert.equal(parseTimeEn('night 12'), '00:00', '12 at night is midnight, like Hindi रात 12')
  // Regressions: number-first forms and bare defaults unchanged.
  assert.equal(parseTimeEn('8 at night'), '20:00')
  assert.equal(parseTimeEn('night'), '21:00')
  assert.equal(applyPeriodEn(12, 'at night'), 0)
  assert.equal(applyPeriodEn(12, 'in the evening'), 12)
})

// --- Item 4: single-alternative fuzzy rescue + wider candidates ---

test('fix13: a lone stuttered transcript gets the fuzzy rescue', () => {
  assert.equal(pickBestAlternative(['bbukhar hai'], 'symptom', 'hi', {}), 'bukhar hai')
  assert.equal(pickBestAlternative(['fevar hai'], 'symptom', 'en', {}), 'fever hai')
  assert.equal(pickBestAlternative(['acchha hai'], 'checkin', 'hi', {}), 'achha hai', 'checkin has mood candidates now')
  // "achha" and "accha" are both accepted spellings of अच्छा and tie
  // at 0.83 similarity — either correction must read as a good day.
  assert.equal(resolveCheckin('achha hai', 'hi', null).action, 'ask')
  assert.equal(resolveCheckin('achha hai', 'hi', null).mood, 'accha')
  assert.equal(pickBestAlternative(['xyzqqq'], 'symptom', 'hi', {}), 'xyzqqq', 'noise is returned unchanged, never rewritten')
  assert.equal(pickBestAlternative(['mujhe bukhar hai'], 'symptom', 'hi', {}), 'mujhe bukhar hai', 'an exact parse is never rewritten')
  assert.equal(fuzzyRewrite('I want to be better', 'en', {}, 'symptom'), 'I want to be better', 'a 2-letter token is never rewritten to bp')
})

test('fix13: short medical tokens fuzzy-match, noise does not', () => {
  assert.ok(fuzzyScore('bps hai', 'en', {}, 'symptom') >= 0.8, '"bps" must rescue to bp')
  assert.ok(fuzzyScore('gass hai', 'en', {}, 'symptom') >= 0.75, '"gass" must rescue to gas')
  assert.equal(fuzzyScore('xyzqqq', 'hi', {}, 'checkin'), 0)
  assert.equal(fuzzyScore('bbukhar hai', 'hi', {}, 'checkin'), 0, 'a symptom stutter is not a mood')
})

test('fix13: fuzzy-corrected medicine name resolves to the existing med', () => {
  const meds = [{ id: 'v', name: 'Vitamin tablet' }, { id: 'b', name: 'बीपी की गोली' }]
  const hit = fuzzyMatchMedName('vitmin', meds)
  assert.ok(hit && hit.id === 'v', 'vitmin must resolve to the Vitamin tablet')
  assert.equal(fuzzyMatchMedName('paracetamol', meds), null, 'a genuinely new name must not be forced onto an existing med')
  assert.equal(fuzzyMatchMedName('', meds), null)
})

// --- Item 6: 48px tap target on the dose Undo/share buttons ---

test('fix13: med-actions small buttons meet the 48px tap target', () => {
  assert.ok(/\.med-actions\s+\.small-btn\s*\{[^}]*min-height:\s*48px/.test(appCss), '.med-actions .small-btn must have min-height 48px')
})

// --- Item 7: share consent is persisted, not session-only ---

test('fix13: share consent has a stored record like the onboarding consent', () => {
  assert.ok(appSource.includes('KEYS.shareConsent'), 'App must persist the share consent under its own key')
  assert.ok(appSource.includes('setShareConsent({ v: CONSENT_VERSION, at: new Date().toISOString() })'), 'the share-confirm Yes must stamp the record with version + time')
  assert.ok(appSource.includes('saveKey(KEYS.shareConsent, shareConsent)'), 'the persist effect must save the share consent')
  assert.ok(appSource.includes('[KEYS.shareConsent]: shareConsent'), 'the corrupt-key guard must know the share consent key')
  assert.equal(KEYS.shareConsent, 'bolsehat_share_consent')
  assert.ok(isValidConsent({ v: 1, at: new Date().toISOString() }), 'the record shape must validate like the onboarding consent')
  assert.deepEqual(normalizeConsent(true), { v: 1, at: null }, 'legacy true migrates the same way')
})

// --- Item 8: dialect words ---

test('fix13: dialect pain words map to the right symptom', () => {
  assert.deepEqual(parseSymptom('matha dard hai').symptoms.map((s) => s.key), ['sir-dard'], 'matha dard is a headache')
  assert.deepEqual(parseSymptom('pair dard hai').symptoms.map((s) => s.key), ['ghutne-dard'], 'pair dard is knee/joint/leg pain')
  assert.deepEqual(parseSymptom('gardan dard hai').symptoms.map((s) => s.key), ['dard'], 'gardan dard is generic body pain — no neck key exists')
  assert.deepEqual(parseSymptomEn('I have neck pain').symptoms.map((s) => s.key), ['dard'])
  assert.deepEqual(parseSymptomEn('my leg pain is bad').symptoms.map((s) => s.key), ['ghutne-dard'])
})

test('fix13: dedh baje is 1:30; aadha alone is a duration, not a clock time', () => {
  assert.equal(parseTimeFromSpeech('dedh baje'), '01:30')
  // Fix pass 14 corrected this: रात डेढ़ is 1:30 AM, not 1:30 PM —
  // रात hours 1–5 are early morning (same rule as "रात 1" = 01:00).
  assert.equal(parseTimeFromSpeech('raat dedh baje'), '01:30')
  assert.equal(parseTimeFromSpeech('डेढ़ बजे'), '01:30')
  assert.equal(parseTimeFromSpeech('aadha ghanta'), null, '"aadha ghanta" is half an hour from now, not a clock time')
})

// --- Item 9: bundle re-measured and recorded ---

test('fix13: README records the freshly measured bundle', () => {
  assert.ok(readmeSource.includes('373.95 kB'), 'README must record the measured JS bundle size')
  assert.ok(readmeSource.includes('109.51 kB'), 'README must record the measured gzip size')
})
