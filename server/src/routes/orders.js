import { Router } from 'express'
import { z } from 'zod'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { db } from '../db/index.js'
import { coupons, orderEvents, orderItems, orders, productImages, products, subscribers, variants } from '../db/schema.js'
import { badRequest, conflict, forbidden, notFound, unauthorized, validate, zEmail } from '../lib/http.js'
import { computeTotals } from '../lib/pricing.js'
import { findValidCoupon, loadOrder, loadOrders, newOrderId, restock, takeStock } from '../lib/orders.js'
import { currencyRules } from '../config.js'
import { sendOrderEmail } from '../lib/emails.js'
import { refundOrder } from '../lib/payments.js'
import { buildInvoicePdf } from '../lib/invoice.js'

const r = Router()

const orderSchema = z.object({
  currency: z.enum(['INR', 'USD']),
  paymentMethod: z.enum(['upi', 'card', 'netbanking', 'wallet', 'cod']),
  shippingMethod: z.enum(['standard', 'express']).default('standard'),
  couponCode: z.string().trim().max(30).optional().nullable(),
  items: z
    .array(z.object({ productId: z.string(), size: z.string(), color: z.string(), qty: z.number().int().min(1).max(10) }))
    .min(1, 'Your bag is empty')
    .max(50),
  contact: z.object({ email: zEmail, phone: z.string().trim().min(7, 'Enter a valid phone number').max(20), newsletter: z.boolean().optional() }),
  address: z.object({
    firstName: z.string().trim().min(1, 'Required').max(60),
    lastName: z.string().trim().min(1, 'Required').max(60),
    line1: z.string().trim().min(3, 'Required').max(200),
    line2: z.string().trim().max(200).optional().default(''),
    city: z.string().trim().min(2, 'Required').max(80),
    state: z.string().trim().min(2, 'Required').max(80),
    pincode: z.string().trim().min(3, 'Required').max(12),
    country: z.string().trim().min(2).max(60),
  }),
  gstin: z.string().trim().max(15).optional().nullable(),
})

// Create an order. Prices, stock and totals are ALWAYS recalculated here — the client's numbers are ignored.
r.post('/', validate(orderSchema), async (req, res) => {
  const b = req.body
  if (b.address.country === 'India' && !/^[1-9][0-9]{5}$/.test(b.address.pincode)) throw badRequest('Please check the highlighted fields', { 'address.pincode': 'Enter a 6-digit PIN code' })
  if (b.paymentMethod === 'cod' && (b.currency !== 'INR' || b.address.country !== 'India')) throw badRequest('Cash on Delivery is only available for orders shipped within India.')
  if (b.currency === 'USD' && !['card', 'wallet'].includes(b.paymentMethod)) throw badRequest('That payment method is not available for international orders.')

  // Resolve each line to a real variant + current price
  const productIds = [...new Set(b.items.map((i) => i.productId))]
  const [prodRows, varRows, imgRows] = await Promise.all([
    db.select().from(products).where(and(inArray(products.id, productIds), eq(products.isActive, true))),
    db.select().from(variants).where(inArray(variants.productId, productIds)),
    db.select().from(productImages).where(and(inArray(productImages.productId, productIds), eq(productImages.sortOrder, 0))),
  ])
  const lines = b.items.map((i) => {
    const p = prodRows.find((x) => x.id === i.productId)
    const v = varRows.find((x) => x.productId === i.productId && x.size === i.size && x.color === i.color)
    if (!p || !v) throw conflict('An item in your bag is no longer available. Please remove it and try again.')
    if (v.stock < i.qty) throw conflict(v.stock === 0 ? `${p.name} (${i.color}, ${i.size}) just sold out.` : `Only ${v.stock} left of ${p.name} (${i.color}, ${i.size}).`)
    return {
      productId: p.id,
      variantId: v.id,
      slug: p.slug,
      name: p.name,
      image: imgRows.find((x) => x.productId === p.id)?.url || null,
      size: v.size,
      color: v.color,
      unitPrice: b.currency === 'INR' ? p.priceInr : p.priceUsd,
      qty: i.qty,
    }
  })

  const itemCount = lines.reduce((n, l) => n + l.qty, 0)
  const coupon = await findValidCoupon(b.couponCode, itemCount)
  const t = computeTotals(lines, coupon, b.currency, { shippingMethod: b.shippingMethod, paymentMethod: b.paymentMethod })
  if (b.paymentMethod === 'cod' && t.total > currencyRules.INR.codMaxTotal) throw badRequest('Cash on Delivery is available for orders up to ₹10,000. Please choose another payment method.')

  const id = await newOrderId()
  const isCod = b.paymentMethod === 'cod'
  await db.transaction(async (tx) => {
    for (const l of lines) {
      if (!(await takeStock(tx, l.variantId, l.qty))) throw conflict(`${l.name} (${l.color}, ${l.size}) just sold out.`)
    }
    await tx.insert(orders).values({
      id,
      userId: req.user?.id ?? null,
      email: b.contact.email,
      phone: b.contact.phone,
      status: isCod ? 'confirmed' : 'pending_payment',
      paymentMethod: b.paymentMethod,
      paymentStatus: isCod ? 'cod_pending' : 'pending',
      gateway: isCod ? 'cod' : null,
      currency: b.currency,
      subtotal: t.subtotal,
      discount: t.discount,
      shipping: t.shipping,
      codFee: t.codFee,
      tax: t.tax,
      total: t.total,
      couponCode: coupon?.code ?? null,
      shippingMethod: b.shippingMethod,
      shippingAddress: { ...b.address, name: `${b.address.firstName} ${b.address.lastName}`, phone: b.contact.phone },
      gstin: b.gstin || null,
    })
    await tx.insert(orderItems).values(lines.map((l) => ({ ...l, orderId: id })))
    await tx.insert(orderEvents).values({ orderId: id, status: isCod ? 'confirmed' : 'pending_payment' })
    if (coupon) await tx.update(coupons).set({ usedCount: sql`${coupons.usedCount} + 1` }).where(eq(coupons.id, coupon.id))
  })

  if (b.contact.newsletter) await db.insert(subscribers).values({ email: b.contact.email }).onConflictDoNothing()
  const order = await loadOrder(id)
  if (isCod) await sendOrderEmail('confirmation', order).catch((e) => console.error('[email]', e.message))
  res.status(201).json(order)
})

// Guest order lookup (order number + email/phone)
r.post('/track', validate(z.object({ orderId: z.string().trim().toUpperCase(), contact: z.string().trim().min(3) })), async (req, res) => {
  const id = req.body.orderId.replace('#', '')
  const o = await db.query.orders.findFirst({ where: eq(orders.id, id) })
  const c = req.body.contact.toLowerCase().replace(/\s/g, '')
  if (!o || (o.email.toLowerCase() !== c && o.phone.replace(/\s/g, '') !== c)) throw notFound("We couldn't find an order with those details.")
  res.json(await loadOrder(id))
})

// Signed-in customer's orders
r.get('/', async (req, res) => {
  if (!req.user) throw unauthorized()
  res.json(await loadOrders(eq(orders.userId, req.user.id)))
})

async function ownedOrder(req) {
  if (!req.user) throw unauthorized()
  const o = await loadOrder(req.params.id)
  const row = o && (await db.query.orders.findFirst({ where: eq(orders.id, o.id), columns: { userId: true } }))
  if (!o || (row.userId !== req.user.id && req.user.role !== 'admin')) throw notFound('Order not found')
  return o
}

r.get('/:id', async (req, res) => res.json(await ownedOrder(req)))

// GST invoice PDF (available once paid, or once a COD order ships)
r.get('/:id/invoice', async (req, res) => {
  const o = await ownedOrder(req)
  const { buffer, filename } = await buildInvoicePdf(o.id)
  res.type('application/pdf').set('Content-Disposition', `attachment; filename="${filename}"`).send(buffer)
})

r.post('/:id/cancel', async (req, res) => {
  const o = await ownedOrder(req)
  if (!['pending_payment', 'confirmed', 'processing'].includes(o.status)) throw conflict('This order has already shipped and can no longer be cancelled. You can return it after delivery.')
  await db.transaction(async (tx) => {
    await restock(tx, o.id)
    await tx
      .update(orders)
      .set({ status: 'cancelled', ...(o.paymentStatus !== 'paid' && { paymentStatus: o.paymentStatus === 'cod_pending' ? 'cod_pending' : 'failed' }) })
      .where(eq(orders.id, o.id))
    await tx.insert(orderEvents).values({ orderId: o.id, status: 'cancelled', note: 'Cancelled by customer' })
  })
  // Prepaid orders are refunded in full straight away
  if (o.paymentStatus === 'paid') await refundOrder(o.id, { reason: 'Cancelled by customer' })
  res.json(await loadOrder(o.id))
})

export default r
