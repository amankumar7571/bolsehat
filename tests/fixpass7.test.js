import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseTimeEn } from '../src/lib/parseEnglish.js'
import { parseTimeFromSpeech } from '../src/lib/parseHindi.js'
import { answerGeneralQuestion } from '../src/lib/questions.js'
import { STRINGS } from '../src/lib/i18n.js'

// Fix pass 7 (29 Nov): (1) the add-medicine time loop — "8 morning" /
// "only morning" repeated the identical "what time?" question forever;
// (2) a rule-based general-questions layer (list / next dose / taken
// today / count / time / help) so the app answers basic questions
// instead of only accepting its programmed flows.

const appSource = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')

// --- Priority 1: bare period words are a valid time answer. ---

test('EN time: bare period words map to their default hour', () => {
  assert.equal(parseTimeEn('only morning'), '08:00')
  assert.equal(parseTimeEn('morning'), '08:00')
  assert.equal(parseTimeEn('only in the morning'), '08:00')
  assert.equal(parseTimeEn('just morning'), '08:00')
  assert.equal(parseTimeEn('in the morning'), '08:00')
  assert.equal(parseTimeEn('evening'), '20:00')
  assert.equal(parseTimeEn('only evening'), '20:00')
  assert.equal(parseTimeEn('afternoon'), '14:00')
  assert.equal(parseTimeEn('night'), '21:00')
})

test('EN time: numbered forms keep priority over the bare default', () => {
  assert.equal(parseTimeEn('8 morning'), '08:00')
  assert.equal(parseTimeEn('8 in the morning'), '08:00')
  assert.equal(parseTimeEn('8 am'), '08:00')
  assert.equal(parseTimeEn('9 morning'), '09:00', 'the number wins, not the 08:00 default')
  assert.equal(parseTimeEn('8 night'), '20:00', 'the number wins, not the 21:00 default')
  assert.equal(parseTimeEn('what time is it'), null, 'a question is still not a time')
})

test('HI time: bare period words (Devanagari, Roman, English) map to their default hour', () => {
  assert.equal(parseTimeFromSpeech('8 morning'), '08:00')
  assert.equal(parseTimeFromSpeech('only morning'), '08:00')
  assert.equal(parseTimeFromSpeech('morning'), '08:00')
  assert.equal(parseTimeFromSpeech('only evening'), '20:00')
  assert.equal(parseTimeFromSpeech('subah'), '08:00')
  assert.equal(parseTimeFromSpeech('sirf subah'), '08:00')
  assert.equal(parseTimeFromSpeech('keval subah'), '08:00')
  assert.equal(parseTimeFromSpeech('shaam'), '20:00')
  assert.equal(parseTimeFromSpeech('sirf shaam'), '20:00')
  assert.equal(parseTimeFromSpeech('dopehar'), '14:00')
  assert.equal(parseTimeFromSpeech('raat'), '21:00')
})

test('HI time: numbered forms keep priority over the bare default', () => {
  assert.equal(parseTimeFromSpeech('subah 8 baje'), '08:00')
  assert.equal(parseTimeFromSpeech('8 baje subah'), '08:00')
  assert.equal(parseTimeFromSpeech('sirf subah 8 baje'), '08:00')
  assert.equal(parseTimeFromSpeech('8 evening'), '20:00')
  assert.equal(parseTimeFromSpeech('8 night'), '20:00', 'the number wins, not the 21:00 default')
  assert.equal(parseTimeFromSpeech('समय बताइए'), null, 'no period word is still not a time')
})

test('App.jsx parseTimeFor tries both language parsers', () => {
  const m = appSource.match(/const parseTimeFor = \(text\) => ([^\n]+)/)
  assert.ok(m, 'parseTimeFor must exist')
  assert.ok(m[1].includes('parseWithFallback'), 'it must use the fallback helper')
  assert.ok(m[1].includes('parseTimeFromSpeech'), 'it must try the Hindi parser')
  assert.ok(m[1].includes('parseTimeEn'), 'it must try the English parser')
})

test('App.jsx add-med time branch: a null time registers a failure and escalates instead of repeating', () => {
  const start = appSource.indexOf('if (pendingMed && !pendingMed.time)')
  const end = appSource.indexOf('if (pendingMed && pendingMed.time)', start)
  assert.ok(start !== -1 && end !== -1, 'the time branch must exist')
  const branch = appSource.slice(start, end)
  assert.ok(branch.includes('registerVoiceFail()'), 'a null time must count as a voice failure')
  assert.ok(branch.includes('addMedTimeFailsRef'), 'a per-flow counter must count the misses')
  assert.ok(branch.includes('addMedTimeFailsRef.current >= 2'), 'the 2nd miss must escalate')
  // The identical question is asked at most once in this branch.
  assert.equal((branch.match(/L\('addMedAskTime'/g) || []).length, 1, 'addMedAskTime must appear exactly once in the branch')
  // The escalation suggests a time and reads it back with the confirm
  // prompt, so the next turn goes through the yes/no confirm branch.
  assert.ok(branch.includes('periodDefaultTime(text)'), 'the suggestion must use the period the user named')
  assert.ok(branch.includes("|| '08:00'"), 'with no period word the suggestion falls back to morning 08:00')
  assert.ok(branch.includes('setPendingMed({ name: pendingMed.name, time: suggested })'), 'the suggestion must become the pending time')
  assert.ok(branch.includes("say(L('addMedConfirm'"), 'the escalation must speak the confirm prompt, not re-ask')
})

test('App.jsx add-med time-fail counter resets when the flow moves on', () => {
  assert.ok(appSource.includes('const addMedTimeFailsRef = useRef(0)'), 'the per-flow counter must exist')
  assert.ok((appSource.match(/addMedTimeFailsRef\.current = 0/g) || []).length >= 7, 'it must reset on parse, save and cancel paths')
})

// --- Priority 2: general questions. ---

const MEDS = [
  { id: 'bp', name: 'बीपी की गोली', time: '08:00' },
  { id: 'diabetes', name: 'डायबिटीज की दवाई', time: '14:00' },
  { id: 'vitamin', name: 'विटामिन की गोली', time: '21:00' },
]
const NOW_10 = new Date(2026, 10, 29, 10, 0) // 10:00 local
const NOW_07 = new Date(2026, 10, 29, 7, 0) // 07:00 local
const LOG_BP = { bp: { time: '08:05', source: 'voice' } }
const LOG_ALL = {
  bp: { time: '08:05', source: 'voice' },
  diabetes: { time: '14:02', source: 'voice' },
  vitamin: { time: '21:01', source: 'voice' },
}
const ctx = (todayLog = LOG_BP, now = NOW_10, medicines = MEDS) => ({ medicines, todayLog, now })

test('general questions: list-medicines in both languages', () => {
  const en = answerGeneralQuestion('what medicines do I have', 'en', ctx())
  assert.equal(en.key, 'qListMeds')
  assert.match(en.vars.list, /BP tablet/)
  assert.match(en.vars.list, /8:00 AM/)
  assert.match(en.vars.list, /2:00 PM/)
  const hi = answerGeneralQuestion('meri dawaiyaan kaun si hain', 'hi', ctx())
  assert.equal(hi.key, 'qListMeds')
  assert.match(hi.vars.list, /बीपी की गोली/)
  assert.match(hi.vars.list, /सुबह 8:00 बजे/)
  assert.equal(answerGeneralQuestion('kaun si dawai', 'hi', ctx()).key, 'qListMeds')
  const empty = answerGeneralQuestion('what medicines do I have', 'en', ctx({}, NOW_10, []))
  assert.equal(empty.key, 'qListMedsEmpty')
})

test('general questions: next-dose in both languages, including a Hinglish mix', () => {
  const en = answerGeneralQuestion('when is my next dose', 'en', ctx())
  assert.equal(en.key, 'qNextDose')
  assert.equal(en.vars.name, 'Diabetes medicine')
  assert.match(en.vars.time, /2:00 PM/)
  const hi = answerGeneralQuestion('agli dawa kab hai', 'hi', ctx())
  assert.equal(hi.key, 'qNextDose')
  assert.equal(hi.vars.name, 'डायबिटीज की दवाई')
  assert.match(hi.vars.time, /दोपहर 2:00 बजे/)
  // Hinglish mix: asked at 07:00 with nothing taken yet, the BP
  // tablet IS the next dose.
  const mix = answerGeneralQuestion('meri BP tablet kab hai', 'hi', ctx({}, NOW_07))
  assert.equal(mix.key, 'qNextDose')
  assert.equal(mix.vars.name, 'बीपी की गोली')
  assert.match(mix.vars.time, /सुबह 8:00 बजे/)
  // Everything taken: first dose tomorrow.
  const done = answerGeneralQuestion('when is my next dose', 'en', ctx(LOG_ALL))
  assert.equal(done.key, 'qNextDoseTomorrow')
  assert.equal(done.vars.name, 'BP tablet')
  assert.match(done.vars.time, /8:00 AM/)
})

test('general questions: taken-today in both languages, named and listed', () => {
  const listEn = answerGeneralQuestion('what did I take today', 'en', ctx())
  assert.equal(listEn.key, 'qTakenToday')
  assert.match(listEn.vars.list, /BP tablet/)
  assert.match(listEn.vars.list, /8:05 AM/)
  const listHi = answerGeneralQuestion('aaj kya liya', 'hi', ctx())
  assert.equal(listHi.key, 'qTakenToday')
  assert.match(listHi.vars.list, /बीपी की गोली/)
  const yes = answerGeneralQuestion('did I take my BP tablet today', 'en', ctx())
  assert.equal(yes.key, 'qTakenYes')
  assert.equal(yes.vars.name, 'BP tablet')
  assert.match(yes.vars.time, /8:05 AM/)
  const no = answerGeneralQuestion('did I take my vitamin tablet today', 'en', ctx())
  assert.equal(no.key, 'qTakenNo')
  assert.equal(no.vars.name, 'Vitamin tablet')
  assert.match(no.vars.time, /9:00 PM/)
  assert.equal(answerGeneralQuestion('aaj kya liya', 'hi', ctx({})).key, 'qTakenTodayNone')
  const unknown = answerGeneralQuestion('did I take my paracetamol today', 'en', ctx())
  assert.equal(unknown.key, 'qTakenUnknown')
  assert.equal(unknown.vars.name, 'paracetamol')
  // Word order decides: "kab BP tablet li" asks when it was taken
  // (taken-today), not when the next dose is due.
  assert.equal(answerGeneralQuestion('kab BP tablet li', 'hi', ctx()).key, 'qTakenYes')
  // "how many did I take" is taken-today, not the medicine count.
  assert.equal(answerGeneralQuestion('how many medicines did I take today', 'en', ctx()).key, 'qTakenToday')
})

test('general questions: count, time-now and help in both languages', () => {
  assert.deepEqual(answerGeneralQuestion('how many medicines do I have', 'en', ctx()), { key: 'qCount', vars: { count: '3' } })
  assert.deepEqual(answerGeneralQuestion('kitni dawai hai', 'hi', ctx()), { key: 'qCount', vars: { count: '3' } })
  const timeEn = answerGeneralQuestion('what time is it', 'en', ctx())
  assert.equal(timeEn.key, 'qTimeNow')
  assert.match(timeEn.vars.time, /10:00 AM/)
  const timeHi = answerGeneralQuestion('kitne baje hain', 'hi', ctx())
  assert.equal(timeHi.key, 'qTimeNow')
  assert.match(timeHi.vars.time, /सुबह 10:00 बजे/)
  assert.equal(answerGeneralQuestion('what can you do', 'en', ctx()).key, 'qHelp')
  assert.equal(answerGeneralQuestion('tum kya kar sakte ho', 'hi', ctx()).key, 'qHelp')
  assert.equal(answerGeneralQuestion('help', 'en', ctx()).key, 'qHelp')
})

test('general questions: an unrecognised question gets one helpful line, not a loop', () => {
  assert.equal(answerGeneralQuestion('what is the weather', 'en', ctx()).key, 'qNotUnderstood')
  assert.equal(answerGeneralQuestion('what is this', 'en', ctx()).key, 'qNotUnderstood')
  assert.ok(STRINGS.hi.qNotUnderstood.length > 0 && STRINGS.en.qNotUnderstood.length > 0, 'the fallback line must exist in both languages')
})

test('general questions: flow inputs still reach their own handlers (precedence)', () => {
  // Dose logging: no question word, or a tag question ("right?").
  assert.equal(answerGeneralQuestion('BP tablet le li', 'hi', ctx()), null)
  assert.equal(answerGeneralQuestion('le li', 'hi', ctx()), null)
  assert.equal(answerGeneralQuestion('le li kya', 'hi', ctx()), null, 'a tag question is still a dose log')
  assert.equal(answerGeneralQuestion('BP tablet le li kya', 'hi', ctx()), null)
  assert.equal(answerGeneralQuestion('बीपी की गोली', 'hi', ctx()), null, 'a bare medicine name is not a question')
  // What's-left: its own flow.
  assert.equal(answerGeneralQuestion('kya bacha hai', 'hi', ctx()), null)
  assert.equal(answerGeneralQuestion('what is left', 'en', ctx()), null)
  // Symptom intake: a report with a question word is still a report.
  assert.equal(answerGeneralQuestion('mujhe bukhaar hai', 'hi', ctx()), null)
  assert.equal(answerGeneralQuestion('I have a fever', 'en', ctx()), null)
  // A time answer to the add-medicine flow is not a question, even
  // with a tag question ("right?") after it.
  assert.equal(answerGeneralQuestion('8 morning', 'hi', ctx()), null)
  assert.equal(answerGeneralQuestion('8 baje kya', 'hi', ctx()), null)
  assert.equal(answerGeneralQuestion('8 morning kya', 'hi', ctx()), null)
})

test('general questions: wired before the flow handlers in the main speech handler', () => {
  // Fix pass 8 moved acceptance into finalize() (quiet-grace): the
  // general-question check still runs before the flow handler, inside
  // finalize, which onresult drives via the grace timer.
  const start = appSource.indexOf('const finalize = () => {')
  const end = appSource.indexOf('recog.onresult', start)
  assert.ok(start !== -1 && end !== -1, 'finalize must exist before onresult')
  const body = appSource.slice(start, end)
  assert.ok(body.includes('handleGeneralQuestion(full)'), 'finalize must check the general-question handler')
  assert.ok(
    body.indexOf('handleGeneralQuestion(full)') < body.indexOf('onResult(full)'),
    'the general check must run before the flow-specific handler',
  )
  assert.ok(appSource.includes('answerGeneralQuestion(text, langRef.current'), 'the check must use the current language')
  assert.ok(appSource.includes('setTimeout(finalize, GRACE_MS)'), 'onresult must drive finalize through the grace timer')
  for (const key of ['qListMeds', 'qListMedsEmpty', 'qNextDose', 'qNextDoseTomorrow', 'qTakenToday', 'qTakenTodayNone', 'qTakenYes', 'qTakenNo', 'qTakenUnknown', 'qCount', 'qTimeNow', 'qHelp', 'qNotUnderstood']) {
    assert.ok(STRINGS.hi[key] && STRINGS.en[key], `${key} must exist in both languages`)
  }
})
