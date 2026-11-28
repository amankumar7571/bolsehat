/**
 * Computes a summary of alert acknowledgement speed for the last 7 days.
 * Rules:
 * - Window: createdAt within [now - 7 days, now].
 * - Measurable: status is 'acknowledged' and both timestamps parse to dates.
 *   Legacy 'HH:MM' strings do not parse as dates and are excluded.
 */
export function weeklyAckSummary(alerts, now = new Date()) {
  const msPerDay = 86400000
  const msPer10Min = 600000
  const currentTs = now.getTime()
  const weekAgoTs = currentTs - (7 * msPerDay)

  let total = 0
  let measurable = 0
  let within10 = 0

  for (const a of alerts) {
    const created = new Date(a.createdAt)
    const createdTs = created.getTime()

    if (Number.isNaN(createdTs) || createdTs < weekAgoTs || createdTs > currentTs) {
      continue
    }

    total++

    if (a.status === 'acknowledged' && a.acknowledgedAt) {
      const acked = new Date(a.acknowledgedAt)
      const ackedTs = acked.getTime()

      if (!Number.isNaN(ackedTs)) {
        measurable++
        if (ackedTs - createdTs <= msPer10Min) {
          within10++
        }
      }
    }
  }

  if (measurable === 0) return null

  return {
    total,
    measurable,
    within10,
    pct: Math.round((within10 / measurable) * 100)
  }
}
