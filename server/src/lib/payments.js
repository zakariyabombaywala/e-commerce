// Payment gateways: Razorpay (INR) and Stripe (USD).
// Golden rules:
//  1. Amounts always come from OUR database, never from the browser.
//  2. An order is only marked paid after the server verifies it with the gateway
//     (signature check / API lookup / signed webhook).
//  3. Every state change is idempotent — gateways retry webhooks, users double-click.
import { createHmac, timingSafeEqual } from 'node:crypto'
import Stripe from 'stripe'
import { and, eq, lt } from 'drizzle-orm'
import { config } from '../config.js'
import { db } from '../db/index.js'
import { orderEvents, orders } from '../db/schema.js'
import { HttpError } from './http.js'
import { loadOrder, restock, takeStock } from './orders.js'
import { orderItems } from '../db/schema.js'
import { sendOrderEmail } from './emails.js'

/* ───────────── helpers ───────────── */
const safeEqual = (a, b) => {
  const ba = Buffer.from(String(a || ''))
  const bb = Buffer.from(String(b || ''))
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}
const hmacHex = (secret, data) => createHmac('sha256', secret).update(data).digest('hex')

/* ───────────── Razorpay (REST API, no SDK needed) ───────────── */
const RZP = 'https://api.razorpay.com/v1'
async function rzp(path, { method = 'GET', body } = {}) {
  const auth = Buffer.from(`${config.razorpay.keyId}:${config.razorpay.keySecret}`).toString('base64')
  const res = await fetch(RZP + path, {
    method,
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    console.error('[razorpay]', path, res.status, data?.error)
    throw new HttpError(502, data?.error?.description || 'Payment provider error. Please try again.')
  }
  return data
}

export const razorpay = {
  createOrder: (order) =>
    rzp('/orders', {
      method: 'POST',
      body: { amount: order.total, currency: 'INR', receipt: order.id, notes: { orderId: order.id } },
    }),
  getOrder: (id) => rzp(`/orders/${id}`),
  getOrderPayments: (id) => rzp(`/orders/${id}/payments`),
  getPayment: (id) => rzp(`/payments/${id}`),
  capture: (id, amount) => rzp(`/payments/${id}/capture`, { method: 'POST', body: { amount, currency: 'INR' } }),
  refund: (paymentId, amount, notes) => rzp(`/payments/${paymentId}/refund`, { method: 'POST', body: { amount, notes } }),
  // Checkout handler signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret)
  verifyPaymentSignature: ({ razorpay_order_id, razorpay_payment_id, razorpay_signature }) =>
    !!config.razorpay.keySecret && safeEqual(hmacHex(config.razorpay.keySecret, `${razorpay_order_id}|${razorpay_payment_id}`), razorpay_signature),
  // Webhook signature: HMAC_SHA256(raw request body, webhook_secret)
  verifyWebhook: (rawBody, signature) => !!config.razorpay.webhookSecret && safeEqual(hmacHex(config.razorpay.webhookSecret, rawBody), signature),
}

/* ───────────── Stripe (official SDK) ───────────── */
let stripeClient
export const stripe = () => (stripeClient ??= new Stripe(config.stripe.secretKey || 'sk_test_placeholder'))

export async function createStripeSession(order) {
  const summary = order.items.map((i) => `${i.name} (${i.color}, ${i.size}) × ${i.qty}`).join(', ')
  const image = order.items.find((i) => i.image?.startsWith('https://'))?.image
  return stripe().checkout.sessions.create(
    {
      mode: 'payment',
      client_reference_id: order.id,
      customer_email: order.email,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'usd',
            unit_amount: Math.round(order.totals.total * 100),
            product_data: { name: `VESTRA order #${order.id}`, description: summary.slice(0, 500), ...(image && { images: [image] }) },
          },
        },
      ],
      metadata: { orderId: order.id },
      payment_intent_data: { metadata: { orderId: order.id } },
      expires_at: Math.floor(Date.now() / 1000) + Math.max(30, config.pendingOrderMinutes) * 60,
      success_url: `${config.clientUrl}/order-success/${order.id}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${config.clientUrl}/checkout?resume=${order.id}`,
    },
    { idempotencyKey: `checkout-${order.id}-${order.events.length}` },
  )
}

/* ───────────── Order state changes ───────────── */

// Marks an order paid exactly once. Safe to call from verify, confirm AND webhooks.
export async function markPaid(orderId, { gateway, paymentRef, note }) {
  let changed = false
  await db.transaction(async (tx) => {
    const o = await tx.query.orders.findFirst({ where: eq(orders.id, orderId) })
    if (!o || o.paymentStatus === 'paid' || o.paymentStatus === 'refunded') return
    let warn = ''
    if (o.status === 'cancelled') {
      // Payment arrived after the order expired: try to re-reserve the stock
      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, o.id))
      for (const i of items) {
        if (i.variantId && !(await takeStock(tx, i.variantId, i.qty))) warn = ' ⚠️ Paid after expiry and some items are out of stock — refund or restock needed.'
      }
    }
    await tx.update(orders).set({ status: 'confirmed', paymentStatus: 'paid', gateway, paymentRef, paidAt: new Date() }).where(eq(orders.id, o.id))
    await tx.insert(orderEvents).values({ orderId: o.id, status: 'confirmed', note: `${note || 'Payment received'}${warn}` })
    changed = true
  })
  if (changed) {
    const full = await loadOrder(orderId)
    await sendOrderEmail('confirmation', full).catch((e) => console.error('[email]', e.message))
  }
  return changed
}

export async function notePayment(orderId, note, { failed = false } = {}) {
  const o = await db.query.orders.findFirst({ where: eq(orders.id, orderId) })
  if (!o || o.status !== 'pending_payment') return
  if (failed) await db.update(orders).set({ paymentStatus: 'failed' }).where(eq(orders.id, o.id))
  await db.insert(orderEvents).values({ orderId: o.id, status: 'pending_payment', note })
}

// Refund through the gateway that took the payment. amount in minor units (defaults to the remaining balance).
export async function refundOrder(orderId, { amount, reason = 'Refund' } = {}) {
  const o = await db.query.orders.findFirst({ where: eq(orders.id, orderId) })
  if (!o) throw new HttpError(404, 'Order not found')
  if (o.paymentStatus !== 'paid') throw new HttpError(409, 'Only paid orders can be refunded')
  const remaining = o.total - o.refundedAmount
  const value = Math.min(amount ?? remaining, remaining)
  if (value <= 0) throw new HttpError(409, 'Nothing left to refund')

  let ref = 'manual'
  if (o.gateway === 'razorpay') ref = (await razorpay.refund(o.paymentRef, value, { orderId: o.id, reason })).id
  else if (o.gateway === 'stripe') ref = (await stripe().refunds.create({ payment_intent: o.paymentRef, amount: value, metadata: { orderId: o.id } })).id
  else if (o.gateway === 'cod') throw new HttpError(409, 'Cash on Delivery refunds are paid out manually (bank transfer / UPI). Record them in the order notes.')

  const refunded = o.refundedAmount + value
  await db.transaction(async (tx) => {
    await tx.update(orders).set({ refundedAmount: refunded, ...(refunded >= o.total && { paymentStatus: 'refunded' }) }).where(eq(orders.id, o.id))
    await tx.insert(orderEvents).values({ orderId: o.id, status: o.status, note: `${reason}: ${(value / 100).toFixed(2)} ${o.currency} refunded (${ref})` })
  })
  const full = await loadOrder(o.id)
  await sendOrderEmail('refund', full, { amount: value / 100 }).catch((e) => console.error('[email]', e.message))
  return full
}

// Has the gateway actually collected money for this order? (Used before expiring an unpaid order.)
async function gatewaySaysPaid(o) {
  try {
    if (o.gateway === 'razorpay' && o.gatewayOrderId) {
      const { items } = await razorpay.getOrderPayments(o.gatewayOrderId)
      const p = items?.find((x) => x.status === 'captured' || x.status === 'authorized')
      if (p) {
        if (p.status === 'authorized') await razorpay.capture(p.id, p.amount)
        return { gateway: 'razorpay', paymentRef: p.id }
      }
    }
    if (o.gateway === 'stripe' && o.gatewayOrderId) {
      const s = await stripe().checkout.sessions.retrieve(o.gatewayOrderId)
      if (s.payment_status === 'paid') return { gateway: 'stripe', paymentRef: s.payment_intent }
      if (s.status === 'open') await stripe().checkout.sessions.expire(s.id)
    }
  } catch (e) {
    console.error('[expire] gateway check failed for', o.id, e.message)
    return 'unknown'
  }
  return null
}

// Cancels unpaid orders after PENDING_ORDER_MINUTES and returns their stock. Runs every few minutes.
export async function expirePendingOrders() {
  const cutoff = new Date(Date.now() - config.pendingOrderMinutes * 60_000)
  const stale = await db.select().from(orders).where(and(eq(orders.status, 'pending_payment'), lt(orders.createdAt, cutoff)))
  for (const o of stale) {
    const paid = config.paymentsMode === 'live' ? await gatewaySaysPaid(o) : null
    if (paid === 'unknown') continue // try again next run
    if (paid) {
      await markPaid(o.id, { ...paid, note: 'Payment confirmed (late)' })
      continue
    }
    await db.transaction(async (tx) => {
      await restock(tx, o.id)
      await tx.update(orders).set({ status: 'cancelled', paymentStatus: 'failed' }).where(eq(orders.id, o.id))
      await tx.insert(orderEvents).values({ orderId: o.id, status: 'cancelled', note: 'Payment not completed — order expired and stock released' })
    })
  }
  if (stale.length) console.log(`[expire] processed ${stale.length} unpaid order(s)`)
}
