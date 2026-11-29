// What the app heard / said — always on screen, very large.
// Moved out of App.jsx (fix pass 15) — pure presentation, props only.
import { t } from '../lib/i18n.js'
import ListenCountdown from './ListenCountdown.jsx'

export default function SpokenPanel({ lang, message, heard, listening, listenSeq, loopLive, onStop }) {
  const L = (key, vars) => t(lang, key, vars)
  return (
    <section className="spoken" aria-live="polite">
      <p className="spoken-label">{L('spokenLabel')}</p>
      <p className="spoken-text">{message}</p>
      {heard && <p className="heard">{L('heardPrefix')} “{heard}”</p>}
      {listening && (
        <p className="listening">{L('listeningText')} <ListenCountdown key={listenSeq} active={Boolean(listening)} lang={lang} /></p>
      )}
      {(loopLive || listening) && (
        <button className="stop-btn" onClick={onStop}>{L('stopBtn')}</button>
      )}
    </section>
  )
}
