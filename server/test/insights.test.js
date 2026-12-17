import test from 'node:test'
import assert from 'node:assert/strict'
import { compareWeeks } from '../src/insights.js'

const days = Array.from({ length: 14 }, (_, i) => ({ date: '2026-10-' + (17 + i) }))
function sample(service, volume = 100, errors = 1) {
  return days.map(({ date }, i) => ({ service, date, requests: volume, errors: i < 7 ? 0 : errors }))
}

test('distinguishes insufficient traffic from no increases', () => {
  const result = rows => compareWeeks(rows, [], days, ['alpha'])
  assert.equal(result(sample('alpha', 0, 0)).status, 'insufficient')
  assert.equal(result(sample('alpha', 100, 0)).status, 'no_increase')
  assert.equal(result(sample('alpha').slice(1)).status, 'insufficient')
})

test('ties use current errors, then service name', () => {
  const rows = [...sample('tiny'), ...sample('beta', 200, 2), ...sample('alpha', 200, 2)]
  const { finding } = compareWeeks(rows, [], days, ['tiny', 'beta', 'alpha'])
  assert.equal(finding.service, 'alpha')
  assert.equal(finding.change, 1)
  assert.equal(finding.current.errors, 14)
})
