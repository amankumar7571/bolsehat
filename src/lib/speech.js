// ---------- Speech helpers (Web Speech API, hi-IN + en-IN) ----------
// Voice runs in Chrome/Edge, ONLINE: Chrome's SpeechRecognition sends audio
// to Google's speech service. It does not work offline (error "network")
// and is not available in Firefox. TTS (speechSynthesis) works in all
// modern browsers. No API keys, no backend, no network calls of our own.

export const SR = typeof window !== 'undefined'
  ? window.SpeechRecognition || window.webkitSpeechRecognition
  : undefined
export const srSupported = Boolean(SR)

// --- Cached voices, one per language, LOCKED at first use (fix pass 8b).
// Chrome's getVoices() loads lazily and its order can change, and the
// 'voiceschanged' event can fire repeatedly — re-picking on every event
// made one task speak in three or four different voices (and, since
// voices differ in natural pitch, jump between high and low pitch).
// So each language's voice is decided exactly once: the first speak()
// in that language locks it — a matching voice, or the browser default
// when none exists (locked as null, never re-decided, so the app never
// alternates between a picked voice and the default). The warm-up
// loader below may only fill slots that are not locked yet, so voices
// that arrive before the first utterance are still used. ---
const cachedVoices = { hi: null, en: null }
const searchedVoices = { hi: false, en: false }
const voiceLocked = { hi: false, en: false }
let voicesWarmed = false

// True while a TTS utterance is speaking (utterance onstart/onend).
let speaking = false
export function isSpeaking() {
  return speaking
}

// Track the timer for the most recent speak() call to ensure it can be cleared.
let activeTimerId = null

// Generation counter: each speak() starts a new generation. A stale
// utterance's onend/onerror (fired when a newer speak() cancels it)
// must NOT fire its own onEnd — that was the auto-listen loop dying
// after every first turn (the stale onend told the loop the reply had
// ended while the new utterance was still speaking).
let speakEpoch = 0

function findVoice(langKey, voices) {
  const prefix = langKey === 'en' ? 'en' : 'hi'
  const matches = (voices || []).filter((v) => v.lang && v.lang.toLowerCase().startsWith(prefix))
  // Prefer a Google voice when one exists: the same engine across
  // devices, so the pick is stable even before the lock.
  return matches.find((v) => /google/i.test(v.name || '')) || matches[0] || null
}

// Decide (and lock) the voice for a language at first use. Returns the
// locked voice, or null for the browser default — also locked, so the
// app never alternates between a picked voice and the default.
function resolveVoice(key) {
  if (voiceLocked[key]) return cachedVoices[key]
  const voices = window.speechSynthesis.getVoices()
  cachedVoices[key] = findVoice(key, voices)
  searchedVoices[key] = true
  voiceLocked[key] = true
  return cachedVoices[key]
}

/** Test-only: clear the voice locks and caches (node --test has no fresh module per test). */
export function __resetVoiceCacheForTests() {
  cachedVoices.hi = null
  cachedVoices.en = null
  searchedVoices.hi = false
  searchedVoices.en = false
  voiceLocked.hi = false
  voiceLocked.en = false
  voicesWarmed = false
}

export function warmVoices() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  const load = () => {
    const voices = window.speechSynthesis.getVoices()
    // Fill only unlocked slots: a locked voice (or a locked default)
    // never changes mid-session, however often voiceschanged fires.
    if (!voiceLocked.hi) cachedVoices.hi = findVoice('hi', voices)
    if (!voiceLocked.en) cachedVoices.en = findVoice('en', voices)
    searchedVoices.hi = true
    searchedVoices.en = true
    voicesWarmed = voices.length > 0
  }
  load()
  window.speechSynthesis.addEventListener('voiceschanged', load)
  return () => window.speechSynthesis.removeEventListener('voiceschanged', load)
}

function langKey(lang) {
  return lang === 'en' ? 'en' : 'hi'
}

/**
 * Estimates duration of speech in ms based on character count at rate 0.9.
 * Roughly 100ms per character + 2000ms buffer, clamped [4000, 30000].
 */
export function estimateSpeakMs(text) {
  const len = (text || '').length
  const ms = (len * 100) + 2000
  return Math.min(30000, Math.max(4000, ms))
}

/**
 * 'hindi' | 'english' (a matching voice exists) | 'fallback' (no matching
 * voice — the browser default will read the text) | 'none' (no TTS).
 * Defaults to Hindi so old callers keep working.
 */
export function voiceStatus(lang = 'hi') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return 'none'
  const key = langKey(lang)
  // A locked language reports its locked voice (or the locked default),
  // never a voice that arrived after the lock.
  if (voiceLocked[key]) return cachedVoices[key] ? (key === 'en' ? 'english' : 'hindi') : 'fallback'
  if (cachedVoices[key]) return key === 'en' ? 'english' : 'hindi'
  if (voicesWarmed || searchedVoices[key]) return 'fallback'
  const voices = window.speechSynthesis.getVoices()
  if (voices.length === 0) return 'fallback'
  return findVoice(key, voices) ? (key === 'en' ? 'english' : 'hindi') : 'fallback'
}

/** Max times the TTS fallback timer re-arms while the engine still
 * reports `speaking` (6 × 5 s after the first estimate): a stalled
 * engine used to re-arm forever and strand the loop in SPEAKING, since
 * the loop's resume budget does not bound this timer. After the cap,
 * done() fires — the utterance may still be speaking in the
 * background, but the loop resumes instead of hanging. */
export const MAX_FALLBACK_REARMS = 6

/**
 * Speak text (slow, warm: rate 0.9) in the given language ('hi' | 'en',
 * default 'hi' for safety). `onEnd` fires when the utterance finishes
 * (or errors) so the caller can chain the next step — the auto-listen
 * loop resumes listening from it. Guarded — a synthesis throw never
 * breaks the handler that called it. Returns false if speaking failed.
 */
export function speak(text, lang = 'hi', onEnd) {
  // Clear any existing fallback timer from a previous call.
  if (activeTimerId) {
    clearTimeout(activeTimerId)
    activeTimerId = null
  }

  const epoch = ++speakEpoch
  let fired = false
  let timerId = null

  const done = () => {
    if (fired) return
    // Superseded by a newer utterance: ignore entirely — do not fire
    // onEnd and do not touch the shared `speaking` flag, which the
    // newer utterance owns now.
    if (epoch !== speakEpoch) return
    fired = true
    if (timerId) clearTimeout(timerId)
    if (activeTimerId === timerId) activeTimerId = null
    speaking = false
    if (typeof onEnd === 'function') {
      try { onEnd() } catch { /* ignore */ }
    }
  }

  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      done()
      return false
    }

    // Cancel previous speech. In some browsers this fires the previous
    // utterance's onend/onerror — the epoch guard in done() ignores it.
    window.speechSynthesis.cancel()

    const u = new SpeechSynthesisUtterance(text)
    const key = langKey(lang)
    u.lang = key === 'en' ? 'en-IN' : 'hi-IN'
    u.rate = 0.9
    u.pitch = 1

    // One locked voice per language (fix pass 8b): the first speak()
    // in a language decides its voice for the whole session — a
    // matching voice, or the browser default when none exists.
    const voice = resolveVoice(key)
    if (voice) u.voice = voice

    u.onstart = () => { speaking = true }
    u.onend = done
    u.onerror = done

    // Set fallback timer to ensure onEnd always fires even if engine stalls.
    // If the utterance is STILL speaking when the estimate expires (a slow
    // voice / slow device), re-arm instead of firing: resuming the listen
    // loop while TTS is still speaking makes the app transcribe its own
    // reply as user speech. The re-arms are CAPPED (MAX_FALLBACK_REARMS):
    // an engine that reports `speaking` forever used to strand the loop
    // in SPEAKING indefinitely — after the cap, done() fires anyway.
    let rearms = 0
    const scheduleFallback = (ms) => {
      timerId = setTimeout(() => {
        if (epoch !== speakEpoch) return
        if (typeof window !== 'undefined' && window.speechSynthesis && window.speechSynthesis.speaking) {
          if (rearms >= MAX_FALLBACK_REARMS) {
            // Cancel FIRST, then done(): firing done() while the engine
            // is still speaking lets the loop resume and transcribe its
            // own reply as user speech. cancel() stops the utterance —
            // its onend is ignored by the epoch/fired guards in done().
            try { window.speechSynthesis.cancel() } catch { /* ignore */ }
            done()
            return
          }
          rearms += 1
          scheduleFallback(5000)
          return
        }
        done()
      }, ms)
      activeTimerId = timerId
    }
    scheduleFallback(estimateSpeakMs(text))

    window.speechSynthesis.speak(u)
    return true
  } catch {
    done()
    return false
  }
}
