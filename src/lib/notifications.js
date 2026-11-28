// ---------- Browser Notifications (optional extra; spoken reminder stays primary) ----------
// No backend, no service worker: a notification is only ever fired from the
// in-app reminder tick, so it only arrives while the app is open — exactly
// like the spoken reminder. Every entry point is guarded: if the browser
// has no Notification API, or permission is denied/revoked, these return
// a safe value and the app carries on with voice reminders only.

/** True only when this browser actually offers the Notification API. */
export function notifSupported() {
  return typeof window !== 'undefined' && 'Notification' in window
}

/**
 * Ask the browser for notification permission (call from a tap only).
 * Returns 'granted' | 'denied' | 'default' | 'unsupported'.
 * Never throws; a denied/unsupported result just means voice-only.
 */
export async function requestNotificationPermission() {
  if (!notifSupported()) return 'unsupported'
  try {
    const perm = await window.Notification.requestPermission()
    return perm || 'default'
  } catch {
    return 'denied'
  }
}

/**
 * Fire one notification. Returns true only if one was actually shown.
 * Safe to call when Notification is undefined or permission is not
 * granted — returns false and does nothing (no throw, no error).
 */
export function fireNotification(title, body, tag) {
  try {
    if (!notifSupported()) return false
    if (window.Notification.permission !== 'granted') return false
    new window.Notification(title, { body, tag })
    return true
  } catch {
    return false
  }
}
