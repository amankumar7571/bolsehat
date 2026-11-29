// Flow B — what's left today, plus the spoken-reminder toggle.
// Moved out of App.jsx (fix pass 15) — pure presentation, props only.
// The notification explain box shows only when reminders are OFF
// (notifExplain && !notifOn); the toggle itself turns them off
// directly when they are on.
import { t, medSpokenName, capSpokenNames } from '../lib/i18n.js'

export default function RemainingSection({
  lang, listening, isOpen, onToggle, onMic,
  onShowRemaining, notifOn, onToggleNotif, notifExplain, onEnableNotif, onCancelNotifExplain,
  missed,
}) {
  const L = (key, vars) => t(lang, key, vars)
  const micLabel = (mode, label) => (listening === mode ? t(lang, 'listeningMic') : label)
  return (
    <section className="card">
      <div className="section-head">
        <h2>{L('remainingTitle')}</h2>
        <button className="mic-btn secondary" aria-label={L('remainingMicAria')} onClick={onMic} disabled={listening === 'remaining'}>
          {micLabel('remaining', L('remainingMic'))}
        </button>
        <button className="section-toggle" onClick={onToggle} aria-expanded={isOpen} aria-label={L('sectionToggleAria', { section: L('remainingTitle') })}>{isOpen ? '▾' : '▸'}</button>
      </div>
      {isOpen && (
        <>
          <p className="hint">{L('remainingHint')}</p>
          <button className="big-btn" onClick={onShowRemaining}>{L('remainingBtn')}</button>
          <button className="big-btn" onClick={onToggleNotif}>
            {notifOn ? L('notifOnBtn') : L('notifOffBtn')}
          </button>
          {notifExplain && !notifOn && (
            <div className="confirm" data-confirm="notif" tabIndex={-1} role="alertdialog" aria-label={L('notifExplain')}>
              <p>{L('notifExplain')}</p>
              <button className="big-btn yes" onClick={onEnableNotif}>{L('notifExplainUnderstand')}</button>
              <button className="big-btn no" onClick={onCancelNotifExplain}>{L('notifExplainCancel')}</button>
            </div>
          )}
          {missed.length > 0 && (
            <p className="missed">{L('missedText', { names: capSpokenNames(missed.map((m) => medSpokenName(m, lang)), lang) })}</p>
          )}
        </>
      )}
    </section>
  )
}
