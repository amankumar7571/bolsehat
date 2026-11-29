// First-run onboarding card: the four steps + the privacy box + the
// start tap. Moved out of App.jsx (fix pass 15) — pure presentation,
// props only. The start tap stores the privacy-text version AND the
// time, not a bare boolean (fix pass 11a); that lives in the onStart
// handler the parent passes in.
import { t } from '../lib/i18n.js'

export default function OnboardingCard({ lang, onStart, onHearAgain }) {
  const L = (key, vars) => t(lang, key, vars)
  return (
    <section className="card onboard">
      <h2>{L('onboardTitle')}</h2>
      <p className="hint">{L('onboardHint')}</p>
      <p className="log-line">{L('onboardStep1')}</p>
      <p className="log-line">{L('onboardStep2')}</p>
      <p className="log-line">{L('onboardStep3')}</p>
      <p className="log-line">{L('onboardStep4')}</p>
      <p className="log-line">{L('onboardAutoListen')}</p>
      <div className="privacy-box">
        <h3>{L('onboardPrivacyTitle')}</h3>
        <ul>
          <li>{L('onboardPrivacy1')}</li>
          <li>{L('onboardPrivacy2')}</li>
          <li>{L('onboardPrivacy3')}</li>
          <li>{L('onboardPrivacy4')}</li>
          <li>{L('onboardPrivacy5')}</li>
        </ul>
        <p>{L('onboardSharedDevice')}</p>
      </div>
      {/* Consent record (fix pass 11a): the start tap stores the
          privacy-text version AND the time, not a bare boolean. */}
      <button className="big-btn yes" onClick={onStart}>{L('onboardStart')}</button>
      <button className="small-btn" onClick={onHearAgain}>{L('onboardHearAgain')}</button>
    </section>
  )
}
