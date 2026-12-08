import mongoose from 'mongoose'
import { app } from './app.js'
import { config } from './config.js'
import { connectDb, disconnectDb } from './db/index.js'
import { needsSeed, seedDatabase } from './db/seed.js'
import { expirePendingOrders } from './lib/payments.js'

await connectDb()
console.log(`[db] Connected to MongoDB (${mongoose.connection.host}/${mongoose.connection.name})`)

// Fresh local database → load the demo catalog automatically. Public demo → also refresh stale data.
const seedIfNeeded = async () => {
  if ((!config.isProd || config.demo) && (await needsSeed())) {
    console.log('[seed] Loading demo data…')
    await seedDatabase({ log: () => {} })
    console.log('[seed] Demo data ready')
  }
}
await seedIfNeeded()

const server = app.listen(config.port, () => {
  console.log(`✓ VESTRA API running on http://localhost:${config.port}  (${config.env}${config.demo ? ', DEMO' : ''}${config.serveClient ? ', serving storefront' : ''})`)
})

// Release stock held by abandoned, unpaid orders
const timer = setInterval(() => expirePendingOrders().catch((e) => console.error('[expire]', e)), 5 * 60_000)
expirePendingOrders().catch((e) => console.error('[expire]', e))

// Public demo: restore the original data every DEMO_RESET_HOURS so visitors' changes don't linger.
// Checked every 10 minutes; the reset time is stored in the database, so it works across restarts.
const demoTimer = config.demo ? setInterval(() => seedIfNeeded().catch((e) => console.error('[seed]', e)), 10 * 60_000) : null
if (config.demo) console.log(`[demo] Demo data resets every ${config.demoResetHours}h`)

// Graceful shutdown (deploys / restarts) — finish in-flight requests first
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    clearInterval(timer)
    clearInterval(demoTimer)
    server.close(async () => {
      await disconnectDb().catch(() => {})
      process.exit(0)
    })
    setTimeout(() => process.exit(1), 10_000).unref()
  })
}
