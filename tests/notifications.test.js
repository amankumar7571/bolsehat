import test from 'node:test'
import assert from 'node:assert/strict'
import {
  notifSupported,
  requestNotificationPermission,
  fireNotification,
} from '../src/lib/notifications.js'
import { isValidAlerts } from '../src/lib/storage.js'

// The Notification path must be safe in environments without the API
// (node, old browsers): every call returns a safe value, never throws.
test('notifSupported is false with no window', () => {
  assert.equal(notifSupported(), false)
})

test('fireNotification returns false (no throw) when Notification is undefined', () => {
  assert.equal(fireNotification('t', 'b', 'tag'), false)
})

test('requestNotificationPermission returns unsupported with no window', async () => {
  assert.equal(await requestNotificationPermission(), 'unsupported')
})

// Mock a browser window carrying a Notification constructor.
function mockWindow(permission, requestResult) {
  const seen = []
  class MockNotification {
    static permission = permission
    static async requestPermission() { return requestResult }
    constructor(title, opts) { seen.push({ title, ...opts }) }
  }
  globalThis.window = { Notification: MockNotification }
  globalThis.Notification = MockNotification
  return { seen, MockNotification }
}

test('fireNotification shows one notification when permission is granted', () => {
  const { seen } = mockWindow('granted', 'granted')
  assert.equal(fireNotification('बोलसेहत — दवाई का समय', 'बीपी की गोली का समय हो गया है।', 'dose-bp-2026-11-28'), true)
  assert.equal(seen.length, 1)
  assert.equal(seen[0].title, 'बोलसेहत — दवाई का समय')
  assert.equal(seen[0].tag, 'dose-bp-2026-11-28')
  delete globalThis.window
  delete globalThis.Notification
})

test('fireNotification does nothing when permission is denied', () => {
  const { seen } = mockWindow('denied', 'denied')
  assert.equal(fireNotification('t', 'b', 'tag'), false)
  assert.equal(seen.length, 0)
  delete globalThis.window
  delete globalThis.Notification
})

test('requestNotificationPermission passes the browser answer through', async () => {
  mockWindow('default', 'granted')
  assert.equal(await requestNotificationPermission(), 'granted')
  delete globalThis.window
  delete globalThis.Notification
  mockWindow('default', 'denied')
  assert.equal(await requestNotificationPermission(), 'denied')
  delete globalThis.window
  delete globalThis.Notification
})

// Alert acknowledgement carries a timestamp (fix 5), written as ISO
// (App.jsx:389). A bare HH:MM is not a format the app writes — it is
// damaged data, so the validator rejects it.
test('isValidAlerts accepts acknowledgedAt and old alerts without it', () => {
  const base = { id: 'a', kind: 'missed:x:2026-11-28', text: 't', time: '08:15', status: 'acknowledged' }
  assert.equal(isValidAlerts([base]), true)
  assert.equal(isValidAlerts([{ ...base, acknowledgedAt: '2026-11-28T14:35:00.000Z' }]), true)
  assert.equal(isValidAlerts([{ ...base, acknowledgedAt: null }]), true)
  assert.equal(isValidAlerts([{ ...base, acknowledgedAt: '14:35' }]), false)
  assert.equal(isValidAlerts([{ ...base, acknowledgedAt: 1435 }]), false)
  assert.equal(isValidAlerts([{ ...base, status: 'nope' }]), false)
})
