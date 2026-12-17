import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { cleanUsage } from '../src/cleanUsage.js'
import { aggregate, dashboard } from '../src/metrics.js'
import { createApp } from '../src/app.js'

const path = new URL('./fixtures/demo.json', import.meta.url)
const { observations, issues } = cleanUsage(JSON.parse(await readFile(path, 'utf8')))
const catalog = {
  services: [...new Set(observations.map(row => row.service))],
  from: '2026-10-01', to: '2026-10-30'
}

test('error rate weights by traffic and preserves precision', () => {
  const result = aggregate([{ requests: 10, errors: 1 }, { requests: 990, errors: 0 }], 2)
  assert.equal(result.errorRate, 0.1)
  assert.equal(aggregate([{ requests: 3, errors: 1 }], 1).errorRate, 100 / 3)
})

test('zero requests and zero spend are distinct from missing observations', () => {
  const zero = { requests: 0, errors: 0, costCents: 0 }
  const result = aggregate([zero], 1)
  assert.equal(result.errorRate, null)
  assert.equal(result.costCents, 0)
  assert.equal(result.spendStatus, 'complete')
  assert.equal(aggregate([zero, { ...zero, costCents: null }], 2).spendStatus, 'partial')
  assert.equal(aggregate([], 1).costCents, null)
})

test('latest available latency uses the date, skipping null values', () => {
  const rows = [null, 65, 70].map((p95_ms, i) => ({
    ...observations[0], date: '2026-10-' + (30 - i), p95_ms
  }))
  const result = dashboard(rows, [], catalog, rows[0].service)
  assert.deepEqual(result.services[0].latestP95, { date: '2026-10-29', ms: 65 })
})

test('missing day is a gap and full-period coverage is partial', () => {
  const rows = observations.filter(row => row.service === 'web-gateway')
  const result = dashboard(rows, [], catalog, 'web-gateway')
  assert.equal(result.daily.length, 30)
  assert.equal(result.daily[18].requests, null)
  assert.equal(result.coverage.observed, 29)
  assert.equal(result.summary.spendStatus, 'partial')
})

test('HTTP readiness, service validation, scoped issues and empty selection', async t => {
  const db = {
    command: async () => ({ ok: 1 }),
    collection: name => ({
      find: ({ service, date }) => ({
        sort() { return this },
        async toArray() {
          return (name === 'usage' ? observations : issues)
            .filter(row => (!service || row.service === service) &&
              row.date >= date.$gte && row.date <= date.$lte)
        }
      })
    })
  }
  const app = createApp(db, path)
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const get = route => fetch('http://127.0.0.1:' + server.address().port + '/api/' + route)
  assert.equal((await get('health')).status, 503)
  assert.equal((await get('dashboard')).status, 503)
  app.locals.catalog = { ...catalog, services: [...catalog.services, 'empty'] }
  assert.equal((await get('health')).status, 200)
  assert.equal((await get('dashboard?service=bad')).status, 400)
  assert.equal((await get('dashboard?service=search&service=ledger')).status, 400)
  const empty = await get('dashboard?service=empty')
  assert.equal(empty.status, 200)
  const body = await empty.json()
  assert.deepEqual(body.daily, [])
  assert.ok(body.message)
  app.locals.catalog = catalog
  for (const query of ['from=2026-02-30', 'to=bad', 'from=2026-10-10&to=2026-10-01', 'to=&to=']) {
    assert.equal((await get('dashboard?' + query)).status, 400)
  }
  const single = await (await get('dashboard?service=search&from=2026-10-09&to=2026-10-09')).json()
  assert.equal(single.daily.length, 1)
  assert.equal(single.summary.costCents, null)
  assert.equal(single.insight.status, 'short_range')
  const gap = await (await get('dashboard?service=web-gateway&from=2026-10-19&to=2026-10-19')).json()
  assert.ok(gap.message)
  assert.equal(gap.issues[0].type, 'missing_day')
  const all = await (await get('dashboard')).json()
  assert.deepEqual(all.summary, {
    requests: 40693420, errors: 304955, errorRate: 100 * 304955 / 40693420,
    costCents: 1625628, spendStatus: 'partial'
  })
  assert.equal(all.services.length, 8)
  assert.equal(all.insight.eligible, 6)
  assert.equal(all.insight.finding.service, 'search')
  assert.deepEqual(all.insight.excluded.map(item => item.reason), ['conflict', 'incomplete'])
  assert.equal(all.insight.windows.previous.from, '2026-10-17')
  assert.equal(all.insight.windows.current.from, '2026-10-24')
  assert.equal(all.daily[18].coverage.observed, 7)
  const search = await (await get('dashboard?service=search')).json()
  assert.equal(search.services.length, 1)
  assert.deepEqual(search.issues.map(i => i.type), ['negative_cost'])
  assert.equal(search.daily[8].costCents, null)
  assert.equal(search.daily[8].requests, 52578)
  assert.deepEqual(search.summary, {
    requests: 3660648, errors: 43417, errorRate: 100 * 43417 / 3660648,
    costCents: 144322, spendStatus: 'partial'
  })
})
