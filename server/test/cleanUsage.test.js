import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { cleanUsage } from '../src/cleanUsage.js'

const path = new URL('./fixtures/demo.json', import.meta.url)
const rows = JSON.parse(await readFile(path, 'utf8'))
const result = cleanUsage(rows)
const find = (service, date) => result.observations.find(r => r.service === service && r.date === date)
const issue = type => result.issues.find(i => i.type === type)

test('coverage and totals match the reference data', () => {
  assert.deepEqual(result.summary, { services: 8, expectedDays: 240, accepted: 239, costs: 238, latencies: 237, issues: 6 })
  const sum = key => result.observations.reduce((total, r) => total + (r[key] ?? 0), 0)
  assert.deepEqual(['requests', 'errors', 'costCents'].map(sum), [40693420, 304955, 1625628])
})

test('reversing input changes only source positions', () => {
  const stripPositions = data => JSON.parse(JSON.stringify(data, (k,v) => k === 'positions' ? undefined : v))
  assert.deepEqual(stripPositions(cleanUsage([...rows].reverse())), stripPositions(result))
})

test('duplicate counted once and conflict preserved for review', () => {
  const duplicate = find('payments-api', '2026-10-12')
  assert.deepEqual([duplicate.requests, duplicate.errors, duplicate.positions.length], [78254, 240, 2])
  const payment = find('payments-api', '2026-10-19')
  assert.equal(payment.provisional, true)
  assert.equal(payment.requests, 39738)
  assert.ok(issue('conflict').candidates.some(c => c.raw.service === 'Payments-API' && c.raw.requests === 123456))
  assert.equal(find('web-gateway', '2026-10-19'), undefined)
  assert.equal(issue('missing_day').date, '2026-10-19')
})

test('unavailable values do not discard valid metrics', () => {
  const search = find('search', '2026-10-09')
  assert.deepEqual([search.requests, search.errors, search.costCents], [52578, 241, null])
  assert.equal(issue('negative_cost').originalCost, -12.5)
  assert.equal(find('media-resize', '2026-10-05').p95_ms, null)
  assert.equal(find('auth-api', '2026-10-15').p95_ms, null)
})

test('normalizes names and detects an entirely absent calendar day', () => {
  const sample = cleanUsage([{ ...rows[0], service: ' Auth-API ' }, { ...rows[0], date: '2026-10-03' }])
  assert.equal(sample.summary.services, 1)
  assert.equal(sample.issues[0].date, '2026-10-02')
})

test('invalid rows and unexpected regional coverage fail before writing', () => {
  for (const patch of [{ date: '2026-02-30' }, { service: ' ' }, { region: '' }, { requests: -1 },
    { errors: 9999999 }, { p95_ms: -2 }, { cost_usd: '1' }]) {
    assert.throws(() => cleanUsage([{ ...rows[0], ...patch }]), /source row 1/)
  }
  assert.throws(() => cleanUsage([rows[0], { ...rows[0], region: 'eu-west-1' }]), /Multiple regions/)
})
