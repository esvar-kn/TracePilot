// Input observations have already passed validation and deduplication.
export function aggregate(rows, expected) {
  let requests = 0
  let errors = 0
  let costCents = 0
  let costs = 0
  let provisional = 0
  for (const row of rows) {
    requests += row.requests
    errors += row.errors
    if (row.provisional) provisional++
    if (row.costCents != null) {
      costCents += row.costCents
      costs++
    }
  }
  return {
    requests: rows.length ? requests : null,
    errors: rows.length ? errors : null,
    errorRate: requests ? 100 * errors / requests : null,
    costCents: costs ? costCents : null,
    spendStatus: !costs ? 'unavailable' : costs < expected || provisional ? 'partial' : 'complete',
    coverage: { expected, observed: rows.length, costs, provisional }
  }
}

function latestP95(rows) {
  let latest = null
  for (const row of rows) {
    if (row.p95_ms != null && (!latest || row.date > latest.date)) {
      latest = { date: row.date, ms: row.p95_ms }
    }
  }
  return latest
}

export function dashboard(rows, issues, { services, from, to }, service = null) {
  const selected = service ? [service] : services
  const daily = []
  for (let day = Date.parse(from); day <= Date.parse(to); day += 86400000) {
    const date = new Date(day).toISOString().slice(0, 10)
    const matches = rows.filter(row => row.date === date)
    daily.push({ date, ...aggregate(matches, selected.length) })
  }
  const { coverage, ...summary } = aggregate(rows, selected.length * daily.length)
  const breakdown = selected.map(name => {
    const matches = rows.filter(row => row.service === name)
    return {
      service: name,
      ...aggregate(matches, daily.length),
      latestP95: latestP95(matches)
    }
  }).sort((a, b) => b.errors - a.errors)
  return {
    filters: { service, from, to }, summary, coverage,
    daily: rows.length ? daily : [],
    services: rows.length ? breakdown : [],
    issues,
    message: rows.length ? null : 'No observations available for this selection.'
  }
}
