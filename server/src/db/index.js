// MongoDB connection (Mongoose).
//  - Production / Atlas: set MONGODB_URI (mongodb+srv://…).
//  - Local development without MONGODB_URI: a private MongoDB is started automatically on
//    port 27117, storing its data in ~/.vestra/mongo (nothing to install).
import mongoose from 'mongoose'
import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { config } from '../config.js'

const LOCAL_PORT = 27117
const LOCAL_URI = `mongodb://127.0.0.1:${LOCAL_PORT}/vestra`
let localServer

async function canConnect(uri) {
  const probe = mongoose.createConnection(uri, { serverSelectionTimeoutMS: 800 })
  try {
    await probe.asPromise()
    return true
  } catch {
    return false
  } finally {
    await probe.close().catch(() => {})
  }
}

async function localUri() {
  if (await canConnect(LOCAL_URI)) return LOCAL_URI // another process (e.g. the dev server) already runs it
  const { MongoMemoryServer } = await import('mongodb-memory-server')
  // Kept outside the project folder so the dev server's file watcher doesn't restart on every DB write
  const dbPath = process.env.LOCAL_MONGO_PATH || join(homedir(), '.vestra', 'mongo')
  mkdirSync(dbPath, { recursive: true })
  localServer = await MongoMemoryServer.create({
    instance: { port: LOCAL_PORT, dbPath, storageEngine: 'wiredTiger', dbName: 'vestra' },
  })
  console.log(`[db] Started local MongoDB on port ${LOCAL_PORT} (data in ${dbPath})`)
  return LOCAL_URI
}

export async function connectDb() {
  if (mongoose.connection.readyState === 1) return mongoose.connection
  let uri = config.mongoUri
  if (!uri) {
    if (config.isProd) throw new Error('MONGODB_URI must be set in production')
    uri = await localUri()
  }
  mongoose.set('strictQuery', true)
  await mongoose.connect(uri, { dbName: config.mongoDb, serverSelectionTimeoutMS: 15_000 })
  return mongoose.connection
}

export async function disconnectDb() {
  await mongoose.disconnect()
  if (localServer) await localServer.stop({ doCleanup: false })
}

export { mongoose }
