import test from 'node:test'
import assert from 'node:assert/strict'
import { loopNext, LOOP_STATES } from '../src/lib/loop.js'

// The auto-listen loop is a pure state machine: idle → listening →
// speaking → waiting → (restart) → listening. These tests pin the
// decisions App.jsx drives through loopStateRef.

test('listening restarts after TTS ends', () => {
  let s = LOOP_STATES.IDLE
  s = loopNext(s, { type: 'start' }).state
  assert.equal(s, LOOP_STATES.LISTENING)
  s = loopNext(s, { type: 'heard' }).state
  assert.equal(s, LOOP_STATES.SPEAKING)
  const next = loopNext(s, { type: 'ttsEnd' })
  assert.equal(next.state, LOOP_STATES.WAITING)
  assert.equal(next.action, 'restart-listen')
  // A second utterance ending while waiting (e.g. a reminder cut in)
  // must also restart — otherwise the loop dies mid-conversation.
  const again = loopNext(next.state, { type: 'ttsEnd' })
  assert.equal(again.action, 'restart-listen')
})

test('does not restart while speaking', () => {
  // A ttsEnd from a state that never spoke (listening/idle) restarts nothing.
  assert.equal(loopNext(LOOP_STATES.LISTENING, { type: 'ttsEnd' }).action, 'none')
  assert.equal(loopNext(LOOP_STATES.IDLE, { type: 'ttsEnd' }).action, 'none')
})

test('does not restart after a mic-denied (hard) error', () => {
  const next = loopNext(LOOP_STATES.LISTENING, { type: 'error', kind: 'hard' })
  assert.equal(next.state, LOOP_STATES.IDLE)
  assert.equal(next.action, 'show-tap-again')
  // A later ttsEnd (the error message finishing) must not revive it.
  assert.equal(loopNext(next.state, { type: 'ttsEnd' }).action, 'none')
})

test('a soft error lets the loop resume after the retry is spoken', () => {
  const err = loopNext(LOOP_STATES.LISTENING, { type: 'error', kind: 'soft' })
  assert.equal(err.state, LOOP_STATES.SPEAKING)
  assert.equal(err.action, 'none')
  const end = loopNext(err.state, { type: 'ttsEnd' })
  assert.equal(end.action, 'restart-listen')
})

test('stops on user Stop from any state', () => {
  // The 20-second silence timeout also sends {type:'stop'}.
  for (const state of Object.values(LOOP_STATES)) {
    const next = loopNext(state, { type: 'stop' })
    assert.equal(next.state, LOOP_STATES.IDLE)
    assert.equal(next.action, 'none')
  }
})

test('start is idempotent while already listening', () => {
  const next = loopNext(LOOP_STATES.LISTENING, { type: 'start' })
  assert.equal(next.state, LOOP_STATES.LISTENING)
  assert.equal(next.action, 'none')
})

test('unknown event is a no-op', () => {
  const next = loopNext(LOOP_STATES.LISTENING, { type: 'bogus' })
  assert.equal(next.state, LOOP_STATES.LISTENING)
  assert.equal(next.action, 'none')
})

import { resumeDecision, RESUME_MAX_ATTEMPTS } from '../src/lib/loop.js'

const base = { mode: 'chat', voiceFails: 0, state: LOOP_STATES.WAITING, speaking: false, hasRecog: false, listening: false, attempts: 0 }

test('resume decision: stale recognition blocks resume', () => {
  assert.equal(resumeDecision({ ...base, hasRecog: true }), 'retry')
})

test('resume decision: retry is bounded', () => {
  assert.equal(resumeDecision({ ...base, speaking: true, attempts: RESUME_MAX_ATTEMPTS - 1 }), 'retry')
  assert.equal(resumeDecision({ ...base, speaking: true, attempts: RESUME_MAX_ATTEMPTS }), 'end-message')
})

test('resume decision: busy states return retry', () => {
  assert.equal(resumeDecision({ ...base, speaking: true }), 'retry')
  assert.equal(resumeDecision({ ...base, listening: true }), 'retry')
})

test('resume decision: all clear returns listen', () => {
  assert.equal(resumeDecision(base), 'listen')
})

test('resume decision: null mode returns none', () => {
  assert.equal(resumeDecision({ ...base, mode: null }), 'none')
})

test('resume decision: incorrect state or high fails returns end', () => {
  assert.equal(resumeDecision({ ...base, state: LOOP_STATES.LISTENING }), 'end')
  assert.equal(resumeDecision({ ...base, voiceFails: 2 }), 'end')
})
