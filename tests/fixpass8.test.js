import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { GRACE_MS, hasDevanagari, looksLikeOtherLanguage, decideRetryKind } from '../src/lib/retry.js'
import { parseTimeEn } from '../src/lib/parseEnglish.js'
import { parseTimeFromSpeech, parseSymptom, extractMedName } from '../src/lib/parseHindi.js'
import { parseSymptomEn, extractMedNameEn } from '../src/lib/parseEnglish.js'
import { answerGeneralQuestion } from '../src/lib/questions.js'
import { STRINGS } from '../src/lib/i18n.js'

// Fix pass 8 (29 Nov): three live-test bugs.
// (1) "Sorry too early" — Chrome finalized on the first pause, so a
//     slow speaker got a sorry for a half sentence. Now: continuous +
//     interim results with a quiet-grace, and one continuation re-listen
//     before any sorry.
// (2) Switching options was refused — startListen/toggleSection/
//     switchLanguage re-spoke the pending question instead of
//     switching. Now an explicit tap abandons the unconfirmed pending
//     state and switches.
// (3) Hindi spoken in English mode was not understood — recognition
//     was single-language. Now a no-parse turn gets one cross-language
//     re-listen, and the text parsers fall back across languages too.

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const loopSource = readFileSync(new URL('../src/lib/loop.js', import.meta.url), 'utf8')

// --- Bug 1+3: the retry decision (pure). ---

test('retry: grace is ~1.5s', () => {
  assert.equal(GRACE_MS, 1500)
})

test('retry: Devanagari detection', () => {
  assert.equal(hasDevanagari('मुझे बुखार है'), true)
  assert.equal(hasDevanagari('BP tablet le li'), false)
  assert.equal(hasDevanagari(''), false)
})

test('retry: Hindi in English mode looks like the other language', () => {
  // Devanagari in the transcript.
  assert.equal(looksLikeOtherLanguage('मुझे बुखार है', 'en'), true)
  assert.equal(looksLikeOtherLanguage('बीपी की गोली ले ली', 'en'), true)
  // Roman Hindi words.
  assert.equal(looksLikeOtherLanguage('subah 8 baje', 'en'), true)
  assert.equal(looksLikeOtherLanguage('BP tablet le li', 'en'), true)
  assert.equal(looksLikeOtherLanguage('meri dawai kab hai', 'en'), true)
  // No recognizable word in either language: most likely
  // other-language speech misheard as garbage.
  assert.equal(looksLikeOtherLanguage('beep ke go lee', 'en'), true)
  assert.equal(looksLikeOtherLanguage('xyzq', 'en'), true)
})

test('retry: a cut-off English sentence is a continuation, not a language switch', () => {
  assert.equal(looksLikeOtherLanguage('I took the BP', 'en'), false)
  assert.equal(looksLikeOtherLanguage('I took my medicine', 'en'), false)
  assert.equal(looksLikeOtherLanguage('BP tablet', 'en'), false)
  assert.equal(looksLikeOtherLanguage('what time', 'en'), false)
  assert.equal(looksLikeOtherLanguage('', 'en'), false)
})

test('retry: English in Hindi mode looks like the other language; Hindi does not', () => {
  assert.equal(looksLikeOtherLanguage('I took my medicine', 'hi'), true)
  assert.equal(looksLikeOtherLanguage('when is my next dose', 'hi'), true)
  assert.equal(looksLikeOtherLanguage('बीपी की गोली ले ली', 'hi'), false)
  assert.equal(looksLikeOtherLanguage('मुझे बुखार है', 'hi'), false)
  // Mixed script still counts as Hindi (Devanagari present).
  assert.equal(looksLikeOtherLanguage('बीपी tablet', 'hi'), false)
})

test('retry: decideRetryKind returns exactly one of the two kinds', () => {
  assert.equal(decideRetryKind('मुझे बुखार है', 'en'), 'cross')
  assert.equal(decideRetryKind('I took the BP', 'en'), 'continue')
  assert.equal(decideRetryKind('I took my medicine', 'hi'), 'cross')
  assert.equal(decideRetryKind('बीपी की गोली ले ली', 'hi'), 'continue')
})

// --- Bug 1 (fix pass 10): one-shot is the default listen mode. ---
// Continuous + interim (fix pass 8) never delivered on the user's
// device: Chrome ended the session every few seconds, and every
// silent restart re-armed the 8 s fallback timer (so it never fired)
// and discarded any interim fragment. The pass-7 one-shot behaviour
// is the default again: a final result finalizes the turn at once.

test('listen: one-shot recognition by default; a final result finalizes the turn at once', () => {
  const fn = appSource.slice(appSource.indexOf('function listen(mode, onResult'), appSource.indexOf('// The handler a resumed listen uses'))
  assert.ok(fn.includes('recog.continuous = false'), 'one-shot is the default mode')
  assert.ok(fn.includes('recog.interimResults = false'), 'no interim results in one-shot mode')
  assert.ok(fn.includes('if (processedFinals > 0) { finalize(); return }'), 'a final result finalizes the turn immediately')
  assert.ok(fn.includes('const finalize = () => {'), 'finalize must exist')
  assert.ok(fn.includes('recog.maxAlternatives = 3'), 'the 3 alternatives stay')
  assert.ok(fn.includes('recog.lang = recogLang'), 'the recognition language must come from the retry override or the active language')
})

test('listen: a settled session never speaks a retry for a turn already answered', () => {
  const fn = appSource.slice(appSource.indexOf('function listen(mode, onResult'), appSource.indexOf('// The handler a resumed listen uses'))
  assert.ok(fn.includes('let settled = false'), 'a per-session settled flag must exist')
  assert.ok(fn.includes('if (sessionIdRef.current !== sessionId || settled) return'), 'onresult/onerror/onend must ignore a settled session')
  assert.ok(fn.includes('settled = true'), 'finalize must settle the session before aborting')
})

test('listen: a no-parse turn gets exactly one extra listen, then the sorry', () => {
  const fn = appSource.slice(appSource.indexOf('const finalize = () => {'), appSource.indexOf('recog.onresult'))
  assert.ok(fn.includes('const handled = onResult(full)'), 'the handler result must decide the retry')
  assert.ok(fn.includes('if (handled !== false) return'), 'a handled turn must not retry')
  assert.ok(fn.includes('if (turnRetryRef.current) {'), 'the retry budget must be checked')
  assert.ok(fn.includes("registerVoiceFail()\n        say(Ls(notUnderstoodKeyFor(mode)))"), 'after the spent retry the sorry is spoken once')
  assert.ok(fn.includes("decideRetryKind(full, langRef.current) === 'cross'"), 'the retry kind must come from the decision helper')
  assert.ok(fn.includes("listen(mode, handlerForMode(mode), { isRetry: true, retryLang: other })"), 'a cross retry must re-listen in the other language')
  assert.ok(fn.includes("listen(mode, handlerForMode(mode), { isRetry: true, accumulateWith: full })"), 'a continuation must carry the first half over')
  assert.ok(fn.includes("setMessage(Ls('continuePrompt'))"), 'the continuation must speak its prompt')
  // The budget resets on a fresh listen and is spent by a retry.
  const listenFn = appSource.slice(appSource.indexOf('function listen(mode, onResult'), appSource.indexOf('// The handler a resumed listen uses'))
  assert.ok(listenFn.includes('if (!opts.isRetry) turnRetryRef.current = false'), 'a fresh listen must reset the budget')
  assert.ok(listenFn.includes('turnRetryRef.current = true'), 'a retry must spend the budget')
})

test('listen: the sorry lines are spoken only from finalize, never inside a flow handler', () => {
  for (const key of ['doseNotUnderstood', 'symptomNotUnderstood', 'addMedNotUnderstood', 'checkinNotUnderstood']) {
    assert.equal((appSource.match(new RegExp(key, 'g')) || []).length, 1, `${key} must appear exactly once — in notUnderstoodKeyFor`)
  }
  assert.ok(appSource.includes("say(Ls(notUnderstoodKeyFor(mode)))"), 'the sorry must go through the mode helper')
  assert.ok(appSource.includes("function notUnderstoodKeyFor(mode)"), 'the mode helper must exist')
  assert.ok(appSource.includes("return (convRef.current && convRef.current.pendingCheckin) ? 'tapSayYesNo' : 'checkinNotUnderstood'"), 'a pending check-in must re-ask yes/no, not the generic sorry')
})

test('handlers: not-understood returns false so the retry can run', () => {
  for (const fn of ['handleDoseSpeech', 'handleAddMedSpeech', 'handleCheckinSpeech', 'processSymptomText']) {
    const start = appSource.indexOf(`function ${fn}(`)
    assert.ok(start !== -1, `${fn} must exist`)
    const body = appSource.slice(start, appSource.indexOf('\n  }\n', start))
    assert.ok(body.includes('return false'), `${fn} must return false when it does not parse`)
  }
  // The yes/no re-ask branches stay handled (they re-ask in different
  // words and yes/no already falls back cross-language).
  // Fix pass 11b collapsed the two dose branches into one: the re-ask
  // is now a ternary — voice mode still hears doseSayYesNo, tap mode
  // hears its own tapSayYesNo line.
  assert.ok(appSource.includes("say(L(pendingDoseWasTap ? 'tapSayYesNo' : 'doseSayYesNo'))"), 'the dose yes/no re-ask must stay')
  assert.ok(appSource.includes("say(L('addMedConfirmAsk'))"), 'the add-med confirm re-ask must stay')
})

// --- Bug 2: an explicit tap switches. ---

test('switch: abandoning clears every unconfirmed pending state, never a confirmed one', () => {
  const fn = appSource.slice(appSource.indexOf('function abandonPending()'), appSource.indexOf('// ---------- Section guard'))
  for (const setter of ['setPendingDose(null)', 'setPendingTapDose(null)', 'setPendingSymptom(null)', 'setSymptomDraft(null)', "setSymptomQuestion('')", 'setAwaitingAnswer(null)', 'setPendingMed(null)', 'setPendingCheckin(null)', 'setPendingDelete(null)', 'setPendingHelp(false)', 'setAwaitingDoseChoice(false)']) {
    assert.ok(fn.includes(setter), `abandonPending must clear ${setter}`)
  }
  assert.ok(fn.includes('addMedTimeFailsRef.current = 0'), 'the per-flow add-med counter must reset')
  // Nothing here saves or deletes: no writeDose / deleteMed / recordCheckin call.
  assert.equal((fn.match(/writeDose|deleteMed\(|recordCheckin\(/g) || []).length, 0, 'abandoning must never save or delete anything')
})

test('switch: startListen abandons and switches instead of refusing', () => {
  const fn = appSource.slice(appSource.indexOf('function startListen('), appSource.indexOf('// Move keyboard focus'))
  assert.ok(fn.includes('abandonPending()'), 'startListen must abandon the pending confirm')
  assert.ok(fn.includes("speakThenListen(mode)"), 'the loop must restart cleanly in the new mode')
  assert.ok(fn.includes("say(L('switchLeaving'))"), 'the switch must say the leaving line')
  assert.equal((fn.match(/reSpeakPending/g) || []).length, 0, 'startListen must never re-speak the old question')
})

test('switch: toggleSection abandons instead of blocking the collapse', () => {
  const fn = appSource.slice(appSource.indexOf('function toggleSection('), appSource.indexOf('function startListen('))
  assert.ok(fn.includes('abandonPending()'), 'toggling away must abandon the pending confirm')
  assert.ok(fn.includes("say(L('switchLeaving'))"), 'the toggle must say the leaving line')
  assert.equal((fn.match(/reSpeakPending/g) || []).length, 0, 'toggleSection must never re-speak the old question')
})

test('switch: switchLanguage abandons the pending question but keeps the loop alive', () => {
  const fn = appSource.slice(appSource.indexOf('function switchLanguage()'), appSource.indexOf('// ---------- Section guard'))
  assert.ok(fn.includes('abandonPending()'), 'a toggle with a pending question must abandon it')
  assert.ok(fn.includes("say(t(next, 'switchLeaving'), next)"), 'the leaving line must speak in the NEW language')
  assert.ok(fn.includes("say(pendingQuestionText("), 'with nothing pending the question is still re-spoken')
  assert.ok(fn.includes("loopEvent({ type: 'heard' })"), 'the machine must be in SPEAKING for the re-spoken line')
  assert.equal((fn.match(/loopModeRef\.current = null/g) || []).length, 0, 'toggling must not clear the loop mode')
  assert.equal((appSource.match(/reSpeakPending/g) || []).length, 0, 'reSpeakPending must be gone everywhere')
})

test('switch: the new keys exist in both languages', () => {
  for (const key of ['continuePrompt', 'switchLeaving']) {
    assert.ok(STRINGS.hi[key] && STRINGS.en[key], `${key} must exist in both languages`)
    assert.ok(STRINGS.hi[key].length > 0 && STRINGS.en[key].length > 0, `${key} must not be empty`)
  }
})

// --- Bug 3: the other language parses at the text level too. ---

test('cross-language text: a Hindi symptom parses in English mode via the fallback', () => {
  // The English parser alone finds nothing — that is why the Hindi
  // transcript used to fail in English mode.
  assert.deepEqual(parseSymptomEn('मुझे बुखार है').symptoms, [])
  assert.deepEqual(parseSymptom('मुझे बुखार है').symptoms.map((s) => s.key), ['bukhaar'])
  const fn = appSource.slice(appSource.indexOf('const parseSymptomFor'), appSource.indexOf('const parseYesNoFor'))
  assert.ok(fn.includes('primary.symptoms.length > 0'), 'the active parser must win when it finds a symptom')
  assert.ok(fn.includes("return lang === 'en' ? parseSymptom(text) : parseSymptomEn(text)"), 'the other parser must run when the active one finds nothing')
})

test('cross-language text: a Devanagari medicine name goes to the Hindi extractor', () => {
  // The English extractor would keep "सुबह"/"बजे" in the name.
  assert.equal(extractMedNameEn('मल्टीविटामिन सुबह 8 बजे'), 'मल्टीविटामिन सुबह बजे')
  assert.equal(extractMedName('मल्टीविटामिन सुबह 8 बजे'), 'मल्टीविटामिन')
  assert.equal(extractMedNameEn('BP tablet at 8 in the morning'), 'bp')
  const fn = appSource.slice(appSource.indexOf('const extractMedNameFor'), appSource.indexOf('// Find a medicine by spoken name'))
  assert.ok(fn.includes("hasDeva"), 'the extractor must follow the script of the text')
  assert.ok(fn.includes("hiFirst ? extractMedName(text) : extractMedNameEn(text)"), 'a Devanagari name must use the Hindi extractor')
})

test('cross-language text: dose and remaining checks are bilingual', () => {
  const doseFn = appSource.slice(appSource.indexOf('function handleDoseSpeech'), appSource.indexOf('// One canonical dose confirm'))
  assert.ok(doseFn.includes("/\\b(took|taken)\\b|\\bhad it\\b/i.test(text) || /ले ली|ली है|खा ली/.test(text)"), 'bareTaken must match both languages')
  const remFn = appSource.slice(appSource.indexOf('function handleRemainingSpeech'), appSource.indexOf('// ---------- Flow C'))
  assert.ok(remFn.includes("/\\b(left|remaining)\\b|\\bwhat else\\b|\\bstill to take\\b/i.test(text)"), 'the remaining check must keep the English words')
  assert.ok(remFn.includes('/बची|बची हुई|कौन सी दवाई|कौनसी दवाई|क्या बचा|बचा है|बाकी|और क्या बचा/.test(text)'), 'the remaining check must keep the Hindi words')
})

// --- Regressions: the flows still work. ---

test('regression: add-med time cases from fix pass 7 still parse', () => {
  assert.equal(parseTimeEn('only morning'), '08:00')
  assert.equal(parseTimeEn('8 morning'), '08:00')
  assert.equal(parseTimeEn('9 morning'), '09:00')
  assert.equal(parseTimeFromSpeech('8 morning'), '08:00')
  assert.equal(parseTimeFromSpeech('subah'), '08:00')
  assert.equal(parseTimeFromSpeech('sirf subah'), '08:00')
  assert.equal(parseTimeFromSpeech('shaam'), '20:00')
  assert.equal(parseTimeFromSpeech('dopehar'), '14:00')
  assert.equal(parseTimeFromSpeech('raat'), '21:00')
})

test('regression: general questions still defer to the flows', () => {
  const ctx = { medicines: [{ id: 'bp', name: 'बीपी की गोली', time: '08:00' }], todayLog: {}, now: new Date(2026, 10, 29, 10, 0) }
  assert.equal(answerGeneralQuestion('BP tablet le li', 'hi', ctx), null, 'a dose log is not a question')
  assert.equal(answerGeneralQuestion('kya bacha hai', 'hi', ctx), null, 'what is left is its own flow')
  assert.equal(answerGeneralQuestion('mujhe bukhaar hai', 'hi', ctx), null, 'a symptom report is not a question')
  assert.equal(answerGeneralQuestion('8 morning', 'hi', ctx), null, 'a time answer is not a question')
  assert.equal(answerGeneralQuestion('what medicines do I have', 'en', ctx).key, 'qListMeds')
  assert.equal(answerGeneralQuestion('meri dawaiyaan kaun si hain', 'hi', ctx).key, 'qListMeds')
})

test('regression: loop machine, 20s timer and fallback budget are intact', () => {
  assert.ok(appSource.includes('resumeDecision({'), 'the resume guard must stay')
  assert.ok(appSource.includes('LOOP_STATES.WAITING'), 'the waiting state must stay')
  assert.ok(appSource.includes('}, 20000)'), 'the 20-second listen timer must stay')
  assert.ok(appSource.includes('voiceFails >= 2'), 'the two-failure fallback must stay')
  assert.ok(loopSource.includes('export const RESUME_MAX_ATTEMPTS = 6'), 'the resume budget must stay')
  assert.ok(appSource.includes('resumeAttemptsRef'), 'the resume attempts must still be tracked')
})
