import { Router } from 'express'
import { z } from 'zod'
import { Order, User, ORDER_STATUSES } from '../../db/models.js'
import { escapeRegex, notFound, validate } from '../../lib/http.js'
import { event, loadOrder, restock } from '../../lib/orders.js'
import { serializeOrder } from '../../lib/serialize.js'
import { sendOrderEmail } from '../../lib/emails.js'
import { refundOrder } from '../../lib/payments.js'
import { buildInvoicePdf } from '../../lib/invoice.js'
import { toMajor } from '../../lib/pricing.js'

const r = Router()

r.get('/orders', async (req, res) => {
  const filter = {}
  if (ORDER_STATUSES.includes(req.query.status)) filter.status = req.query.status
  if (req.query.status === 'to_ship') filter.status = { $in: ['confirmed', 'processing'] }
  if (req.query.q) {
    const re = new RegExp(escapeRegex(String(req.query.q).trim()), 'i')
    filter.$or = [{ _id: re }, { email: re }, { phone: re }, { 'shippingAddress.name': re }]
  }
  const page = Math.max(Number(req.query.page) || 1, 1)
  const limit = 25
  const [rows, total] = await Promise.all([
    Order.find(filter, { status: 1, paymentStatus: 1, paymentMethod: 1, currency: 1, total: 1, email: 1, shippingAddress: 1, createdAt: 1, 'items.qty': 1 })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
  ])
  res.json({
    items: rows.map((o) => ({
      id: o._id,
      createdAt: o.createdAt,
      status: o.status,
      paymentStatus: o.paymentStatus,
      paymentMethod: o.paymentMethod,
      currency: o.currency,
      total: toMajor(o.total),
      email: o.email,
      address: o.shippingAddress,
      customer: o.shippingAddress?.name,
      items: o.items.reduce((n, i) => n + i.qty, 0),
    })),
    total,
    page,
    limit,
  })
})

r.get('/orders/:id', async (req, res) => {
  const o = await Order.findById(String(req.params.id)).lean()
  if (!o) throw notFound('Order not found')
  const customer = o.user ? await User.findById(o.user, { name: 1, email: 1, phone: 1, createdAt: 1 }).lean() : null
  res.json({
    ...serializeOrder(o),
    paymentRef: o.paymentRef,
    gateway: o.gateway,
    gatewayOrderId: o.gatewayOrderId,
    refunded: toMajor(o.refundedAmount),
    invoiceNumber: o.invoiceNumber,
    paidAt: o.paidAt,
    customer: customer && { id: String(customer._id), name: customer.name, email: customer.email, phone: customer.phone, createdAt: customer.createdAt },
  })
})

r.patch(
  '/orders/:id',
  validate(
    z.object({
      status: z.enum(ORDER_STATUSES).optional(),
      paymentStatus: z.enum(['pending', 'paid', 'cod_pending', 'failed', 'refunded']).optional(),
      courier: z.string().trim().max(60).nullable().optional(),
      awb: z.string().trim().max(60).nullable().optional(),
      note: z.string().trim().max(300).optional(),
      notifyCustomer: z.boolean().optional(),
    }),
  ),
  async (req, res) => {
    const o = await Order.findById(String(req.params.id)).lean()
    if (!o) throw notFound('Order not found')
    const { note, notifyCustomer, ...patch } = req.body
    const statusChanged = patch.status && patch.status !== o.status
    if (statusChanged && patch.status === 'delivered' && o.paymentMethod === 'cod' && !patch.paymentStatus) patch.paymentStatus = 'paid'

    const update = { ...patch, ...((statusChanged || note) && { $push: { events: event(patch.status || o.status, note) } }) }
    // The status condition makes the change apply once, so stock is never returned twice
    const before = Object.keys(update).length ? await Order.findOneAndUpdate({ _id: o._id, status: o.status }, update, { returnDocument: 'before' }).lean() : o
    if (!before) throw notFound('This order was just changed by someone else — reload and try again')

    // Return items to stock when an order is cancelled / returned
    const wasActive = !['cancelled', 'returned', 'refunded'].includes(o.status)
    if (statusChanged && wasActive && ['cancelled', 'returned'].includes(patch.status)) await restock(o)

    const updated = await loadOrder(o._id)
    if (statusChanged && notifyCustomer) await sendOrderEmail('status', updated, { note }).catch((e) => console.error('[email]', e.message))
    res.json(updated)
  },
)

// Refund through Razorpay / Stripe. amount (major units) optional — defaults to the full remaining balance.
r.post(
  '/orders/:id/refund',
  validate(z.object({ amount: z.coerce.number().positive().optional(), reason: z.string().trim().max(120).optional() })),
  async (req, res) => {
    const { amount, reason } = req.body
    await refundOrder(req.params.id, { amount: amount ? Math.round(amount * 100) : undefined, reason: reason || 'Refund by admin' })
    res.json(await loadOrder(req.params.id))
  },
)

r.get('/orders/:id/invoice', async (req, res) => {
  const { buffer, filename } = await buildInvoicePdf(req.params.id)
  res.type('application/pdf').set('Content-Disposition', `attachment; filename="${filename}"`).send(buffer)
})

export default r
