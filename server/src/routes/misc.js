import { Router } from 'express'
import { z } from 'zod'
import { Message, Subscriber } from '../db/models.js'
import { validate, zEmail } from '../lib/http.js'
import { findValidCoupon } from '../lib/orders.js'

const r = Router()

r.post('/coupons/validate', validate(z.object({ code: z.string().trim().min(1).max(30), itemCount: z.number().int().min(0) })), async (req, res) => {
  const c = await findValidCoupon(req.body.code, req.body.itemCount)
  res.json({ code: c.code, type: c.type, value: c.value, label: c.label, minItems: c.minItems })
})

r.post('/newsletter', validate(z.object({ email: zEmail })), async (req, res) => {
  await Subscriber.updateOne({ email: req.body.email }, { $setOnInsert: { email: req.body.email } }, { upsert: true })
  res.json({ ok: true })
})

r.post(
  '/contact',
  validate(
    z.object({
      name: z.string().trim().min(2).max(80),
      email: zEmail,
      order: z.string().trim().max(20).optional().default(''),
      topic: z.string().trim().max(60).optional().default('Other'),
      message: z.string().trim().min(10, 'Please write at least 10 characters').max(3000),
    }),
  ),
  async (req, res) => {
    const { order, ...rest } = req.body
    await Message.create({ ...rest, orderRef: order || null })
    res.status(201).json({ ok: true })
  },
)

export default r
