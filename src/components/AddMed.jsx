import { formatTimeHindi } from '../lib/parseHindi.js'

/**
 * Add a medicine — by voice or by form.
 * Voice add NEVER silently defaults a time: if no time was heard, the app
 * asks for it, and the name + time are confirmed before anything is saved.
 */
export default function AddMed(props) {
  const {
    listening, micLabel, onListen, onStopListening,
    newMedName, setNewMedName, newMedTime, setNewMedTime, onAddForm,
    pendingMed, onConfirmAdd, onCancelAdd,
  } = props

  return (
    <section className="card">
      <h2>➕ नई दवाई जोड़िए</h2>
      <p className="hint">बोलिए: “विटामिन की गोली रात 9 बजे जोड़ो”</p>
      <button
        className="mic-btn secondary"
        onClick={() => onListen('addmed')}
        disabled={listening === 'addmed'}
        aria-label="नई दवाई जोड़ने के लिए बोलिए"
      >
        {micLabel('addmed')}
      </button>
      {listening === 'addmed' && (
        <button className="big-btn no" onClick={onStopListening}>⏹ रुकिए — सुनना बंद कीजिए</button>
      )}

      {pendingMed && (
        <div className="confirm">
          <p>
            {pendingMed.time
              ? <>क्या <strong>{pendingMed.name}</strong> — <strong>{formatTimeHindi(pendingMed.time)}</strong> — जोड़ दूँ?</>
              : <><strong>{pendingMed.name}</strong> किस समय लेनी है? बोलिए — जैसे “सुबह 8 बजे”।</>}
          </p>
          {pendingMed.time ? (
            <>
              <button className="big-btn yes" onClick={onConfirmAdd}>✅ हाँ, जोड़ दीजिए</button>
              <button className="big-btn no" onClick={onCancelAdd}>❌ नहीं, रद्द कीजिए</button>
            </>
          ) : (
            <button
              className="mic-btn secondary"
              onClick={() => onListen('addmed-time')}
              disabled={listening === 'addmed-time'}
              aria-label="दवाई का समय बोलकर बताइए"
            >
              {micLabel('addmed-time')}
            </button>
          )}
        </div>
      )}

      <div className="type-fallback">
        <input type="text" value={newMedName} onChange={(e) => setNewMedName(e.target.value)} placeholder="दवाई का नाम" aria-label="दवाई का नाम" />
        <input type="time" value={newMedTime} onChange={(e) => setNewMedTime(e.target.value)} aria-label="समय" />
        <button className="big-btn" onClick={onAddForm}>जोड़िए</button>
      </div>
      <p className="hint">एक ही नाम की दवाई दो बार नहीं जुड़ती — पहले से है तो ऐप बता देगा।</p>
    </section>
  )
}
