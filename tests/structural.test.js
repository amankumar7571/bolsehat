import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Structural guards for the 29 Nov fix pass (Judge 2/4/5/7/9/10 items
// that live in App.jsx and cannot be unit-tested without React): a
// React render is not available to node --test, so these guards read
// the shipped source, like tests/gating.test.js does.

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const alertsSource = readFileSync(new URL('../src/lib/alerts.js', import.meta.url), 'utf8')
const checkinSource = readFileSync(new URL('../src/lib/checkin.js', import.meta.url), 'utf8')
const speechSource = readFileSync(new URL('../src/lib/speech.js', import.meta.url), 'utf8')
const loopSource = readFileSync(new URL('../src/lib/loop.js', import.meta.url), 'utf8')

test('A1: voice check-in parses moods through a module that imports parseMood', () => {
  assert.ok(checkinSource.includes('parseMood'), 'checkin.js must use parseMood')
  assert.ok(
    checkinSource.includes("import { parseMood, parseYesNo } from './parseHindi.js'"),
    'parseMood must be imported, not a free variable',
  )
  assert.ok(appSource.includes('resolveCheckin(text, lang, pendingCheckin)'), 'App.jsx must dispatch through resolveCheckin')
  assert.equal((appSource.match(/parseMoodFor/g) || []).length, 0, 'the dead parseMoodFor wrapper must be gone')
})

test('A2: weeklyAckSummary counts only red-flag alerts and never returns null', () => {
  assert.ok(alertsSource.includes("a.kind !== 'red-flag'"), 'non-red-flag alerts must be excluded')
  assert.ok(alertsSource.includes('pct: total === 0 ? 0'), 'an empty window is a visible zero, not null')
  const summaryBody = alertsSource.slice(alertsSource.indexOf('export function weeklyAckSummary'), alertsSource.indexOf('export function weeklyVoiceShare'))
  assert.equal((summaryBody.match(/return null/g) || []).length, 0, 'weeklyAckSummary must never return null')
  // Fix pass 15: the alerts section lives in AlertsSection.jsx now.
  const alertsSectionSource = readFileSync(new URL('../src/components/AlertsSection.jsx', import.meta.url), 'utf8')
  assert.ok(alertsSectionSource.includes("weekAck.total > 0"), 'the UI must branch on total, not on a null')
})

test('A3: missed-dose alerts fire for seed medicines too', () => {
  assert.equal((appSource.match(/!isSeedMedId\(m\.id\)/g) || []).length, 0, 'the seed-medicine suppression must be gone')
  assert.ok(appSource.includes('if (!already) {'), 'the missed-alert guard is only the dedup check')
})

test('A4: fallback never opens a dose confirm during a symptom question', () => {
  assert.ok(appSource.includes("if (awaitingAnswer && symptomQuestion) { say(L(symptomQuestion)); return }"), 'Yes during a clarifying question re-asks it')
  assert.ok(appSource.includes("if (pendingMed && !pendingMed.time) { say(L('addMedAskTime'"), 'Yes with a pending medicine and no time re-asks the time')
  // Fix pass 15: the symptom answer buttons live in SymptomSection.jsx now.
  const symptomSource = readFileSync(new URL('../src/components/SymptomSection.jsx', import.meta.url), 'utf8')
  assert.ok(symptomSource.includes("ansSinceToday"), 'since answers have tap buttons')
  assert.ok(symptomSource.includes("ansSeverityMild"), 'severity answers have tap buttons')
  assert.ok(symptomSource.includes("ansKalPast"), 'kal answers have tap buttons')
})

test('A5: CI runs tests and lint (the missing-import guard)', () => {
  const ci = readFileSync(new URL('../.github/workflows/docker-check.yml', import.meta.url), 'utf8')
  assert.ok(ci.includes('npm test'), 'CI must run the test suite')
  assert.ok(ci.includes('npm run lint'), 'CI must run the linter')
  assert.ok(ci.includes('npm ci'), 'CI must install from the lockfile')
  // The guard is only real if the linter flags undefined identifiers:
  // oxlint's no-undef is off by default and was verified by probe to
  // miss a parseMood-style bug until this rule + env were added.
  const lintConfig = JSON.parse(readFileSync(new URL('../.oxlintrc.json', import.meta.url), 'utf8'))
  assert.equal(lintConfig.rules['no-undef'], 'error', 'no-undef must be an error')
  assert.equal(lintConfig.env?.browser, true, 'browser globals must be known')
  assert.equal(lintConfig.env?.node, true, 'node globals must be known')
})

test('B1: damaged storage is never overwritten with fallback data on mount', () => {
  assert.ok(appSource.includes('corruptKeys'), 'App.jsx must consult the corrupt-key set')
  assert.ok(appSource.includes('dataDamaged'), 'the user must be told their data was damaged')
  assert.ok(appSource.includes('if (!(k in lastSavedRef.current)) lastSavedRef.current[k]'), 'fallback values are marked saved, not written')
})

test('B2: stale TTS onend cannot fire a superseded onEnd', () => {
  assert.ok(speechSource.includes('speakEpoch'), 'speak() must track generations')
  assert.ok(speechSource.includes('if (epoch !== speakEpoch) return'), 'a stale utterance must be ignored')
})

test('B3: recogRef is nulled when a result arrives, not only on end', () => {
  // Fix pass 8 moved acceptance into finalize() (quiet-grace): the
  // turn is only accepted after GRACE_MS with no new speech, so the
  // nulling lives there now, not in onresult itself.
  const finalize = appSource.slice(appSource.indexOf('const finalize = () => {'), appSource.indexOf('recog.onresult'))
  assert.ok(finalize.includes('if (recogRef.current === recog)'), 'finalize must clear recogRef when a turn is accepted')
  assert.ok(finalize.includes('recogRef.current = null'), 'finalize must null recogRef')
})

test('B5: cancelling the share sheet never copies the symptom summary', () => {
  const share = appSource.slice(appSource.indexOf('async function shareSummary'), appSource.indexOf('function shareAlert'))
  assert.ok(share.includes('do nothing, never copy'), 'cancel must do nothing')
  assert.equal((share.match(/copySummary\(\)/g) || []).length, 1, 'copySummary runs only when navigator.share is absent')
})

test('B11: a silent onend is a soft failure, and spoken stop works', () => {
  assert.ok(appSource.includes('isStopCommand(full)'), 'the stop command must be checked on every transcript')
  const onend = appSource.slice(appSource.indexOf('recog.onend'), appSource.indexOf('try {', appSource.indexOf('recog.onend')))
  assert.ok(onend.includes("loopStateRef.current === LOOP_STATES.LISTENING"), 'a silent onend must be detected')
  assert.ok(onend.includes("loopEvent({ type: 'error', kind: 'soft' })"), 'a silent onend is a soft failure, not a strand')
})

test('B12: one canonical dose confirm, one shared dose removal', () => {
  assert.ok(appSource.includes('function confirmPendingDose('), 'a single dose-confirm must exist')
  assert.equal((appSource.match(/function confirmDose\(/g) || []).length, 0, 'the old confirmDose must be gone')
  assert.equal((appSource.match(/function confirmTapDose\(/g) || []).length, 0, 'the old confirmTapDose must be gone')
  assert.ok(appSource.includes('function removeDoseFromLog('), 'a shared dose-removal must exist')
})

test('B14: Permissions-Policy is set on every nginx block', () => {
  const nginx = readFileSync(new URL('../nginx.conf', import.meta.url), 'utf8')
  assert.equal((nginx.match(/Permissions-Policy/g) || []).length, 3, 'server, /assets/ and / must all set it')
})

test('B15: onboarding gates the app, and the wipe takes two confirms', () => {
  assert.ok(appSource.includes('{onboarded && (<>'), 'functional sections are gated on onboarding')
  assert.ok(appSource.includes('onboardSpoken'), 'onboarding is spoken aloud on first run')
  assert.ok(appSource.includes('pendingWipe2'), 'erasing everything takes a second confirm')
  // Fix pass 15: the countdown lives in its own component file now.
  const countdownSource = readFileSync(new URL('../src/components/ListenCountdown.jsx', import.meta.url), 'utf8')
  assert.ok(countdownSource.includes('listeningCountdown'), 'the silence timeout shows a countdown')
})

test('B17: dead show-tap-again action is gone, alerts list expands', () => {
  assert.equal((loopSource.match(/show-tap-again/g) || []).length, 0, 'no show-tap-again anywhere in loop.js')
  assert.ok(appSource.includes('showAllAlerts'), 'the alert list must expand past 5')
  // Fix pass 15: the footer lives in FooterSection.jsx now.
  const footerSource = readFileSync(new URL('../src/components/FooterSection.jsx', import.meta.url), 'utf8')
  assert.ok(footerSource.includes("L('footerPrototype')"), 'the footer carries the verbatim prototype disclaimer')
})
