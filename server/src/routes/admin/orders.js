import { Router } from 'express'
import { z } from 'zod'
import { and, count, desc, eq, inArray, like, or, sql } from 'drizzle-orm'
import { db } from '../../db/index.js'
import { orderEvents, orderItems, orders, users } from '../../db/schema.js'
import { notFound, validate } from '../../lib/http.js'
import { loadOrder, restock } from '../../lib/orders.js'
import { ORDER_STATUSES } from '../../config.js'
import { sendOrderEmail } from '../../lib/emails.js'
import { refundOrder } from '../../lib/payments.js'
import { buildInvoicePdf } from '../../lib/invoice.js'
import { toMajor } from '../../lib/pricing.js'

const r = Router()

r.get('/orders', async (req, res) => {
  const where = []
  if (ORDER_STATUSES.includes(req.query.status)) where.push(eq(orders.status, req.query.status))
  if (req.query.status === 'to_ship') where.push(inArray(orders.status, ['confirmed', 'processing']))
  if (req.query.q) {
    const t = `%${String(req.query.q).trim()}%`
    where.push(or(like(orders.id, t), like(orders.email, t), like(orders.phone, t), like(sql`json_extract(${orders.shippingAddress}, '$.name')`, t)))
  }
  const page = Math.max(Number(req.query.page) || 1, 1)
  const limit = 25
  const cond = and(...where)
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: orders.id,
        createdAt: orders.createdAt,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        paymentMethod: orders.paymentMethod,
        currency: orders.currency,
        total: orders.total,
        email: orders.email,
        address: orders.shippingAddress,
        items: sql`(select coalesce(sum(qty),0) from ${orderItems} where ${orderItems.orderId} = ${orders.id})`,
      })
      .from(orders)
      .where(cond)
      .orderBy(desc(orders.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(orders).where(cond),
  ])
  res.json({ items: rows.map((o) => ({ ...o, total: toMajor(o.total), customer: o.address?.name })), total, page, limit })
})

r.get('/orders/:id', async (req, res) => {
  const o = await loadOrder(req.params.id)
  if (!o) throw notFound('Order not found')
  const row = await db.query.orders.findFirst({
    where: eq(orders.id, o.id),
    columns: { userId: true, paymentRef: true, gateway: true, gatewayOrderId: true, refundedAmount: true, invoiceNumber: true, paidAt: true },
  })
  const customer = row.userId ? await db.query.users.findFirst({ where: eq(users.id, row.userId), columns: { id: true, name: true, email: true, phone: true, createdAt: true } }) : null
  res.json({
    ...o,
    paymentRef: row.paymentRef,
    gateway: row.gateway,
    gatewayOrderId: row.gatewayOrderId,
    refunded: toMajor(row.refundedAmount),
    invoiceNumber: row.invoiceNumber,
    paidAt: row.paidAt,
    customer,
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
    const o = await db.query.orders.findFirst({ where: eq(orders.id, req.params.id) })
    if (!o) throw notFound('Order not found')
    const { note, notifyCustomer, ...patch } = req.body
    const statusChanged = patch.status && patch.status !== o.status

    await db.transaction(async (tx) => {
      // Return items to stock when an order is cancelled / returned (only once)
      const wasActive = !['cancelled', 'returned', 'refunded'].includes(o.status)
      if (statusChanged && wasActive && ['cancelled', 'returned'].includes(patch.status)) await restock(tx, o.id)
      if (statusChanged && patch.status === 'delivered' && o.paymentMethod === 'cod' && !patch.paymentStatus) patch.paymentStatus = 'paid'
      if (Object.keys(patch).length) await tx.update(orders).set(patch).where(eq(orders.id, o.id))
      if (statusChanged || note) await tx.insert(orderEvents).values({ orderId: o.id, status: patch.status || o.status, note: note || null })
    })

    const updated = await loadOrder(o.id)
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
