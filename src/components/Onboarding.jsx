/** First-run onboarding + privacy / medical-device disclaimer. */
export default function Onboarding({ onStart }) {
  return (
    <section className="card onboarding" role="dialog" aria-label="बोलसेहत — पहली बार">
      <h2>🙏 नमस्ते! बोलसेहत ऐसे काम करती है</h2>
      <ol className="steps">
        <li><strong>दवाई दर्ज कीजिए:</strong> बड़ा लाल माइक दबाकर बोलिए — “बीपी की गोली ले ली”। ऐप दोहराकर पूछेगा, आप “हाँ” कहिए।</li>
        <li><strong>आज की दवाई पूछिए:</strong> “आज की कौन सी दवाई बची है?” — ऐप बोलकर बताएगा।</li>
        <li><strong>तबीयत बताइए:</strong> “मुझे बुखार है” बोलिए — ऐप दो सवाल तक पूछेगा, फिर सारांश दिखाकर पुष्टि लेगा।</li>
        <li><strong>शाम को बताइए:</strong> “आज कैसा रहा?” — अच्छा / ठीक-ठाक / खराब।</li>
      </ol>
      <p className="hint">बोलना न चले तो हर काम बड़े बटन से भी होता है। आवाज़ के लिए Chrome ब्राउज़र और इंटरनेट चाहिए।</p>
      <div className="privacy-box">
        <h3>🔒 आपकी जानकारी और सुरक्षा</h3>
        <ul>
          <li>आपकी दवाइयाँ और हिसाब <strong>सिर्फ़ इसी डिवाइस</strong> में रहते हैं — कोई खाता नहीं, कोई सर्वर नहीं, कोई ट्रैकिंग नहीं।</li>
          <li>आवाज़ Chrome में Google की स्पीच सेवा से पहचानी जाती है (ऑनलाइन) — ऑडियो डिवाइस पर नहीं, Google के सर्वर पर जाता है।</li>
          <li>कुछ भी परिवार को <strong>अपने आप नहीं भेजा जाता</strong> — सिर्फ़ तब, जब आप “शेयर” या “अलर्ट भेजिए” दबाते हैं।</li>
          <li>यह ऐप <strong>निदान नहीं करता</strong> और डॉक्टर की जगह नहीं लेता। यह एक प्रोटोटाइप है, मेडिकल डिवाइस नहीं। गंभीर लक्षण पर तुरंत परिवार या डॉक्टर से संपर्क करें।</li>
        </ul>
      </div>
      <button className="big-btn yes" onClick={onStart}>✅ समझ गया — शुरू कीजिए</button>
    </section>
  )
}
