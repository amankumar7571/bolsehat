import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseSymptom } from '../src/lib/parseHindi.js'
import { parseSymptomEn } from '../src/lib/parseEnglish.js'
import { RED_FLAGS } from '../src/lib/parseShared.js'
import { pickBestAlternative } from '../src/lib/alternatives.js'
import {
  STRINGS,
  capUtterance,
} from '../src/lib/i18n.js'
import {
  KEYS,
  salvageSymptom,
  loadSymptom,
  loadSalvaged,
  normalizeLog,
  sanitizeAlerts,
  corruptKeys,
} from '../src/lib/storage.js'

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const storageSource = readFileSync(new URL('../src/lib/storage.js', import.meta.url), 'utf8')
const parseHindiSource = readFileSync(new URL('../src/lib/parseHindi.js', import.meta.url), 'utf8')
const parseEnglishSource = readFileSync(new URL('../src/lib/parseEnglish.js', import.meta.url), 'utf8')
const cssSource = readFileSync(new URL('../src/App.css', import.meta.url), 'utf8')
const deckSource = readFileSync(new URL('../deck-source.html', import.meta.url), 'utf8')
const readmeSource = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
const dockerfileSource = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8')
const composeSource = readFileSync(new URL('../docker-compose.yml', import.meta.url), 'utf8')

// Minimal localStorage stub (same shape as tests/storage.test.js).
function mockStorage() {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)) },
    removeItem: (k) => { store.delete(k) },
  }
  return store
}

// --- Item 7: parso / Roman kal answers ---

test('fix11b: "parso se bukhar hai" parses since, "ek hafte se" still works', () => {
  assert.equal(parseSymptom('parso se bukhar hai').since, 'परसों से')
  assert.equal(parseSymptom('parson se bukhar hai').since, 'परसों से')
  assert.equal(parseSymptom('ek hafte se bukhar hai').since, '1 हफ्ते से')
  assert.equal(parseSymptom('parso se khansi hai').since, 'परसों से')
})

test('fix11b: kal past/future regexes accept Roman-Hindi answers', () => {
  assert.ok(appSource.includes('beeta hua'), 'past regex must include Roman "beeta hua"')
  assert.ok(appSource.includes('pichhla'), 'past regex must include Roman "pichhla"')
  assert.ok(appSource.includes('aane wala'), 'future regex must include Roman "aane wala"')
  assert.ok(appSource.includes('agle'), 'future regex must include Roman "agle"')
})

// --- Item 8: countdown resets every session ---

test('fix11b: ListenCountdown remounts per listen session', () => {
  // Fix pass 15: the countdown lives in SpokenPanel.jsx now, the
  // session counter is still bumped in App.jsx.
  const panelSource = readFileSync(new URL('../src/components/SpokenPanel.jsx', import.meta.url), 'utf8')
  assert.ok(panelSource.includes('key={listenSeq}'), 'countdown must take the session counter as key')
  assert.ok(appSource.includes('setListenSeq((s) => s + 1)'), 'listen() must bump the session counter')
})

// --- Item 9: help confirm outside the voice-fails gate ---

test('fix11b: help confirm renders outside the voice-fails gate, with Yes/No', () => {
  // Fix pass 15: the box itself lives in ConfirmBoxes.jsx; App.jsx
  // renders it at {pendingHelp && ...} BEFORE the {voiceFails >= 2}
  // fallback gate, so it still renders outside the gate.
  const boxesSource = readFileSync(new URL('../src/components/ConfirmBoxes.jsx', import.meta.url), 'utf8')
  assert.ok(boxesSource.includes('data-confirm="help"'), 'help confirm box must exist')
  assert.ok(boxesSource.includes('{L(\'fallbackYes\')}'), 'help confirm must have a Yes button')
  assert.ok(boxesSource.includes('{L(\'fallbackNo\')}'), 'help confirm must have a No button')
  const helpIdx = appSource.indexOf('{pendingHelp && (')
  const gateIdx = appSource.indexOf('voiceFails >= 2')
  assert.ok(helpIdx !== -1 && helpIdx < gateIdx, 'help confirm must render before (outside) the voice-fails gate')
  assert.ok(appSource.includes('onYes={fallbackHelp}'), 'help confirm Yes must create the alert')
  assert.ok(appSource.includes("onNo={() => { setPendingHelp(false); say(L('helpCancelled')) }}"), 'help confirm No must cancel it')
})

// --- Item 10: joined reminder utterance capped ---

test('fix11b: capUtterance caps a joined reminder at ~300 chars on a word boundary', () => {
  assert.equal(capUtterance('short reminder'), 'short reminder')
  const long = `${'बीपी की गोली '.repeat(40)}${'विटामिन की गोली '.repeat(20)}`
  assert.ok(long.length > 600, 'fixture must exceed the old worst case')
  const capped = capUtterance(long)
  assert.ok(capped.length <= 300, `capped utterance must be <= 300 chars, got ${capped.length}`)
  assert.ok(!/\s\S$/.test(capped) || capped.length === 300, 'must not end mid-word')
  const singleWord = 'x'.repeat(400)
  assert.equal(capUtterance(singleWord).length, 300, 'a single over-long word hard-cuts to 300')
})

test('fix11b: reminder tick speaks the capped utterance', () => {
  assert.ok(appSource.includes("say(capUtterance(parts.join(' ')))"), 'tick must cap the joined utterance')
})

// --- Item 11: symptom salvage + corrupt only on dropped entries ---

test('fix11b: salvageSymptom repairs bad fields, drops only bad entries', () => {
  const { symptom, dropped } = salvageSymptom({
    symptoms: [{ key: 'bukhaar', label: 'बुखार' }, { key: 42 }, { label: 'no key' }],
    severity: 'x'.repeat(200),
    since: 5,
    redFlag: 'yes',
    date: 'not-a-date',
  })
  assert.equal(dropped, true, 'bad symptom entries were dropped')
  assert.equal(symptom.symptoms.length, 1)
  assert.equal(symptom.symptoms[0].key, 'bukhaar')
  assert.equal(symptom.severity.length, 100, 'over-long severity is truncated, not dropped')
  assert.equal(symptom.since, '')
  assert.equal(symptom.redFlag, false)
  assert.equal(symptom.date, undefined, 'bad date is dropped, summary kept (undated = kept forever)')

  assert.deepEqual(salvageSymptom(null), { symptom: null, dropped: false })
  assert.deepEqual(salvageSymptom({ symptoms: [{ key: 1 }] }), { symptom: null, dropped: true })
  const clean = salvageSymptom({ symptoms: [{ key: 'khaansi' }], severity: 'हल्का', since: '2 दिन से', redFlag: false, date: '2026-11-29' })
  assert.equal(clean.dropped, false)
  assert.equal(clean.symptom.date, '2026-11-29')
})

test('fix11b: loadSymptom salvages without the damage banner for repairs', () => {
  const store = mockStorage()
  corruptKeys.clear()
  store.set(KEYS.symptom, JSON.stringify({ symptoms: [{ key: 'bukhaar' }], severity: 7, since: '2 दिन से', redFlag: false }))
  const repaired = loadSymptom()
  assert.equal(repaired.symptoms[0].key, 'bukhaar')
  assert.equal(repaired.severity, '', 'non-string severity repairs to empty')
  assert.equal(corruptKeys.has(KEYS.symptom), false, 'a field repair is a benign migration, not damage')

  corruptKeys.clear()
  store.set(KEYS.symptom, JSON.stringify({ symptoms: [{ key: 'bukhaar' }, { key: 9 }], severity: '', since: '', redFlag: false }))
  const salvaged = loadSymptom()
  assert.equal(salvaged.symptoms.length, 1)
  assert.equal(corruptKeys.has(KEYS.symptom), true, 'a dropped entry flags damage')

  corruptKeys.clear()
  store.delete(KEYS.symptom)
  assert.equal(loadSymptom(), null)
  assert.equal(corruptKeys.has(KEYS.symptom), false, 'absent key is not corrupt')
  delete globalThis.localStorage
})

test('fix11b: loadSalvaged flags corrupt only when an entry was dropped', () => {
  const store = mockStorage()
  // Legacy alert repair (HH:MM acknowledgedAt reset to null) keeps the
  // alert — benign migration, no banner.
  corruptKeys.clear()
  store.set(KEYS.alerts, JSON.stringify([{ id: 'a', kind: 'red-flag', text: 'x', time: '09:00', status: 'pending', acknowledgedAt: '09:05' }]))
  const kept = loadSalvaged(KEYS.alerts, [], sanitizeAlerts)
  assert.equal(kept.length, 1)
  assert.equal(kept[0].acknowledgedAt, null)
  assert.equal(corruptKeys.has(KEYS.alerts), false, 'a repair that keeps the entry must not flag damage')
  // A dropped alert DOES flag.
  corruptKeys.clear()
  store.set(KEYS.alerts, JSON.stringify([{ id: 'a', kind: 'red-flag', text: 'x', time: '09:00', status: 'pending' }, { kind: 'red-flag', text: 'no id', time: '09:00', status: 'pending' }]))
  const dropped = loadSalvaged(KEYS.alerts, [], sanitizeAlerts)
  assert.equal(dropped.length, 1)
  assert.equal(corruptKeys.has(KEYS.alerts), true, 'a dropped entry flags damage')
  // A bare-string log entry migrating to an object is a repair, not a drop.
  corruptKeys.clear()
  store.set(KEYS.log, JSON.stringify({ '2026-11-28': { bp: '08:05' } }))
  const log = loadSalvaged(KEYS.log, {}, normalizeLog)
  assert.equal(log['2026-11-28'].bp.time, '08:05')
  assert.equal(corruptKeys.has(KEYS.log), false, 'log migration must not flag damage')
  // A bad log entry dropped DOES flag.
  corruptKeys.clear()
  store.set(KEYS.log, JSON.stringify({ '2026-11-28': { bp: '25:00', vitamin: '21:00' } }))
  const log2 = loadSalvaged(KEYS.log, {}, normalizeLog)
  assert.equal(log2['2026-11-28'].bp, undefined)
  assert.equal(log2['2026-11-28'].vitamin.time, '21:00')
  assert.equal(corruptKeys.has(KEYS.log), true)
  delete globalThis.localStorage
})

// --- Item 12: fresh dates, not the 30 s tick ---

test('fix11b: confirm, clear-log and reminder tick date from new Date()', () => {
  assert.ok(appSource.includes('const merged = { ...pendingSymptom, date: todayKey(new Date()) }'), 'confirmSymptom must date from now')
  assert.ok(appSource.includes('const dayKey = todayKey(new Date())'), 'clearTodayLog must date from now')
  assert.ok(appSource.includes('const today = todayKey(new Date())'), 'reminder tick must date from now')
  assert.ok(!appSource.includes('const merged = { ...pendingSymptom, date: key }'), 'stale tick date must be gone from confirmSymptom')
})

// --- Item 13: No on a symptom summary keeps the draft ---

test('fix11b: rejecting a symptom summary keeps the draft and re-asks the disputed part', () => {
  assert.ok(appSource.includes('function rejectSymptomSummary()'), 'one shared reject path must exist')
  const fn = appSource.slice(appSource.indexOf('function rejectSymptomSummary()'), appSource.indexOf('function handleSymptomSpeech'))
  assert.ok(fn.includes("setAwaitingAnswer('correct')"), 'reject must open the correction flow')
  assert.ok(fn.includes("setSymptomQuestion('symptomCorrectQuestion')"), 'reject must ask the correction question')
  assert.equal((fn.match(/setSymptomDraft\(null\)/g) || []).length, 0, 'reject must NOT discard the draft')
  assert.ok(appSource.includes('if (awaitingAnswer === \'correct\' && !parsed.kalAmbiguous)'), 'correction turn must merge into the draft')
  assert.ok(appSource.includes('showSymptomSummary(corrected)'), 'correction must re-show the corrected summary')
  const dose = appSource.slice(appSource.indexOf('function handleSymptomSpeech'), appSource.indexOf('function confirmSymptom'))
  assert.ok(dose.includes('rejectSymptomSummary()'), 'voice No must use the shared reject path')
  assert.equal((dose.match(/setSymptomDraft\(null\)/g) || []).length, 0, 'voice No must not discard the draft')
})

// --- Item 14: code-quality cleanups ---

test('fix11b: dead isValidCheckins is gone; one RED_FLAGS for both parsers', () => {
  assert.ok(!storageSource.includes('isValidCheckins'), 'dead isValidCheckins export must be deleted')
  assert.deepEqual(RED_FLAGS, ['seene-dard', 'saans', 'behosh', 'bp-sugar'])
  assert.ok(!parseHindiSource.includes('export const RED_FLAGS'), 'Hindi parser must not define its own RED_FLAGS')
  assert.ok(!parseEnglishSource.includes('RED_FLAGS_EN'), 'English parser must not define RED_FLAGS_EN')
  assert.ok(parseHindiSource.includes("RED_FLAGS, applyPeriodEn"), 'Hindi parser must import the shared constant')
  assert.ok(parseEnglishSource.includes('RED_FLAGS'), 'English parser must import the shared constant')
  assert.equal(parseSymptom('seene me dard hai').redFlag, true, 'shared constant still flags chest pain (Hindi)')
  assert.equal(parseSymptomEn('I have chest pain').redFlag, true, 'shared constant still flags chest pain (English)')
})

test('fix11b: alternatives yes/no delegates to parseWithFallback', () => {
  assert.equal(pickBestAlternative(['maybe', 'haan'], 'dose', 'en', { pendingConfirm: true }), 'haan')
  assert.equal(pickBestAlternative(['no', 'maybe'], 'dose', 'hi', { pendingConfirm: true }), 'no')
})

test('fix11b: handleDoseSpeech has one yes/no branch via pendingDoseAny', () => {
  const fn = appSource.slice(appSource.indexOf('function handleDoseSpeech'), appSource.indexOf('function confirmPendingDose'))
  assert.ok(fn.includes('if (pendingDoseAny) {'), 'one merged branch on the merged pending')
  assert.equal((fn.match(/parseYesNoFor\(text\)/g) || []).length, 1, 'yes/no must be parsed once, not twice')
  assert.ok(fn.includes('pendingDoseWasTap'), 'the merged branch must still distinguish tap vs voice')
  assert.equal((fn.match(/if \(pendingTapDose\) \{/g) || []).length, 0, 'the duplicated tap branch must be gone')
})

// --- Item 15: DevOps one-liners ---

test('fix11b: healthcheck timeout aligned, curl pinned, image tagged per commit', () => {
  assert.ok(dockerfileSource.includes('--timeout=5s'), 'Dockerfile healthcheck must match compose (5 s)')
  assert.ok(/curl=\d+\.\d+\.\d+-r\d+/.test(dockerfileSource), 'curl must be pinned to a versioned Alpine release')
  assert.ok(composeSource.includes('image: bolsehat:${BOLSEHAT_TAG:-latest}'), 'image must tag per commit')
  assert.ok(readmeSource.includes('BOLSEHAT_TAG=$(git rev-parse --short HEAD) docker compose up --build'), 'README must show the per-commit tag command')
})

// --- Item 16: privacy one-liners ---

test('fix11b: storage header admits Google ASR audio; ack button names this device', () => {
  const header = storageSource.slice(0, 600)
  assert.ok(header.includes("voice audio, which goes to Google's speech service"), 'header must not overclaim')
  assert.equal(STRINGS.hi.alertMarkSeenBtn, '✅ इस डिवाइस पर देखा गया')
  assert.equal(STRINGS.en.alertMarkSeenBtn, '✅ Seen on this device')
  assert.ok(STRINGS.hi.onboardPrivacy5.includes('आस-पास'), 'onboarding must warn spoken words are overheard (hi)')
  assert.ok(STRINGS.en.onboardPrivacy5.includes('heard nearby'), 'onboarding must warn spoken words are overheard (en)')
  assert.ok(readmeSource.includes('बिना तारीख़ का लक्षण सारांश कभी अपने आप नहीं मिटता'), 'README must state the undated-symptom rule')
})

// --- Item 17: UX one-liners ---

test('fix11b: spoken onboarding includes the Google-audio line; focus ring shows on programmatic focus', () => {
  assert.ok(STRINGS.hi.onboardSpoken.includes('Google'), 'spoken onboarding must include the Google-audio line (hi)')
  assert.ok(STRINGS.en.onboardSpoken.includes('Google'), 'spoken onboarding must include the Google-audio line (en)')
  assert.ok(cssSource.includes('[data-confirm]:focus'), 'confirm boxes must show a ring on programmatic focus')
  // Fix pass 15: the symptom input lives in SymptomSection.jsx now.
  const symptomSource = readFileSync(new URL('../src/components/SymptomSection.jsx', import.meta.url), 'utf8')
  assert.ok(symptomSource.includes('htmlFor="symptom-text"'), 'symptom input must have a visible label')
  assert.ok(symptomSource.includes('id="symptom-text"'), 'symptom input label must point at the input')
})

test('fix11b: log lines tag demo names; reminder effect guarded by onboarding', () => {
  // Fix pass 15: the log section lives in LogSection.jsx now.
  const logSource = readFileSync(new URL('../src/components/LogSection.jsx', import.meta.url), 'utf8')
  assert.ok(logSource.includes('demoTag'), 'log lines must tag demo medicines')
  const tick = appSource.slice(appSource.indexOf('Spoken dose reminders'), appSource.indexOf('function stopListening'))
  assert.ok(tick.includes('if (!onboarded) return'), 'reminder tick must not fire before onboarding')
  assert.ok(tick.includes('const today = todayKey(new Date())'), 'reminder tick must use a fresh date')
})

test('fix11b: wipe / clear-log / notif confirms are alertdialogs in the focus effect', () => {
  // Fix pass 15: the confirm boxes live in their section components
  // now (LogSection / FooterSection / RemainingSection); the focus
  // effect that targets them still lives in App.jsx.
  const sections = {
    clearlog: '../src/components/LogSection.jsx',
    wipe: '../src/components/FooterSection.jsx',
    notif: '../src/components/RemainingSection.jsx',
  }
  for (const target of ['clearlog', 'wipe', 'notif']) {
    const source = readFileSync(new URL(sections[target], import.meta.url), 'utf8')
    assert.ok(source.includes(`data-confirm="${target}"`), `${target} confirm must carry data-confirm`)
  }
  assert.ok(appSource.includes("pendingClearLog ? 'clearlog'"), 'focus effect must target clear-log')
  assert.ok(appSource.includes("pendingWipe || pendingWipe2 ? 'wipe'"), 'focus effect must target wipe')
  assert.ok(appSource.includes("notifExplain ? 'notif'"), 'focus effect must target the notif explainer')
})

// --- Item 18: 90% metric qualifier ---

test('fix11b: 90% metric is qualified as symptom red flags only, in app and deck', () => {
  assert.ok(STRINGS.en.weekAckSummary.includes('(symptom red flags only)'), 'in-app line must qualify the metric (en)')
  assert.ok(STRINGS.hi.weekAckSummary.includes('(लक्षणों वाले ही)'), 'in-app line must qualify the metric (hi)')
  assert.ok(deckSource.includes('(symptom red flags only)'), 'deck p.5 must qualify the metric')
  assert.ok(deckSource.includes('✅ इस डिवाइस पर देखा गया'), 'deck must quote the renamed ack button')
  assert.ok(!deckSource.includes('"✅ देखा गया"'), 'deck must not quote the old ack button label')
})
