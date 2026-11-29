// Today's dose log: taken vs pending per medicine, the week's
// voice share, per-dose share/undo, and the clear-log confirm.
// Moved out of App.jsx (fix pass 15) — pure presentation, props only.
// takenIds is a Set; remaining is the not-yet-taken list.
import { t, medDisplayName, formatTimeFor, localeFor } from '../lib/i18n.js'
import { isSeedMedId } from '../lib/storage.js'

export default function LogSection({
  lang, isOpen, onToggle,
  now, takenIds, meds, remaining, weekVoice, weekVoiceFirst,
  onShareDose, onUndoDose,
  pendingClearLog, onClearLog, onCancelClearLog, onRequestClearLog,
  todayLog,
}) {
  const L = (key, vars) => t(lang, key, vars)
  const dispName = (m) => medDisplayName(m, lang)
  const fmtTime = (hhmm) => formatTimeFor(lang, hhmm)
  const fmtDate = (d) => d.toLocaleDateString(localeFor(lang))
  const entryTime = (entry) => (entry && typeof entry === 'object' ? entry.time : entry)
  return (
    <section className="card">
      <div className="section-head">
        <h2>{L('logTitle', { date: fmtDate(now) })}</h2>
        <button className="section-toggle" onClick={onToggle} aria-expanded={isOpen} aria-label={L('sectionToggleAria', { section: L('logTitle') })}>{isOpen ? '▾' : '▸'}</button>
      </div>
      {isOpen && (
        <>
          <p className="log-line">{L('logTaken', { taken: takenIds.size, total: meds.length })}</p>
          <p className="log-line">{L('logRemaining', { remaining: remaining.length })}</p>
          {weekVoice && (<p className="log-line">{L('weekVoiceShare', { voice: weekVoice.voice, scheduled: weekVoice.scheduled, pct: weekVoice.pct })}</p>)}
          {weekVoiceFirst && (<p className="log-line">{L('weekVoiceFirst', { voice: weekVoiceFirst.voice, scheduled: weekVoiceFirst.scheduled, pct: weekVoiceFirst.pct, start: fmtDate(new Date(`${weekVoiceFirst.start}T00:00:00`)), end: fmtDate(new Date(`${weekVoiceFirst.end}T00:00:00`)) })}{weekVoiceFirst.days < 7 ? ` ${L('weekVoiceFirstPartial', { days: weekVoiceFirst.days })}` : ''}</p>)}
          <p className="hint">{L('shareConsentNote')}</p>
          {meds.map((m) => {
            const taken = takenIds.has(m.id)
            return (
              <p key={m.id} className="log-line">
                {taken
                  ? L('logTakenLine', { name: dispName(m), time: fmtTime(entryTime(todayLog[m.id])) })
                  : L('logPendingLine', { name: dispName(m), time: fmtTime(m.time) })}
                {isSeedMedId(m.id) ? ` ${L('demoTag')}` : ''}
                {taken && (
                  <span className="med-actions">
                    <button className="small-btn" onClick={() => onShareDose(m)}>{L('shareBtn')}</button>
                    <button className="small-btn" onClick={() => onUndoDose(m.id)}>{L('undoDoseBtn')}</button>
                  </span>
                )}
              </p>
            )
          })}
          <button className="small-btn danger" onClick={onRequestClearLog}>
            {L('clearLogBtn')}
          </button>
          {pendingClearLog && (
            <div className="confirm" data-confirm="clearlog" tabIndex={-1} role="alertdialog" aria-label={L('clearLogConfirmAsk')}>
              <p>{L('clearLogConfirmAsk')}</p>
              <button className="big-btn yes" onClick={onClearLog}>{L('fallbackYes')}</button>
              <button className="big-btn no" onClick={onCancelClearLog}>{L('fallbackNo')}</button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
