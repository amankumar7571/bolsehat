import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loopNext, LOOP_STATES } from '../src/lib/loop.js'
import { firstWeekVoiceShare } from '../src/lib/alerts.js'
import { pickBestAlternative } from '../src/lib/alternatives.js'
import { extractMedName } from '../src/lib/parseHindi.js'
import { extractMedNameEn } from '../src/lib/parseEnglish.js'
import { STRINGS } from '../src/lib/i18n.js'

// Final polish pass (29 Nov): J7 N1/N2 wording + disclosures, J10 F3/F4/F5/F6,
// N1 bare-acknowledgement guard, N2 dose-choice timeout restart.

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const deckSource = readFileSync(new URL('../deck-source.html', import.meta.url), 'utf8')
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
const guide = readFileSync(new URL('../USER-GUIDE.md', import.meta.url), 'utf8')
const guardSource = readFileSync(new URL('../scripts/check-deck-pdf.py', import.meta.url), 'utf8')

// --- Item 4/8: tap-spoken questions join the loop (F4 + N2). ---
test('loop speak event: a tap-spoken question moves idle/listening to speaking', () => {
  assert.equal(loopNext(LOOP_STATES.IDLE, { type: 'speak' }).state, LOOP_STATES.SPEAKING)
  assert.equal(loopNext(LOOP_STATES.LISTENING, { type: 'speak' }).state, LOOP_STATES.SPEAKING)
  // Already speaking/waiting: unchanged — the question is already the turn.
  assert.equal(loopNext(LOOP_STATES.SPEAKING, { type: 'speak' }).state, LOOP_STATES.SPEAKING)
  assert.equal(loopNext(LOOP_STATES.WAITING, { type: 'speak' }).state, LOOP_STATES.WAITING)
})

test('loop speak event: TTS ending after a tap-spoken question restarts listening', () => {
  const spoken = loopNext(LOOP_STATES.IDLE, { type: 'speak' }).state
  const end = loopNext(spoken, { type: 'ttsEnd' })
  assert.equal(end.state, LOOP_STATES.WAITING)
  assert.equal(end.action, 'restart-listen', 'the tap confirm must resume the loop like a voice reply')
})

test('speakThenListen is wired into both tap-spoken questions', () => {
  assert.ok(appSource.includes('function speakThenListen(mode)'), 'the helper must exist')
  assert.ok(appSource.includes("loopEvent({ type: 'speak' })"), 'it must drive the state machine, not assign the ref directly')
  assert.ok(appSource.includes("loopModeRef.current = mode"), 'it must set the loop mode for the resume')
  assert.ok(appSource.includes("speakThenListen('remaining')"), 'tap what\'s-left must join the loop (F4)')
  assert.ok(appSource.includes("speakThenListen('dose')"), 'dose-choice tap must join the loop (N2)')
  // A live listen session is aborted first, or its 20 s timer would kill
  // the restarted loop and the live mic would hear the app's own question.
  assert.ok(appSource.includes('recogRef.current.abort()'), 'a live session must be aborted before the spoken question')
  assert.ok(appSource.includes('sessionIdRef.current += 1'), 'the aborted session must be invalidated')
  // The tap is a successful interaction: the failure counter resets,
  // like the fallback Yes/No buttons.
  assert.ok(appSource.includes('setVoiceFails(0)'), 'tap paths must reset the failure counter')
})

test('tap what\'s-left joins the loop only when it speaks the list', () => {
  const body = appSource.slice(appSource.indexOf('function handleRemaining()'), appSource.indexOf('// The resumed-listen handler'))
  assert.ok(body.includes("speakThenListen('remaining')"), 'the list branch must join the loop')
  // The no-meds / all-done answers stay one-shot (terminal, nothing follows).
  assert.equal((body.match(/speakThenListen\('remaining'\)/g) || []).length, 1, 'exactly one join point in handleRemaining')
})

// --- Item 5: medicine-count cap (F5). ---
test('addMed caps the list at 50 with a spoken, user-facing message', () => {
  assert.ok(appSource.includes('if (meds.length >= 50)'), 'the cap must be checked in addMed')
  assert.ok(appSource.includes("say(L('addMedCap', { max: 50 }))"), 'the cap must be spoken, not silent')
  assert.ok(STRINGS.hi.addMedCap && STRINGS.en.addMedCap, 'addMedCap must exist in both languages')
  assert.match(STRINGS.hi.addMedCap, /50/, 'the Hindi cap message must name the limit')
  assert.match(STRINGS.en.addMedCap, /50/, 'the English cap message must name the limit')
})

// --- Item 6: wider remaining repeat-question detection (F6). ---
test('remaining repeat questions cover the missed phrasings', () => {
  const ctx = { meds: [] }
  // pickBestAlternative needs 2+ alternatives to score; the first scores 0.
  for (const phrase of ['क्या बचा है', 'बाकी', 'और क्या बचा', 'बची हुई दवाई']) {
    assert.equal(
      pickBestAlternative(['बकवास', phrase], 'remaining', 'hi', ctx),
      phrase,
      `${phrase} must score as a repeat question`,
    )
  }
  for (const phrase of ['what else is left', 'anything still to take', 'what else']) {
    assert.equal(
      pickBestAlternative(['blah', phrase], 'remaining', 'en', ctx),
      phrase,
      `${phrase} must score as a repeat question`,
    )
  }
  // Old phrasings still work (regression).
  assert.equal(pickBestAlternative(['बकवास', 'बची हुई दवाई'], 'remaining', 'hi', ctx), 'बची हुई दवाई')
  assert.equal(pickBestAlternative(['blah', 'what is left'], 'remaining', 'en', ctx), 'what is left')
})

test('App.jsx remaining handler uses the same widened patterns', () => {
  const body = appSource.slice(appSource.indexOf('function handleRemainingSpeech'), appSource.indexOf('// ---------- Flow C'))
  assert.ok(body.includes('what else'), 'English handler must catch "what else"')
  assert.ok(body.includes('still to take'), 'English handler must catch "still to take"')
  assert.ok(body.includes('क्या बचा'), 'Hindi handler must catch "क्या बचा है"')
  assert.ok(body.includes('बाकी'), 'Hindi handler must catch "बाकी"')
})

// --- Item 7: bare जी / ok / okay can never become a medicine name (N1). ---
test('bare acknowledgements survive extraction, so the guard must catch them', () => {
  for (const w of ['जी', 'ok', 'okay', 'ji']) {
    assert.equal(extractMedName(w), w, `Hindi extractor leaves ${w} bare`)
    assert.equal(extractMedNameEn(w), w, `English extractor leaves ${w} bare`)
  }
})

test('bareYesNo guard covers जी / ji / ok / okay', () => {
  const m = appSource.match(/const bareYesNo = \[([^\]]+)\]/)
  assert.ok(m, 'the bareYesNo list must exist')
  for (const w of ["'जी'", "'ji'", "'ok'", "'okay'"]) {
    assert.ok(m[1].includes(w), `bareYesNo must include ${w}`)
  }
  // "हाँ, बीपी की गोली" still extracts a real name (guard is whole-name only).
  const real = extractMedName('हाँ, बीपी की गोली')
  assert.ok(real.length > 0 && real !== 'हाँ', 'a yes-prefixed medicine phrase must still proceed')
  assert.equal(extractMedName('हाँ'), 'हाँ', 'but a bare हाँ is caught by the guard')
})

// --- Item 2: partial-first-week baseline is disclosed in the UI (N2). ---
test('firstWeekVoiceShare reports how many days were actually logged', () => {
  const log = {
    '2026-11-20': { bp: { time: '08:05', source: 'voice' } },
    '2026-11-21': { bp: { time: '08:05', source: 'voice' } },
    '2026-11-27': { bp: { time: '08:05', source: 'voice' } },
  }
  const meds = [{ id: 'bp' }, { id: 'diabetes' }]
  const first = firstWeekVoiceShare(log, meds)
  assert.equal(first.days, 2, 'only 2 days were logged inside the first-week window')
  assert.equal(first.voice, 2)
  assert.equal(first.scheduled, 14, 'the denominator still assumes 7 days')
  const full = firstWeekVoiceShare(
    Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`2026-11-${20 + i}`, { bp: { time: '08:05', source: 'voice' } }])),
    meds,
  )
  assert.equal(full.days, 7, 'a full first week reports 7 days')
})

test('the log section shows the partial-baseline caveat while days < 7', () => {
  // Fix pass 15: the log section lives in LogSection.jsx now.
  const logSource = readFileSync(new URL('../src/components/LogSection.jsx', import.meta.url), 'utf8')
  assert.ok(logSource.includes('weekVoiceFirst.days < 7'), 'the UI must branch on the logged-day count')
  assert.ok(logSource.includes("L('weekVoiceFirstPartial'"), 'the caveat must use the new i18n key')
  assert.ok(STRINGS.hi.weekVoiceFirstPartial && STRINGS.en.weekVoiceFirstPartial, 'weekVoiceFirstPartial must exist in both languages')
  assert.match(STRINGS.hi.weekVoiceFirstPartial, /{days}/, 'the Hindi caveat must name the logged days')
})

// --- Item 1: "voice-initiated", not "voice-confirmed" (N1). ---
test('deck + README call the 80% measure voice-initiated', () => {
  assert.ok(deckSource.includes('of scheduled doses voice-initiated each week'), 'deck headline must say voice-initiated')
  assert.ok(deckSource.includes('the app computes the weekly voice-initiated share'), 'deck measure text must say voice-initiated')
  assert.ok(readme.includes('आवाज़ से शुरू हो (voice-initiated)'), 'README target must say voice-initiated')
  assert.equal((deckSource.match(/confirmed by voice/g) || []).length, 0, 'no "confirmed by voice" claim may survive in the deck')
  assert.equal((readme.match(/आवाज़ से पुष्टि/g) || []).length, 0, 'no "आवाज़ से पुष्टि" claim may survive in the README')
  assert.ok(guardSource.includes('the app computes the weekly voice-initiated share'), 'the deck guard must pin the new wording')
  assert.equal((guardSource.match(/voice-confirmed share/g) || []).length, 0, 'the guard must not pin the old wording')
})

// --- Item 2: denominator disclosures are two-sided (N2). ---
test('deck + README disclose adding mid-week and the partial first week', () => {
  assert.ok(deckSource.includes('adding one mid-week inflates it for the days before it existed'), 'deck must disclose the add-mid-week edge')
  assert.ok(deckSource.includes('reads low until a full first week exists'), 'deck must disclose the partial-baseline edge')
  assert.ok(readme.includes('दवाई जोड़ने से हर उन दिनों के लिए भी बड़ा हो जाता है'), 'README must disclose the add-mid-week edge')
  assert.ok(readme.includes('पहला हफ़्ता पूरा 7 दिन न होने पर आधार-मान कम दिखता है'), 'README must disclose the partial-baseline edge')
})

// --- Item 3: platform-neutral browser wording (F3). ---
test('no "desktop Chrome" narrowing survives in the docs or deck', () => {
  for (const [name, src] of [['deck', deckSource], ['README', readme], ['USER-GUIDE', guide]]) {
    assert.equal((src.match(/desktop Chrome/g) || []).length, 0, `${name} must not say desktop Chrome`)
    assert.equal((src.match(/डेस्कटॉप Chrome/g) || []).length, 0, `${name} must not say डेस्कटॉप Chrome`)
    assert.equal((src.match(/laptop\/desktop/g) || []).length, 0, `${name} must not say laptop/desktop`)
  }
  assert.ok(deckSource.includes('tested on desktop'), 'the deck must still disclose the tested platform')
  assert.ok(readme.includes('डेस्कटॉप पर जाँचा गया है'), 'the README must still disclose the tested platform')
  assert.ok(guide.includes('tested on desktop'), 'the guide must still disclose the tested platform')
})
