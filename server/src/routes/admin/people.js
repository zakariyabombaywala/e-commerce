import { Router } from 'express'
import { z } from 'zod'
import { desc, eq, like, or, sql } from 'drizzle-orm'
import { db } from '../../db/index.js'
import { addresses, messages, orders, subscribers, users } from '../../db/schema.js'
import { notFound, validate } from '../../lib/http.js'
import { loadOrders } from '../../lib/orders.js'

const r = Router()
const REVENUE = sql`${orders.status} not in ('pending_payment','cancelled','refunded','returned')`

r.get('/customers', async (req, res) => {
  const t = req.query.q ? `%${String(req.query.q).trim()}%` : null
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      phone: users.phone,
      role: users.role,
      createdAt: users.createdAt,
      orders: sql`count(${orders.id})`.mapWith(Number),
      spentInr: sql`coalesce(sum(case when ${orders.currency} = 'INR' and ${REVENUE} then ${orders.total} end), 0)`.mapWith((v) => Number(v) / 100),
      spentUsd: sql`coalesce(sum(case when ${orders.currency} = 'USD' and ${REVENUE} then ${orders.total} end), 0)`.mapWith((v) => Number(v) / 100),
      lastOrder: sql`max(${orders.createdAt})`,
    })
    .from(users)
    .leftJoin(orders, eq(orders.userId, users.id))
    .where(t ? or(like(users.name, t), like(users.email, t), like(users.phone, t)) : undefined)
    .groupBy(users.id)
    .orderBy(desc(users.createdAt))
    .limit(500)
  res.json(rows)
})

r.get('/customers/:id', async (req, res) => {
  const u = await db.query.users.findFirst({ where: eq(users.id, req.params.id), columns: { passwordHash: false, resetTokenHash: false, resetTokenExpires: false } })
  if (!u) throw notFound('Customer not found')
  const [orderList, addressList] = await Promise.all([loadOrders(eq(orders.userId, u.id)), db.select().from(addresses).where(eq(addresses.userId, u.id))])
  res.json({ ...u, orders: orderList, addresses: addressList })
})

r.get('/messages', async (_req, res) => res.json(await db.select().from(messages).orderBy(desc(messages.createdAt)).limit(300)))

r.patch('/messages/:id', validate(z.object({ status: z.enum(['new', 'resolved']) })), async (req, res) => {
  await db.update(messages).set(req.body).where(eq(messages.id, req.params.id))
  res.json({ ok: true })
})

r.get('/subscribers', async (_req, res) => res.json(await db.select().from(subscribers).orderBy(desc(subscribers.createdAt))))

export default r
