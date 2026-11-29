// Fix pass 11a tests (re-judge #4, items 2–6).
// Item 2: Roman time PM shift + "sade" half-hours.
// Item 3: stop on ANY alternative; symptom score grows with matched symptoms.
// Item 4: TTS fallback re-arm ceiling (6 × 5 s, then done()).
// Item 6: consent record { v, at } with legacy-boolean migration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTimeFromSpeech } from '../src/lib/parseHindi.js';
import { pickBestAlternative } from '../src/lib/alternatives.js';
import { speak, MAX_FALLBACK_REARMS } from '../src/lib/speech.js';
import { CONSENT_VERSION, isValidConsent, normalizeConsent } from '../src/lib/storage.js';

// --- Item 2: Roman time ---
test('fix11a: "dopahar 3 baje" parses to 15:00 (PM shift)', () => {
  assert.equal(parseTimeFromSpeech('dopahar 3 baje'), '15:00');
});

test('fix11a: "raat sade nau baje" parses to 21:30 (half hour kept)', () => {
  assert.equal(parseTimeFromSpeech('raat sade nau baje'), '21:30');
});

test('fix11a: "subah 8 baje" still parses to 08:00', () => {
  assert.equal(parseTimeFromSpeech('subah 8 baje'), '08:00');
});

test('fix11a: "sade teen baje" parses to 03:30', () => {
  assert.equal(parseTimeFromSpeech('sade teen baje'), '03:30');
});

test('fix11a: "subha 8 baje" and "3 bajey" variants parse', () => {
  assert.equal(parseTimeFromSpeech('subha 8 baje'), '08:00');
  assert.equal(parseTimeFromSpeech('shaam 3 bajey'), '15:00');
});

// --- Item 3: stop on any alternative; symptom tie-break ---
test('fix11a: a stop command on ANY alternative wins before scoring', () => {
  assert.equal(
    pickBestAlternative(['rukiye', 'bukhar hai'], 'symptom', 'hi', {}),
    'rukiye',
  );
  assert.equal(
    pickBestAlternative(['bukhar hai', 'rukiye'], 'symptom', 'hi', {}),
    'rukiye',
  );
  assert.equal(
    pickBestAlternative(['haan', 'stop'], 'dose', 'hi', { pendingConfirm: true }),
    'stop',
  );
});

test('fix11a: symptom score prefers the alternative matching more symptoms', () => {
  assert.equal(
    pickBestAlternative(['bukhar', 'bukhar aur khansi'], 'symptom', 'hi', {}),
    'bukhar aur khansi',
  );
  // A single symptom still beats a bare yes/no in the clarifying flow.
  assert.equal(
    pickBestAlternative(['haan', 'bukhar hai'], 'symptom', 'hi', { awaitingAnswer: 'severity' }),
    'bukhar hai',
  );
});

// --- Item 4: TTS fallback ceiling ---
test('fix11a: fallback stops re-arming after the cap and fires done()', async (t) => {
  const originalWindow = globalThis.window;
  const originalSSU = globalThis.SpeechSynthesisUtterance;
  globalThis.window = {
    speechSynthesis: {
      // The engine reports `speaking` forever (stalled): the old code
      // re-armed +5 s indefinitely and stranded the loop in SPEAKING.
      speaking: true,
      cancel: () => {},
      getVoices: () => [],
      speak: () => {},
    },
  };
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) { this.text = text; this.onstart = null; this.onend = null; this.onerror = null; }
  };
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    assert.equal(MAX_FALLBACK_REARMS, 6);
    let calls = 0;
    speak('Hello', 'en', () => { calls += 1; });
    // Estimate for 5 chars: 5*100+2000 = 2500 -> clamped to 4000 ms.
    // The fallback fires at 4000, then re-arms 6 × 5 s (9000 … 34000);
    // done() fires at 34000. Tick in 5 s steps: Node's mock timers
    // only fire timers that existed when the tick started, so one big
    // tick would never run the re-armed chain.
    for (let i = 0; i < 6; i++) {
      t.mock.timers.tick(5000);
      assert.equal(calls, 0, `onEnd must not fire before the cap is spent (tick ${i + 1})`);
    }
    t.mock.timers.tick(5000);
    assert.equal(calls, 1, 'onEnd fires once the cap is spent');
    t.mock.timers.tick(60000);
    assert.equal(calls, 1, 'onEnd fires exactly once');
  } finally {
    t.mock.timers.reset();
    globalThis.window = originalWindow;
    globalThis.SpeechSynthesisUtterance = originalSSU;
  }
});

// --- Item 6: consent record ---
test('fix11a: consent record stores version + timestamp', () => {
  assert.equal(CONSENT_VERSION, 1);
  assert.deepEqual(normalizeConsent({ v: 1, at: '2026-11-29T10:00:00.000Z' }), { v: 1, at: '2026-11-29T10:00:00.000Z' });
  assert.equal(isValidConsent({ v: 1, at: null }), true);
  assert.equal(isValidConsent({ v: 1, at: 'not-a-date' }), false);
});

test('fix11a: legacy boolean consent migrates, anything else is null', () => {
  assert.deepEqual(normalizeConsent(true), { v: 1, at: null });
  assert.equal(normalizeConsent(false), null);
  assert.equal(normalizeConsent({ v: 2, at: null }), null);
  assert.equal(normalizeConsent('yes'), null);
  assert.equal(normalizeConsent(null), null);
});
