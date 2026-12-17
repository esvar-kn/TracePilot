import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { cleanUsage } from './cleanUsage.js'

// The source is a full snapshot. Only retire records owned by this importer.
async function sync(collection, records) {
  const source = 'service-usage.json'
  if (records.length) {
    await collection.bulkWrite(records.map(record => ({
      replaceOne: {
        filter: { _id: record._id },
        replacement: { ...record, sourceFile: source },
        upsert: true
      }
    })))
  }
  await collection.deleteMany({ sourceFile: source, _id: { $nin: records.map(r => r._id) } })
}

export async function importUsage(db, path) {
  const input = JSON.parse(await readFile(path, 'utf8'))
  const { observations, issues, summary } = cleanUsage(input, {
    fingerprintOf: value => createHash('sha256').update(value).digest('hex')
  })
  const usage = db.collection('usage')
  await usage.createIndex({ service: 1, date: 1, region: 1 }, { unique: true })
  await sync(usage, observations.map(row => ({
    _id: [row.service, row.date, row.region].join(':'), ...row
  })))
  await sync(db.collection('qualityIssues'), issues)
  return summary
}
