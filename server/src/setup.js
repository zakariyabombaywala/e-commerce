// One-time local setup: creates server/.env with random secrets and a local admin login.
// Safe to re-run — an existing .env is never overwritten.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'

if (existsSync('.env')) {
  console.log('✓ .env already exists — leaving it unchanged')
} else {
  const template = readFileSync('.env.example', 'utf8')
  const out = template
    .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${randomBytes(48).toString('base64url')}`)
    .replace(/^ADMIN_PASSWORD=.*$/m, `ADMIN_PASSWORD=${randomBytes(9).toString('base64url')}`)
    .replace(/^DEMO_CUSTOMER_PASSWORD=.*$/m, `DEMO_CUSTOMER_PASSWORD=${randomBytes(9).toString('base64url')}`)
  writeFileSync('.env', out)
  console.log('✓ Created .env with fresh secrets — your admin login is in server/.env (ADMIN_EMAIL / ADMIN_PASSWORD)')
}
