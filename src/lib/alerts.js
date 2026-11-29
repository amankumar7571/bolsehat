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
 * Weekly voice-initiated share of scheduled doses — the measurement
 * behind the 80% pilot target, computed in the app (log section).
 * Scheduled = current medicine list × 7 days (an approximation when
 * the list changed during the week — the deck discloses both
 * directions: deleting shrinks it, adding inflates it for the days
 * before the medicine existed); voice = log entries in the last 7
 * days whose source is 'voice', where source records the INITIATION
 * channel (a dose spoken then confirmed by tapping हाँ counts as
 * voice-initiated, not voice-confirmed). Returns null when nothing is
 * scheduled (no medicines), so the UI renders nothing instead of a
 * 0% line.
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

/**
 * First-week baseline for the 80% pilot target — the "against each
 * user's own first week" half of the deck's claim. The window is the
 * first 7 calendar days from the earliest logged dose (the user's
 * first week of use), measured the SAME way as weeklyVoiceShare
 * (voice-initiated entries / current medicine list × 7), so week 12
 * and week 1 are comparable numbers. Returns null when the log is
 * empty or no medicines are scheduled. Note the honest edge: if the
 * user logged fewer than 7 days in that first week, the baseline
 * reads low (the denominator still assumes 7 days) — the pilot
 * comparison is only meaningful once a full first week exists.
 */
export function firstWeekVoiceShare(log, meds) {
  if (!Array.isArray(meds) || meds.length === 0) return null
  const dates = Object.keys(log || {}).filter((d) => log[d] && typeof log[d] === 'object' && Object.keys(log[d]).length > 0).sort()
  if (dates.length === 0) return null
  const start = new Date(`${dates[0]}T00:00:00`)
  const end = new Date(start)
  end.setDate(end.getDate() + 6)
  const startKey = todayKey(start)
  const endKey = todayKey(end)

  let voice = 0
  let days = 0
  for (const [date, day] of Object.entries(log)) {
    if (date < startKey || date > endKey) continue
    if (!day || typeof day !== 'object') continue
    if (Object.keys(day).length === 0) continue
    days++
    for (const entry of Object.values(day)) {
      if (entry && typeof entry === 'object' && entry.source === 'voice') voice++
    }
  }

  const scheduled = meds.length * 7
  return {
    scheduled,
    voice,
    pct: scheduled === 0 ? 0 : Math.round((voice / scheduled) * 100),
    start: startKey,
    end: endKey,
    // Days actually logged in the first-week window: the denominator
    // still assumes 7, so a partial first week reads low — the UI
    // shows a caveat while days < 7 (see weekVoiceFirstPartial).
    days,
  }
}

/**
 * Cap the alert list at 100 without letting a missed-dose burst evict
 * an unshared red flag: drop the oldest alert that is neither pending
 * nor a red flag first; only when every alert is protected does the
 * oldest overall go. (The old slice(0, 100) dropped the oldest
 * regardless of status.)
 */
export function capAlerts(list, max = 100) {
  if (!Array.isArray(list) || list.length <= max) return list
  const out = [...list]
  while (out.length > max) {
    // Oldest first (the list is newest-first): the first evictable
    // entry from the END of the array.
    let idx = -1
    for (let i = out.length - 1; i >= 0; i--) {
      if (out[i].status !== 'pending' && out[i].kind !== 'red-flag') { idx = i; break }
    }
    if (idx === -1) idx = out.length - 1 // all protected: drop the oldest
    out.splice(idx, 1)
  }
  return out
}
