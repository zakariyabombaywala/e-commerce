import { mkdirSync } from 'node:fs'
import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import { config } from '../config.js'
import * as schema from './schema.js'

if (config.databaseUrl.startsWith('file:')) mkdirSync('data', { recursive: true })

export const client = createClient({ url: config.databaseUrl, authToken: config.databaseAuthToken })
// Local SQLite: enforce foreign keys and allow concurrent reads while writing.
if (config.databaseUrl.startsWith('file:')) {
  await client.execute('PRAGMA foreign_keys = ON')
  await client.execute('PRAGMA journal_mode = WAL')
}

export const db = drizzle(client, { schema })
export { schema }
