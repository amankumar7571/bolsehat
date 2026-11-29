// ---------- Session health (fix pass 9) ----------
// Fix pass 8 made listen() continuous + interim so a slow speaker is
// not cut off mid-sentence — but on the user's device the continuous
// session kept ending (or erroring 'no-speech') with NO result at all,
// and every such end spoke "Sorry, I did not hear your voice. Please
// speak again" and restarted — so the app showed "listening" and said
// "speak again" while he was talking. The pass-7 one-shot session
// never hit this: its result arrived before the session ended, so the
// silent-end path was rare. In continuous mode Chrome ends sessions
// on its own (pauses, service timeouts), and that rare path became
// the hot path.
//
// The fix is threefold, all pure and unit-tested here:
//   1. A session that ends/errors with NO result restarts SILENTLY
//      (bounded: at most MAX_SILENT_RESTARTS per turn). Only when the
//      budget is spent may the app speak the retry and count a failure.
//   2. A finalize with nothing heard yet re-arms the grace instead of
//      returning silently (App.jsx; the decision is just "re-arm").
//   3. A continuous session that produces NO result at all within
//      NO_RESULT_FALLBACK_MS falls back to a one-shot session for the
//      same turn (the pass-7 behaviour, proven on the user's device).

/** Silent restarts allowed per turn before the app may speak a retry. */
export const MAX_SILENT_RESTARTS = 3

/** Time a continuous session may go with no result before the one-shot fallback. */
export const NO_RESULT_FALLBACK_MS = 8000

/**
 * 'restart' — silently open a fresh session for the same turn;
 * 'speak' — budget spent, the caller may speak the retry and count a failure.
 * A silent restart is not a failure: nothing was said to the user, the
 * mic just quietly re-opened, so it does not touch the failure counter.
 */
export function silentRestartDecision({ restarts }) {
  return restarts < MAX_SILENT_RESTARTS ? 'restart' : 'speak'
}

/**
 * True when a continuous session should fall back to one-shot for the
 * same turn: nothing heard at all within the window, and the fallback
 * has not been used yet this turn. Heard ANY result (interim or final)
 * means the service is delivering, so no fallback. The fallback is the
 * same turn, not an extra retry — it must not reset the turn's budgets.
 */
export function shouldFallbackOneShot({ elapsedMs, heardAnything, oneShot, fallbackUsed }) {
  if (oneShot || fallbackUsed || heardAnything) return false
  return elapsedMs >= NO_RESULT_FALLBACK_MS
}
