import { Router } from 'express'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import { and, asc, desc, eq, ne } from 'drizzle-orm'
import { db } from '../db/index.js'
import { addresses, users } from '../db/schema.js'
import { blockInDemo, clearSession, publicUser, requireAuth } from '../lib/auth.js'
import { badRequest, conflict, notFound, validate, zEmail, zPassword } from '../lib/http.js'

const r = Router()
r.use(requireAuth)

r.patch(
  '/profile',
  blockInDemo('The shared demo accounts can’t be edited — register your own account to try this.'),
  validate(
    z.object({
      name: z.string().trim().min(2).max(80),
      email: zEmail,
      phone: z.string().trim().max(20).optional().default(''),
      dob: z.string().trim().max(10).optional().default(''),
      marketingOptIn: z.boolean().optional(),
    }),
  ),
  async (req, res) => {
    if (req.body.email !== req.user.email) {
      const taken = await db.query.users.findFirst({ where: and(eq(users.email, req.body.email), ne(users.id, req.user.id)) })
      if (taken) throw conflict('That email is already used by another account')
    }
    const [u] = await db.update(users).set(req.body).where(eq(users.id, req.user.id)).returning()
    res.json({ user: publicUser(u) })
  },
)

r.post('/password', blockInDemo('Password changes are disabled for the shared demo accounts.'), validate(z.object({ currentPassword: z.string().min(1), newPassword: zPassword })), async (req, res) => {
  if (!(await bcrypt.compare(req.body.currentPassword, req.user.passwordHash))) throw badRequest('Current password is incorrect', { currentPassword: 'Incorrect password' })
  await db.update(users).set({ passwordHash: await bcrypt.hash(req.body.newPassword, 12) }).where(eq(users.id, req.user.id))
  res.json({ ok: true })
})

// Deletes the account. Orders are kept (tax law) but unlinked from the user.
r.post('/delete', blockInDemo('The shared demo accounts cannot be deleted.'), validate(z.object({ password: z.string().min(1) })), async (req, res) => {
  if (req.user.role === 'admin') throw badRequest('Admin accounts cannot be deleted here')
  if (!(await bcrypt.compare(req.body.password, req.user.passwordHash))) throw badRequest('Password is incorrect', { password: 'Incorrect password' })
  await db.delete(users).where(eq(users.id, req.user.id))
  clearSession(res)
  res.json({ ok: true })
})

const addressSchema = z.object({
  label: z.string().trim().min(1).max(30).default('Home'),
  name: z.string().trim().min(2).max(80),
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).optional().default(''),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().trim().min(3).max(12),
  country: z.string().trim().min(2).max(60).default('India'),
  phone: z.string().trim().min(7).max(20),
  isDefault: z.boolean().optional(),
})

const listAddresses = (userId) => db.select().from(addresses).where(eq(addresses.userId, userId)).orderBy(desc(addresses.isDefault), asc(addresses.createdAt))

r.get('/addresses', async (req, res) => res.json(await listAddresses(req.user.id)))

r.post('/addresses', validate(addressSchema), async (req, res) => {
  const existing = await listAddresses(req.user.id)
  if (existing.length >= 10) throw badRequest('You can save up to 10 addresses')
  const isDefault = req.body.isDefault || existing.length === 0
  if (isDefault) await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.user.id))
  await db.insert(addresses).values({ ...req.body, isDefault, userId: req.user.id })
  res.status(201).json(await listAddresses(req.user.id))
})

r.put('/addresses/:id', validate(addressSchema.partial()), async (req, res) => {
  const own = and(eq(addresses.id, req.params.id), eq(addresses.userId, req.user.id))
  if (!(await db.query.addresses.findFirst({ where: own }))) throw notFound('Address not found')
  if (req.body.isDefault) await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, req.user.id))
  await db.update(addresses).set(req.body).where(own)
  res.json(await listAddresses(req.user.id))
})

r.delete('/addresses/:id', async (req, res) => {
  await db.delete(addresses).where(and(eq(addresses.id, req.params.id), eq(addresses.userId, req.user.id)))
  res.json(await listAddresses(req.user.id))
})

export default r
