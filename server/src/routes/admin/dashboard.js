import { Router } from 'express'
import { and, count, desc, eq, gte, inArray, lte, notInArray, sql, sum } from 'drizzle-orm'
import { db } from '../../db/index.js'
import { messages, orderItems, orders, products, reviews, users, variants } from '../../db/schema.js'
import { loadOrders } from '../../lib/orders.js'

const r = Router()
const NOT_REVENUE = ['pending_payment', 'cancelled', 'refunded', 'returned']

r.get('/dashboard', async (_req, res) => {
  const since30 = new Date(Date.now() - 30 * 86400000)
  const since14 = new Date(new Date().setHours(0, 0, 0, 0) - 13 * 86400000)
  const counted = and(gte(orders.createdAt, since30), notInArray(orders.status, NOT_REVENUE))

  const [revenue, [{ orders30 }], [{ toShip }], [{ customers }], lowStock, recent, top, daily, [{ pendingReviews }], [{ newMessages }]] = await Promise.all([
    db.select({ currency: orders.currency, total: sum(orders.total), n: count() }).from(orders).where(counted).groupBy(orders.currency),
    db.select({ orders30: count() }).from(orders).where(gte(orders.createdAt, since30)),
    db.select({ toShip: count() }).from(orders).where(inArray(orders.status, ['confirmed', 'processing'])),
    db.select({ customers: count() }).from(users).where(eq(users.role, 'customer')),
    db
      .select({ id: variants.id, sku: variants.sku, size: variants.size, color: variants.color, stock: variants.stock, productId: products.id, name: products.name })
      .from(variants)
      .innerJoin(products, eq(products.id, variants.productId))
      .where(and(lte(variants.stock, 3), eq(products.isActive, true)))
      .orderBy(variants.stock)
      .limit(10),
    loadOrders(undefined, { limit: 8 }),
    db
      .select({ productId: orderItems.productId, name: orderItems.name, image: orderItems.image, units: sum(orderItems.qty) })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(counted)
      .groupBy(orderItems.productId, orderItems.name, orderItems.image)
      .orderBy(desc(sum(orderItems.qty)))
      .limit(5),
    db
      .select({
        day: sql`date(${orders.createdAt} / 1000, 'unixepoch', 'localtime')`.as('day'),
        currency: orders.currency,
        total: sum(orders.total),
        n: count(),
      })
      .from(orders)
      .where(and(gte(orders.createdAt, since14), notInArray(orders.status, NOT_REVENUE)))
      .groupBy(sql`day`, orders.currency),
    db.select({ pendingReviews: count() }).from(reviews).where(eq(reviews.status, 'pending')),
    db.select({ newMessages: count() }).from(messages).where(eq(messages.status, 'new')),
  ])

  // Fill all 14 days so the chart has no gaps
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(since14.getTime() + i * 86400000)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const rows = daily.filter((x) => x.day === key)
    return {
      date: key,
      INR: Number(rows.find((x) => x.currency === 'INR')?.total || 0) / 100,
      USD: Number(rows.find((x) => x.currency === 'USD')?.total || 0) / 100,
      orders: rows.reduce((n, x) => n + x.n, 0),
    }
  })

  const rev = (c) => revenue.find((x) => x.currency === c)
  res.json({
    revenue: { INR: Number(rev('INR')?.total || 0) / 100, USD: Number(rev('USD')?.total || 0) / 100 },
    paidOrders30: revenue.reduce((n, x) => n + x.n, 0),
    orders30,
    toShip,
    customers,
    pendingReviews,
    newMessages,
    lowStock,
    recent,
    top: top.map((t) => ({ ...t, units: Number(t.units) })),
    daily: days,
  })
})

export default r
