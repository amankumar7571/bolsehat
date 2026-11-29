import test from 'node:test'
import assert from 'node:assert/strict'
import { escapeRegExp, applyPeriodEn } from '../src/lib/parseShared.js'

test('escapeRegExp escapes regex metacharacters', () => {
  assert.equal(escapeRegExp('a+b'), 'a\\+b')
  assert.equal(escapeRegExp('a.b'), 'a\\.b')
  assert.equal(escapeRegExp('plain'), 'plain')
})

test('applyPeriodEn: AM/PM suffixes win over period words', () => {
  assert.equal(applyPeriodEn(8, '', 'pm'), 20)
  assert.equal(applyPeriodEn(8, '', 'am'), 8)
  assert.equal(applyPeriodEn(12, '', 'pm'), 12)
  assert.equal(applyPeriodEn(12, '', 'am'), 0)
  assert.equal(applyPeriodEn(14, '', 'pm'), 14)
})

test('applyPeriodEn: 12 o\'clock edges', () => {
  assert.equal(applyPeriodEn(12, 'in the morning'), 0)
  assert.equal(applyPeriodEn(12, 'in the evening'), 12)
  // "12 at night" is midnight (00), like Hindi "रात 12 बजे" — not noon.
  assert.equal(applyPeriodEn(12, 'at night'), 0)
  assert.equal(applyPeriodEn(12, 'in the afternoon'), 12)
})

test('applyPeriodEn: period words shift the hour, bare hours stay', () => {
  assert.equal(applyPeriodEn(8, 'in the evening'), 20)
  assert.equal(applyPeriodEn(8, 'at night'), 20)
  assert.equal(applyPeriodEn(9, 'in the afternoon'), 21)
  assert.equal(applyPeriodEn(8, 'in the morning'), 8)
  assert.equal(applyPeriodEn(9, ''), 9)
  assert.equal(applyPeriodEn(14, ''), 14)
  assert.equal(applyPeriodEn(14, 'in the evening'), 14)
})
