import test from 'node:test';
import assert from 'node:assert/strict';
import { pendingQuestionText } from '../src/lib/pendingQuestion.js';

const emptyState = { pendingSymptom: null, symptomQuestion: '', pendingDose: null, pendingTapDose: null, pendingMed: null, pendingCheckin: null, todaysCheckin: null, pendingDelete: null, awaitingDoseChoice: false, remaining: [] };
const BP = { id: 'bp', name: 'बीपी की गोली', time: '08:00', note: 'सुबह' };
const DIA = { id: 'diabetes', name: 'डायबिटीज की दवाई', time: '14:00', note: 'दोपहर' };
const CRO = { id: 'u1', name: 'Crocin', time: '09:00' };

test('pending dose is re-asked in the target language', () => {
  const state = { ...emptyState, pendingDose: BP };
  assert.strictEqual(pendingQuestionText(state, 'hi'), "आपने कहा — बीपी की गोली (नमूना) ले ली है। क्या यह सही है? हाँ या नहीं बोलिए।");
  assert.strictEqual(pendingQuestionText(state, 'en'), "You said — you took BP tablet (demo). Is that correct? Say yes or no.");
});

test('pending symptom with since and severity', () => {
  const state = { ...emptyState, pendingSymptom: { symptoms: [{ key: 'bukhaar', label: 'बुखार' }], since: '2 दिन से', severity: 'हल्का' } };
  assert.strictEqual(pendingQuestionText(state, 'hi'), "आपने कहा — बुखार है, 2 दिन से, हल्का। क्या यह सही है? हाँ या नहीं बोलिए।");
  assert.strictEqual(pendingQuestionText(state, 'en'), "You said — Fever, for 2 days, mild. Is that correct? Say yes or no.");
});

test('symptom follow-up question by key', () => {
  const state = { ...emptyState, symptomQuestion: 'sinceQuestion' };
  assert.strictEqual(pendingQuestionText(state, 'en'), "Since when is it? Today, yesterday, or how many days?");
  assert.strictEqual(pendingQuestionText(state, 'hi'), "यह कब से है? आज से, कल से, या कितने दिन से?");
});

test('pending tap dose', () => {
  const state = { ...emptyState, pendingTapDose: CRO };
  assert.strictEqual(pendingQuestionText(state, 'en'), "Did you take Crocin? Press yes or no.");
});

test('pending new medicine with and without time', () => {
  const stateNoTime = { ...emptyState, pendingMed: { name: 'Crocin', time: null } };
  assert.strictEqual(pendingQuestionText(stateNoTime, 'en'), "Please say the time for Crocin — for example, 8 in the morning.");
  
  const stateWithTime = { ...emptyState, pendingMed: { name: 'Crocin', time: '20:00' } };
  assert.strictEqual(pendingQuestionText(stateWithTime, 'en'), "You said — Crocin, 8:00 PM. Is that correct? Say yes or no.");
});

test('pending check-in, new and replace', () => {
  const stateNew = { ...emptyState, pendingCheckin: { mood: 'kharab' } };
  assert.strictEqual(pendingQuestionText(stateNew, 'en'), "Today was Bad — is that correct? Say yes or no.");
  assert.strictEqual(pendingQuestionText(stateNew, 'hi'), "आज खराब रहा — क्या यह सही है? हाँ या नहीं बोलिए।");
  
  const stateReplace = { ...emptyState, pendingCheckin: { mood: 'kharab' }, todaysCheckin: { mood: 'accha' } };
  assert.strictEqual(pendingQuestionText(stateReplace, 'en'), "Today’s check-in is already recorded (Good) — change it to Bad? Say yes or no.");
});

test('pending delete', () => {
  const state = { ...emptyState, pendingDelete: CRO };
  assert.strictEqual(pendingQuestionText(state, 'en'), "Remove Crocin from the list?");
});

test('awaiting dose choice lists remaining medicines', () => {
  const state = { ...emptyState, awaitingDoseChoice: true, remaining: [BP, DIA] };
  assert.strictEqual(pendingQuestionText(state, 'en'), "Which medicine did you take — which of BP tablet (demo), Diabetes medicine (demo)? Please say the name.");
  assert.strictEqual(pendingQuestionText(state, 'hi'), "कौन सी दवाई ली — बीपी की गोली (नमूना), डायबिटीज की दवाई (नमूना) में से कौन सी? कृपया नाम बोलिए।");
});

test('awaiting dose choice caps the spoken list at 5 names', () => {
  const six = [BP, DIA, CRO, { id: 'u2', name: 'Paracetamol', time: '10:00' }, { id: 'u3', name: 'Aspirin', time: '11:00' }, { id: 'u4', name: 'Zinc', time: '12:00' }];
  const state = { ...emptyState, awaitingDoseChoice: true, remaining: six };
  assert.strictEqual(
    pendingQuestionText(state, 'en'),
    "Which medicine did you take — which of BP tablet (demo), Diabetes medicine (demo), Crocin, Paracetamol, Aspirin, and 1 more? Please say the name.",
  );
  assert.strictEqual(
    pendingQuestionText(state, 'hi'),
    "कौन सी दवाई ली — बीपी की गोली (नमूना), डायबिटीज की दवाई (नमूना), Crocin, Paracetamol, Aspirin, और 1 दवाइयाँ में से कौन सी? कृपया नाम बोलिए।",
  );
});

test('greeting when nothing is pending', () => {
  assert.strictEqual(pendingQuestionText(emptyState, 'en'), "Hello! I am BolSehat. Record a medicine by speaking, or tell me your symptoms.");
  assert.strictEqual(pendingQuestionText(emptyState, 'hi'), "नमस्ते! मैं बोलसेहत हूँ। बोलकर दवाई दर्ज कीजिए, या लक्षण बताइए।");
});

test('symptom confirmation beats dose confirmation', () => {
  const state = { ...emptyState, pendingSymptom: { symptoms: [{ key: 'khaansi', label: 'खाँसी' }], since: '', severity: '' }, pendingDose: BP };
  assert.strictEqual(pendingQuestionText(state, 'en'), "You said — Cough. Is that correct? Say yes or no.");
  assert.strictEqual(pendingQuestionText(state, 'hi'), "आपने कहा — खाँसी है। क्या यह सही है? हाँ या नहीं बोलिए।");
});
