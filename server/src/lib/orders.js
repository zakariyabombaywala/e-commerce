import { Coupon, Order, Product } from '../db/models.js'
import { serializeOrder } from './serialize.js'
import { badRequest } from './http.js'

export async function loadOrders(filter = {}, { limit = 50 } = {}) {
  const rows = await Order.find(filter).sort({ createdAt: -1 }).limit(limit).lean()
  return rows.map(serializeOrder)
}

export async function loadOrder(id) {
  const o = await Order.findById(String(id)).lean()
  return o ? serializeOrder(o) : null
}

// Validates a coupon for a given cart size. Throws a friendly 400 if it can't be used.
export async function findValidCoupon(code, itemCount) {
  if (!code) return null
  const c = await Coupon.findOne({ code: code.trim().toUpperCase() }).lean()
  if (!c || !c.isActive) throw badRequest('That code is not valid.')
  if (c.expiresAt && c.expiresAt < new Date()) throw badRequest('That code has expired.')
  if (c.maxUses != null && c.usedCount >= c.maxUses) throw badRequest('That code has reached its usage limit.')
  if (c.minItems && itemCount < c.minItems) throw badRequest(`Add at least ${c.minItems} items to use this code.`)
  return c
}

export async function newOrderId() {
  for (;;) {
    const id = 'VST' + String(Math.floor(10000000 + Math.random() * 89999999))
    if (!(await Order.exists({ _id: id }))) return id
  }
}

// Atomically decrement one variant's stock; returns false if not enough is left (prevents overselling).
// The condition and the update happen in a single MongoDB operation, so two buyers can't both get the last item.
export async function takeStock(productId, variantId, qty) {
  const res = await Product.updateOne(
    { _id: productId, variants: { $elemMatch: { _id: variantId, stock: { $gte: qty } } } },
    { $inc: { 'variants.$.stock': -qty } },
  )
  return res.modifiedCount === 1
}

export async function putBackStock(productId, variantId, qty) {
  if (!productId || !variantId) return
  await Product.updateOne({ _id: productId, 'variants._id': variantId }, { $inc: { 'variants.$.stock': qty } })
}

// Put stock back when an order is cancelled/returned/expired
export async function restock(order) {
  for (const i of order.items) await putBackStock(i.productId, i.variantId, i.qty)
}

// Reserve stock for every line, rolling back what was taken if any line is short
export async function reserveStock(lines) {
  const taken = []
  for (const l of lines) {
    if (!(await takeStock(l.productId, l.variantId, l.qty))) {
      for (const t of taken) await putBackStock(t.productId, t.variantId, t.qty)
      return l
    }
    taken.push(l)
  }
  return null
}

export const event = (status, note) => ({ status, note: note || undefined, at: new Date() })
