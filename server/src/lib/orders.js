import { and, asc, desc, eq, gte, inArray, sql } from 'drizzle-orm'
import { db } from '../db/index.js'
import { coupons, orderEvents, orderItems, orders, variants } from '../db/schema.js'
import { serializeOrder } from './serialize.js'
import { badRequest } from './http.js'

export async function loadOrders(where, { limit = 50 } = {}) {
  const rows = await db.select().from(orders).where(where).orderBy(desc(orders.createdAt)).limit(limit)
  if (!rows.length) return []
  const ids = rows.map((o) => o.id)
  const [items, events] = await Promise.all([
    db.select().from(orderItems).where(inArray(orderItems.orderId, ids)),
    db.select().from(orderEvents).where(inArray(orderEvents.orderId, ids)).orderBy(asc(orderEvents.createdAt)),
  ])
  return rows.map((o) =>
    serializeOrder(
      o,
      items.filter((i) => i.orderId === o.id),
      events.filter((e) => e.orderId === o.id),
    ),
  )
}

export async function loadOrder(id) {
  const [o] = await loadOrders(eq(orders.id, id), { limit: 1 })
  return o || null
}

// Validates a coupon for a given cart size. Throws a friendly 400 if it can't be used.
export async function findValidCoupon(code, itemCount) {
  if (!code) return null
  const c = await db.query.coupons.findFirst({ where: eq(coupons.code, code.trim().toUpperCase()) })
  if (!c || !c.isActive) throw badRequest('That code is not valid.')
  if (c.expiresAt && c.expiresAt < new Date()) throw badRequest('That code has expired.')
  if (c.maxUses != null && c.usedCount >= c.maxUses) throw badRequest('That code has reached its usage limit.')
  if (c.minItems && itemCount < c.minItems) throw badRequest(`Add at least ${c.minItems} items to use this code.`)
  return c
}

export async function newOrderId() {
  for (;;) {
    const id = 'VST' + String(Math.floor(10000000 + Math.random() * 89999999))
    const exists = await db.query.orders.findFirst({ where: eq(orders.id, id), columns: { id: true } })
    if (!exists) return id
  }
}

// Put stock back when an order is cancelled/returned
export async function restock(tx, orderId) {
  const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId))
  for (const i of items) {
    if (i.variantId) await tx.update(variants).set({ stock: sql`${variants.stock} + ${i.qty}` }).where(eq(variants.id, i.variantId))
  }
}

// Atomically decrement stock; returns false if not enough left (prevents overselling)
export async function takeStock(tx, variantId, qty) {
  const res = await tx
    .update(variants)
    .set({ stock: sql`${variants.stock} - ${qty}` })
    .where(and(eq(variants.id, variantId), gte(variants.stock, qty)))
  return res.rowsAffected === 1
}

export const STATUS_LABELS = {
  pending_payment: 'Awaiting payment',
  confirmed: 'Order confirmed',
  processing: 'Packed',
  shipped: 'Shipped',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  returned: 'Returned',
  refunded: 'Refunded',
}
