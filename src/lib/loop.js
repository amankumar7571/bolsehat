// ---------- Auto-listen loop: pure state machine ----------
// The voice conversation is a loop, not one-shot: after the app finishes
// speaking a reply, it listens again for the next turn — until the user
// taps Stop, a silence timeout fires, or a hard mic error occurs.
// This module is the whole decision logic, kept pure so it is unit-testable
// (tests/loop.test.js). App.jsx drives it through loopStateRef + loopEvent.
//
// States: idle → listening → speaking → waiting → (restart) → listening…
//   idle: no conversation running.
//   listening: recognition is live, waiting for the user to speak.
//   speaking: the app is speaking a reply (TTS); never restart listening.
//   waiting: TTS ended and the loop is live — the app resumes listening
//     after a short delay (so it does not hear its own speaker output).
// Actions: 'restart-listen' (resume after TTS), 'none'. A hard error
// ends the loop silently — the spoken error message itself tells the
// user to tap the mic again, so there is no separate tap-again action
// (the old one was dead: no App.jsx call site ever consumed it).

export const LOOP_STATES = {
  IDLE: 'idle',
  LISTENING: 'listening',
  SPEAKING: 'speaking',
  WAITING: 'waiting',
}

export const RESUME_MAX_ATTEMPTS = 6

/**
 * Pure transition: (state, event) → { state, action }.
 * Events: {type:'start'} (mic tapped / resume timer fired),
 * {type:'heard'} (a transcript arrived), {type:'ttsEnd'},
 * {type:'stop'} (user tapped Stop), {type:'error', kind:'hard'|'soft'}.
 * The 20-second silence timeout in App.jsx calls stopListening(true),
 * which sends {type:'stop'}.
 * Hard errors are mic-denied / service-not-allowed / audio-capture:
 * the loop ends. Soft errors (no-speech, network, generic) let the app
 * speak a retry and then resume from ttsEnd.
 */
export function loopNext(state, event) {
  switch (event.type) {
    case 'start':
      if (state === LOOP_STATES.LISTENING) return { state, action: 'none' }
      return { state: LOOP_STATES.LISTENING, action: 'none' }
    case 'heard':
      if (state !== LOOP_STATES.LISTENING) return { state, action: 'none' }
      return { state: LOOP_STATES.SPEAKING, action: 'none' }
    case 'ttsEnd':
      // The ONLY restart trigger: a TTS utterance finished while the loop
      // was live. WAITING counts too: a second utterance (e.g. a reminder
      // that cut in) ending must also resume the loop. Never restart from
      // idle, and never while still speaking.
      if (state === LOOP_STATES.SPEAKING || state === LOOP_STATES.WAITING) {
        return { state: LOOP_STATES.WAITING, action: 'restart-listen' }
      }
      return { state, action: 'none' }
    case 'stop':
      return { state: LOOP_STATES.IDLE, action: 'none' }
    case 'error': {
      if (state !== LOOP_STATES.LISTENING) return { state, action: 'none' }
      if (event.kind === 'hard') return { state: LOOP_STATES.IDLE, action: 'none' }
      // Soft error: the app speaks a retry; ttsEnd then resumes the loop.
      return { state: LOOP_STATES.SPEAKING, action: 'none' }
    }
    default:
      return { state, action: 'none' }
  }
}

/**
 * Logic for the tryResume loop in App.jsx.
 * Encodes whether to start the microphone, wait/retry, or stop.
 * Returns:
 * - 'none': no loop mode active (do nothing).
 * - 'end': end loop silently (max failures or wrong state).
 * - 'retry': hardware/TTS busy; wait and try again.
 * - 'end-message': retry budget exhausted; end and notify user.
 * - 'listen': safe to invoke listen().
 */
export function resumeDecision({ mode, voiceFails, state, speaking, hasRecog, listening, attempts }) {
  if (!mode) return 'none'
  if (voiceFails >= 2 || state !== LOOP_STATES.WAITING) return 'end'
  if (speaking || hasRecog || listening) {
    return attempts < RESUME_MAX_ATTEMPTS ? 'retry' : 'end-message'
  }
  return 'listen'
}
