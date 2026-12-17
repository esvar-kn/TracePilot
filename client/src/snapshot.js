import { cleanUsage } from '../../server/src/cleanUsage.js'
import { dashboard } from '../../server/src/metrics.js'
import { compareWeeks } from '../../server/src/insights.js'

export async function readSnapshot(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error('Choose a JSON file up to 5 MB.')
  const text = await file.text()
  let rows
  try {
    rows = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('Invalid JSON. Check the file for missing brackets or extra commas.')
  }
  if (!Array.isArray(rows) || !rows.length) throw new Error('Expected a nonempty JSON array of usage records.')
  const { observations, issues, summary } = cleanUsage(rows, { maxCells: 10000 })
  if (!observations.length) throw new Error('No usable records remain. Resolve conflicting entries first.')
  const services = [...new Set(rows.map(row => row.service.trim().toLowerCase()))].sort()
  const dates = rows.map(row => row.date).sort()
  return {
    name: file.name, observations, issues, summary,
    catalog: { services, from: dates[0], to: dates.at(-1) }
  }
}

export function localReport(snapshot, range, service) {
  const matches = row => (!service || row.service === service) &&
    row.date >= range.from && row.date <= range.to
  const rows = snapshot.observations.filter(matches)
  const issues = snapshot.issues.filter(matches)
  const bounds = { ...snapshot.catalog, ...range }
  const result = dashboard(rows, issues, bounds, service || null)
  result.insight = compareWeeks(rows, issues, result.daily, service ? [service] : bounds.services)
  return result
}
