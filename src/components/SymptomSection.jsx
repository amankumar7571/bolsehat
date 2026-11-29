// Flow C — symptom intake: typed fallback, clarifying questions
// (since / kal / severity), the pending summary, and the confirmed
// summary with share/copy. Moved out of App.jsx (fix pass 15) —
// pure presentation, props only. The "No" on the pending summary
// keeps the draft (rejectSymptomSummary), so a "no" on the wrong
// symptom does not force re-typing everything.
import { t, symptomLabelsFor, translateSince, translateSeverity } from '../lib/i18n.js'
import { SYMPTOMS } from '../lib/parseHindi.js'

export default function SymptomSection({
  lang, listening, isOpen, onToggle, onMic,
  symptomText, onSymptomTextChange, onSendSymptom,
  symptomQuestion, awaitingAnswer, onAnswerSymptom, onAnswerMic,
  pendingSymptom, onConfirmSymptom, onRejectSymptom,
  symptom, onShareSummary, onCopySummary, copied, confirmedSummaryText,
}) {
  const L = (key, vars) => t(lang, key, vars)
  const micLabel = (mode, label) => (listening === mode ? t(lang, 'listeningMic') : label)
  const labelsFor = (list) => symptomLabelsFor(list, lang)
  const sinceText = (s) => translateSince(s, lang)
  const severityText = (s) => translateSeverity(s, lang)
  return (
    <section className="card">
      <div className="section-head">
        <h2>{L('symptomTitle')}</h2>
        <button className="mic-btn" aria-label={L('symptomMicAria')} onClick={onMic} disabled={listening === 'symptom'}>
          {micLabel('symptom', L('symptomMic'))}
        </button>
        <button className="section-toggle" onClick={onToggle} aria-expanded={isOpen} aria-label={L('sectionToggleAria', { section: L('symptomTitle') })}>{isOpen ? '▾' : '▸'}</button>
      </div>
      {isOpen && (
        <>
          <p className="hint">{L('symptomHint', { count: SYMPTOMS.length })}</p>
          <div className="type-fallback">
            <label htmlFor="symptom-text">{L('symptomInputAria')}</label>
            <input
              id="symptom-text"
              type="text"
              value={symptomText}
              onChange={(e) => onSymptomTextChange(e.target.value)}
              placeholder={L('symptomInputPlaceholder')}
              aria-label={L('symptomInputAria')}
              maxLength={100}
            />
            <button className="big-btn" onClick={onSendSymptom}>
              {L('symptomSendBtn')}
            </button>
          </div>

          {symptomQuestion && (
            <div className="question" data-confirm="symptom" tabIndex={-1} role="alertdialog" aria-label={L(symptomQuestion)}>
              <p>❓ {L(symptomQuestion)}</p>
              {awaitingAnswer === 'since' && (
                <div className="share-row">
                  <button className="big-btn" onClick={() => onAnswerSymptom(L('ansSinceToday'))}>{L('ansSinceToday')}</button>
                  <button className="big-btn" onClick={() => onAnswerSymptom(L('ansSinceYesterday'))}>{L('ansSinceYesterday')}</button>
                  <button className="big-btn" onClick={() => onAnswerSymptom(L('ansSince2Days'))}>{L('ansSince2Days')}</button>
                  <button className="big-btn" onClick={() => onAnswerSymptom(L('ansSince1Week'))}>{L('ansSince1Week')}</button>
                </div>
              )}
              {awaitingAnswer === 'kal' && (
                <div className="share-row">
                  <button className="big-btn" onClick={() => onAnswerSymptom(L('ansKalPast'))}>{L('ansKalPast')}</button>
                  <button className="big-btn" onClick={() => onAnswerSymptom(L('ansKalFuture'))}>{L('ansKalFuture')}</button>
                </div>
              )}
              {awaitingAnswer === 'severity' && (
                <div className="share-row">
                  <button className="big-btn mood-btn-accha" onClick={() => onAnswerSymptom(L('ansSeverityMild'))}>{L('ansSeverityMild')}</button>
                  <button className="big-btn mood-btn-theek" onClick={() => onAnswerSymptom(L('ansSeverityMedium'))}>{L('ansSeverityMedium')}</button>
                  <button className="big-btn mood-btn-kharab" onClick={() => onAnswerSymptom(L('ansSeverityStrong'))}>{L('ansSeverityStrong')}</button>
                </div>
              )}
              <button className="mic-btn secondary" aria-label={L('symptomAnswerMicAria')} onClick={onAnswerMic} disabled={listening === 'symptom'}>
                {micLabel('symptom', L('symptomAnswerMic'))}
              </button>
            </div>
          )}

          {pendingSymptom && pendingSymptom.symptoms.length > 0 && (
            <div className="summary pending-summary" data-confirm="symptom" tabIndex={-1} role="alertdialog" aria-label={L('pendingSummaryTitle')}>
              <h3>{L('pendingSummaryTitle')}</h3>
              <p><strong>{L('summarySymptomLabel')}</strong> {labelsFor(pendingSymptom.symptoms)}</p>
              <p><strong>{L('summarySinceLabel')}</strong> {pendingSymptom.since ? sinceText(pendingSymptom.since) : L('notToldSince')}</p>
              <p><strong>{L('summarySeverityLabel')}</strong> {pendingSymptom.severity ? severityText(pendingSymptom.severity) : L('notToldSeverity')}</p>
              <p className="hint">{L('pendingHint')}</p>
              <div className="share-row">
                <button className="big-btn yes" onClick={onConfirmSymptom}>{L('yesCorrect')}</button>
                <button className="big-btn no" onClick={onRejectSymptom}>{L('noWrong')}</button>
              </div>
            </div>
          )}

          {symptom && symptom.symptoms.length > 0 && (
            <div className="summary">
              <h3>{L('confirmedTitle')}</h3>
              <p><strong>{L('summarySymptomLabel')}</strong> {labelsFor(symptom.symptoms)}</p>
              <p><strong>{L('summarySinceLabel')}</strong> {symptom.since ? sinceText(symptom.since) : L('notToldSince')}</p>
              <p><strong>{L('summarySeverityLabel')}</strong> {symptom.severity ? severityText(symptom.severity) : L('notToldSeverity')}</p>
              <p className="general-advice">{L('generalAdvice')}</p>
              {symptom.redFlag && (
                <p className="red-flag" role="alert">{L('redFlagBanner')}</p>
              )}
              <pre className="summary-text">{confirmedSummaryText}</pre>
              <p className="hint">{L('shareConsentNote')}</p>
              <div className="share-row">
                <button className="big-btn yes" onClick={onShareSummary}>{L('shareBtn')}</button>
                <button className="big-btn" onClick={onCopySummary}>{copied ? L('copiedBtn') : L('copyBtn')}</button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
