import { Router } from 'express'
import { z } from 'zod'
import { Order } from '../db/models.js'
import { badRequest, conflict, forbidden, notFound, validate, zEmail } from '../lib/http.js'
import { loadOrder } from '../lib/orders.js'
import { createStripeSession, markPaid, notePayment, razorpay, stripe } from '../lib/payments.js'
import { allowMockPayments, business, config, gatewayFor } from '../config.js'

const r = Router()

// Signed-in owner, or a guest who knows the order's email
async function payableOrder(req) {
  const row = await Order.findById(String(req.params.id)).lean()
  if (!row) throw notFound('Order not found')
  const owns = row.user ? String(row.user) === req.user?.id : req.body.email?.toLowerCase() === row.email.toLowerCase()
  if (!owns) throw forbidden()
  return row
}

const withEmail = validate(z.object({ email: zEmail.optional() }).passthrough())

// Step 1 — returns what the browser needs to open the right payment UI
r.post('/:id/start', withEmail, async (req, res) => {
  const row = await payableOrder(req)
  if (row.paymentStatus === 'paid') return res.json({ gateway: 'none', alreadyPaid: true })
  if (row.status !== 'pending_payment') throw conflict('This order can no longer be paid. Please place a new order.')
  const order = await loadOrder(row._id)
  const gateway = gatewayFor(row.currency)

  if (gateway === 'mock') {
    await Order.updateOne({ _id: row._id }, { gateway: 'mock' })
    return res.json({ gateway: 'mock' })
  }

  if (gateway === 'razorpay') {
    // Reuse the Razorpay order on retries so the customer is never charged twice
    let rzpOrderId = row.gateway === 'razorpay' ? row.gatewayOrderId : null
    if (rzpOrderId) {
      const existing = await razorpay.getOrder(rzpOrderId)
      if (existing.amount !== row.total) rzpOrderId = null
    }
    if (!rzpOrderId) {
      rzpOrderId = (await razorpay.createOrder(row)).id
      await Order.updateOne({ _id: row._id }, { gateway: 'razorpay', gatewayOrderId: rzpOrderId })
    }
    return res.json({
      gateway: 'razorpay',
      keyId: config.razorpay.keyId,
      razorpayOrderId: rzpOrderId,
      amount: row.total,
      currency: 'INR',
      name: business.name,
      description: `Order #${row._id}`,
      // Razorpay expects digits only (e.g. +919876543210) — spaces/dashes make it ask again
      prefill: { name: order.address?.name, email: row.email, contact: row.phone.replace(/[^\d+]/g, '') },
      method: row.paymentMethod, // pre-selects UPI / card / netbanking / wallet in the Razorpay modal
    })
  }

  // Stripe: reuse an open Checkout Session if there is one
  if (row.gateway === 'stripe' && row.gatewayOrderId) {
    const s = await stripe().checkout.sessions.retrieve(row.gatewayOrderId).catch(() => null)
    if (s?.status === 'open') return res.json({ gateway: 'stripe', url: s.url })
  }
  const session = await createStripeSession(order)
  await Order.updateOne({ _id: row._id }, { gateway: 'stripe', gatewayOrderId: session.id })
  res.json({ gateway: 'stripe', url: session.url })
})

// Step 2a — Razorpay: verify the signature returned by the checkout modal, then double-check with the API
r.post(
  '/:id/razorpay/verify',
  validate(z.object({ email: zEmail.optional(), razorpay_order_id: z.string(), razorpay_payment_id: z.string(), razorpay_signature: z.string() })),
  async (req, res) => {
    const row = await payableOrder(req)
    if (row.paymentStatus === 'paid') return res.json(await loadOrder(row._id))
    if (req.body.razorpay_order_id !== row.gatewayOrderId) throw badRequest('Payment does not match this order')
    if (!razorpay.verifyPaymentSignature(req.body)) throw badRequest('Payment verification failed. If money was deducted it will be refunded automatically.')

    let p = await razorpay.getPayment(req.body.razorpay_payment_id)
    if (p.order_id !== row.gatewayOrderId || p.amount !== row.total || p.currency !== 'INR') throw badRequest('Payment amount mismatch')
    if (p.status === 'authorized') p = await razorpay.capture(p.id, p.amount)
    if (p.status !== 'captured') throw conflict('Payment is still processing. We will confirm your order as soon as it completes.')

    await markPaid(row._id, { gateway: 'razorpay', paymentRef: p.id, note: `Paid via Razorpay (${p.method})` })
    res.json(await loadOrder(row._id))
  },
)

// Razorpay modal closed / failed — record it so the admin can see attempts
r.post('/:id/razorpay/failed', validate(z.object({ email: zEmail.optional(), reason: z.string().max(300).optional() })), async (req, res) => {
  const row = await payableOrder(req)
  await notePayment(row._id, `Payment attempt failed: ${req.body.reason || 'cancelled by customer'}`, { failed: true })
  res.json({ ok: true })
})

// Step 2b — Stripe: customer returned from Stripe Checkout; confirm with the API (webhook does the same)
r.post('/:id/stripe/confirm', validate(z.object({ email: zEmail.optional(), sessionId: z.string() })), async (req, res) => {
  const row = await Order.findById(String(req.params.id)).lean()
  if (!row) throw notFound('Order not found')
  if (row.paymentStatus !== 'paid') {
    if (req.body.sessionId !== row.gatewayOrderId) throw badRequest('Payment session does not match this order')
    const s = await stripe().checkout.sessions.retrieve(req.body.sessionId)
    if (s.metadata?.orderId !== row._id || s.amount_total !== row.total) throw badRequest('Payment amount mismatch')
    if (s.payment_status === 'paid') await markPaid(row._id, { gateway: 'stripe', paymentRef: s.payment_intent, note: 'Paid via Stripe' })
  }
  // The session id acts as proof of access for guests returning from Stripe
  res.json(await loadOrder(row._id))
})

// Development only: simulate a successful payment
r.post('/:id/mock-confirm', withEmail, async (req, res) => {
  const row = await payableOrder(req)
  // Only for currencies with no real gateway configured, and never in production
  if (!allowMockPayments || gatewayFor(row.currency) !== 'mock') throw forbidden('Mock payments are disabled')
  if (row.status !== 'pending_payment') throw conflict('This order is not awaiting payment')
  await markPaid(row._id, { gateway: 'mock', paymentRef: `mock_${Date.now()}`, note: 'Payment received (test mode)' })
  res.json(await loadOrder(row._id))
})

export default r
