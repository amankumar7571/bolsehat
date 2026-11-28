import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

// ---------- Seed data ----------
const SEED_MEDS = [
  { id: 'bp', name: 'बीपी की गोली', time: '08:00', note: 'सुबह' },
  { id: 'diabetes', name: 'डायबिटीज की दवाई', time: '14:00', note: 'दोपहर' },
  { id: 'vitamin', name: 'विटामिन की गोली', time: '21:00', note: 'रात' },
]

const todayKey = () => new Date().toISOString().slice(0, 10)

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* ignore */ }
}

// ---------- Speech helpers ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition
const srSupported = Boolean(SR)

function speak(text) {
  if (!('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'hi-IN'
  u.rate = 0.9
  u.pitch = 1
  const voices = window.speechSynthesis.getVoices()
  const hi = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('hi'))
  if (hi) u.voice = hi
  window.speechSynthesis.speak(u)
}

// ---------- Hindi parsing (rule-based, no API) ----------
const SYMPTOMS = [
  { key: 'bukhaar', label: 'बुखार', words: ['बुखार', 'बुख़ार', 'bukhaar', 'fever', 'ताप'] },
  { key: 'khaansi', label: 'खाँसी', words: ['खाँसी', 'खांसी', 'खासी', 'khaansi', 'cough'] },
  { key: 'sardi', label: 'सर्दी / जुकाम', words: ['सर्दी', 'जुकाम', 'नाक', 'sardi', 'cold'] },
  { key: 'sir-dard', label: 'सिर दर्द', words: ['सिर', 'सर दर्द', 'सिर दर्द', 'माथा'] },
  { key: 'pet-dard', label: 'पेट दर्द', words: ['पेट', 'पेट दर्द'] },
  { key: 'seene-dard', label: 'सीने में दर्द', words: ['सीने', 'सीना', 'छाती'] },
  { key: 'saans', label: 'साँस लेने में तकलीफ', words: ['साँस', 'सांस', 'सांस लेने', 'साँस लेने', 'घुटन'] },
  { key: 'chakkar', label: 'चक्कर आना', words: ['चक्कर', 'घूम'] },
  { key: 'ulti', label: 'उल्टी', words: ['उल्टी', 'उलटी', 'मतली'] },
  { key: 'dast', label: 'दस्त', words: ['दस्त', 'पतला'] },
  { key: 'thakan', label: 'थकान / कमजोरी', words: ['थकान', 'कमजोरी', 'थका'] },
  { key: 'dard', label: 'दर्द', words: ['दर्द', 'दुख'] },
  { key: 'gale', label: 'गले में दर्द', words: ['गला', 'गले'] },
  { key: 'bhukh', label: 'भूख नहीं लगना', words: ['भूख'] },
]

const RED_FLAGS = ['seene-dard', 'saans']
const HINDI_NUM = { एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, छह: 6, सात: 7, आठ: 8, नौ: 9, दस: 10, ग्यारह: 11, बारह: 12 }

function parseSymptom(text) {
  const t = ` ${text} `
  const found = SYMPTOMS.filter((s) => s.words.some((w) => t.includes(w)))
  let severity = ''
  if (/बहुत तेज|बहुत ज़्यादा|बहुत ज्यादा|तेज़|तेज|बहुत/.test(t)) severity = 'तेज़'
  else if (/मध्यम|थोड़ा ज़्यादा|बीच/.test(t)) severity = 'मध्यम'
  else if (/हल्का|थोड़ा|कम/.test(t)) severity = 'हल्का'
  let since = ''
  const dayMatch = t.match(/(एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ|दस|\d+)\s*दिन/)
  if (/आज/.test(t)) since = 'आज से'
  else if (/कल/.test(t)) since = 'कल से'
  else if (dayMatch) {
    const n = HINDI_NUM[dayMatch[1]] || dayMatch[1]
    since = `${n} दिन से`
  } else if (/हफ्ते|सप्ताह/.test(t)) since = 'एक हफ्ते से'
  else if (/सुबह/.test(t)) since = 'आज सुबह से'
  const redFlag =
    found.some((s) => RED_FLAGS.includes(s.key)) ||
    (found.some((s) => s.key === 'bukhaar') && severity === 'तेज़') ||
    /बेहोश|होश|भ्रम|पहचान नहीं/.test(t)
  return { symptoms: found, severity, since, redFlag }
}

function parseTimeFromSpeech(text) {
  // "सुबह 8 बजे", "दोपहर 2 बजे", "रात 9 बजे", "8 बजे"
  const m = text.match(/(\d+|एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ|दस|ग्यारह|बारह)\s*बजे/)
  if (!m) return null
  let h = HINDI_NUM[m[1]] ?? parseInt(m[1], 10)
  if (Number.isNaN(h)) return null
  if (/रात|शाम|दोपहर/.test(text) && h < 12) h += 12
  if (/सुबह/.test(text) && h === 12) h = 0
  return `${String(h).padStart(2, '0')}:00`
}

function findMedBySpeech(meds, text) {
  const t = text.toLowerCase()
  return meds.find((med) => {
    const words = med.name.replace(/की|का|गोली|दवाई/g, '').trim().split(/\s+/)
    return words.some((w) => w.length > 1 && t.includes(w))
  })
}

export default function App() {
  const [meds, setMeds] = useState(() => loadJSON('bolsehat_meds', SEED_MEDS))
  const [log, setLog] = useState(() => loadJSON('bolsehat_log', {})) // { 'YYYY-MM-DD': { medId: 'HH:MM' } }
  const [listening, setListening] = useState(null) // 'dose' | 'symptom' | 'addmed' | 'remaining' | null
  const [heard, setHeard] = useState('')
  const [message, setMessage] = useState('नमस्ते! मैं बोलसेहत हूँ। बोलकर दवाई दर्ज कीजिए, या लक्षण बताइए।')
  const [pendingDose, setPendingDose] = useState(null) // med awaiting confirmation
  const [symptom, setSymptom] = useState(null) // parsed summary object
  const [symptomQuestion, setSymptomQuestion] = useState('') // clarifying question text
  const [awaitingAnswer, setAwaitingAnswer] = useState(null) // 'since' | 'severity' | null
  const [symptomText, setSymptomText] = useState('')
  const [newMedName, setNewMedName] = useState('')
  const [newMedTime, setNewMedTime] = useState('08:00')
  const [copied, setCopied] = useState(false)
  const recogRef = useRef(null)

  useEffect(() => { saveJSON('bolsehat_meds', meds) }, [meds])
  useEffect(() => { saveJSON('bolsehat_log', log) }, [log])
  useEffect(() => {
    // Warm up Hindi voices (some browsers load them async)
    const load = () => window.speechSynthesis && window.speechSynthesis.getVoices()
    load()
    if ('speechSynthesis' in window) window.speechSynthesis.onvoiceschanged = load
    return () => { if (recogRef.current) recogRef.current.abort() }
  }, [])

  const todayLog = log[todayKey()] || {}
  const takenIds = new Set(Object.keys(todayLog))
  const remaining = useMemo(() => meds.filter((m) => !takenIds.has(m.id)), [meds, todayLog])
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes()
  const missed = useMemo(
    () => meds.filter((m) => {
      const [h, mi] = m.time.split(':').map(Number)
      return !takenIds.has(m.id) && h * 60 + mi < nowMinutes
    }),
    [meds, todayLog],
  )

  function say(text) {
    setMessage(text)
    speak(text)
  }

  function listen(mode, onResult) {
    if (!srSupported) {
      say('माफ़ कीजिए, इस ब्राउज़र में आवाज़ से बोलना नहीं चलता। कृपया Chrome या Edge ब्राउज़र इस्तेमाल करें। नीचे बटन से भी काम चल जाएगा।')
      return
    }
    if (recogRef.current) { try { recogRef.current.abort() } catch { /* ignore */ } }
    const recog = new SR()
    recog.lang = 'hi-IN'
    recog.interimResults = false
    recog.maxAlternatives = 1
    recogRef.current = recog
    setListening(mode)
    setHeard('')
    recog.onresult = (e) => {
      const text = e.results[0][0].transcript.trim()
      setHeard(text)
      setListening(null)
      onResult(text)
    }
    recog.onerror = () => {
      setListening(null)
      say('माफ़ कीजिए, आवाज़ सुनाई नहीं दी। कृपया फिर से बोलिए, या नीचे बटन दबाइए।')
    }
    recog.onend = () => setListening(null)
    try { recog.start() } catch { setListening(null) }
  }

  // ---------- Flow A: log a dose ----------
  function handleDoseSpeech(text) {
    const med = findMedBySpeech(meds, text) || (/ले ली|ली है|खा ली/.test(text) ? remaining[0] : null)
    if (!med) {
      say('माफ़ कीजिए, कौन सी दवाई ली, यह समझ नहीं आया। कृपया दवाई का नाम बोलिए, जैसे — बीपी की गोली ले ली।')
      return
    }
    if (takenIds.has(med.id)) {
      say(`${med.name} आज पहले ही दर्ज हो चुकी है।`)
      return
    }
    setPendingDose(med)
    const confirmText = `आपने कहा — ${med.name} ले ली है। क्या यह सही है?`
    say(confirmText)
  }

  function confirmDose() {
    if (!pendingDose) return
    const med = pendingDose
    const time = new Date().toTimeString().slice(0, 5)
    setLog((prev) => ({ ...prev, [todayKey()]: { ...(prev[todayKey()] || {}), [med.id]: time } }))
    setPendingDose(null)
    say(`बहुत बढ़िया! ${med.name} दर्ज हो गई है। समय ${time}। स्वस्थ रहिए।`)
  }

  function logDoseByTap(med) {
    if (takenIds.has(med.id)) return
    const time = new Date().toTimeString().slice(0, 5)
    setLog((prev) => ({ ...prev, [todayKey()]: { ...(prev[todayKey()] || {}), [med.id]: time } }))
    say(`${med.name} दर्ज हो गई है।`)
  }

  // ---------- Flow B: what's left today ----------
  function handleRemaining() {
    if (remaining.length === 0) {
      say('बधाई हो! आज की सारी दवाइयाँ ले ली गई हैं।')
      return
    }
    const names = remaining.map((m) => `${m.name} — ${m.time} बजे`).join(', ')
    say(`आज की बची हुई दवाइयाँ: ${names}।`)
  }

  // ---------- Flow C: symptom intake ----------
  function processSymptomText(text, previous) {
    const parsed = parseSymptom(text)
    const merged = {
      symptoms: [...(previous?.symptoms || []), ...parsed.symptoms].filter(
        (s, i, arr) => arr.findIndex((x) => x.key === s.key) === i,
      ),
      severity: previous?.severity || parsed.severity,
      since: previous?.since || parsed.since,
      redFlag: (previous?.redFlag || parsed.redFlag),
    }
    if (merged.symptoms.length === 0) {
      say('माफ़ कीजिए, लक्षण समझ नहीं आया। कृपया बताइए — जैसे, मुझे बुखार है।')
      return
    }
    // At most one clarifying question
    if (!merged.since && !awaitingAnswer) {
      setSymptom(merged)
      setAwaitingAnswer('since')
      const q = 'यह कब से है? आज से, कल से, या कितने दिन से?'
      setSymptomQuestion(q)
      say(q)
      return
    }
    if (!merged.severity && awaitingAnswer === 'since' && !parsed.severity) {
      setSymptom(merged)
      setAwaitingAnswer('severity')
      const q = 'यह कितना है — हल्का, मध्यम, या तेज़?'
      setSymptomQuestion(q)
      say(q)
      return
    }
    setAwaitingAnswer(null)
    setSymptomQuestion('')
    setSymptom(merged)
    const names = merged.symptoms.map((s) => s.label).join(', ')
    const confirmText = `आपने कहा — ${names} है${merged.since ? `, ${merged.since}` : ''}${merged.severity ? `, ${merged.severity}` : ''}। क्या यह सही है?`
    say(confirmText)
  }

  function handleSymptomSpeech(text) {
    if (awaitingAnswer) {
      processSymptomText(text, symptom)
    } else {
      processSymptomText(text, null)
    }
  }

  const summaryText = symptom && symptom.symptoms.length > 0
    ? [
        'बोलसेहत — लक्षण सारांश',
        `तारीख: ${new Date().toLocaleDateString('hi-IN')}`,
        `लक्षण: ${symptom.symptoms.map((s) => s.label).join(', ')}`,
        `कब से: ${symptom.since || 'बताया नहीं'}`,
        `तीव्रता: ${symptom.severity || 'बताई नहीं'}`,
        symptom.redFlag ? '⚠ ज़रूरी: कृपया तुरंत परिवार को सूचित करें।' : '',
        'नोट: यह निदान नहीं है। कृपया डॉक्टर से सलाह लें।',
      ].filter(Boolean).join('\n')
    : ''

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(summaryText)
      setCopied(true)
      say('सारांश कॉपी हो गया है। अब आप इसे परिवार या डॉक्टर को भेज सकते हैं।')
      setTimeout(() => setCopied(false), 3000)
    } catch {
      say('कॉपी नहीं हो पाया। कृपया नीचे लिखा सारांश खुद लिख लीजिए।')
    }
  }

  async function shareSummary() {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'बोलसेहत — लक्षण सारांश', text: summaryText })
        return
      } catch { /* user cancelled — fall through to copy */ }
    }
    copySummary()
  }

  // ---------- Add medicine ----------
  function handleAddMedSpeech(text) {
    const time = parseTimeFromSpeech(text)
    const name = text.replace(/बजे|सुबह|दोपहर|शाम|रात|जोड़ो|जोड़ें|दवाई|गोली/g, '').replace(/\d+/g, '').trim()
    if (!name) {
      say('दवाई का नाम समझ नहीं आया। कृपया नाम बोलिए, जैसे — बीपी की गोली सुबह 8 बजे।')
      return
    }
    addMed(name, time || '08:00')
  }

  function addMed(name, time) {
    const med = { id: `m${Date.now()}`, name: name.trim(), time, note: '' }
    setMeds((prev) => [...prev, med])
    setNewMedName('')
    say(`${med.name} जोड़ दी गई है, समय ${time} बजे।`)
  }

  const micLabel = (mode) => (listening === mode ? 'सुन रहे हैं… कृपया बोलिए' : '🎤 बोलिए')

  return (
    <div className="app">
      <header className="header">
        <h1>🩺 बोलसेहत</h1>
        <p className="tagline">बोलकर दवाई, बोलकर सेहत — बुज़ुर्गों के लिए आवाज़ वाला साथी</p>
      </header>

      {!srSupported && (
        <div className="warning" role="alert">
          ⚠ इस ब्राउज़र में आवाज़ से बोलना (Speech Recognition) नहीं चलता।
          आवाज़ के लिए कृपया <strong>Chrome या Edge</strong> ब्राउज़र इस्तेमाल करें।
          फिर भी नीचे दिए बटन और लिखने का विकल्प काम करेंगे।
        </div>
      )}

      {/* What the app heard / said — always on screen, very large */}
      <section className="spoken" aria-live="polite">
        <p className="spoken-label">बोलसेहत कह रही है:</p>
        <p className="spoken-text">{message}</p>
        {heard && <p className="heard">आपने कहा: “{heard}”</p>}
        {listening && <p className="listening">🎙 सुन रहे हैं… कृपया बोलिए</p>}
      </section>

      {/* Flow A — log a dose */}
      <section className="card">
        <h2>1️⃣ दवाई ले ली — दर्ज कीजिए</h2>
        <p className="hint">बोलिए: “मैंने बीपी की गोली ले ली” या “दवाई ले ली”</p>
        <button className="mic-btn" onClick={() => listen('dose', handleDoseSpeech)} disabled={listening === 'dose'}>
          {micLabel('dose')}
        </button>
        {pendingDose && (
          <div className="confirm">
            <p>क्या आपने <strong>{pendingDose.name}</strong> ले ली है?</p>
            <button className="big-btn yes" onClick={confirmDose}>✅ हाँ, सही है</button>
            <button className="big-btn no" onClick={() => { setPendingDose(null); say('ठीक है, दर्ज नहीं किया। फिर से बोलिए।') }}>❌ नहीं, गलत है</button>
          </div>
        )}
      </section>

      {/* Flow B — what's left today */}
      <section className="card">
        <h2>2️⃣ आज की दवाई</h2>
        <p className="hint">बोलिए: “आज की कौन सी दवाई बची है?”</p>
        <button className="big-btn" onClick={handleRemaining}>📋 आज की दवाई बताइए</button>
        <button className="mic-btn secondary" onClick={() => listen('remaining', () => handleRemaining())} disabled={listening === 'remaining'}>
          {micLabel('remaining')}
        </button>
        <ul className="med-list">
          {meds.map((m) => {
            const taken = takenIds.has(m.id)
            return (
              <li key={m.id} className={taken ? 'taken' : 'pending'}>
                <span><strong>{m.name}</strong> — {m.time} बजे {m.note ? `(${m.note})` : ''}</span>
                {taken
                  ? <span className="status">✅ ली गई ({todayLog[m.id]})</span>
                  : <button className="small-btn" onClick={() => logDoseByTap(m)}>ले ली ✓</button>}
              </li>
            )
          })}
        </ul>
        {missed.length > 0 && (
          <p className="missed">⏰ छूटी हुई दवाई: {missed.map((m) => m.name).join(', ')} — कृपया ध्यान दीजिए।</p>
        )}
      </section>

      {/* Flow C — symptom intake */}
      <section className="card">
        <h2>3️⃣ तबीयत बताइए</h2>
        <p className="hint">बोलिए: “मुझे बुखार है” या “सिर में दर्द है”</p>
        <button className="mic-btn" onClick={() => listen('symptom', handleSymptomSpeech)} disabled={listening === 'symptom'}>
          {micLabel('symptom')}
        </button>
        <div className="type-fallback">
          <input
            type="text"
            value={symptomText}
            onChange={(e) => setSymptomText(e.target.value)}
            placeholder="यहाँ लिखिए: मुझे बुखार है"
            aria-label="लक्षण लिखिए"
          />
          <button className="big-btn" onClick={() => { if (symptomText.trim()) { setHeard(symptomText.trim()); handleSymptomSpeech(symptomText.trim()); setSymptomText('') } }}>
            भेजिए
          </button>
        </div>

        {symptomQuestion && (
          <div className="question">
            <p>❓ {symptomQuestion}</p>
            <button className="mic-btn secondary" onClick={() => listen('symptom', handleSymptomSpeech)} disabled={listening === 'symptom'}>
              {micLabel('symptom')}
            </button>
          </div>
        )}

        {symptom && symptom.symptoms.length > 0 && (
          <div className="summary">
            <h3>📝 लक्षण सारांश</h3>
            <p><strong>लक्षण:</strong> {symptom.symptoms.map((s) => s.label).join(', ')}</p>
            <p><strong>कब से:</strong> {symptom.since || 'बताया नहीं'}</p>
            <p><strong>तीव्रता:</strong> {symptom.severity || 'बताई नहीं'}</p>
            <p className="general-advice">💧 सामान्य सलाह: पानी पीजिए, आराम कीजिए। यह निदान या इलाज नहीं है — डॉक्टर से सलाह लें।</p>
            {symptom.redFlag && (
              <p className="red-flag" role="alert">🚨 कृपया तुरंत परिवार को सूचित करें! यह लक्षण गंभीर हो सकता है — तुरंत मदद लीजिए।</p>
            )}
            <pre className="summary-text">{summaryText}</pre>
            <div className="share-row">
              <button className="big-btn yes" onClick={shareSummary}>📤 शेयर कीजिए</button>
              <button className="big-btn" onClick={copySummary}>{copied ? '✅ कॉपी हो गया' : '📋 कॉपी कीजिए'}</button>
            </div>
          </div>
        )}
      </section>

      {/* Add medicine */}
      <section className="card">
        <h2>➕ नई दवाई जोड़िए</h2>
        <p className="hint">बोलिए: “विटामिन की गोली रात 9 बजे जोड़ो”</p>
        <button className="mic-btn secondary" onClick={() => listen('addmed', handleAddMedSpeech)} disabled={listening === 'addmed'}>
          {micLabel('addmed')}
        </button>
        <div className="type-fallback">
          <input type="text" value={newMedName} onChange={(e) => setNewMedName(e.target.value)} placeholder="दवाई का नाम" aria-label="दवाई का नाम" />
          <input type="time" value={newMedTime} onChange={(e) => setNewMedTime(e.target.value)} aria-label="समय" />
          <button className="big-btn" onClick={() => newMedName.trim() && addMed(newMedName.trim(), newMedTime)}>जोड़िए</button>
        </div>
      </section>

      {/* Dose log */}
      <section className="card">
        <h2>📅 आज का हिसाब ({new Date().toLocaleDateString('hi-IN')})</h2>
        <p className="log-line">✅ ली गई: {takenIds.size} / {meds.length}</p>
        <p className="log-line">⏳ बची हुई: {remaining.length}</p>
        {meds.map((m) => (
          <p key={m.id} className="log-line">
            {takenIds.has(m.id) ? `✅ ${m.name} — ${todayLog[m.id]} बजे ली` : `⬜ ${m.name} — ${m.time} बजे`}
          </p>
        ))}
        <button
          className="small-btn danger"
          onClick={() => { if (window.confirm('क्या आज का हिसाब मिटाना है?')) { setLog((p) => ({ ...p, [todayKey()]: {} })); say('आज का हिसाब मिटा दिया गया है।') } }}
        >
          आज का हिसाब मिटाइए
        </button>
      </section>

      <footer className="footer">
        <p>बोलसेहत — कोई खाता नहीं, कोई कुंजी नहीं। आपकी जानकारी सिर्फ़ आपके इसी ब्राउज़र में रहती है।</p>
        <p>यह ऐप डॉक्टर की जगह नहीं लेता। गंभीर लक्षण पर तुरंत परिवार या डॉक्टर से संपर्क करें।</p>
      </footer>
    </div>
  )
}
