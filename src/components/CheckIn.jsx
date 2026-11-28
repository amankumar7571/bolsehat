import { MOOD_LABELS } from '../lib/parseHindi.js'

/** Evening check-in: "आज कैसा रहा?" — voice or big tap buttons. */
export default function CheckIn(props) {
  const { listening, micLabel, onListen, onStopListening, todayMood, onTapMood } = props

  return (
    <section className="card">
      <h2>🌆 शाम की जाँच — आज कैसा रहा?</h2>
      <p className="hint">बोलिए: “आज अच्छा रहा” / “ठीक रहा” / “खराब रहा” — या नीचे बटन दबाइए।</p>
      <button
        className="mic-btn secondary"
        onClick={() => onListen('checkin')}
        disabled={listening === 'checkin'}
        aria-label="आज कैसा रहा, यह बोलकर बताइए"
      >
        {micLabel('checkin')}
      </button>
      {listening === 'checkin' && (
        <button className="big-btn no" onClick={onStopListening}>⏹ रुकिए — सुनना बंद कीजिए</button>
      )}
      <div className="share-row">
        <button className="big-btn yes" onClick={() => onTapMood('accha')}>😊 अच्छा</button>
        <button className="big-btn" onClick={() => onTapMood('theek')}>😐 ठीक-ठाक</button>
        <button className="big-btn no" onClick={() => onTapMood('kharab')}>😟 खराब</button>
      </div>
      {todayMood && (
        <p className="log-line">आज का हाल: <strong>{MOOD_LABELS[todayMood.mood]}</strong> ({todayMood.time} बजे दर्ज)</p>
      )}
    </section>
  )
}
