import { formatTimeHindi } from '../lib/parseHindi.js'

/**
 * Flow A (dose log) + Flow B (what's left today).
 * Tap-to-log asks for confirmation exactly like the voice flow does.
 */
export default function DoseTracker(props) {
  const {
    meds, todayLog, takenIds, remaining, missed, listening, micLabel,
    onListen, onTapLog, pendingDose, onConfirmDose, onCancelDose,
    pendingChoice, onChooseMed, onCancelChoice, onRemaining,
    onUndoDose, onDeleteMed, confirmDeleteId, onAskDeleteMed, onCancelDelete,
    lastLogged, onUndoLast, onStopListening,
  } = props

  if (meds.length === 0) {
    return (
      <section className="card">
        <h2>1️⃣ दवाई ले ली — दर्ज कीजिए</h2>
        <p className="hint">अभी कोई दवाई नहीं जुड़ी है। नीचे “नई दवाई जोड़िए” से पहली दवाई जोड़िए — फिर यहाँ से दर्ज कर पाएँगे।</p>
        <button className="big-btn" onClick={onRemaining}>📋 आज की दवाई बताइए</button>
      </section>
    )
  }

  return (
    <section className="card">
      <h2>1️⃣ दवाई ले ली — दर्ज कीजिए</h2>
      <p className="hint">बोलिए: “मैंने बीपी की गोली ले ली” या “दवाई ले ली”</p>
      <button
        className="mic-btn"
        onClick={() => onListen('dose')}
        disabled={listening === 'dose'}
        aria-label="दवाई दर्ज करने के लिए बोलिए"
      >
        {micLabel('dose')}
      </button>
      {listening === 'dose' && (
        <button className="big-btn no" onClick={onStopListening}>⏹ रुकिए — सुनना बंद कीजिए</button>
      )}

      {pendingChoice && pendingChoice.length > 0 && (
        <div className="confirm">
          <p>कौन सी दवाई ली है? चुनिए:</p>
          {pendingChoice.map((m) => (
            <button key={m.id} className="big-btn" onClick={() => onChooseMed(m)}>
              {m.name} — {formatTimeHindi(m.time)}
            </button>
          ))}
          <button className="big-btn no" onClick={onCancelChoice}>❌ रद्द कीजिए</button>
        </div>
      )}

      {pendingDose && (
        <div className="confirm">
          <p>क्या आपने <strong>{pendingDose.name}</strong> ले ली है?</p>
          <button className="big-btn yes" onClick={onConfirmDose}>✅ हाँ, सही है</button>
          <button className="big-btn no" onClick={onCancelDose}>❌ नहीं, गलत है</button>
        </div>
      )}

      {lastLogged && (
        <div className="undo-row">
          <button className="small-btn" onClick={onUndoLast}>
            ↩ पिछली दर्ज दवाई हटाइए ({lastLogged.name})
          </button>
        </div>
      )}

      <h2 className="subhead">2️⃣ आज की दवाई</h2>
      <p className="hint">बोलिए: “आज की कौन सी दवाई बची है?”</p>
      <button className="big-btn" onClick={onRemaining}>📋 आज की दवाई बताइए</button>
      <button
        className="mic-btn secondary"
        onClick={() => onListen('remaining')}
        disabled={listening === 'remaining'}
        aria-label="आज की बची हुई दवाई पूछने के लिए बोलिए"
      >
        {micLabel('remaining')}
      </button>
      <ul className="med-list">
        {meds.map((m) => {
          const taken = takenIds.has(m.id)
          return (
            <li key={m.id} className={taken ? 'taken' : 'pending'}>
              <span><strong>{m.name}</strong> — {formatTimeHindi(m.time)}{m.note ? ` (${m.note})` : ''}</span>
              <span className="row-actions">
                {taken ? (
                  <>
                    <span className="status">✅ ली गई ({formatTimeHindi(todayLog[m.id])})</span>
                    <button className="small-btn" onClick={() => onUndoDose(m)}>हटाइए</button>
                  </>
                ) : (
                  <button className="small-btn" onClick={() => onTapLog(m)}>ले ली ✓</button>
                )}
                {confirmDeleteId === m.id ? (
                  <>
                    <button className="small-btn danger" onClick={() => onDeleteMed(m)}>पक्का हटाएँ?</button>
                    <button className="small-btn" onClick={onCancelDelete}>रद्द</button>
                  </>
                ) : (
                  <button className="small-btn danger" onClick={() => onAskDeleteMed(m)} aria-label={`${m.name} हटाइए`}>🗑 हटाइए</button>
                )}
              </span>
            </li>
          )
        })}
      </ul>
      {missed.length > 0 && (
        <p className="missed">⏰ छूटी हुई दवाई: {missed.map((m) => m.name).join(', ')} — कृपया ध्यान दीजिए।</p>
      )}
      {remaining.length === 0 && meds.length > 0 && (
        <p className="log-line">🎉 बधाई हो! आज की सारी दवाइयाँ ले ली गई हैं।</p>
      )}
    </section>
  )
}
