/**
 * Flow C — symptom intake.
 * The summary is NEVER shareable until the user confirms it (on-screen
 * हाँ/नहीं buttons, or voice हाँ/नहीं). Share/Copy stay locked before that.
 */
export default function SymptomIntake(props) {
  const {
    listening, micLabel, onListen, onStopListening,
    symptomText, setSymptomText, onSubmitTyped,
    awaitingAnswer, questionText,
    pendingSymptom, symptomConfirmed, symptom,
    onConfirmSymptom, onDiscardSymptom, onShare, onCopy, copied,
  } = props

  const shown = pendingSymptom || (symptomConfirmed ? symptom : null)

  return (
    <section className="card">
      <h2>3️⃣ तबीयत बताइए</h2>
      <p className="hint">बोलिए: “मुझे बुखार है” या “सिर में दर्द है”</p>
      <button
        className="mic-btn"
        onClick={() => onListen('symptom')}
        disabled={listening === 'symptom'}
        aria-label="लक्षण बताने के लिए बोलिए"
      >
        {micLabel('symptom')}
      </button>
      {listening === 'symptom' && (
        <button className="big-btn no" onClick={onStopListening}>⏹ रुकिए — सुनना बंद कीजिए</button>
      )}
      <div className="type-fallback">
        <input
          type="text"
          value={symptomText}
          onChange={(e) => setSymptomText(e.target.value)}
          placeholder="यहाँ लिखिए: मुझे बुखार है"
          aria-label="लक्षण लिखिए"
        />
        <button className="big-btn" onClick={onSubmitTyped}>भेजिए</button>
      </div>

      {awaitingAnswer && questionText && (
        <div className="question">
          <p>❓ {questionText}</p>
          <button
            className="mic-btn secondary"
            onClick={() => onListen('symptom')}
            disabled={listening === 'symptom'}
            aria-label="सवाल का जवाब बोलकर दीजिए"
          >
            {micLabel('symptom')}
          </button>
        </div>
      )}

      {pendingSymptom && (
        <div className="confirm">
          <p>क्या यह सही है — <strong>{pendingSymptom.symptoms.map((s) => s.label).join(', ')}</strong>
            {pendingSymptom.since ? `, ${pendingSymptom.since}` : ''}
            {pendingSymptom.severity ? `, ${pendingSymptom.severity}` : ''}?
          </p>
          <button className="big-btn yes" onClick={onConfirmSymptom}>✅ हाँ, सही है</button>
          <button className="big-btn no" onClick={onDiscardSymptom}>❌ नहीं, गलत है</button>
          <p className="hint">सही होने पर ही नीचे शेयर/कॉपी खुलेंगे।</p>
        </div>
      )}

      {shown && symptomConfirmed && (
        <div className="summary">
          <h3>📝 लक्षण सारांश ✅ पुष्टि हो गई</h3>
          <p><strong>लक्षण:</strong> {shown.symptoms.map((s) => s.label).join(', ')}</p>
          <p><strong>कब से:</strong> {shown.since || 'बताया नहीं'}</p>
          <p><strong>कितना तेज़:</strong> {shown.severity || 'बताया नहीं'}</p>
          <p className="general-advice">💧 सामान्य सलाह: पानी पीजिए, आराम कीजिए। यह निदान या इलाज नहीं है — डॉक्टर से सलाह लें।</p>
          {shown.redFlag && (
            <p className="red-flag" role="alert">🚨 कृपया तुरंत परिवार को सूचित करें! यह लक्षण गंभीर हो सकता है — तुरंत मदद लीजिए। नीचे “परिवार को अलर्ट भेजिए” दबाकर संदेश भेज सकते हैं।</p>
          )}
          <pre className="summary-text">{props.summaryText}</pre>
          <div className="share-row">
            <button className="big-btn yes" onClick={onShare}>📤 शेयर कीजिए</button>
            <button className="big-btn" onClick={onCopy}>{copied ? '✅ कॉपी हो गया' : '📋 कॉपी कीजिए'}</button>
          </div>
          <p className="hint">कॉपी/शेयर के बाद इसे WhatsApp पर परिवार या डॉक्टर को भेजिए।</p>
        </div>
      )}
    </section>
  )
}
