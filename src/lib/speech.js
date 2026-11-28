// ---------- Speech helpers (Web Speech API, hi-IN + en-IN) ----------
// Voice runs in Chrome/Edge, ONLINE: Chrome's SpeechRecognition sends audio
// to Google's speech service. It does not work offline (error "network")
// and is not available in Firefox. TTS (speechSynthesis) works in all
// modern browsers. No API keys, no backend, no network calls of our own.

export const SR = typeof window !== 'undefined'
  ? window.SpeechRecognition || window.webkitSpeechRecognition
  : undefined
export const srSupported = Boolean(SR)

// --- Cached voices, one per language. A missing voice is cached too
// (searched flag): getVoices() is not re-called on every utterance when
// no Hindi/English voice exists on the device. ---
const cachedVoices = { hi: null, en: null }
const searchedVoices = { hi: false, en: false }
let voicesWarmed = false

// True while a TTS utterance is speaking (utterance onstart/onend).
let speaking = false
export function isSpeaking() {
  return speaking
}

function findVoice(langKey, voices) {
  const prefix = langKey === 'en' ? 'en' : 'hi'
  return voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(prefix)) || null
}

export function warmVoices() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  const load = () => {
    const voices = window.speechSynthesis.getVoices()
    cachedVoices.hi = findVoice('hi', voices)
    cachedVoices.en = findVoice('en', voices)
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
 * 'hindi' | 'english' (a matching voice exists) | 'fallback' (no matching
 * voice — the browser default will read the text) | 'none' (no TTS).
 * Defaults to Hindi so old callers keep working.
 */
export function voiceStatus(lang = 'hi') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return 'none'
  const key = langKey(lang)
  if (cachedVoices[key]) return key === 'en' ? 'english' : 'hindi'
  if (voicesWarmed || searchedVoices[key]) return 'fallback'
  const voices = window.speechSynthesis.getVoices()
  if (voices.length === 0) return 'fallback'
  return findVoice(key, voices) ? (key === 'en' ? 'english' : 'hindi') : 'fallback'
}

/**
 * Speak text (slow, warm: rate 0.9) in the given language ('hi' | 'en',
 * default 'hi' for safety). `onEnd` fires when the utterance finishes
 * (or errors) so the caller can chain the next step — the auto-listen
 * loop resumes listening from it. Guarded — a synthesis throw never
 * breaks the handler that called it. Returns false if speaking failed.
 */
export function speak(text, lang = 'hi', onEnd) {
  const done = () => { if (typeof onEnd === 'function') { try { onEnd() } catch { /* ignore */ } } }
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) { done(); return false }
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    const key = langKey(lang)
    u.lang = key === 'en' ? 'en-IN' : 'hi-IN'
    u.rate = 0.9
    u.pitch = 1
    if (!searchedVoices[key]) {
      const voices = window.speechSynthesis.getVoices()
      cachedVoices[key] = findVoice(key, voices)
      searchedVoices[key] = true
    }
    if (cachedVoices[key]) u.voice = cachedVoices[key]
    u.onstart = () => { speaking = true }
    u.onend = () => { speaking = false; done() }
    u.onerror = () => { speaking = false; done() }
    window.speechSynthesis.speak(u)
    return true
  } catch {
    speaking = false
    done()
    return false
  }
}
