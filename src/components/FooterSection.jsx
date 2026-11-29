// Footer: privacy + medical disclaimers, the prototype note, and the
// two-step erase-everything flow. Moved out of App.jsx (fix pass 15)
// — pure presentation, props only. The erase takes two confirms:
// the first opens the second, only the second actually wipes.
import { t } from '../lib/i18n.js'

export default function FooterSection({
  lang,
  onWipe, pendingWipe, onCancelWipe, onConfirmWipe1,
  pendingWipe2, onCancelWipe2, onConfirmWipe2,
  voiceNow,
}) {
  const L = (key, vars) => t(lang, key, vars)
  return (
    <footer className="footer">
      <p>{L('footerPrivacy')}</p>
      <p>{L('footerMedical')}</p>
      <p>{L('footerSharedDevice')}</p>
      <p><b>{L('footerPrototype')}</b></p>
      <p><button className="small-btn danger" onClick={onWipe}>{L('wipeBtn')}</button></p>
      {pendingWipe && (
        <div className="confirm" data-confirm="wipe" tabIndex={-1} role="alertdialog" aria-label={L('wipeConfirmAsk')}>
          <p>{L('wipeConfirmAsk')}</p>
          <button className="big-btn yes" onClick={onConfirmWipe1}>{L('fallbackYes')}</button>
          <button className="big-btn no" onClick={onCancelWipe}>{L('fallbackNo')}</button>
        </div>
      )}
      {pendingWipe2 && (
        <div className="confirm" data-confirm="wipe" tabIndex={-1} role="alertdialog" aria-label={L('wipeConfirmAsk2')}>
          <p>{L('wipeConfirmAsk2')}</p>
          <button className="big-btn yes" onClick={onConfirmWipe2}>{L('fallbackYes')}</button>
          <button className="big-btn no" onClick={onCancelWipe2}>{L('fallbackNo')}</button>
        </div>
      )}
      <p>{L('voicePrefix')}{voiceNow === 'hindi' || voiceNow === 'english' ? L('voiceReady') : voiceNow === 'fallback' ? L('voiceFallback') : L('voiceNone')}</p>
    </footer>
  )
}
