// Add a medicine: voice or typed name + time, with the confirm box
// (time first via mic if missing). Moved out of App.jsx (fix pass 15)
// — pure presentation, props only. The Add button stays disabled
// until BOTH name and time are filled; the time chips fill the
// three usual times in one tap.
import { t, formatTimeFor } from '../lib/i18n.js'

export default function AddMedSection({
  lang, listening, isOpen, onToggle, onMic,
  pendingMed, onConfirmAddMed, onCancelAddMed,
  newMedName, onNewMedName, newMedTime, onNewMedTime, onAddMed,
}) {
  const L = (key, vars) => t(lang, key, vars)
  const micLabel = (mode, label) => (listening === mode ? t(lang, 'listeningMic') : label)
  const fmtTime = (hhmm) => formatTimeFor(lang, hhmm)
  return (
    <section className="card">
      <div className="section-head">
        <h2>{L('addTitle')}</h2>
        <button className="mic-btn secondary" aria-label={L('addMicAria')} onClick={onMic} disabled={listening === 'addmed'}>
          {micLabel('addmed', L('addMic'))}
        </button>
        <button className="section-toggle" onClick={onToggle} aria-expanded={isOpen} aria-label={L('sectionToggleAria', { section: L('addTitle') })}>{isOpen ? '▾' : '▸'}</button>
      </div>
      {isOpen && (
        <>
          <p className="hint">{L('addHint')}</p>
          {pendingMed && (
            <div className="confirm" data-confirm="addmed" tabIndex={-1} role="alertdialog" aria-label={`${L('addConfirmBefore')}${pendingMed.name}${pendingMed.time ? ` — ${fmtTime(pendingMed.time)}` : ''}${L('addConfirmAfter')}`}>
              <p>{L('addConfirmBefore')}<strong>{pendingMed.name}</strong>{pendingMed.time ? ` — ${fmtTime(pendingMed.time)}` : L('addConfirmNoTime')}{L('addConfirmAfter')}</p>
              {pendingMed.time ? (
                <>
                  <button className="big-btn yes" onClick={onConfirmAddMed}>{L('yesCorrect')}</button>
                  <button className="big-btn no" onClick={onCancelAddMed}>{L('noWrong')}</button>
                </>
              ) : (
                <button className="mic-btn secondary" aria-label={L('addTimeMicAria')} onClick={onMic} disabled={listening === 'addmed'}>
                  {micLabel('addmed', L('addTimeMic'))}
                </button>
              )}
            </div>
          )}
          <div className="type-fallback">
            <input type="text" value={newMedName} onChange={(e) => onNewMedName(e.target.value)} placeholder={L('addNamePlaceholder')} aria-label={L('addNameAria')} maxLength={100} />
            <label htmlFor="add-time">{L('addTimeLabel')}</label>
            <input id="add-time" type="time" value={newMedTime} onChange={(e) => onNewMedTime(e.target.value)} aria-label={L('addTimeAria')} required />
            <span className="hint">{L('addTimeChipsLabel')}</span>
            <button className="small-btn" onClick={() => onNewMedTime('08:00')}>{fmtTime('08:00')}</button>
            <button className="small-btn" onClick={() => onNewMedTime('14:00')}>{fmtTime('14:00')}</button>
            <button className="small-btn" onClick={() => onNewMedTime('21:00')}>{fmtTime('21:00')}</button>
            <button className="big-btn" disabled={!newMedName.trim() || !newMedTime} onClick={onAddMed}>{L('addBtn')}</button>
            {(!newMedName.trim() || !newMedTime) && <p className="hint">{L('addNeedBoth')}</p>}
          </div>
        </>
      )}
    </section>
  )
}
