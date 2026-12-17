import { compareWeeks } from './insights.js'
import express from 'express'
import { access, constants } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dashboard } from './metrics.js'

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value)
}

// Include missing-day issues so a gap at either boundary stays visible.
export async function readCatalog(db) {
  const collections = ['usage', 'qualityIssues'].map(name => db.collection(name))
  async function values(field) {
    const lists = await Promise.all(collections.map(collection => collection.distinct(field)))
    return [...new Set(lists.flat())].sort()
  }
  const [services, dates] = await Promise.all([values('service'), values('date')])
  return { services, from: dates[0], to: dates.at(-1) }
}

export function createApp(db, sourcePath) {
  const app = express()
  app.disable('x-powered-by')
  app.use((_request, response, next) => {
    response.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Opener-Policy': 'same-origin'
    })
    next()
  })
  app.get('/api/health', async (_request, response) => {
    const [database, source] = await Promise.allSettled([
      db.command({ ping: 1 }), access(sourcePath, constants.R_OK)
    ])
    const connected = database.status === 'fulfilled'
    const readable = source.status === 'fulfilled'
    const healthy = connected && readable && Boolean(app.locals.catalog)
    response.set('Cache-Control', 'no-store').status(healthy ? 200 : 503).json({
      status: healthy ? 'healthy' : 'unavailable',
      database: connected ? 'connected' : 'unavailable',
      source: readable ? 'readable' : 'unavailable',
      dataReady: healthy, summary: app.locals.summary
    })
  })

  app.use('/api', (_request, response, next) => {
    if (!app.locals.catalog) return response.status(503).json({ error: 'Import in progress.' })
    next()
  })

  app.get('/api/services', (_request, response) => response.json(app.locals.catalog))

  app.get('/api/dashboard', async (request, response) => {
    const { service = null } = request.query
    const catalog = app.locals.catalog
    if (service !== null && !catalog.services.includes(service)) {
      return response.status(400).json({ error: 'Unknown service. Select a name from /api/services.' })
    }
    const { from = catalog.from, to = catalog.to } = request.query
    if (!validDate(from) || !validDate(to) || from > to) {
      return response.status(400).json({ error: 'Use valid YYYY-MM-DD dates with from on or before to.' })
    }
    // Limit calendar expansion to the observed dataset, even for very wide queries.
    const bounds = {
      ...catalog,
      from: from < catalog.from ? catalog.from : from,
      to: to > catalog.to ? catalog.to : to
    }
    const filter = { date: { $gte: bounds.from, $lte: bounds.to } }
    if (service) filter.service = service
    const [rows, issues] = await Promise.all([
      db.collection('usage').find(filter).toArray(),
      db.collection('qualityIssues').find(filter, {
        projection: { _id: 0, service: 1, date: 1, region: 1, type: 1, originalCost: 1, selected: 1 }
      }).sort({ date: 1, service: 1 }).toArray()
    ])
    const report = dashboard(rows, issues, bounds, service)
    if (bounds.from > bounds.to) report.filters = { service, from, to }
    report.insight = compareWeeks(rows, issues, report.daily, service ? [service] : catalog.services)
    response.json(report)
  })

  app.use('/api', (_request, response) => response.status(404).json({ error: 'Not found.' }))

  app.use('/api', (err, _request, response, _next) => {
    console.error('API request failed:', err.message)
    response.status(503).json({ error: 'Usage data unavailable. Please retry.' })
  })
  // Vite fingerprints files under /assets, so they can be cached indefinitely.
  app.use(express.static(fileURLToPath(new URL('../public/', import.meta.url)), {
    setHeaders(response, path) {
      response.set('Cache-Control', /[\\/]assets[\\/]/.test(path)
        ? 'public, max-age=31536000, immutable'
        : 'no-cache')
    }
  }))
  return app
}
