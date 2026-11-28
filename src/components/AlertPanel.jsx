/**
 * Family alerts — consent-gated, always.
 * Nothing is ever sent automatically: an alert appears in-app, and only
 * the user's explicit tap shares it (Share sheet / copy → WhatsApp).
 * Acknowledgement ("परिवार ने देख लिया") is tracked in-app.
 * This is NOT SMS or a phone call — there is no backend and no keys.
 */
export default function AlertPanel(props) {
  const { alerts, onShareAlert, onAcknowledge } = props
  if (!alerts || alerts.length === 0) return null

  const statusLabel = { pending: '⏳ परिवार को बताना बाकी', shared: '📤 साझा किया गया', acknowledged: '✅ परिवार ने देख लिया' }

  return (
    <section className="card alert-card">
      <h2>🚨 परिवार अलर्ट</h2>
      <p className="hint">ये अलर्ट अपने आप किसी को नहीं भेजे जाते — आप दबाकर भेजते हैं। SMS या कॉल नहीं होता; संदेश WhatsApp पर भेजने के लिए तैयार मिलता है।</p>
      {alerts.map((a) => (
        <div key={a.id} className={`alert-item ${a.status}`}>
          <p><strong>{a.kind === 'red-flag' ? '🔴 गंभीर लक्षण' : '⏰ छूटी हुई दवाई'}</strong> — {a.time}</p>
          <p>{a.text}</p>
          <p className="log-line">{statusLabel[a.status]}</p>
          <div className="share-row">
            {a.status === 'pending' && (
              <button className="big-btn yes" onClick={() => onShareAlert(a)}>📤 परिवार को अलर्ट भेजिए</button>
            )}
            {a.status === 'shared' && (
              <button className="big-btn" onClick={() => onAcknowledge(a)}>✅ परिवार ने देख लिया</button>
            )}
          </div>
        </div>
      ))}
    </section>
  )
}
