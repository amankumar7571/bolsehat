import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { silentRestartDecision, shouldFallbackOneShot, MAX_SILENT_RESTARTS, NO_RESULT_FALLBACK_MS } from '../src/lib/sessionHealth.js'
import { GRACE_MS, decideRetryKind } from '../src/lib/retry.js'
import { LOOP_STATES, resumeDecision, turnFailsAfter } from '../src/lib/loop.js'
import { STRINGS } from '../src/lib/i18n.js'

// Fix pass 9 (29 Nov): REGRESSION from fix pass 8. Continuous +
// interim listen broke the mic live: the app showed "listening" but
// never heard speech and kept saying "speak again". Root causes,
// all verified in the code before fixing:
//   (1) onend: a continuous session ends on its own (pause, service
//       timeout) with NO result, and onend spoke micGeneric +
//       restarted — the rare pass-7 fallback became the hot path.
//   (2) onerror 'no-speech': same spoken path, same loop.
//   (3) finalize() with empty text returned WITHOUT re-arming the
//       grace — the fired timer was spent, so the session stalled
//       until the 20 s timer.
//   (4) Safety net: a continuous session with NO result at all in
//       ~8 s falls back to a one-shot session (pass-7 behaviour).
// The pass-8 intent is kept: grace for slow speakers, one
// continuation/cross-language retry, switch abandonment, loop end,
// locked voice. No mic exists headlessly, so the pure decision logic
// and the session state machine are tested, and the wiring is
// verified by reading the code paths.

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const speechSource = readFileSync(new URL('../src/lib/speech.js', import.meta.url), 'utf8')

const listenSrc = appSource.slice(
  appSource.indexOf('function listen(mode, onResult'),
  appSource.indexOf('// The handler a resumed listen uses'),
)
const finalizeSrc = listenSrc.slice(
  listenSrc.indexOf('const finalize = () => {'),
  listenSrc.indexOf('// No stuck listen:'),
)
const onErrorSrc = listenSrc.slice(
  listenSrc.indexOf('recog.onerror = (event) => {'),
  listenSrc.indexOf('recog.onend = () => {'),
)
const onEndSrc = listenSrc.slice(listenSrc.indexOf('recog.onend = () => {'))
const saySrc = appSource.slice(
  appSource.indexOf('function say(text, langOverride, opts = {}) {'),
  appSource.indexOf('function sayAndEnd'),
)
const stopSrc = appSource.slice(
  appSource.indexOf('function stopListening(silent) {'),
  appSource.indexOf('// One consecutive-failure counter'),
)

// --- Constants. ---

test('session health: budgets are 3 silent restarts and an 8 s no-result window', () => {
  assert.equal(MAX_SILENT_RESTARTS, 3)
  assert.equal(NO_RESULT_FALLBACK_MS, 8000)
})

// --- Suspect 1+2: silent restarts are bounded, then the app speaks. ---

test('silentRestartDecision: restarts silently up to the budget, then speaks', () => {
  assert.equal(silentRestartDecision({ restarts: 0 }), 'restart')
  assert.equal(silentRestartDecision({ restarts: 1 }), 'restart')
  assert.equal(silentRestartDecision({ restarts: 2 }), 'restart')
  assert.equal(silentRestartDecision({ restarts: 3 }), 'speak')
  assert.equal(silentRestartDecision({ restarts: 4 }), 'speak')
  assert.equal(silentRestartDecision({ restarts: 99 }), 'speak')
})

test('session health: four silent ends in one turn give 3 restarts, then one spoken retry', () => {
  let restarts = 0
  const decisions = []
  for (let i = 0; i < 4; i++) {
    const d = silentRestartDecision({ restarts })
    decisions.push(d)
    if (d === 'restart') restarts += 1
  }
  assert.deepEqual(decisions, ['restart', 'restart', 'restart', 'speak'])
  assert.equal(restarts, 3)
})

test('session health: two budget-exhausted turns reach the fallback and end the loop', () => {
  // Each exhausted turn counts exactly one failure (the spoken retry).
  let fails = 0
  for (let turn = 0; turn < 2; turn++) {
    let restarts = 0
    while (silentRestartDecision({ restarts }) === 'restart') restarts += 1
    assert.equal(restarts, 3)
    fails += 1
  }
  assert.equal(fails, 2)
  assert.equal(resumeDecision({
    mode: 'dose', voiceFails: fails, state: LOOP_STATES.WAITING,
    speaking: false, hasRecog: false, listening: false, attempts: 0,
  }), 'end')
})

// --- Suspect 4: one-shot fallback decision. ---

test('shouldFallbackOneShot: continuous silence for the full window falls back', () => {
  assert.equal(shouldFallbackOneShot({ elapsedMs: 8000, heardAnything: false, oneShot: false, fallbackUsed: false }), true)
  assert.equal(shouldFallbackOneShot({ elapsedMs: 20000, heardAnything: false, oneShot: false, fallbackUsed: false }), true)
})

test('shouldFallbackOneShot: no fallback before the window, or once anything was heard', () => {
  assert.equal(shouldFallbackOneShot({ elapsedMs: 7999, heardAnything: false, oneShot: false, fallbackUsed: false }), false)
  assert.equal(shouldFallbackOneShot({ elapsedMs: 0, heardAnything: false, oneShot: false, fallbackUsed: false }), false)
  // Any result at all (even an interim) means the service delivers.
  assert.equal(shouldFallbackOneShot({ elapsedMs: 8000, heardAnything: true, oneShot: false, fallbackUsed: false }), false)
  assert.equal(shouldFallbackOneShot({ elapsedMs: 20000, heardAnything: true, oneShot: false, fallbackUsed: false }), false)
})

test('shouldFallbackOneShot: never twice per turn, never from a one-shot session', () => {
  assert.equal(shouldFallbackOneShot({ elapsedMs: 8000, heardAnything: false, oneShot: false, fallbackUsed: true }), false)
  assert.equal(shouldFallbackOneShot({ elapsedMs: 8000, heardAnything: false, oneShot: true, fallbackUsed: false }), false)
})

// --- Wiring: onend restarts silently before ever speaking. ---

test('wiring: onend consults the silent-restart budget before speaking', () => {
  assert.ok(onEndSrc.includes('silentRestartDecision({ restarts: silentRestartsRef.current })'))
  const decisionAt = onEndSrc.indexOf('silentRestartDecision')
  const restartAt = onEndSrc.indexOf("listen(mode, onResult, { ...opts, isRetry: true })", decisionAt)
  const speakAt = onEndSrc.indexOf("say(Ls('micGeneric'))", decisionAt)
  assert.ok(restartAt !== -1, 'onend restarts the listen silently')
  assert.ok(speakAt !== -1, 'onend still speaks after the budget is spent')
  assert.ok(restartAt < speakAt, 'silent restart comes before the spoken retry')
})

test('wiring: onend silent restart keeps the turn budgets (same turn, not a new one)', () => {
  assert.ok(onEndSrc.includes("listen(mode, onResult, { ...opts, isRetry: true })"))
})

// --- Wiring: onerror 'no-speech' restarts silently; hard errors still speak at once. ---

test('wiring: no-speech restarts silently within the budget, then speaks', () => {
  assert.ok(onErrorSrc.includes("err === 'no-speech'"))
  const noSpeechAt = onErrorSrc.indexOf("err === 'no-speech'")
  const decisionAt = onErrorSrc.indexOf('silentRestartDecision', noSpeechAt)
  const speakAt = onErrorSrc.indexOf("say(Ls('micGeneric'))", noSpeechAt)
  assert.ok(decisionAt !== -1 && decisionAt < speakAt, 'no-speech decides before speaking')
  assert.ok(onErrorSrc.includes("listen(mode, onResult, { ...opts, isRetry: true })"))
})

test('wiring: hard errors still speak immediately, never silently restart', () => {
  const hardAt = onErrorSrc.indexOf("err === 'not-allowed'")
  assert.ok(hardAt !== -1)
  assert.ok(onErrorSrc.includes("say(`${Ls('micDenied')} ${Ls('tapMicAgain')}`)"))
  // The no-speech branch is decided before the hard-error branch runs.
  assert.ok(onErrorSrc.indexOf("err === 'no-speech'") < hardAt)
})

// --- Wiring: one-shot fallback. ---

test('wiring: listen() runs one-shot when opts.oneShot is set', () => {
  assert.ok(listenSrc.includes('const oneShot = Boolean(opts.oneShot)'))
  // Continuous + interim stay the default (fix pass 8); one-shot only
  // overrides them for the fallback session.
  assert.ok(listenSrc.includes('recog.continuous = true'))
  assert.ok(listenSrc.includes('recog.interimResults = true'))
  assert.ok(listenSrc.includes('recog.continuous = false'))
  assert.ok(listenSrc.includes('recog.interimResults = false'))
})

test('wiring: the no-result timer falls back to one-shot for the same turn', () => {
  assert.ok(listenSrc.includes('NO_RESULT_FALLBACK_MS'))
  assert.ok(listenSrc.includes('shouldFallbackOneShot'))
  assert.ok(listenSrc.includes('listen(mode, onResult, { ...opts, isRetry: true, oneShot: true })'))
})

test('wiring: a one-shot session accepts its final result at once, no grace wait', () => {
  assert.ok(listenSrc.includes('if (oneShot && processedFinals > 0) { finalize(); return }'))
})

test('wiring: any result marks the turn heard, so the fallback cannot fire after it', () => {
  assert.ok(listenSrc.includes('if (e.results && e.results.length > 0) heardAnythingRef.current = true'))
})

test('wiring: the per-turn budgets reset only on a fresh listen, never on a retry', () => {
  // The retry budget keeps its exact one-line reset (fix pass 8 pins it);
  // the pass-9 budgets reset in the block right after it.
  assert.ok(listenSrc.includes('if (!opts.isRetry) turnRetryRef.current = false'))
  const resetAt = listenSrc.indexOf('if (!opts.isRetry) {')
  assert.ok(resetAt !== -1)
  const block = listenSrc.slice(resetAt, resetAt + 300)
  assert.ok(block.includes('silentRestartsRef.current = 0'))
  assert.ok(block.includes('oneShotFallbackUsedRef.current = false'))
  assert.ok(block.includes('heardAnythingRef.current = false'))
})

// --- Wiring: empty finalize re-arms the grace (suspect 3). ---

test('wiring: finalize with nothing heard re-arms the grace instead of returning silently', () => {
  assert.ok(finalizeSrc.includes('if (!full) { armGrace(); return }'))
})

test('wiring: a settled finalize clears the fallback timer', () => {
  assert.ok(finalizeSrc.includes('clearFallbackTimer()'))
})

test('wiring: the fallback timer is cleared with the session everywhere it can die', () => {
  assert.ok(stopSrc.includes('clearFallbackTimer()'))
  assert.ok(listenSrc.includes('clearFallbackTimer()'))
  assert.ok(onErrorSrc.includes('clearFallbackTimer()'))
  assert.ok(onEndSrc.includes('clearFallbackTimer()'))
})

test('wiring: the 20 s stuck-listen timer still bounds every session', () => {
  assert.ok(listenSrc.includes('}, 20000)'))
})

// --- Regressions: pass-8 behaviours still hold. ---

test('regression: the quiet-grace for slow speakers is still 1.5 s', () => {
  assert.equal(GRACE_MS, 1500)
  assert.ok(listenSrc.includes('armGrace()'))
})

test('regression: one unparseable turn still gets exactly one continuation/cross retry', () => {
  assert.equal(decideRetryKind('मुझे बुखार है', 'en'), 'cross')
  assert.equal(decideRetryKind('I took the BP', 'en'), 'continue')
  assert.ok(finalizeSrc.includes('decideRetryKind(full, langRef.current)'))
  assert.ok(finalizeSrc.includes('retryLang: other'))
})

test('regression: the fail counter still resets only on a handled turn', () => {
  assert.equal(turnFailsAfter({ handled: true, failsBefore: 1, failsAfter: 1 }), 0)
  assert.equal(turnFailsAfter({ handled: false, failsBefore: 1, failsAfter: 1 }), 1)
})

test('regression: terminal answers still end the loop', () => {
  assert.ok(saySrc.includes('opts.endLoop'))
  assert.ok(saySrc.includes("loopEvent({ type: 'stop' })"))
  assert.ok(appSource.includes('function sayAndEnd('))
})

test('regression: mode-switch abandonment still stands', () => {
  assert.ok(appSource.includes('abandonPending()'))
  assert.ok(STRINGS.hi.switchLeaving && STRINGS.en.switchLeaving)
})

test('regression: one locked voice per language still stands', () => {
  assert.ok(speechSource.includes('function resolveVoice'))
  assert.ok(speechSource.includes('LOCKED at first use'))
})

test('regression: the sorry lines the silent path replaces still exist for the spent budget', () => {
  assert.ok(STRINGS.hi.micGeneric && STRINGS.en.micGeneric)
  assert.ok(STRINGS.hi.tapMicAgain && STRINGS.en.tapMicAgain)
})
