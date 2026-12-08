import { Router } from 'express'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import { createHash, randomBytes } from 'node:crypto'
import { User } from '../db/models.js'
import { clearSession, publicUser, setSession } from '../lib/auth.js'
import { badRequest, conflict, unauthorized, validate, zEmail, zPassword } from '../lib/http.js'
import { config } from '../config.js'
import { sendPasswordResetEmail } from '../lib/emails.js'

const r = Router()
const sha256 = (s) => createHash('sha256').update(s).digest('hex')

r.post(
  '/register',
  validate(z.object({ name: z.string().trim().min(2, 'Enter your name').max(80), email: zEmail, phone: z.string().trim().max(20).optional().default(''), password: zPassword })),
  async (req, res) => {
    const { name, email, phone, password } = req.body
    if (await User.exists({ email })) throw conflict('An account with this email already exists. Try signing in.')
    const user = await User.create({ name, email, phone, passwordHash: await bcrypt.hash(password, 12) })
    setSession(res, user)
    res.status(201).json({ user: publicUser(user) })
  },
)

r.post('/login', validate(z.object({ email: zEmail, password: z.string().min(1, 'Enter your password') })), async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).lean()
  // Same message for unknown email and wrong password so attackers can't probe which emails exist
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) throw unauthorized('Incorrect email or password')
  setSession(res, user)
  res.json({ user: publicUser(user) })
})

r.post('/logout', (_req, res) => {
  clearSession(res)
  res.json({ ok: true })
})

r.get('/me', (req, res) => res.json({ user: publicUser(req.user) || null }))

// Public demo only: one-click sign-in as the demo admin or demo customer
r.post('/demo', validate(z.object({ role: z.enum(['admin', 'customer']) })), async (req, res) => {
  if (!config.demo) throw unauthorized('Demo logins are disabled')
  const email = req.body.role === 'admin' ? process.env.ADMIN_EMAIL || 'admin@vestra.local' : process.env.DEMO_CUSTOMER_EMAIL || 'customer@vestra.local'
  const user = await User.findOne({ email }).lean()
  if (!user) throw unauthorized('Demo account not found — the demo is restarting, try again in a minute')
  setSession(res, user)
  res.json({ user: publicUser(user) })
})

r.post('/forgot-password', validate(z.object({ email: zEmail })), async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).lean()
  if (user) {
    const token = randomBytes(32).toString('base64url')
    await User.updateOne({ _id: user._id }, { resetTokenHash: sha256(token), resetTokenExpires: new Date(Date.now() + 30 * 60_000) })
    await sendPasswordResetEmail(user.email, `${config.clientUrl}/reset-password?token=${token}`)
  }
  res.json({ ok: true }) // always OK — don't reveal whether the email is registered
})

r.post('/reset-password', validate(z.object({ token: z.string().min(20), password: zPassword })), async (req, res) => {
  const user = await User.findOneAndUpdate(
    { resetTokenHash: sha256(req.body.token), resetTokenExpires: { $gt: new Date() } },
    { passwordHash: await bcrypt.hash(req.body.password, 12), $unset: { resetTokenHash: 1, resetTokenExpires: 1 } },
    { returnDocument: 'after' },
  ).lean()
  if (!user) throw badRequest('This reset link is invalid or has expired. Please request a new one.')
  setSession(res, user)
  res.json({ user: publicUser(user) })
})

export default r
