function validate(row, position) {
  const check = (valid, field) => {
    if (!valid) throw new Error('Invalid ' + field + ' at source row ' + position)
  }
  check(row && typeof row === 'object', 'record')
  const timestamp = Date.parse(row.date)
  check(typeof row.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.date) &&
    Number.isFinite(timestamp) && new Date(timestamp).toISOString().startsWith(row.date), 'date')
  check(typeof row.service === 'string' && /^[a-z0-9][a-z0-9_-]*$/i.test(row.service.trim()), 'service')
  check(typeof row.region === 'string' && /^[a-z]{2}-[a-z]+-\d+$/.test(row.region), 'region')
  check(Number.isSafeInteger(row.requests) && row.requests >= 0, 'requests')
  check(Number.isSafeInteger(row.errors) && row.errors >= 0 && row.errors <= row.requests, 'errors')
  check(row.p95_ms === null || (Number.isFinite(row.p95_ms) && row.p95_ms >= 0), 'p95_ms')
  check(Number.isFinite(row.cost_usd) && Number.isSafeInteger(Math.round(row.cost_usd * 100))
    && Math.round(row.cost_usd * 100) / 100 === row.cost_usd, 'cost_usd')
}

export function cleanUsage(rows, { fingerprintOf = value => value, maxCells = Infinity } = {}) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Expected a nonempty usage array')
  const groups = new Map()
  const regions = new Map()
  const dates = new Set()
  rows.forEach((row, index) => {
    const position = index + 1
    validate(row, position)
    const service = row.service.trim().toLowerCase()
    if (regions.has(service) && regions.get(service) !== row.region) {
      throw new Error('Multiple regions for ' + service + ' require a coverage policy')
    }
    regions.set(service, row.region)
    dates.add(row.date)
    const key = [service, row.date, row.region].join(':')
    if (!groups.has(key)) groups.set(key, new Map())
    const variants = groups.get(key)
    const fingerprint = fingerprintOf(JSON.stringify(row, Object.keys(row).sort()))
    if (!variants.has(fingerprint)) variants.set(fingerprint, { raw: row, positions: [] })
    variants.get(fingerprint).positions.push(position)
  })

  const observations = []
  const issues = []
  const days = [...dates].sort()
  const services = [...regions.keys()].sort()
  const expectedDays = services.length * (1 + (Date.parse(days.at(-1)) - Date.parse(days[0])) / 86400000)
  if (expectedDays > maxCells) {
    throw new Error('Date span × services exceeds ' + maxCells.toLocaleString('en-US') + ' service-days. Choose a smaller dataset.')
  }
  for (const service of services) {
    const region = regions.get(service)
    for (let time = Date.parse(days[0]); time <= Date.parse(days.at(-1)); time += 86400000) {
      const date = new Date(time).toISOString().slice(0, 10)
      const identity = { service, date, region }
      const key = [service, date, region].join(':')
      const report = (type, details = {}, suffix = '') =>
        issues.push({ _id: type + ':' + key + suffix, type, ...identity, ...details })
      const variants = groups.get(key)
      if (!variants) {
        report('missing_day')
        continue
      }
      for (const [hash, source] of variants) {
        if (source.positions.length > 1) report('duplicate', { source }, ':' + hash)
      }
      const candidates = [...variants.keys()].sort().map(hash => variants.get(hash))
      const provisional = candidates.length > 1
      // Only prefer a canonical spelling when it identifies a single candidate.
      const eligible = provisional ? candidates.filter(item => item.raw.service === service) : candidates
      if (provisional) {
        report('conflict', { candidates, selected: eligible.length === 1 ? service : null })
        if (eligible.length !== 1) continue
      }
      const { raw, positions } = eligible[0]
      if (raw.p95_ms === null) report('missing_latency', { positions })
      if (raw.cost_usd < 0) report('negative_cost', { positions, originalCost: raw.cost_usd })
      observations.push({
        ...identity, rawService: raw.service, positions, provisional,
        requests: raw.requests, errors: raw.errors, p95_ms: raw.p95_ms,
        costCents: raw.cost_usd < 0 ? null : Math.round(raw.cost_usd * 100)
      })
    }
  }
  return {
    observations, issues,
    summary: {
      services: services.length,
      expectedDays,
      accepted: observations.length,
      costs: observations.filter(row => row.costCents !== null).length,
      latencies: observations.filter(row => row.p95_ms !== null).length,
      issues: issues.length
    }
  }
}
