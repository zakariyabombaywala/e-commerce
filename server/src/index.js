import { app } from './app.js'
import { config } from './config.js'
import { spawn } from 'node:child_process'
import { expirePendingOrders } from './lib/payments.js'

const server = app.listen(config.port, () => {
  console.log(`✓ VESTRA API running on http://localhost:${config.port}  (${config.env}, payments: ${config.paymentsMode}${config.serveClient ? ', serving storefront' : ''})`)
})

// Release stock held by abandoned, unpaid orders
const timer = setInterval(() => expirePendingOrders().catch((e) => console.error('[expire]', e)), 5 * 60_000)
expirePendingOrders().catch((e) => console.error('[expire]', e))

// Public demo: restore the original demo data every few hours, so changes made by visitors
// (renamed products, test orders…) don't linger. Signed-in demo sessions end at each reset.
let demoTimer
if (config.demo) {
  const hours = Number(process.env.DEMO_RESET_HOURS) || 3
  demoTimer = setInterval(() => {
    const child = spawn(process.execPath, ['src/db/seed.js'], { stdio: 'inherit', env: process.env })
    child.on('exit', (code) => console.log(`[demo] data reset ${code === 0 ? 'complete' : `failed (${code})`}`))
  }, hours * 3600_000)
  console.log(`[demo] demo data resets every ${hours}h`)
}

// Graceful shutdown (deploys / restarts) — finish in-flight requests first
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    clearInterval(timer)
    clearInterval(demoTimer)
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(1), 10_000).unref()
  })
}
