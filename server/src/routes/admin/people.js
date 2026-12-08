import { Router } from 'express'
import { z } from 'zod'
import { Message, Order, Subscriber, User, toId } from '../../db/models.js'
import { escapeRegex, notFound, validate } from '../../lib/http.js'
import { loadOrders } from '../../lib/orders.js'
import { serializeAddress, withId } from '../../lib/serialize.js'

const r = Router()
const NOT_REVENUE = ['pending_payment', 'cancelled', 'refunded', 'returned']

r.get('/customers', async (req, res) => {
  const match = {}
  if (req.query.q) {
    const re = new RegExp(escapeRegex(String(req.query.q).trim()), 'i')
    match.$or = [{ name: re }, { email: re }, { phone: re }]
  }
  const rows = await User.aggregate([
    { $match: match },
    { $sort: { createdAt: -1 } },
    { $limit: 500 },
    { $lookup: { from: 'orders', localField: '_id', foreignField: 'user', as: 'orders', pipeline: [{ $project: { currency: 1, total: 1, status: 1, createdAt: 1 } }] } },
    {
      $project: {
        name: 1,
        email: 1,
        phone: 1,
        role: 1,
        createdAt: 1,
        orders: { $size: '$orders' },
        lastOrder: { $max: '$orders.createdAt' },
        paid: { $filter: { input: '$orders', cond: { $not: [{ $in: ['$$this.status', NOT_REVENUE] }] } } },
      },
    },
  ])
  const spent = (list, cur) => list.filter((o) => o.currency === cur).reduce((n, o) => n + o.total, 0) / 100
  res.json(
    rows.map((u) => ({
      id: String(u._id),
      name: u.name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      createdAt: u.createdAt,
      orders: u.orders,
      spentInr: spent(u.paid, 'INR'),
      spentUsd: spent(u.paid, 'USD'),
      lastOrder: u.lastOrder || null,
    })),
  )
})

r.get('/customers/:id', async (req, res) => {
  const u = toId(req.params.id) && (await User.findById(toId(req.params.id), { passwordHash: 0, resetTokenHash: 0, resetTokenExpires: 0 }).lean())
  if (!u) throw notFound('Customer not found')
  res.json({ ...withId(u), addresses: (u.addresses || []).map(serializeAddress), orders: await loadOrders({ user: u._id }) })
})

r.get('/messages', async (_req, res) => res.json((await Message.find().sort({ createdAt: -1 }).limit(300).lean()).map(withId)))

r.patch('/messages/:id', validate(z.object({ status: z.enum(['new', 'resolved']) })), async (req, res) => {
  if (toId(req.params.id)) await Message.updateOne({ _id: toId(req.params.id) }, req.body)
  res.json({ ok: true })
})

r.get('/subscribers', async (_req, res) => res.json((await Subscriber.find().sort({ createdAt: -1 }).lean()).map(withId)))

export default r
