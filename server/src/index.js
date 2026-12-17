import { MongoClient } from 'mongodb'
import { createApp, readCatalog } from './app.js'
import { importUsage } from './importUsage.js'

const mongo = new MongoClient(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 2000,
  socketTimeoutMS: 3000
})
const db = mongo.db()
const app = createApp(db, process.env.USAGE_FILE)
const server = app.listen(3000, () => console.log('TracePilot listening on port 3000'))

try {
  await mongo.connect()
  app.locals.summary = await importUsage(db, process.env.USAGE_FILE)
  app.locals.catalog = await readCatalog(db)
  console.log('Usage import complete', app.locals.summary)
} catch (error) {
  console.error('Usage startup failed:', error.message)
  server.close()
  await mongo.close()
  process.exit(1)
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => mongo.close()))
}
