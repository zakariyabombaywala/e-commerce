import { Router } from 'express'
import { z } from 'zod'
import { and, asc, count, desc, eq, inArray, like, lte, ne, or, sql } from 'drizzle-orm'
import { db } from '../db/index.js'
import { categories, orderItems, orders, products, reviews, variants } from '../db/schema.js'
import { hydrateProducts, sizeRank } from '../lib/serialize.js'
import { notFound, requireAuthError, validate } from '../lib/http.js'

const r = Router()
const arr = (v) => (v == null || v === '' ? [] : Array.isArray(v) ? v : [v])
const hasTag = (tag) => sql`exists (select 1 from json_each(${products.tags}) where value = ${tag})`

r.get('/categories', async (_req, res) => {
  const cats = await db.select().from(categories).orderBy(asc(categories.sortOrder))
  const subs = await db.selectDistinct({ categoryId: products.categoryId, subcategory: products.subcategory }).from(products).where(eq(products.isActive, true))
  res.json(cats.map((c) => ({ ...c, subcategories: subs.filter((s) => s.categoryId === c.id).map((s) => s.subcategory) })))
})

// Product listing with filters, search, sort and pagination
r.get('/products', async (req, res) => {
  const q = req.query
  const currency = q.currency === 'USD' ? 'USD' : 'INR'
  const priceCol = currency === 'USD' ? products.priceUsd : products.priceInr
  const where = [eq(products.isActive, true)]

  if (q.category) {
    const cat = await db.query.categories.findFirst({ where: eq(categories.slug, String(q.category)) })
    if (!cat) return res.json({ items: [], total: 0 })
    where.push(eq(products.categoryId, cat.id))
  }
  if (q.sub) where.push(eq(products.subcategory, String(q.sub)))
  if (q.tag) where.push(hasTag(String(q.tag)))
  if (q.q) {
    const term = `%${String(q.q).trim().slice(0, 60)}%`
    where.push(or(like(products.name, term), like(products.subcategory, term), like(products.description, term)))
  }
  if (q.ids) where.push(inArray(products.id, arr(q.ids).flatMap((s) => String(s).split(','))))
  if (q.exclude) where.push(ne(products.id, String(q.exclude)))
  const sizes = arr(q.size)
  const colors = arr(q.color)
  if (sizes.length) where.push(inArray(products.id, db.select({ id: variants.productId }).from(variants).where(inArray(variants.size, sizes))))
  if (colors.length) where.push(inArray(products.id, db.select({ id: variants.productId }).from(variants).where(inArray(variants.color, colors))))
  if (Number(q.max) > 0) where.push(lte(priceCol, Math.round(Number(q.max) * 100)))

  const orderBy = {
    featured: [asc(products.createdAt)],
    newest: [desc(hasTag('new')), desc(products.createdAt)],
    'price-asc': [asc(priceCol)],
    'price-desc': [desc(priceCol)],
    rating: [desc(products.rating)],
  }[q.sort] || [asc(products.createdAt)]

  const limit = Math.min(Number(q.limit) || 48, 100)
  const page = Math.max(Number(q.page) || 1, 1)
  const cond = and(...where)
  const [rows, [{ total }]] = await Promise.all([
    db.select().from(products).where(cond).orderBy(...orderBy).limit(limit).offset((page - 1) * limit),
    db.select({ total: count() }).from(products).where(cond),
  ])
  res.json({ items: await hydrateProducts(rows), total, page, limit })
})

// Filter options for a category (sizes, colours, sub-categories, max price)
r.get('/products/facets', async (req, res) => {
  const where = [eq(products.isActive, true)]
  if (req.query.category) {
    const cat = await db.query.categories.findFirst({ where: eq(categories.slug, String(req.query.category)) })
    if (cat) where.push(eq(products.categoryId, cat.id))
  }
  const ps = await db.select({ id: products.id, sub: products.subcategory, inr: products.priceInr, usd: products.priceUsd }).from(products).where(and(...where))
  const vs = ps.length ? await db.select({ size: variants.size, color: variants.color, hex: variants.colorHex }).from(variants).where(inArray(variants.productId, ps.map((p) => p.id))) : []
  res.json({
    subcategories: [...new Set(ps.map((p) => p.sub))],
    sizes: [...new Set(vs.map((v) => v.size))].sort((a, b) => sizeRank(a) - sizeRank(b)),
    colors: [...new Map(vs.map((v) => [v.color, { name: v.color, hex: v.hex }])).values()],
    maxPrice: { INR: Math.max(0, ...ps.map((p) => p.inr)) / 100, USD: Math.max(0, ...ps.map((p) => p.usd)) / 100 },
  })
})

async function findActive(slug) {
  const row = await db.query.products.findFirst({ where: and(eq(products.slug, slug), eq(products.isActive, true)) })
  if (!row) throw notFound('Product not found')
  return row
}

r.get('/products/:slug', async (req, res) => {
  const [p] = await hydrateProducts([await findActive(req.params.slug)])
  res.json(p)
})

r.get('/products/:slug/related', async (req, res) => {
  const p = await findActive(req.params.slug)
  const rows = await db
    .select()
    .from(products)
    .where(and(eq(products.categoryId, p.categoryId), ne(products.id, p.id), eq(products.isActive, true)))
    .orderBy(desc(products.rating))
    .limit(4)
  res.json(await hydrateProducts(rows))
})

r.get('/products/:slug/reviews', async (req, res) => {
  const p = await findActive(req.params.slug)
  const list = await db
    .select()
    .from(reviews)
    .where(and(eq(reviews.productId, p.id), eq(reviews.status, 'approved')))
    .orderBy(desc(reviews.createdAt))
    .limit(20)
  res.json(list.map(publicReview))
})

r.post(
  '/products/:slug/reviews',
  validate(z.object({ rating: z.number().int().min(1).max(5), title: z.string().trim().min(2).max(100), body: z.string().trim().min(10, 'Tell us a bit more (10+ characters)').max(2000), location: z.string().trim().max(60).optional() })),
  async (req, res) => {
    if (!req.user) throw requireAuthError()
    const p = await findActive(req.params.slug)
    // "Verified buyer" if this user has a delivered order containing the product
    const [bought] = await db
      .select({ id: orderItems.id })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(and(eq(orders.userId, req.user.id), eq(orderItems.productId, p.id), eq(orders.status, 'delivered')))
      .limit(1)
    await db.insert(reviews).values({ ...req.body, productId: p.id, userId: req.user.id, name: shortName(req.user.name), verified: !!bought, status: 'pending' })
    res.status(201).json({ ok: true, message: 'Thanks! Your review will appear once approved.' })
  },
)

r.get('/reviews/featured', async (_req, res) => {
  const list = await db.select().from(reviews).where(and(eq(reviews.featured, true), eq(reviews.status, 'approved'))).orderBy(desc(reviews.createdAt)).limit(4)
  res.json(list.map(publicReview))
})

const shortName = (n) => {
  const [first, last] = n.trim().split(/\s+/)
  return last ? `${first} ${last[0]}.` : first
}
const publicReview = (r) => ({
  id: r.id,
  name: r.name,
  location: r.location,
  rating: r.rating,
  title: r.title,
  body: r.body,
  verified: r.verified,
  date: new Date(r.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
})

export default r
