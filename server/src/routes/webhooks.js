// Gateway webhooks. Mounted with express.raw() BEFORE express.json() — signatures are computed on the raw body.
// Configure in the dashboards:
//   Razorpay → Settings → Webhooks → https://YOUR-DOMAIN/api/webhooks/razorpay
//              events: payment.captured, payment.failed, order.paid, refund.processed
//   Stripe   → Developers → Webhooks → https://YOUR-DOMAIN/api/webhooks/stripe
//              events: checkout.session.completed, checkout.session.async_payment_succeeded,
//                      checkout.session.async_payment_failed, checkout.session.expired, charge.refunded
import { Router } from 'express'
import express from 'express'
import { eq } from 'drizzle-orm'
import { db } from '../db/index.js'
import { orderEvents, orders, webhookEvents } from '../db/schema.js'
import { config } from '../config.js'
import { markPaid, notePayment, razorpay, stripe } from '../lib/payments.js'

const r = Router()
r.use(express.raw({ type: 'application/json', limit: '1mb' }))

// Returns false if we've already handled this event id (gateways retry on timeouts)
async function firstTime(id, gateway, type) {
  const res = await db.insert(webhookEvents).values({ id, gateway, type }).onConflictDoNothing()
  return res.rowsAffected === 1
}

const orderByGatewayId = (gatewayOrderId) => db.query.orders.findFirst({ where: eq(orders.gatewayOrderId, gatewayOrderId) })

r.post('/razorpay', async (req, res) => {
  const raw = req.body.toString('utf8')
  if (!razorpay.verifyWebhook(raw, req.get('x-razorpay-signature'))) return res.status(400).json({ error: 'Invalid signature' })
  const event = JSON.parse(raw)
  const eventId = req.get('x-razorpay-event-id') || `${event.event}:${event.payload?.payment?.entity?.id || event.created_at}`
  if (!(await firstTime(eventId, 'razorpay', event.event))) return res.json({ ok: true, duplicate: true })

  const payment = event.payload?.payment?.entity
  const o = payment?.order_id ? await orderByGatewayId(payment.order_id) : null
  if (o) {
    if ((event.event === 'payment.captured' || event.event === 'order.paid') && payment.amount === o.total) {
      await markPaid(o.id, { gateway: 'razorpay', paymentRef: payment.id, note: `Paid via Razorpay (${payment.method}) — webhook` })
    } else if (event.event === 'payment.failed') {
      await notePayment(o.id, `Payment failed: ${payment.error_description || payment.error_reason || 'unknown reason'}`, { failed: true })
    }
  }
  if (event.event === 'refund.processed') {
    const refund = event.payload?.refund?.entity
    const order = refund?.notes?.orderId && (await db.query.orders.findFirst({ where: eq(orders.id, refund.notes.orderId) }))
    if (order) await db.insert(orderEvents).values({ orderId: order.id, status: order.status, note: `Refund ${refund.id} processed by Razorpay` })
  }
  res.json({ ok: true })
})

r.post('/stripe', async (req, res) => {
  let event
  try {
    event = stripe().webhooks.constructEvent(req.body, req.get('stripe-signature'), config.stripe.webhookSecret)
  } catch (e) {
    return res.status(400).json({ error: `Invalid signature: ${e.message}` })
  }
  if (!(await firstTime(event.id, 'stripe', event.type))) return res.json({ ok: true, duplicate: true })

  const obj = event.data.object
  const orderId = obj.metadata?.orderId
  const o = orderId && (await db.query.orders.findFirst({ where: eq(orders.id, orderId) }))
  if (o) {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        if (obj.payment_status === 'paid' && obj.amount_total === o.total) await markPaid(o.id, { gateway: 'stripe', paymentRef: obj.payment_intent, note: 'Paid via Stripe — webhook' })
        break
      case 'checkout.session.async_payment_failed':
        await notePayment(o.id, 'Payment failed at Stripe', { failed: true })
        break
      case 'checkout.session.expired':
        await notePayment(o.id, 'Stripe checkout session expired without payment')
        break
      case 'charge.refunded':
        await db.insert(orderEvents).values({ orderId: o.id, status: o.status, note: `Stripe confirmed refund of ${(obj.amount_refunded / 100).toFixed(2)} USD` })
        break
    }
  }
  res.json({ ok: true })
})

export default r
