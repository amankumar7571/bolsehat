import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseMoodEn, extractMedNameEn } from '../src/lib/parseEnglish.js'
import { parseMood, parseYesNo, extractMedName } from '../src/lib/parseHindi.js'
import { resolveCheckin } from '../src/lib/checkin.js'

// Fix pass 5 (29 Nov): F1 — the auto-listen loop resumed with stale
// mic-tap-time closures, so no multi-turn voice flow could complete by
// voice (turn-2 "हाँ" hit a handler where pendingDose was still null).
// The fix mirrors latest state into refs synced after every render.
// A React render is not available to node --test, so the wiring is
// pinned by source assertions (same pattern as tests/structural.test.js);
// the pure-parser behaviour is probed directly.

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
const userGuide = readFileSync(new URL('../USER-GUIDE.md', import.meta.url), 'utf8')
const videoScript = readFileSync(new URL('../DEMO-VIDEO-SCRIPT.md', import.meta.url), 'utf8')

test('F1: the loop machinery mirrors latest state into refs synced after every render', () => {
  assert.ok(appSource.includes('const langRef = useRef(lang)'), 'a latest-language ref must exist')
  assert.ok(appSource.includes('const convRef = useRef(null)'), 'a latest-conversation-state ref must exist')
  assert.ok(appSource.includes('const handlersRef = useRef(null)'), 'a latest-handlers ref must exist')
  const syncStart = appSource.indexOf('// Sync the latest-state refs')
  assert.ok(syncStart > 0, 'the sync effect must be present')
  const syncBlock = appSource.slice(syncStart, appSource.indexOf('})', syncStart))
  assert.ok(syncBlock.includes('langRef.current = lang'), 'the sync must mirror the language')
  assert.ok(syncBlock.includes('convRef.current = {'), 'the sync must mirror conversation state')
  assert.ok(syncBlock.includes('pendingDose,'), 'convRef must mirror pendingDose')
  assert.ok(syncBlock.includes('pendingTapDose,'), 'convRef must mirror pendingTapDose')
  assert.ok(syncBlock.includes('pendingSymptom,'), 'convRef must mirror pendingSymptom')
  assert.ok(syncBlock.includes('awaitingAnswer,'), 'convRef must mirror awaitingAnswer')
  assert.ok(syncBlock.includes('pendingCheckin,'), 'convRef must mirror pendingCheckin')
  assert.ok(syncBlock.includes('handlersRef.current = {'), 'the sync must mirror the handlers')
  for (const mode of ['dose: handleDoseSpeech', 'symptom: handleSymptomSpeech', 'addmed: handleAddMedSpeech', 'checkin: handleCheckinSpeech', 'remaining: handleRemainingSpeech']) {
    assert.ok(syncBlock.includes(mode), `handlersRef must mirror ${mode}`)
  }
  assert.ok(!syncBlock.includes('}, ['), 'the sync effect must run after EVERY render, not on a dep list')
})

test('F1: handlerForMode returns the latest handler from the ref, not the tap-time closure', () => {
  const fn = appSource.slice(appSource.indexOf('// The handler a resumed listen uses'), appSource.indexOf('// ---------- Dose logging'))
  assert.ok(fn.includes('const latest = handlersRef.current'), 'handlerForMode must read the ref')
  assert.ok(fn.includes('if (mode === \'dose\') return latest.dose'), 'dose must resolve through the ref')
  assert.ok(fn.includes('if (mode === \'symptom\') return latest.symptom'), 'symptom must resolve through the ref')
  assert.ok(fn.includes('if (mode === \'addmed\') return latest.addmed'), 'addmed must resolve through the ref')
  assert.ok(fn.includes('if (mode === \'checkin\') return latest.checkin'), 'checkin must resolve through the ref')
  assert.ok(fn.includes('if (mode === \'remaining\') return latest.remaining'), 'remaining must resolve through the ref')
  assert.ok(fn.includes('return latest.dose'), 'the unknown-mode fallback must also use the ref')
})

test('F1: tryResume resolves the resumed handler through handlerForMode', () => {
  const fn = appSource.slice(appSource.indexOf('function tryResume()'), appSource.indexOf('function scheduleResume()'))
  assert.ok(fn.includes('listen(mode, handlerForMode(mode))'), 'the resume must re-resolve the handler per turn')
})

test('F1: listen() hears the current language and scores alternatives on current state', () => {
  // Fix pass 8: recognition may be forced to the other language for a
  // cross-language retry, but the DEFAULT is still the current one.
  assert.ok(appSource.includes("const recogLang = opts.retryLang || langRef.current"), 'recognition must default to the current language')
  assert.ok(appSource.includes("recog.lang = recogLang === 'en' ? 'en-IN' : 'hi-IN'"), 'recognition must use the recognition language')
  assert.ok(appSource.includes('pickBestAlternative(alternatives, mode, recogLang, ctx)'), 'alternative scoring must use the recognition language')
  assert.ok(appSource.includes('const c = convRef.current || { meds, pendingDose, pendingTapDose, pendingSymptom, awaitingAnswer, pendingCheckin }'), 'the alternatives context must come from the ref')
  assert.ok(appSource.includes('meds: c.meds.map((m) => ({ ...m, name: medDisplayName(m, recogLang) }))'), 'medicine names must render in the recognition language')
  assert.ok(appSource.includes('pendingConfirm: Boolean(c.pendingDose || c.pendingTapDose || c.pendingSymptom)'), 'pendingConfirm must come from the ref')
})

test('F1: say() speaks the current language when no override is given', () => {
  assert.ok(appSource.includes('const activeLang = langOverride || langRef.current'), 'say must default to the current language')
})

test('F1: loop-machinery messages render in the current language, not the tap-time one', () => {
  assert.ok(appSource.includes("const Ls = (key, vars) => t(langRef.current, key, vars)"), 'an Ls helper must exist')
  assert.equal((appSource.match(/say\(L\('tapMicAgain'\)\)/g) || []).length, 0, 'no tap-again line may render from a stale closure')
  assert.ok((appSource.match(/say\(Ls\('tapMicAgain'\)\)/g) || []).length >= 4, 'all four tap-again sites must use Ls')
  assert.equal((appSource.match(/say\(L\('stopOk'\)\)/g) || []).length, 0, 'the stop line must not render from a stale closure')
  assert.ok(appSource.includes("say(Ls('stopOk'))"), 'stopListening must use Ls')
})

test('F1: switchLanguage keeps the loop alive and re-speaks in the new language', () => {
  const fn = appSource.slice(appSource.indexOf('function switchLanguage()'), appSource.indexOf('// ---------- Section guard'))
  assert.equal((fn.match(/loopModeRef\.current = null/g) || []).length, 0, 'toggling must not clear the loop mode')
  assert.ok(fn.includes("say(pendingQuestionText("), 'the pending question must be re-spoken')
  assert.ok(fn.includes(', next)'), 'the re-spoken question must use the new language override')
  assert.ok(fn.includes("loopEvent({ type: 'heard' })"), 'the machine must be in SPEAKING for the re-spoken question')
})

test('F1: a bare yes/no is never a medicine name', () => {
  // The guard is load-bearing: both extractors return the bare answer
  // as the "name" — without the guard, "हाँ" became a medicine called "हाँ".
  assert.equal(extractMedName('हाँ'), 'हाँ', 'extractMedName returns the bare answer as a name')
  assert.equal(extractMedNameEn('yes'), 'yes', 'extractMedNameEn returns the bare answer as a name')
  assert.ok(appSource.includes('const bareYesNo = ['), 'the bare-answer guard must exist')
  assert.ok(appSource.includes("if (bareYesNo.includes(name.trim().toLowerCase()))"), 'the guard must match the whole extracted name')
  const guard = appSource.slice(appSource.indexOf('const bareYesNo = ['), appSource.indexOf('if (!time) {', appSource.indexOf('const bareYesNo = [')))
  // Fix pass 8: the guard returns false now — finalize speaks the
  // sorry (after the one retry) instead of the handler speaking it.
  assert.ok(guard.includes('return false'), 'a bare answer must be treated as not-understood, not stored')
  assert.equal((guard.match(/setPendingMed/g) || []).length, 0, 'a bare answer must never become a pending medicine')
})

test('Mood negation: English filler widening ("not at all well" etc.)', () => {
  for (const text of ['not at all well', 'not all that great', 'not exactly well', 'not feeling all that well']) {
    assert.equal(parseMoodEn(text), 'kharab', `${text} must be a bad day`)
  }
  // Regressions: the previously fixed phrasings still hold.
  for (const text of ['not feeling great', 'not so well', 'not very good', 'not fine', 'not good']) {
    assert.equal(parseMoodEn(text), 'kharab', `${text} must still be a bad day`)
  }
  assert.equal(parseMoodEn('I feel good'), 'accha', 'a bare positive is still a good day')
})

test('Mood negation: "not … bad" idioms are okay, not a bad day', () => {
  for (const text of ['not too bad', 'not that bad', 'not so bad', 'not feeling too bad', 'not bad', 'not feeling terrible']) {
    assert.equal(parseMoodEn(text), 'theek', `${text} must be okay`)
  }
  assert.equal(parseMoodEn('I feel bad'), 'kharab', 'a bare "bad" is still a bad day')
})

test('Mood negation: Roman "nahin"/"naahi" inverts in both parsers', () => {
  for (const text of ['accha nahin lag raha', 'theek nahin hai', 'achha naahi hai', 'accha nahi lag raha']) {
    assert.equal(parseMoodEn(text), 'kharab', `parseMoodEn(${text}) must be a bad day`)
    assert.equal(parseMood(text), 'kharab', `parseMood(${text}) must be a bad day`)
  }
  assert.equal(parseMood('bura nahin lag raha'), 'theek', '"not feeling bad" stays okay in Hindi too')
  assert.equal(parseMood('kharab nahin'), 'theek', '"not bad" stays okay in Hindi too')
  // "accha hai" has no bare-Roman-positive branch in the English parser —
  // the checkin dispatch falls back to the Hindi parser, which reads it.
  assert.equal(resolveCheckin('accha hai', 'en', null).mood, 'accha', 'the fallback must still read a Roman positive')
  assert.equal(resolveCheckin('accha nahin lag raha', 'en', null).mood, 'kharab', 'the fallback path must invert too')
})

test('Yes/no: Roman "nahin" answers No', () => {
  for (const text of ['nahin', 'naahin', 'nahi']) {
    assert.equal(parseYesNo(text), 'no', `${text} must parse as no`)
  }
  assert.equal(parseYesNo('haan'), 'yes', 'haan still parses as yes')
  assert.deepEqual(resolveCheckin('nahin', 'hi', { mood: 'accha' }), { action: 'cancel' }, '"nahin" must cancel a pending checkin')
})

test('H1: README measures a 90-day window, not a whole quarter', () => {
  assert.ok(readme.includes('90 दिन की अवधि नापी जा सकती है'), 'README must state a 90-day window is measurable')
  assert.ok(!readme.includes('इसलिए पूरा समय नापा जा सकता है'), 'the false whole-period claim must be gone')
  assert.ok(readme.includes('डिवाइस पर 10 मिनट के भीतर स्वीकार हो'), 'the 90% headline must say on-device, not by family')
  assert.ok(!readme.includes('परिवार द्वारा 10 मिनट'), 'the misleading "by family" headline must be gone')
})

test('Docs quote the current consent button, not the old one', () => {
  assert.ok(userGuide.includes('मैं सहमत हूँ — शुरू कीजिए'), 'USER-GUIDE must quote the consent button')
  assert.ok(videoScript.includes('मैं सहमत हूँ — शुरू कीजिए'), 'the video script must quote the consent button')
  assert.ok(!userGuide.includes('समझ गया — शुरू कीजिए'), 'USER-GUIDE must not quote the old button')
  assert.ok(!videoScript.includes('समझ गया — शुरू कीजिए'), 'the video script must not quote the old button')
  assert.ok(userGuide.includes('? मदद — कैसे इस्तेमाल करें'), 'USER-GUIDE must name the real help button')
})
