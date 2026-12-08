import { Router } from 'express'
import { z } from 'zod'
import { Coupon, Order, Product, Subscriber, toId } from '../db/models.js'
import { badRequest, conflict, notFound, unauthorized, validate, zEmail } from '../lib/http.js'
import { computeTotals } from '../lib/pricing.js'
import { event, findValidCoupon, loadOrder, loadOrders, newOrderId, putBackStock, reserveStock, restock } from '../lib/orders.js'
import { serializeOrder } from '../lib/serialize.js'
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

const soldOut = (l) => conflict(`${l.name} (${l.color}, ${l.size}) just sold out.`)

// Create an order. Prices, stock and totals are ALWAYS recalculated here — the client's numbers are ignored.
r.post('/', validate(orderSchema), async (req, res) => {
  const b = req.body
  if (b.address.country === 'India' && !/^[1-9][0-9]{5}$/.test(b.address.pincode)) throw badRequest('Please check the highlighted fields', { 'address.pincode': 'Enter a 6-digit PIN code' })
  if (b.paymentMethod === 'cod' && (b.currency !== 'INR' || b.address.country !== 'India')) throw badRequest('Cash on Delivery is only available for orders shipped within India.')
  if (b.currency === 'USD' && !['card', 'wallet'].includes(b.paymentMethod)) throw badRequest('That payment method is not available for international orders.')

  // Resolve each line to a real variant + current price
  const ids = [...new Set(b.items.map((i) => toId(i.productId)).filter(Boolean))]
  const prods = await Product.find({ _id: { $in: ids }, isActive: true }).lean()
  const lines = b.items.map((i) => {
    const p = prods.find((x) => String(x._id) === i.productId)
    const v = p?.variants.find((x) => x.size === i.size && x.color === i.color)
    if (!p || !v) throw conflict('An item in your bag is no longer available. Please remove it and try again.')
    if (v.stock < i.qty) throw conflict(v.stock === 0 ? `${p.name} (${i.color}, ${i.size}) just sold out.` : `Only ${v.stock} left of ${p.name} (${i.color}, ${i.size}).`)
    return {
      productId: p._id,
      variantId: v._id,
      slug: p.slug,
      name: p.name,
      image: p.images[0] || null,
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

  // Reserve stock atomically (rolls back automatically if any line is short)
  const short = await reserveStock(lines)
  if (short) throw soldOut(short)

  const releaseAll = () => Promise.all(lines.map((l) => putBackStock(l.productId, l.variantId, l.qty)))
  if (coupon) {
    // Count the use atomically so a limited code can't be over-used by simultaneous orders
    const used = await Coupon.updateOne(
      { _id: coupon._id, $or: [{ maxUses: null }, { $expr: { $lt: ['$usedCount', '$maxUses'] } }] },
      { $inc: { usedCount: 1 } },
    )
    if (!used.modifiedCount) {
      await releaseAll()
      throw badRequest('That code has reached its usage limit.')
    }
  }

  const isCod = b.paymentMethod === 'cod'
  let doc
  try {
    doc = await Order.create({
      _id: await newOrderId(),
      user: req.user?._id ?? null,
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
      items: lines,
      events: [event(isCod ? 'confirmed' : 'pending_payment')],
    })
  } catch (e) {
    await releaseAll()
    if (coupon) await Coupon.updateOne({ _id: coupon._id }, { $inc: { usedCount: -1 } })
    throw e
  }

  if (b.contact.newsletter) await Subscriber.updateOne({ email: b.contact.email }, { $setOnInsert: { email: b.contact.email } }, { upsert: true })
  const order = serializeOrder(doc.toObject())
  if (isCod) await sendOrderEmail('confirmation', order).catch((e) => console.error('[email]', e.message))
  res.status(201).json(order)
})

// Guest order lookup (order number + email/phone)
r.post('/track', validate(z.object({ orderId: z.string().trim().toUpperCase(), contact: z.string().trim().min(3) })), async (req, res) => {
  const id = req.body.orderId.replace('#', '')
  const o = await Order.findById(id, { email: 1, phone: 1 }).lean()
  const c = req.body.contact.toLowerCase().replace(/\s/g, '')
  if (!o || (o.email.toLowerCase() !== c && o.phone.replace(/\s/g, '') !== c)) throw notFound("We couldn't find an order with those details.")
  res.json(await loadOrder(id))
})

// Signed-in customer's orders
r.get('/', async (req, res) => {
  if (!req.user) throw unauthorized()
  res.json(await loadOrders({ user: req.user._id }))
})

async function ownedOrder(req) {
  if (!req.user) throw unauthorized()
  const o = await Order.findById(String(req.params.id)).lean()
  if (!o || (String(o.user) !== req.user.id && req.user.role !== 'admin')) throw notFound('Order not found')
  return o
}

r.get('/:id', async (req, res) => res.json(serializeOrder(await ownedOrder(req))))

// GST invoice PDF (available once paid, or once a COD order ships)
r.get('/:id/invoice', async (req, res) => {
  const o = await ownedOrder(req)
  const { buffer, filename } = await buildInvoicePdf(o._id)
  res.type('application/pdf').set('Content-Disposition', `attachment; filename="${filename}"`).send(buffer)
})

r.post('/:id/cancel', async (req, res) => {
  const o = await ownedOrder(req)
  // Conditional update = only one cancel can win, so stock is never returned twice
  const cancelled = await Order.findOneAndUpdate(
    { _id: o._id, status: { $in: ['pending_payment', 'confirmed', 'processing'] } },
    {
      status: 'cancelled',
      ...(o.paymentStatus !== 'paid' && { paymentStatus: o.paymentStatus === 'cod_pending' ? 'cod_pending' : 'failed' }),
      $push: { events: event('cancelled', 'Cancelled by customer') },
    },
    { returnDocument: 'after' },
  ).lean()
  if (!cancelled) throw conflict('This order has already shipped and can no longer be cancelled. You can return it after delivery.')
  await restock(cancelled)
  // Prepaid orders are refunded in full straight away
  if (o.paymentStatus === 'paid') await refundOrder(o._id, { reason: 'Cancelled by customer' })
  res.json(await loadOrder(o._id))
})

export default r
