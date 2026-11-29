// Family alerts: the week's acknowledgement summary, the alert list
// (5 at a time), and the pending count. Moved out of App.jsx (fix
// pass 15) — pure presentation, props only. Acknowledgement needs
// no share first: a pending alert can be marked seen on this device
// directly; sharing still goes through the share gate.
import { t, alertDisplayText, formatTimeFor } from '../lib/i18n.js'

export default function AlertsSection({
  lang, isOpen, onToggle,
  pendingAlerts, weekAck, alerts, showAllAlerts, onToggleShowAll, onShareAlert, onMarkSeen,
  meds,
}) {
  const L = (key, vars) => t(lang, key, vars)
  const fmtTime = (hhmm) => formatTimeFor(lang, hhmm)
  const alertText = (a) => alertDisplayText(a, lang, meds)
  return (
    <section className="card">
      <div className="section-head">
        <h2>{L('alertsTitle')}</h2>
        {pendingAlerts.length > 0 && <span className="alert-badge">{pendingAlerts.length}</span>}
        <button className="section-toggle" onClick={onToggle} aria-expanded={isOpen} aria-label={L('sectionToggleAria', { section: L('alertsTitle') })}>{isOpen ? '▾' : '▸'}</button>
      </div>
      {isOpen && (
        <>
          <p className="hint">{L('alertsHint')}</p>
          <p className="hint">{L('shareConsentNote')}</p>
          {weekAck.total > 0 ? (
            <p className="log-line">{L('weekAckSummary', { total: weekAck.total, within10: weekAck.within10, pct: weekAck.pct })}</p>
          ) : (
            <p className="log-line">{L('weekAckNone')}</p>
          )}
          {alerts.length === 0 ? (
            <p className="log-line">{L('alertsEmpty')}</p>
          ) : (
            <ul className="med-list">
              {alerts.slice(0, showAllAlerts ? alerts.length : 5).map((a) => (
                <li key={a.id} className="pending">
                  <span><strong>{fmtTime(a.time)}</strong> — {alertText(a)}</span>
                  <span className="med-actions">
                    {a.status === 'pending' && <button className="small-btn" onClick={() => onShareAlert(a)}>{L('alertShareBtn')}</button>}
                    {/* Acknowledgement needs no share first: a pending alert
                        can be marked seen on this device directly. */}
                    {(a.status === 'pending' || a.status === 'shared') && <button className="small-btn" onClick={() => onMarkSeen(a)}>{L('alertMarkSeenBtn')}</button>}
                    {a.status === 'acknowledged' && <span className="status">{L('alertSeenStatus')}{a.acknowledgedAt ? ` — ${fmtTime(a.acknowledgedAt)}` : ''}</span>}
                    {a.status === 'shared' && <span className="status">{a.sharedVia === 'copy' ? L('alertCopiedStatus') : L('alertSentStatus')}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {alerts.length > 5 && (
            <p className="log-line">
              {L('alertsShowing', { shown: showAllAlerts ? alerts.length : 5, total: alerts.length })}{' '}
              <button className="small-btn" onClick={onToggleShowAll}>{showAllAlerts ? L('alertsShowLess') : L('alertsShowAll')}</button>
            </p>
          )}
          {pendingAlerts.length > 0 && (
            <p className="missed">{pendingAlerts.length === 1 ? L('alertsPendingOne') : L('alertsPendingMany', { count: pendingAlerts.length })}</p>
          )}
        </>
      )}
    </section>
  )
}
