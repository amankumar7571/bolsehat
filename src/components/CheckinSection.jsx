// Evening check-in: how was today (mood) + the replace confirm when
// one already exists. Moved out of App.jsx (fix pass 15) — pure
// presentation, props only.
import { t, moodLabelFor, formatTimeFor } from '../lib/i18n.js'

export default function CheckinSection({
  lang, listening, isOpen, onToggle, onMic,
  onAskCheckin, pendingCheckin, todaysCheckin, onConfirmCheckin, onCancelCheckin,
}) {
  const L = (key, vars) => t(lang, key, vars)
  const micLabel = (mode, label) => (listening === mode ? t(lang, 'listeningMic') : label)
  const moodLabel = (mood) => moodLabelFor(lang, mood)
  const fmtTime = (hhmm) => formatTimeFor(lang, hhmm)
  return (
    <section className="card">
      <div className="section-head">
        <h2>{L('checkinTitle')}</h2>
        <button className="mic-btn secondary" aria-label={L('checkinMicAria')} onClick={onMic} disabled={listening === 'checkin'}>
          {micLabel('checkin', L('checkinMic'))}
        </button>
        <button className="section-toggle" onClick={onToggle} aria-expanded={isOpen} aria-label={L('sectionToggleAria', { section: L('checkinTitle') })}>{isOpen ? '▾' : '▸'}</button>
      </div>
      {isOpen && (
        <>
          <p className="hint">{L('checkinHint')}</p>
          <div className="share-row">
            <button className="big-btn mood-btn-accha" onClick={() => onAskCheckin('accha')}>😊 {L('moodLabelAccha')}</button>
            <button className="big-btn mood-btn-theek" onClick={() => onAskCheckin('theek')}>😐 {L('moodLabelTheek')}</button>
            <button className="big-btn mood-btn-kharab" onClick={() => onAskCheckin('kharab')}>😟 {L('moodLabelKharab')}</button>
          </div>
          {pendingCheckin && (
            <div className="confirm" data-confirm="checkin" tabIndex={-1} role="alertdialog" aria-label={L('checkinConfirmAsk', { mood: moodLabel(pendingCheckin.mood) })}>
              <p>{todaysCheckin ? L('checkinReplaceAsk', { old: moodLabel(todaysCheckin.mood), mood: moodLabel(pendingCheckin.mood) }) : L('checkinConfirmAsk', { mood: moodLabel(pendingCheckin.mood) })}</p>
              <button className="big-btn yes" onClick={onConfirmCheckin}>{L('fallbackYes')}</button>
              <button className="big-btn no" onClick={onCancelCheckin}>{L('fallbackNo')}</button>
            </div>
          )}
          {todaysCheckin && (
            <p className="log-line">{L('checkinLogged')} <strong>{moodLabel(todaysCheckin.mood)}</strong> ({fmtTime(todaysCheckin.time)})</p>
          )}
        </>
      )}
    </section>
  )
}
