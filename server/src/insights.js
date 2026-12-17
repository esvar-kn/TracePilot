import { aggregate } from './metrics.js'

function week(rows) {
  const { requests, errors, errorRate } = aggregate(rows, 7)
  return { requests, errors, errorRate }
}

// Date keys are validated ISO calendar dates. Missing days must never shift a window.
export function compareWeeks(rows, issues, daily, services) {
  if (daily.length < 14) return { status: 'short_range' }
  const days = daily.slice(-14).map(day => day.date)
  const windows = {
    previous: { from: days[0], to: days[6] },
    current: { from: days[7], to: days[13] }
  }
  const excluded = []
  const increases = []
  for (const service of services) {
    const inWindow = row => row.service === service && days.includes(row.date)
    const sample = rows.filter(inWindow)
    const missing = days.filter(date => !sample.some(row => row.date === date))
    const conflicts = issues.filter(issue => issue.type === 'conflict' && inWindow(issue))
    if (conflicts.length || sample.some(row => row.provisional)) {
      excluded.push({ service, reason: 'conflict' })
      continue
    }
    if (missing.length || sample.length !== 14) {
      excluded.push({ service, reason: 'incomplete' })
      continue
    }
    const previous = week(sample.filter(row => row.date < days[7]))
    const current = week(sample.filter(row => row.date >= days[7]))
    if (!previous.requests || !current.requests) {
      excluded.push({ service, reason: 'no_traffic' })
      continue
    }
    const change = current.errorRate - previous.errorRate
    if (change > 0) increases.push({ service, previous, current, change })
  }
  increases.sort((a, b) => b.change - a.change || b.current.errors - a.current.errors ||
    a.service.localeCompare(b.service))
  const eligible = services.length - excluded.length
  return {
    status: !eligible ? 'insufficient' : increases.length ? 'increase' : 'no_increase',
    windows, eligible, excluded, finding: increases[0] ?? null
  }
}
