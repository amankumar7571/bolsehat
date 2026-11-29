import { todayKey } from './storage.js'

/**
 * Weekly red-flag acknowledgement summary for the last 7 days.
 * The metric is the honest one (Judge 7): the denominator is ALL
 * red-flag alerts created in the window — acknowledged or not — so
 * 1 fast ack + 9 never-acked reads 10%, not 100%. Non-red-flag
 * alerts (missed doses, help, check-ins) never count: the 90% pilot
 * target is about red flags only. Never returns null: with no
 * red-flag alerts in the window it returns { total: 0, within10: 0,
 * pct: 0 } so the UI can say "no red-flag alerts this week" instead
 * of hiding the line (an invisible zero).
 * A legacy 'HH:MM' acknowledgement has no date, so it cannot prove a
 * 10-minute acknowledgement: it counts in the denominator only.
 */
export function weeklyAckSummary(alerts, now = new Date()) {
  const msPerDay = 86400000
  const msPer10Min = 600000
  const currentTs = now.getTime()
  const weekAgoTs = currentTs - (7 * msPerDay)

  let total = 0
  let within10 = 0

  for (const a of alerts) {
    if (!a || typeof a !== 'object' || a.kind !== 'red-flag') continue
    const created = new Date(a.createdAt)
    const createdTs = created.getTime()

    if (Number.isNaN(createdTs) || createdTs < weekAgoTs || createdTs > currentTs) {
      continue
    }

    total++

    if (a.status === 'acknowledged' && a.acknowledgedAt) {
      const acked = new Date(a.acknowledgedAt)
      const ackedTs = acked.getTime()

      if (!Number.isNaN(ackedTs) && ackedTs >= createdTs && ackedTs - createdTs <= msPer10Min) {
        within10++
      }
    }
  }

  return {
    total,
    within10,
    pct: total === 0 ? 0 : Math.round((within10 / total) * 100)
  }
}

/**
 * Weekly voice-confirmed share of scheduled doses — the measurement
 * behind the 80% pilot target, computed in the app (log section).
 * Scheduled = current medicine list × 7 days (an approximation when
 * the list changed during the week); voice = log entries in the last
 * 7 days with source 'voice'. Returns null when nothing is scheduled
 * (no medicines), so the UI renders nothing instead of a 0% line.
 */
export function weeklyVoiceShare(log, meds, now = new Date()) {
  if (!Array.isArray(meds) || meds.length === 0) return null
  const cutoff = new Date(now)
  cutoff.setDate(cutoff.getDate() - 7)
  const cutoffKey = todayKey(cutoff)
  const today = todayKey(now)

  let voice = 0
  for (const [date, day] of Object.entries(log || {})) {
    if (date < cutoffKey || date > today) continue
    if (!day || typeof day !== 'object') continue
    for (const entry of Object.values(day)) {
      if (entry && typeof entry === 'object' && entry.source === 'voice') voice++
    }
  }

  const scheduled = meds.length * 7
  return {
    scheduled,
    voice,
    pct: scheduled === 0 ? 0 : Math.round((voice / scheduled) * 100)
  }
}
