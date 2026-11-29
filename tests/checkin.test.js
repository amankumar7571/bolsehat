import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveCheckin } from '../src/lib/checkin.js'

// The pure check-in voice dispatch (src/lib/checkin.js) — the App-level
// logic of handleCheckinSpeech, tested without React.

test('Hindi mood asks for confirmation', () => {
  assert.deepEqual(resolveCheckin('आज अच्छा रहा', 'hi', null), { action: 'ask', mood: 'accha' })
  assert.deepEqual(resolveCheckin('आज ठीक रहा', 'hi', null), { action: 'ask', mood: 'theek' })
  assert.deepEqual(resolveCheckin('आज तबीयत खराब है', 'hi', null), { action: 'ask', mood: 'kharab' })
})

test('English mood asks for confirmation', () => {
  assert.deepEqual(resolveCheckin('today was good', 'en', null), { action: 'ask', mood: 'accha' })
  assert.deepEqual(resolveCheckin('I feel bad', 'en', null), { action: 'ask', mood: 'kharab' })
})

test('a mood in the other language still asks (cross-language fallback)', () => {
  assert.deepEqual(resolveCheckin('today was good', 'hi', null), { action: 'ask', mood: 'accha' })
  assert.deepEqual(resolveCheckin('आज अच्छा रहा', 'en', null), { action: 'ask', mood: 'accha' })
})

test('negated moods are not misheard as good', () => {
  assert.deepEqual(resolveCheckin('आज अच्छा नहीं रहा', 'hi', null), { action: 'ask', mood: 'kharab' })
  assert.deepEqual(resolveCheckin('I feel not great', 'en', null), { action: 'ask', mood: 'kharab' })
})

test('unrecognised speech is not-understood, not a guess', () => {
  assert.deepEqual(resolveCheckin('मुझे बुखार है', 'hi', null), { action: 'not-understood', wasPending: false })
  assert.deepEqual(resolveCheckin('I have a fever', 'en', null), { action: 'not-understood', wasPending: false })
})

test('pending confirmation: yes confirms, no cancels, anything else is not-understood', () => {
  const pending = { mood: 'kharab' }
  assert.deepEqual(resolveCheckin('हाँ, सही है', 'hi', pending), { action: 'confirm', mood: 'kharab' })
  assert.deepEqual(resolveCheckin('yes', 'en', pending), { action: 'confirm', mood: 'kharab' })
  assert.deepEqual(resolveCheckin('नहीं, गलत है', 'hi', pending), { action: 'cancel' })
  assert.deepEqual(resolveCheckin('no', 'en', pending), { action: 'cancel' })
  assert.deepEqual(resolveCheckin('मुझे बुखार है', 'hi', pending), { action: 'not-understood', wasPending: true })
  // A stray "yes" in the other language still answers the confirmation.
  assert.deepEqual(resolveCheckin('yes', 'hi', pending), { action: 'confirm', mood: 'kharab' })
})
