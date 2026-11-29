import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateSpeakMs, speak, isSpeaking } from '../src/lib/speech.js';

/**
 * Tests for the BolSehat Speech module (src/lib/speech.js).
 * Focuses on the TTS fallback timer bug fix.
 */

// Global mock state
let lastUtterance = null;
const originalWindow = globalThis.window;
const originalSSU = globalThis.SpeechSynthesisUtterance;

function setupMocks() {
  globalThis.window = {
    speechSynthesis: {
      // Chrome fires the previous utterance's onend when it is
      // cancelled — the mock must do the same, or the stale-onend race
      // is untestable.
      cancel: () => {
        if (lastUtterance && lastUtterance.onend) lastUtterance.onend()
      },
      getVoices: () => [],
      speak: (u) => { lastUtterance = u; }
    }
  };
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
      this.lang = '';
      this.rate = 1;
      this.pitch = 1;
      this.onstart = null;
      this.onend = null;
      this.onerror = null;
    }
  };
}

function teardownMocks() {
  globalThis.window = originalWindow;
  globalThis.SpeechSynthesisUtterance = originalSSU;
  lastUtterance = null;
}

test('estimateSpeakMs calculates duration correctly with clamping', () => {
  // Empty or very short: clamped to 4000ms
  assert.strictEqual(estimateSpeakMs(''), 4000);
  assert.strictEqual(estimateSpeakMs('Short'), 4000); // 5 * 100 + 2000 = 2500 -> 4000

  // Standard length: (100 chars * 100ms) + 2000ms = 12000ms
  const text100 = 'a'.repeat(100);
  assert.strictEqual(estimateSpeakMs(text100), 12000);

  // Very long: clamped to 30000ms
  const text1000 = 'a'.repeat(1000); // 1000 * 100 + 2000 = 102000 -> 30000
  assert.strictEqual(estimateSpeakMs(text1000), 30000);
});

test('fallback timer fires onEnd when engine stalls', async (t) => {
  setupMocks();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  
  let callCount = 0;
  const onEnd = () => { callCount++; };

  const success = speak('Hello world', 'en', onEnd);
  assert.strictEqual(success, true);
  
  // Before time elapsed
  assert.strictEqual(callCount, 0);

  // Advance to estimated time (11 chars -> 1100 + 2000 = 3100 -> clamped to 4000)
  t.mock.timers.tick(4000);

  assert.strictEqual(callCount, 1, 'onEnd should be called by fallback timer');
  assert.strictEqual(isSpeaking(), false);

  t.mock.timers.reset();
  teardownMocks();
});

test('onEnd fires exactly once when engine finishes normally', async (t) => {
  setupMocks();
  t.mock.timers.enable({ apis: ['setTimeout'] });

  let callCount = 0;
  const onEnd = () => { callCount++; };

  speak('Trigger onend manually', 'en', onEnd);
  
  // Simulate native onstart
  if (lastUtterance && lastUtterance.onstart) lastUtterance.onstart();
  assert.strictEqual(isSpeaking(), true);

  // Simulate native onend firing before the fallback timer
  if (lastUtterance && lastUtterance.onend) lastUtterance.onend();
  
  assert.strictEqual(callCount, 1);
  assert.strictEqual(isSpeaking(), false);

  // Advance time significantly - fallback should not fire again
  t.mock.timers.tick(30000);
  assert.strictEqual(callCount, 1, 'onEnd should not fire a second time');

  t.mock.timers.reset();
  teardownMocks();
});

test('onEnd fires even if SpeechSynthesis is missing', () => {
  // Setup environment without window
  globalThis.window = undefined;
  
  let callCount = 0;
  const onEnd = () => { callCount++; };

  const success = speak('No window test', 'hi', onEnd);
  
  assert.strictEqual(success, false);
  assert.strictEqual(callCount, 1);
  assert.strictEqual(isSpeaking(), false);

  teardownMocks();
});

test('subsequent speak calls clear previous timers', (t) => {
  setupMocks();
  t.mock.timers.enable({ apis: ['setTimeout'] });

  let firstCallCount = 0;
  let secondCallCount = 0;

  speak('First', 'en', () => { firstCallCount++; });
  // Call speak again immediately — its cancel() fires the first
  // utterance's onend, which the epoch guard must suppress.
  speak('Second', 'en', () => { secondCallCount++; });

  // Advance time
  t.mock.timers.tick(30000);

  // The first onEnd should NEVER have been called because speak() cancels 
  // previous speech and the local 'fired' flag/timer logic handles it.
  // Note: speak() calls .cancel() which might trigger first utterance's onend,
  // but since we call speak() twice, the timer for the first one is replaced.
  assert.strictEqual(firstCallCount, 0, 'First callback should be suppressed or shadowed');
  assert.strictEqual(secondCallCount, 1, 'Second callback should fire once');

  t.mock.timers.reset();
  teardownMocks();
});

test('a stale onend from a cancelled utterance never fires its onEnd', (t) => {
  setupMocks();
  t.mock.timers.enable({ apis: ['setTimeout'] });

  let first = 0;
  let second = 0;

  speak('First', 'en', () => { first++; });
  const firstUtterance = lastUtterance;
  speak('Second', 'en', () => { second++; });

  // The cancel() inside the second speak() already fired the first
  // utterance's onend — the epoch guard must have suppressed it.
  assert.strictEqual(first, 0, 'cancel-fired stale onend must not call onEnd');
  // Even a late onend from the stale utterance is ignored.
  if (firstUtterance && firstUtterance.onend) firstUtterance.onend();
  assert.strictEqual(first, 0);

  t.mock.timers.tick(30000);
  assert.strictEqual(second, 1, 'the current utterance still fires onEnd once');

  t.mock.timers.reset();
  teardownMocks();
});
