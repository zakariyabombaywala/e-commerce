import { Router } from 'express'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import { User, toId } from '../db/models.js'
import { blockInDemo, clearSession, publicUser, requireAuth } from '../lib/auth.js'
import { badRequest, conflict, notFound, validate, zEmail, zPassword } from '../lib/http.js'
import { serializeAddress } from '../lib/serialize.js'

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
    if (req.body.email !== req.user.email && (await User.exists({ email: req.body.email, _id: { $ne: req.user._id } }))) {
      throw conflict('That email is already used by another account')
    }
    const u = await User.findByIdAndUpdate(req.user._id, req.body, { returnDocument: 'after' }).lean()
    res.json({ user: publicUser(u) })
  },
)

r.post('/password', blockInDemo('Password changes are disabled for the shared demo accounts.'), validate(z.object({ currentPassword: z.string().min(1), newPassword: zPassword })), async (req, res) => {
  if (!(await bcrypt.compare(req.body.currentPassword, req.user.passwordHash))) throw badRequest('Current password is incorrect', { currentPassword: 'Incorrect password' })
  await User.updateOne({ _id: req.user._id }, { passwordHash: await bcrypt.hash(req.body.newPassword, 12) })
  res.json({ ok: true })
})

// Deletes the account. Orders are kept (tax law) but unlinked from the user.
r.post('/delete', blockInDemo('The shared demo accounts cannot be deleted.'), validate(z.object({ password: z.string().min(1) })), async (req, res) => {
  if (req.user.role === 'admin') throw badRequest('Admin accounts cannot be deleted here')
  if (!(await bcrypt.compare(req.body.password, req.user.passwordHash))) throw badRequest('Password is incorrect', { password: 'Incorrect password' })
  const { Order } = await import('../db/models.js')
  await Order.updateMany({ user: req.user._id }, { user: null })
  await User.deleteOne({ _id: req.user._id })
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

// Addresses are stored inside the user document; default first, then oldest first
async function listAddresses(userId) {
  const u = await User.findById(userId, { addresses: 1 }).lean()
  return (u?.addresses || [])
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || new Date(a.createdAt) - new Date(b.createdAt))
    .map(serializeAddress)
}

r.get('/addresses', async (req, res) => res.json(await listAddresses(req.user._id)))

r.post('/addresses', validate(addressSchema), async (req, res) => {
  const count = (await User.findById(req.user._id, { addresses: 1 }).lean()).addresses.length
  if (count >= 10) throw badRequest('You can save up to 10 addresses')
  const isDefault = req.body.isDefault || count === 0
  if (isDefault) await User.updateOne({ _id: req.user._id }, { $set: { 'addresses.$[].isDefault': false } })
  await User.updateOne({ _id: req.user._id }, { $push: { addresses: { ...req.body, isDefault } } })
  res.status(201).json(await listAddresses(req.user._id))
})

// Partial update: only fields actually sent are changed (schema defaults must not overwrite existing values)
const rememberKeys = (req, _res, next) => ((req.sentKeys = Object.keys(req.body || {})), next())

r.put('/addresses/:id', rememberKeys, validate(addressSchema.partial()), async (req, res) => {
  const addrId = toId(req.params.id)
  if (!addrId || !(await User.exists({ _id: req.user._id, 'addresses._id': addrId }))) throw notFound('Address not found')
  const patch = Object.fromEntries(Object.entries(req.body).filter(([k]) => req.sentKeys.includes(k)))
  if (patch.isDefault) await User.updateOne({ _id: req.user._id }, { $set: { 'addresses.$[].isDefault': false } })
  const set = Object.fromEntries(Object.entries(patch).map(([k, v]) => [`addresses.$.${k}`, v]))
  if (Object.keys(set).length) await User.updateOne({ _id: req.user._id, 'addresses._id': addrId }, { $set: set })
  res.json(await listAddresses(req.user._id))
})

r.delete('/addresses/:id', async (req, res) => {
  const addrId = toId(req.params.id)
  if (addrId) await User.updateOne({ _id: req.user._id }, { $pull: { addresses: { _id: addrId } } })
  res.json(await listAddresses(req.user._id))
})

export default r
