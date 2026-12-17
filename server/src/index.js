import { MongoClient } from 'mongodb'
import { createApp, readCatalog } from './app.js'
import { importUsage } from './importUsage.js'

const { MONGODB_URI, USAGE_FILE } = process.env
const missing = Object.entries({ MONGODB_URI, USAGE_FILE }).filter(([, value]) => !value).map(([name]) => name)
if (missing.length) {
  console.error('Missing required environment variables:', missing.join(', '))
  process.exit(1)
}
const port = Number(process.env.PORT ?? 3000)
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error('PORT must be an integer between 0 and 65535')
  process.exit(1)
}

const mongo = new MongoClient(MONGODB_URI, {
  serverSelectionTimeoutMS: 2000,
  socketTimeoutMS: 3000
})
const db = mongo.db()
const app = createApp(db, USAGE_FILE)
const server = app.listen(port, () => console.log('TracePilot listening on port ' + port))
server.on('error', error => {
  console.error('HTTP server failed:', error.message)
  process.exit(1)
})

// Register before the import so a stop request during startup is honoured (Node ignores
// unhandled SIGTERM when it runs as PID 1 in a container).
let stopping = false
async function shutdown(signal, code = 0) {
  if (stopping) return
  stopping = true
  console.log('Received ' + signal + ', shutting down')
  const force = setTimeout(() => process.exit(code || 1), 10000)
  force.unref()
  await new Promise(resolve => server.close(resolve))
  await mongo.close().catch(() => {})
  process.exit(code)
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => shutdown(signal))
process.on('unhandledRejection', error => {
  console.error('Unhandled rejection:', error instanceof Error ? error.message : error)
})

try {
  await mongo.connect()
  app.locals.summary = await importUsage(db, USAGE_FILE)
  app.locals.catalog = await readCatalog(db)
  console.log('Usage import complete', app.locals.summary)
} catch (error) {
  if (!stopping) {
    console.error('Usage startup failed:', error.message)
    await shutdown('startup failure', 1)
  }
}
