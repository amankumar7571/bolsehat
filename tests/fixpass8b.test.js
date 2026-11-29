import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loopNext, LOOP_STATES, resumeDecision, turnFailsAfter } from '../src/lib/loop.js'
import { speak, voiceStatus, warmVoices, __resetVoiceCacheForTests } from '../src/lib/speech.js'

// Fix pass 8b (29 Nov): three more live-test bugs.
// (4) "Running in loop after communication done" — after a flow
//     reached a terminal success nothing ended the loop: TTS-end
//     resumed the mic forever, and setVoiceFails(0) on every bare
//     result let background noise keep the failure counter at 0, so
//     it never reached 2 either. Now terminal answers end the loop,
//     and the counter resets only on a turn the flow actually handled.
// (5) "Voices are changing in same task, three or four types" — the
//     voice was re-picked on every voiceschanged event and on every
//     speak() that had not searched yet. Now one voice per language
//     is locked at first use for the whole session.
// (6) "Some sentences are high pitch, some are low pitch" — same root
//     cause as (5): different voices have different natural pitches,
//     and pitch/rate were already fixed (1 / 0.9) on every utterance.
//     The voice lock is the fix; the tests pin voice + pitch + rate.

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const speechSource = readFileSync(new URL('../src/lib/speech.js', import.meta.url), 'utf8')

// --- Bug 4: fail accounting is reset only on a handled turn. ---

test('turnFailsAfter: a clean handled turn resets to 0', () => {
  assert.equal(turnFailsAfter({ handled: true, failsBefore: 1, failsAfter: 1 }), 0)
  assert.equal(turnFailsAfter({ handled: true, failsBefore: 0, failsAfter: 0 }), 0)
})

test('turnFailsAfter: a handled turn that registered a failure keeps it', () => {
  // A yes/no re-ask: handled, but the handler counted a failure.
  assert.equal(turnFailsAfter({ handled: true, failsBefore: 0, failsAfter: 1 }), 1)
  assert.equal(turnFailsAfter({ handled: true, failsBefore: 1, failsAfter: 2 }), 2)
})

test('turnFailsAfter: an unhandled turn leaves the count untouched', () => {
  assert.equal(turnFailsAfter({ handled: false, failsBefore: 0, failsAfter: 0 }), 0)
  assert.equal(turnFailsAfter({ handled: false, failsBefore: 1, failsAfter: 1 }), 1)
})

test('loop: two unhandled turns in a row reach the fallback and end the loop', () => {
  // Turn 1 unhandled: no reset, +1 fail at the sorry. Turn 2 the same.
  let fails = 0
  fails = turnFailsAfter({ handled: false, failsBefore: fails, failsAfter: fails })
  fails += 1
  assert.equal(fails, 1)
  fails = turnFailsAfter({ handled: false, failsBefore: fails, failsAfter: fails })
  fails += 1
  assert.equal(fails, 2)
  assert.equal(resumeDecision({
    mode: 'dose', voiceFails: fails, state: LOOP_STATES.WAITING,
    speaking: false, hasRecog: false, listening: false, attempts: 0,
  }), 'end')
})

test('loop: an ended loop stays ended — TTS end from idle never restarts it', () => {
  assert.deepEqual(loopNext(LOOP_STATES.IDLE, { type: 'ttsEnd' }), { state: LOOP_STATES.IDLE, action: 'none' })
  assert.deepEqual(loopNext(LOOP_STATES.SPEAKING, { type: 'stop' }), { state: LOOP_STATES.IDLE, action: 'none' })
  assert.deepEqual(loopNext(LOOP_STATES.WAITING, { type: 'stop' }), { state: LOOP_STATES.IDLE, action: 'none' })
  assert.equal(resumeDecision({
    mode: null, voiceFails: 0, state: LOOP_STATES.IDLE,
    speaking: false, hasRecog: false, listening: false, attempts: 0,
  }), 'none')
})

test('loop: a mid-flow pending confirm still keeps the loop live', () => {
  // TTS end while speaking (a question was just asked) resumes listening.
  assert.deepEqual(
    loopNext(LOOP_STATES.SPEAKING, { type: 'ttsEnd' }),
    { state: LOOP_STATES.WAITING, action: 'restart-listen' },
  )
})

// --- Bug 4: terminal answers end the loop (structural — App.jsx). ---

test('terminal: a logged dose ends the loop', () => {
  assert.ok(appSource.includes("sayAndEnd(wasTap ? L('tapDoseLogged'"), 'doseLogged/tapDoseLogged must end the loop')
  assert.ok(appSource.includes("sayAndEnd(L('doseAlreadyTaken'"), 'doseAlreadyTaken must end the loop')
  assert.ok(appSource.includes("sayAndEnd(L('saveFailDose'))"), 'a failed save is terminal too')
})

test('terminal: all-done / no-meds answers end the loop', () => {
  assert.ok(appSource.includes("sayAndEnd(L('allDosesDone'))"), 'allDosesDone must end the loop')
  assert.ok(appSource.includes("sayAndEnd(L('noMedsSpoken'))"), 'noMedsSpoken must end the loop')
  assert.ok(appSource.includes("sayAndEnd(L('allDoneCongrats'))"), 'allDoneCongrats must end the loop')
})

test('terminal: symptom saved and check-in recorded end the loop', () => {
  assert.ok(appSource.includes("sayAndEnd(L('symptomSaved'))"), 'symptomSaved must end the loop')
  assert.ok(appSource.includes("sayAndEnd(L('symptomSavedRed'))"), 'symptomSavedRed must end the loop')
  assert.ok(appSource.includes('sayAndEnd(moodAckFor(lang, mood))'), 'the check-in ack must end the loop')
})

test('terminal: medicine added (or refused) ends the loop', () => {
  assert.ok(appSource.includes("sayAndEnd(L('addMedAdded'"), 'addMedAdded must end the loop')
  assert.ok(appSource.includes("sayAndEnd(L('addMedNo'))"), 'addMedNo must end the loop')
  assert.ok(appSource.includes("sayAndEnd(L('addMedExists'"), 'addMedExists must end the loop')
  assert.ok(appSource.includes("sayAndEnd(L('addMedInvalidTime'))"), 'addMedInvalidTime must end the loop')
  // The 50-cap keeps plain say(): fixpass6 pins the literal
  // say(L('addMedCap'...)) ("the cap must be spoken, not silent").
  // It is a refusal, not a completed add, and the resumed loop there
  // is bounded by the 20 s timer / fail budget.
  assert.ok(appSource.includes("say(L('addMedCap', { max: 50 }))"), 'the cap must still be spoken')
})

test('terminal: a declined confirm with no re-ask ends the loop', () => {
  // tapConfirmNo ("Okay, not recorded.") invites nothing — unlike
  // doseConfirmNo / symptomConfirmNo, which ask the user to speak again.
  assert.equal((appSource.match(/sayAndEnd\(L\('tapConfirmNo'\)\)/g) || []).length, 2, 'check-in cancel + tap-dose no')
})

test('terminal: mid-flow questions and re-asks stay live', () => {
  for (const key of ['doseConfirmAsk', 'addMedConfirm', 'symptomConfirm', 'doseConfirmNo', 'symptomConfirmNo', 'remainingList', 'addMedAskTime', 'doseWhichOne']) {
    assert.ok(!appSource.includes(`sayAndEnd(L('${key}'`), `${key} must keep the mic live`)
  }
})

test('terminal: sayAndEnd ends the loop on TTS end instead of resuming', () => {
  assert.ok(appSource.includes('function sayAndEnd(text, langOverride)'), 'sayAndEnd must exist')
  assert.ok(appSource.includes("say(text, langOverride, { endLoop: true })"), 'sayAndEnd must pass endLoop')
  const sayFn = appSource.slice(appSource.indexOf('function say(text, langOverride'), appSource.indexOf('function createAlert'))
  assert.ok(sayFn.includes('if (opts.endLoop)'), 'say must branch on endLoop')
  assert.ok(sayFn.includes("loopEvent({ type: 'stop' })"), 'endLoop must stop the loop')
})

test('fail accounting: finalize resets only on a handled turn', () => {
  const fn = appSource.slice(appSource.indexOf('const finalize = () => {'), appSource.indexOf('recog.onerror = '))
  assert.ok(!fn.includes('setVoiceFails(0)'), 'finalize must not reset on any bare result')
  assert.ok(fn.includes('applyTurnFails(true, failsBefore)'), 'handled turns apply the turn accounting')
  assert.ok(fn.includes('const failsBefore = voiceFailsRef.current'), 'the turn snapshots the counter first')
  const reg = appSource.slice(appSource.indexOf('function registerVoiceFail()'), appSource.indexOf('function resetVoiceFails()'))
  assert.ok(reg.includes('voiceFailsRef.current += 1'), 'registerVoiceFail must bump the ref synchronously')
})

// --- Bugs 5+6: one locked voice per language (speech.js with mocks). ---

let voiceList = []
let listeners = {}
let lastUtterance = null
const originalWindow = globalThis.window
const originalSSU = globalThis.SpeechSynthesisUtterance

const hiA = { name: 'Voice A', lang: 'hi-IN' }
const hiB = { name: 'Voice B', lang: 'hi-IN' }
const hiGoogle = { name: 'Google हिन्दी', lang: 'hi-IN' }
const enE = { name: 'Voice E', lang: 'en-IN' }

function setupMocks(voices) {
  voiceList = voices
  listeners = {}
  lastUtterance = null
  __resetVoiceCacheForTests()
  globalThis.window = {
    speechSynthesis: {
      cancel: () => { if (lastUtterance && lastUtterance.onend) lastUtterance.onend() },
      getVoices: () => voiceList,
      speak: (u) => { lastUtterance = u },
      addEventListener: (ev, fn) => { listeners[ev] = fn },
      removeEventListener: (ev) => { delete listeners[ev] },
    },
  }
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text
      this.lang = ''
      this.rate = 1
      this.pitch = 1
      this.voice = undefined
      this.onstart = null
      this.onend = null
      this.onerror = null
    }
  }
}

function teardownMocks(t) {
  t.mock.timers.reset()
  globalThis.window = originalWindow
  globalThis.SpeechSynthesisUtterance = originalSSU
  lastUtterance = null
}

function fireVoicesChanged() {
  if (listeners.voiceschanged) listeners.voiceschanged()
}

test('voice freeze: first pick survives a voiceschanged reload with a different order', (t) => {
  setupMocks([hiA, hiB])
  t.mock.timers.enable({ apis: ['setTimeout'] })
  warmVoices()
  speak('पहली बात', 'hi')
  assert.equal(lastUtterance.voice, hiA)
  assert.equal(lastUtterance.pitch, 1)
  assert.equal(lastUtterance.rate, 0.9)

  // Voices arrive in a different order and voiceschanged fires.
  voiceList = [hiB, hiA]
  fireVoicesChanged()
  speak('दूसरी बात', 'hi')
  assert.equal(lastUtterance.voice, hiA, 'the locked voice must not change')
  assert.equal(lastUtterance.pitch, 1)
  assert.equal(lastUtterance.rate, 0.9)

  t.mock.timers.tick(30000)
  teardownMocks(t)
})

test('voice freeze: a Google voice is preferred over the first match', (t) => {
  setupMocks([hiB, hiGoogle])
  t.mock.timers.enable({ apis: ['setTimeout'] })
  speak('नमस्ते', 'hi')
  assert.equal(lastUtterance.voice, hiGoogle)
  t.mock.timers.tick(30000)
  teardownMocks(t)
})

test('voice freeze: no matching voice locks the browser default, even when a voice arrives later', (t) => {
  setupMocks([])
  t.mock.timers.enable({ apis: ['setTimeout'] })
  warmVoices()
  speak('पहली बात', 'hi')
  assert.equal(lastUtterance.voice, undefined, 'no voice: the browser default speaks')
  assert.equal(voiceStatus('hi'), 'fallback')

  // A Hindi voice arrives later — the session must not switch to it.
  voiceList = [hiA]
  fireVoicesChanged()
  speak('दूसरी बात', 'hi')
  assert.equal(lastUtterance.voice, undefined, 'the locked default must not change')
  assert.equal(voiceStatus('hi'), 'fallback')

  t.mock.timers.tick(30000)
  teardownMocks(t)
})

test('voice freeze: a language toggle and back keeps the same voice', (t) => {
  setupMocks([hiA, hiB, enE])
  t.mock.timers.enable({ apis: ['setTimeout'] })
  speak('पहली बात', 'hi')
  assert.equal(lastUtterance.voice, hiA)
  speak('Hello', 'en')
  assert.equal(lastUtterance.voice, enE)
  assert.equal(lastUtterance.pitch, 1)
  assert.equal(lastUtterance.rate, 0.9)
  // Back to Hindi after English: the same Hindi voice, same pitch/rate.
  voiceList = [hiB, hiA, enE]
  fireVoicesChanged()
  speak('फिर से', 'hi')
  assert.equal(lastUtterance.voice, hiA)
  assert.equal(lastUtterance.pitch, 1)
  assert.equal(lastUtterance.rate, 0.9)

  t.mock.timers.tick(30000)
  teardownMocks(t)
})

test('voice freeze: warm-up may still fill an unlocked slot before first use', (t) => {
  setupMocks([hiB])
  t.mock.timers.enable({ apis: ['setTimeout'] })
  warmVoices()
  // A Google voice arrives before anything was spoken: the warm-up
  // re-fill may use it — no utterance has happened yet, so nothing
  // was heard switching.
  voiceList = [hiGoogle, hiB]
  fireVoicesChanged()
  speak('नमस्ते', 'hi')
  assert.equal(lastUtterance.voice, hiGoogle)
  t.mock.timers.tick(30000)
  teardownMocks(t)
})

test('voice freeze: the warm-up loader never overwrites a locked voice', () => {
  assert.ok(speechSource.includes('if (!voiceLocked.hi)'), 'warm-up must skip locked slots')
  assert.ok(speechSource.includes('voiceLocked[key] = true'), 'speak must lock the voice')
  assert.ok(speechSource.includes('resolveVoice(key)'), 'speak must resolve through the lock')
})
