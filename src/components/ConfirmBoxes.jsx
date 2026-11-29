// The three confirm boxes: share consent, help, and the voice-failure
// fallback. Moved out of App.jsx (fix pass 15) — pure presentation,
// props only. The share confirm's Yes handler (consent stamping +
// running the pending action) lives in the parent and is passed in
// as onYes; this file only renders the buttons.
import { t } from '../lib/i18n.js'

export function ShareConfirm({ lang, onYes, onNo }) {
  const L = (key, vars) => t(lang, key, vars)
  return (
    <div className="confirm" data-confirm="share" tabIndex={-1} role="alertdialog" aria-label={L('shareConfirmAsk')}>
      <p>{L('shareConfirmAsk')}</p>
      <p className="hint">{L('shareConsentNote')}</p>
      <div className="share-row">
        <button className="big-btn yes" onClick={onYes}>{L('fallbackYes')}</button>
        <button className="big-btn no" onClick={onNo}>{L('fallbackNo')}</button>
      </div>
    </div>
  )
}

export function HelpConfirm({ lang, onYes, onNo }) {
  const L = (key, vars) => t(lang, key, vars)
  return (
    <div className="confirm" data-confirm="help" tabIndex={-1} role="alertdialog" aria-label={L('helpConfirmAsk')}>
      <p>{L('helpConfirmAsk')}</p>
      <div className="share-row">
        <button className="big-btn yes" onClick={onYes}>{L('fallbackYes')}</button>
        <button className="big-btn no" onClick={onNo}>{L('fallbackNo')}</button>
      </div>
    </div>
  )
}

export function FallbackPanel({ lang, onYes, onNo, onHelp, onRetry }) {
  const L = (key, vars) => t(lang, key, vars)
  return (
    <section className="card fallback" role="alert">
      <h2>{L('fallbackTitle')}</h2>
      <p className="hint">{L('fallbackHint')}</p>
      <div className="share-row">
        <button className="big-btn yes" onClick={onYes}>{L('fallbackYes')}</button>
        <button className="big-btn no" onClick={onNo}>{L('fallbackNo')}</button>
        <button className="big-btn" onClick={onHelp}>{L('fallbackHelp')}</button>
      </div>
      <button className="small-btn" onClick={onRetry}>{L('fallbackRetry')}</button>
    </section>
  )
}
