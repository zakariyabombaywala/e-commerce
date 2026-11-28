import { app } from './app.js'
import { config } from './config.js'
import { expirePendingOrders } from './lib/payments.js'

const server = app.listen(config.port, () => {
  console.log(`✓ VESTRA API running on http://localhost:${config.port}  (${config.env}, payments: ${config.paymentsMode}${config.serveClient ? ', serving storefront' : ''})`)
})

// Release stock held by abandoned, unpaid orders
const timer = setInterval(() => expirePendingOrders().catch((e) => console.error('[expire]', e)), 5 * 60_000)
expirePendingOrders().catch((e) => console.error('[expire]', e))

// Graceful shutdown (deploys / restarts) — finish in-flight requests first
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    clearInterval(timer)
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(1), 10_000).unref()
  })
}
