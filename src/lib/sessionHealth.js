// ---------- Session health (fix pass 9, trimmed by fix pass 10) ----------
// Fix pass 8 made listen() continuous + interim so a slow speaker is
// not cut off mid-sentence — but on the user's device the continuous
// session kept ending (or erroring 'no-speech') with NO result at all,
// and every such end spoke "Sorry, I did not hear your voice. Please
// speak again" and restarted — so the app showed "listening" and said
// "speak again" while he was talking. The pass-7 one-shot session
// never hit this: its result arrived before the session ended, so the
// silent-end path was rare.
//
// Fix pass 9's answer was a silent restart (below) plus an 8 s
// no-result fallback to one-shot — but the fallback could never fire:
// every silent restart re-armed its timer, so the 8 s clock restarted
// each time, and each restart discarded any interim fragment — no
// session lived long enough to produce a result. Fix pass 10 makes
// one-shot the DEFAULT listen mode (the pass-7 behaviour, proven on
// the user's device) and deletes the fallback outright. The silent
// restart stays and is correct for one-shot: a session that ends with
// no result restarts silently (bounded), and only when the budget is
// spent may the app speak the retry.

/** Silent restarts allowed per turn before the app may speak a retry. */
export const MAX_SILENT_RESTARTS = 3

/**
 * 'restart' — silently open a fresh session for the same turn;
 * 'speak' — budget spent, the caller may speak the retry and count a failure.
 * A silent restart is not a failure: nothing was said to the user, the
 * mic just quietly re-opened, so it does not touch the failure counter.
 */
export function silentRestartDecision({ restarts }) {
  return restarts < MAX_SILENT_RESTARTS ? 'restart' : 'speak'
}
