// ---------- Speech helpers (Web Speech API, hi-IN) ----------
// Voice runs in Chrome/Edge, ONLINE: Chrome's SpeechRecognition sends audio
// to Google's speech service. It does not work offline (error "network")
// and is not available in Firefox. TTS (speechSynthesis) works in all
// modern browsers. No API keys, no backend, no network calls of our own.

export const SR = typeof window !== 'undefined'
  ? window.SpeechRecognition || window.webkitSpeechRecognition
  : undefined
export const srSupported = Boolean(SR)

// --- Cached Hindi voice: getVoices() is called once, not per utterance. ---
let cachedVoice = null
let voicesWarmed = false

export function warmVoices() {
  if (!('speechSynthesis' in window)) return
  const load = () => {
    const voices = window.speechSynthesis.getVoices()
    cachedVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('hi')) || null
    voicesWarmed = voices.length > 0
  }
  load()
  window.speechSynthesis.addEventListener('voiceschanged', load)
  return () => window.speechSynthesis.removeEventListener('voiceschanged', load)
}

/** 'hindi' | 'fallback' (Hindi voice missing — browser default will read Hindi) | 'none' (no TTS). */
export function voiceStatus() {
  if (!('speechSynthesis' in window)) return 'none'
  if (cachedVoice) return 'hindi'
  if (voicesWarmed) return 'fallback'
  const voices = window.speechSynthesis.getVoices()
  if (voices.length === 0) return 'fallback'
  return voices.some((v) => v.lang && v.lang.toLowerCase().startsWith('hi')) ? 'hindi' : 'fallback'
}

/**
 * Speak Hindi text (slow, warm: rate 0.9). Guarded — a synthesis throw
 * never breaks the handler that called it. Returns false if speaking failed.
 */
export function speak(text) {
  try {
    if (!('speechSynthesis' in window)) return false
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'hi-IN'
    u.rate = 0.9
    u.pitch = 1
    if (!cachedVoice) {
      const voices = window.speechSynthesis.getVoices()
      cachedVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('hi')) || null
    }
    if (cachedVoice) u.voice = cachedVoice
    window.speechSynthesis.speak(u)
    return true
  } catch {
    return false
  }
}

export function stopSpeaking() {
  try {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
  } catch { /* ignore */ }
}
