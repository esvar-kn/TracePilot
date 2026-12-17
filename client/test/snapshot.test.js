import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readSnapshot, localReport } from '../src/snapshot.js'

const input = rows => new File([JSON.stringify(rows)], 'example.json')
const rows = Array.from({ length: 14 }, (_, index) => ({
  date: '2026-11-' + String(index + 1).padStart(2, '0'),
  service: 'Orders', region: 'us-east-1', requests: 1000,
  errors: index < 7 ? 10 : 40, p95_ms: 99, cost_usd: 1.5
}))

test('preview deduplicates, compares both weeks and supports filtering', async () => {
  const snapshot = await readSnapshot(input([...rows, rows[0]]))
  assert.equal(snapshot.summary.accepted, 14)
  const report = localReport(snapshot, snapshot.catalog, '')
  assert.equal(report.issues[0].type, 'duplicate')
  assert.equal(report.summary.requests, 14000)
  assert.equal(report.insight.finding.service, 'orders')
  assert.equal(report.insight.finding.change, 3)
  const week = localReport(snapshot, { from: rows[7].date, to: rows[13].date }, 'orders')
  assert.equal(week.insight.status, 'short_range')
  assert.equal(week.summary.errorRate, 4)
  assert.equal(week.issues.length, 0)
})

test('malformed and invalid inputs give actionable errors', async () => {
  await assert.rejects(readSnapshot(new File(['{'], 'bad.json')), /Invalid JSON/)
  await assert.rejects(readSnapshot(input([])), /nonempty/)
  await assert.rejects(readSnapshot(input([{}])), /date at source row 1/)
  await assert.rejects(readSnapshot(input([rows[0], { ...rows[0], errors: 22 }])), /conflicting/)
})

test('limits file size and sparse calendar expansion before rendering', async () => {
  await assert.rejects(readSnapshot({ size: 5242881 }), /5 MB/)
  await assert.rejects(readSnapshot(input([rows[0], { ...rows[1], date: '2099-01-01' }])), /service-days/)
})
