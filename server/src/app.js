import express from 'express'
import { access, constants } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dashboard } from './metrics.js'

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
    const filter = service ? { service } : {}
    const [rows, issues] = await Promise.all([
      db.collection('usage').find(filter).toArray(),
      db.collection('qualityIssues').find(filter, {
        projection: { _id: 0, service: 1, date: 1, region: 1, type: 1, originalCost: 1, selected: 1 }
      }).sort({ date: 1, service: 1 }).toArray()
    ])
    response.json(dashboard(rows, issues, catalog, service))
  })

  app.use('/api', (err, _request, response, _next) => {
    console.error('API request failed:', err.message)
    response.status(503).json({ error: 'Usage data unavailable. Please retry.' })
  })
  app.use(express.static(fileURLToPath(new URL('../public/', import.meta.url))))
  return app
}
