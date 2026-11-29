import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { silentRestartDecision, MAX_SILENT_RESTARTS } from '../src/lib/sessionHealth.js'
import { decideRetryKind } from '../src/lib/retry.js'

// Fix pass 10 (29 Nov): the mic STILL did not hear the user after
// fix pass 9. Root cause, verified in the code: the 8 s no-result
// fallback could never fire — every silent restart (onend / onerror
// 'no-speech' with no result) called listen() again, and listen()
// cleared and re-armed the fallback timer, so the 8 s clock restarted
// each time. Worse, each restart created fresh per-session closures,
// discarding any interim fragment, and no session ever lived long
// enough to produce a final result. The 3 silent restarts were spent,
// micGeneric spoke, the loop resumed, and the cycle repeated.
//
// Fix: one-shot is the DEFAULT listen mode again (the pass-7
// behaviour, proven on the user's device). The dead 8 s fallback
// timer and its machinery are deleted. The silent-restart path stays
// and is correct for one-shot. Everything else is preserved: the
// continuation / cross-language retry, the Q&A layer, the voice lock,
// loop-end, switch abandonment, the parsers, the 20 s timer, the
// pass-7 add-med escalation. No mic exists headlessly, so the pure
// decision logic and the session state machine are tested, and the
// wiring is verified by reading the code paths.

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const sessionHealthSource = readFileSync(new URL('../src/lib/sessionHealth.js', import.meta.url), 'utf8')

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

// --- 1. One-shot is the default mode. ---

test('one-shot is the default: continuous and interimResults are off, unconditionally', () => {
  assert.ok(listenSrc.includes('recog.continuous = false'))
  assert.ok(listenSrc.includes('recog.interimResults = false'))
  assert.ok(!listenSrc.includes('recog.continuous = true'), 'no continuous session anywhere in listen()')
  assert.ok(!listenSrc.includes('recog.interimResults = true'), 'no interim results anywhere in listen()')
  assert.ok(!listenSrc.includes('const oneShot = Boolean(opts.oneShot)'), 'no opts.oneShot branch left')
})

test('one-shot default: the recognition language and alternatives are unchanged', () => {
  assert.ok(listenSrc.includes('recog.lang = recogLang'))
  assert.ok(listenSrc.includes('recog.maxAlternatives = 3'))
})

// --- 2. A final result finalizes the turn immediately. ---

test('a final result finalizes the turn at once, with no grace wait', () => {
  assert.ok(listenSrc.includes('if (processedFinals > 0) { finalize(); return }'))
})

test('finalize still joins the final segments and runs the same handler', () => {
  assert.ok(finalizeSrc.includes('const combined = [...finalParts, latestInterim]'))
  assert.ok(finalizeSrc.includes('const handled = onResult(full)'))
  assert.ok(finalizeSrc.includes('if (handled !== false) return'))
})

// --- 3. A session ending with no result restarts silently, then speaks. ---

test('silent restarts are bounded at 3 per turn, then the app speaks', () => {
  assert.equal(MAX_SILENT_RESTARTS, 3)
  const decisions = []
  let restarts = 0
  for (let i = 0; i < 4; i++) {
    const d = silentRestartDecision({ restarts })
    decisions.push(d)
    if (d === 'restart') restarts += 1
  }
  assert.deepEqual(decisions, ['restart', 'restart', 'restart', 'speak'])
  assert.equal(restarts, 3)
})

test('onend: a no-result session restarts silently before ever speaking', () => {
  assert.ok(onEndSrc.includes('silentRestartDecision({ restarts: silentRestartsRef.current })'))
  const decisionAt = onEndSrc.indexOf('silentRestartDecision')
  const restartAt = onEndSrc.indexOf("listen(mode, onResult, { ...opts, isRetry: true })", decisionAt)
  const speakAt = onEndSrc.indexOf("say(Ls('micGeneric'))", decisionAt)
  assert.ok(restartAt !== -1, 'onend restarts the listen silently')
  assert.ok(speakAt !== -1, 'onend still speaks after the budget is spent')
  assert.ok(restartAt < speakAt, 'silent restart comes before the spoken retry')
})

test("onerror: 'no-speech' restarts silently within the budget, then speaks", () => {
  const noSpeechAt = onErrorSrc.indexOf("err === 'no-speech'")
  assert.ok(noSpeechAt !== -1)
  const decisionAt = onErrorSrc.indexOf('silentRestartDecision', noSpeechAt)
  const speakAt = onErrorSrc.indexOf("say(Ls('micGeneric'))", noSpeechAt)
  assert.ok(decisionAt !== -1 && decisionAt < speakAt, 'no-speech decides before speaking')
  assert.ok(onErrorSrc.includes("listen(mode, onResult, { ...opts, isRetry: true })"))
})

test('a silent restart is the same turn continuing: the budget resets only on a fresh listen', () => {
  assert.ok(listenSrc.includes('if (!opts.isRetry) turnRetryRef.current = false'))
  const resetAt = listenSrc.indexOf('if (!opts.isRetry) {')
  assert.ok(resetAt !== -1)
  const block = listenSrc.slice(resetAt, resetAt + 300)
  assert.ok(block.includes('silentRestartsRef.current = 0'))
})

// --- 4. Continuation and cross-language retry still work from finalize(). ---

test('finalize still offers exactly one continuation or cross-language retry', () => {
  assert.equal(decideRetryKind('मुझे बुखार है', 'en'), 'cross')
  assert.equal(decideRetryKind('I took the BP', 'en'), 'continue')
  assert.ok(finalizeSrc.includes('decideRetryKind(full, langRef.current)'))
  assert.ok(finalizeSrc.includes('retryLang: other'))
  assert.ok(finalizeSrc.includes('accumulateWith: full'))
  assert.ok(finalizeSrc.includes('if (turnRetryRef.current) {'))
})

test('finalize with nothing heard still re-arms the grace instead of returning silently', () => {
  assert.ok(finalizeSrc.includes('if (!full) { armGrace(); return }'))
})

// --- 5. The fallback timer is gone. ---

test('no fallback timer is set for a fresh listen', () => {
  assert.ok(!listenSrc.includes('fallbackTimerRef'), 'no fallback timer ref in listen()')
  assert.ok(!listenSrc.includes('NO_RESULT_FALLBACK_MS'), 'no 8 s fallback window in listen()')
  assert.ok(!listenSrc.includes('shouldFallbackOneShot'), 'no fallback decision in listen()')
  assert.ok(!listenSrc.includes('clearFallbackTimer'), 'no fallback timer cleanup in listen()')
  assert.ok(!appSource.includes('fallbackTimerRef'), 'no fallback timer ref anywhere in the app')
  assert.ok(!appSource.includes('shouldFallbackOneShot'), 'no fallback helper referenced anywhere')
  assert.ok(!appSource.includes('NO_RESULT_FALLBACK_MS'), 'no fallback constant anywhere in the app')
  assert.ok(!appSource.includes('clearFallbackTimer'), 'no fallback timer cleanup anywhere in the app')
  assert.ok(!appSource.includes('oneShotFallbackUsedRef'), 'no fallback-used ref anywhere in the app')
  assert.ok(!appSource.includes('heardAnythingRef'), 'no heard-anything ref anywhere in the app')
})

test('sessionHealth no longer exports the fallback helper', () => {
  assert.ok(!sessionHealthSource.includes('shouldFallbackOneShot'))
  assert.ok(!sessionHealthSource.includes('NO_RESULT_FALLBACK_MS'))
  assert.ok(sessionHealthSource.includes('export function silentRestartDecision'))
  assert.ok(sessionHealthSource.includes('MAX_SILENT_RESTARTS = 3'))
})

// --- Regressions: the 20 s timer and the pass-7 escalation still bound the turn. ---

test('the 20 s stuck-listen timer still bounds every session', () => {
  assert.ok(listenSrc.includes('}, 20000)'))
})

test('the pass-7 add-med time escalation still stands', () => {
  assert.ok(appSource.includes('addMedTimeFailsRef'))
  assert.ok(appSource.includes('addMedConfirm'))
})
