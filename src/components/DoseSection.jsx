// Flow A — record a dose taken. Moved out of App.jsx (fix pass 15) —
// pure presentation: state lives in App, handlers arrive as props.
// The dose-choice list shows 5 names, not 3: the confirm-back fix
// (a Yes with no pending dose re-asks which one) needs the full
// remaining list visible, not a hidden tail.
import { t, medDisplayName, medNoteDisplay, formatTimeFor } from '../lib/i18n.js'
import { isSeedMedId } from '../lib/storage.js'

export default function DoseSection({
  lang, listening, isOpen, onToggle, onMic,
  awaitingDoseChoice, remaining, showAllDoseChoice, onShowAll, onChooseDose,
  pendingDoseAny, onConfirmDose, onCancelDose,
  lastLogged, onUndoLast,
  meds, takenIds, todayLog, onRequestTapDose, hasSeedMeds,
  pendingDelete, onRequestDelete, onConfirmDelete, onCancelDelete,
}) {
  const L = (key, vars) => t(lang, key, vars)
  const dispName = (m) => medDisplayName(m, lang)
  const dispNote = (m) => medNoteDisplay(m, lang)
  const fmtTime = (hhmm) => formatTimeFor(lang, hhmm)
  const micLabel = (mode, label) => (listening === mode ? t(lang, 'listeningMic') : label)
  const entryTime = (entry) => (entry && typeof entry === 'object' ? entry.time : entry)
  return (
    <section className="card">
      <div className="section-head">
        <h2>{L('doseTitle')}</h2>
        <button className="mic-btn" aria-label={L('doseMicAria')} onClick={onMic} disabled={listening === 'dose'}>
          {micLabel('dose', L('doseMic'))}
        </button>
        <button className="section-toggle" onClick={onToggle} aria-expanded={isOpen} aria-label={L('sectionToggleAria', { section: L('doseTitle') })}>{isOpen ? '▾' : '▸'}</button>
      </div>
      {isOpen && (
        <>
          <p className="hint">{L('doseHint')}</p>
          {awaitingDoseChoice && remaining.length > 0 && (
            <div className="question">
              <p>{L('doseChoiceQ')}</p>
              <div className="share-row">
                {(showAllDoseChoice ? remaining : remaining.slice(0, 5)).map((m) => (
                  <button key={m.id} className="big-btn" onClick={() => onChooseDose(m)}>{dispName(m)}{isSeedMedId(m.id) ? ` ${L('demoTag')}` : ''} — {fmtTime(m.time)}</button>
                ))}
              </div>
              {remaining.length > 5 && !showAllDoseChoice && (
                <button className="small-btn" onClick={onShowAll}>{L('doseChoiceShowAll')} ({remaining.length})</button>
              )}
            </div>
          )}
          {pendingDoseAny && (
            <div className="confirm" data-confirm="dose" tabIndex={-1} role="alertdialog" aria-label={L('confirmDoseAria', { name: dispName(pendingDoseAny) })}>
              <p>{L('confirmDoseBefore')}<strong>{dispName(pendingDoseAny)}</strong>{L('confirmDoseAfter')}</p>
              <button className="big-btn yes" onClick={onConfirmDose}>{L('yesCorrect')}</button>
              <button className="big-btn no" onClick={onCancelDose}>{L('noWrong')}</button>
            </div>
          )}
          {lastLogged && (
            <p className="log-line">
              {L('undoPrefix')}{' '}
              <button className="small-btn" onClick={onUndoLast}>{L('undoBtn')}</button>
            </p>
          )}
          {meds.length === 0 ? (
            <p className="hint">{L('noMeds')}</p>
          ) : (
            <ul className="med-list">
              {meds.map((m) => {
                const taken = takenIds.has(m.id)
                return (
                  <li key={m.id} className={`med-item ${taken ? 'taken' : 'pending'}`}>
                    <div className="med-main">
                      <span><strong>{dispName(m)}</strong>{isSeedMedId(m.id) ? ` ${L('demoTag')}` : ''} — {fmtTime(m.time)} {dispNote(m) ? `(${dispNote(m)})` : ''}</span>
                      {taken
                        ? <span className="status">{L('takenStatus', { time: fmtTime(entryTime(todayLog[m.id])) })}</span>
                        : <button className="small-btn" onClick={() => onRequestTapDose(m)}>{L('takeBtn')}</button>}
                    </div>
                    {!taken && (
                      <div className="med-delete-row">
                        <button className="small-btn danger" aria-label={L('removeAria', { name: dispName(m) })} onClick={() => onRequestDelete(m)}>{L('removeBtn')}</button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {hasSeedMeds && (
            <p className="hint">{L('seedDemoNote')}</p>
          )}
          {pendingDelete && (
            <div className="confirm" data-confirm="delete" tabIndex={-1} role="alertdialog" aria-label={L('deleteMedAsk', { name: dispName(pendingDelete) })}>
              <p>{L('deleteMedAsk', { name: dispName(pendingDelete) })}</p>
              <button className="big-btn yes" onClick={onConfirmDelete}>{L('fallbackYes')}</button>
              <button className="big-btn no" onClick={onCancelDelete}>{L('fallbackNo')}</button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
