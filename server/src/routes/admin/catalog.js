import { Router } from 'express'
import { z } from 'zod'
import multer from 'multer'
import { extname } from 'node:path'
import { mkdirSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { and, asc, count, desc, eq, inArray, like, ne, notInArray, or, sql } from 'drizzle-orm'
import { db } from '../../db/index.js'
import { categories, coupons, orderItems, productImages, products, reviews, variants } from '../../db/schema.js'
import { hydrateProducts } from '../../lib/serialize.js'
import { blockInDemo } from '../../lib/auth.js'
import { badRequest, conflict, notFound, validate } from '../../lib/http.js'
import { toMinor } from '../../lib/pricing.js'
import { config } from '../../config.js'

const r = Router()
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

/* ───────────── Image uploads ───────────── */
mkdirSync(config.uploadDir, { recursive: true })
const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/avif': '.avif' }
const upload = multer({
  storage: multer.diskStorage({
    destination: config.uploadDir,
    // Random file names — never trust the uploaded name
    filename: (_req, file, cb) => cb(null, `${Date.now()}-${randomBytes(6).toString('hex')}${ALLOWED[file.mimetype] || extname(file.originalname)}`),
  }),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, cb) => cb(ALLOWED[file.mimetype] ? null : badRequest('Only JPG, PNG, WebP or AVIF images are allowed'), !!ALLOWED[file.mimetype]),
})

// Uploads are off in the public demo (anyone can sign in as admin); paste image URLs instead
r.post('/uploads', blockInDemo('Image uploads are disabled in the public demo — paste an image URL instead.'), upload.array('images', 10), (req, res) => {
  res.status(201).json({ urls: (req.files || []).map((f) => `/uploads/${f.filename}`) })
})

/* ───────────── Products ───────────── */
r.get('/products', async (req, res) => {
  const where = []
  if (req.query.q) {
    const t = `%${String(req.query.q).trim()}%`
    where.push(or(like(products.name, t), like(products.slug, t), inArray(products.id, db.select({ id: variants.productId }).from(variants).where(like(variants.sku, t)))))
  }
  if (req.query.category) where.push(eq(products.categoryId, String(req.query.category)))
  if (req.query.status === 'active') where.push(eq(products.isActive, true))
  if (req.query.status === 'draft') where.push(eq(products.isActive, false))
  const rows = await db.select().from(products).where(and(...where)).orderBy(desc(products.updatedAt))
  res.json(await hydrateProducts(rows, { admin: true }))
})

r.get('/products/:id', async (req, res) => {
  const row = await db.query.products.findFirst({ where: eq(products.id, req.params.id) })
  if (!row) throw notFound('Product not found')
  const [p] = await hydrateProducts([row], { admin: true })
  res.json(p)
})

const money = z.coerce.number().min(0).max(10_000_000)
const productSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().max(140).optional().default(''),
  categoryId: z.string().min(1, 'Choose a category'),
  subcategory: z.string().trim().min(2, 'Required').max(60),
  description: z.string().trim().max(5000).default(''),
  details: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  care: z.string().trim().max(500).default(''),
  hsn: z.string().trim().regex(/^(\d{4,8})?$/, '4–8 digit HSN code').optional().default(''),
  price: z.object({ INR: money.refine((v) => v > 0, 'Required'), USD: money.refine((v) => v > 0, 'Required') }),
  compareAt: z.object({ INR: money.nullable().optional(), USD: money.nullable().optional() }).nullable().optional(),
  tags: z.array(z.enum(['new', 'sale', 'bestseller'])).default([]),
  isActive: z.boolean().default(true),
  images: z.array(z.string().trim().min(1).max(500)).max(12).default([]),
  variants: z
    .array(
      z.object({
        id: z.string().optional(),
        size: z.string().trim().min(1).max(20),
        color: z.string().trim().min(1).max(40),
        colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #1f2a44').default('#cccccc'),
        stock: z.coerce.number().int().min(0).max(100000),
        sku: z.string().trim().max(60).optional(),
      }),
    )
    .min(1, 'Add at least one size / colour variant')
    .max(200),
})

async function saveProduct(id, body) {
  const slug = slugify(body.slug || body.name)
  const clash = await db.query.products.findFirst({ where: id ? and(eq(products.slug, slug), ne(products.id, id)) : eq(products.slug, slug) })
  if (clash) throw conflict(`Another product already uses the URL "${slug}"`)
  const combos = new Set(body.variants.map((v) => `${v.size}|${v.color}`))
  if (combos.size !== body.variants.length) throw badRequest('Each size + colour combination must be unique')

  const values = {
    slug,
    name: body.name,
    categoryId: body.categoryId,
    subcategory: body.subcategory,
    description: body.description,
    details: body.details,
    care: body.care,
    hsn: body.hsn || null,
    priceInr: toMinor(body.price.INR),
    priceUsd: toMinor(body.price.USD),
    compareInr: toMinor(body.compareAt?.INR) || null,
    compareUsd: toMinor(body.compareAt?.USD) || null,
    tags: body.tags,
    isActive: body.isActive,
  }

  return db.transaction(async (tx) => {
    let pid = id
    if (id) await tx.update(products).set(values).where(eq(products.id, id))
    else [{ id: pid }] = await tx.insert(products).values(values).returning({ id: products.id })

    // Images: replace with the submitted ordered list
    await tx.delete(productImages).where(eq(productImages.productId, pid))
    if (body.images.length) await tx.insert(productImages).values(body.images.map((url, i) => ({ productId: pid, url, sortOrder: i })))

    // Variants: update existing, insert new, remove the ones that were deleted in the form
    const keepIds = body.variants.filter((v) => v.id).map((v) => v.id)
    await tx.delete(variants).where(and(eq(variants.productId, pid), keepIds.length ? notInArray(variants.id, keepIds) : undefined))
    for (const [i, v] of body.variants.entries()) {
      const sku = v.sku || `${slug.split('-').map((w) => w[0]).join('').toUpperCase()}-${v.color.replace(/\s/g, '').slice(0, 3).toUpperCase()}-${v.size.replace(/\s/g, '')}-${randomBytes(2).toString('hex')}`
      const data = { size: v.size, color: v.color, colorHex: v.colorHex, stock: v.stock, sku, sortOrder: i }
      if (v.id) await tx.update(variants).set(data).where(and(eq(variants.id, v.id), eq(variants.productId, pid)))
      else await tx.insert(variants).values({ ...data, productId: pid })
    }
    return pid
  })
}

r.post('/products', validate(productSchema), async (req, res) => {
  const id = await saveProduct(null, req.body)
  const [p] = await hydrateProducts([await db.query.products.findFirst({ where: eq(products.id, id) })], { admin: true })
  res.status(201).json(p)
})

r.put('/products/:id', validate(productSchema), async (req, res) => {
  if (!(await db.query.products.findFirst({ where: eq(products.id, req.params.id) }))) throw notFound('Product not found')
  await saveProduct(req.params.id, req.body)
  const [p] = await hydrateProducts([await db.query.products.findFirst({ where: eq(products.id, req.params.id) })], { admin: true })
  res.json(p)
})

// Products that have been ordered are archived (hidden) instead of deleted, to keep order history intact.
r.delete('/products/:id', async (req, res) => {
  const [{ n }] = await db.select({ n: count() }).from(orderItems).where(eq(orderItems.productId, req.params.id))
  if (n > 0) {
    await db.update(products).set({ isActive: false }).where(eq(products.id, req.params.id))
    return res.json({ archived: true, message: 'This product has orders, so it was hidden from the store instead of deleted.' })
  }
  await db.delete(products).where(eq(products.id, req.params.id))
  res.json({ deleted: true })
})

/* ───────────── Categories ───────────── */
r.get('/categories', async (_req, res) => {
  const cats = await db.select().from(categories).orderBy(asc(categories.sortOrder))
  const counts = await db.select({ categoryId: products.categoryId, n: count() }).from(products).groupBy(products.categoryId)
  res.json(cats.map((c) => ({ ...c, productCount: counts.find((x) => x.categoryId === c.id)?.n || 0 })))
})

const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().max(60).optional().default(''),
  blurb: z.string().trim().max(160).optional().default(''),
  image: z.string().trim().max(500).optional().default(''),
  sortOrder: z.coerce.number().int().default(0),
})

r.post('/categories', validate(categorySchema), async (req, res) => {
  const slug = slugify(req.body.slug || req.body.name)
  if (await db.query.categories.findFirst({ where: eq(categories.slug, slug) })) throw conflict('A category with this URL already exists')
  const [c] = await db.insert(categories).values({ ...req.body, slug }).returning()
  res.status(201).json(c)
})

r.put('/categories/:id', validate(categorySchema), async (req, res) => {
  const slug = slugify(req.body.slug || req.body.name)
  if (await db.query.categories.findFirst({ where: and(eq(categories.slug, slug), ne(categories.id, req.params.id)) })) throw conflict('A category with this URL already exists')
  const [c] = await db.update(categories).set({ ...req.body, slug }).where(eq(categories.id, req.params.id)).returning()
  if (!c) throw notFound('Category not found')
  res.json(c)
})

r.delete('/categories/:id', async (req, res) => {
  const [{ n }] = await db.select({ n: count() }).from(products).where(eq(products.categoryId, req.params.id))
  if (n > 0) throw conflict(`Move or delete the ${n} product(s) in this category first`)
  await db.delete(categories).where(eq(categories.id, req.params.id))
  res.json({ ok: true })
})

/* ───────────── Coupons ───────────── */
const couponSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, '3–30 letters, numbers, - or _'),
  label: z.string().trim().min(2).max(80),
  type: z.enum(['percent', 'shipping']),
  value: z.coerce.number().int().min(0).max(90).default(0),
  minItems: z.coerce.number().int().min(0).max(50).default(0),
  maxUses: z.coerce.number().int().min(1).nullable().optional(),
  expiresAt: z.coerce.date().nullable().optional(),
  isActive: z.boolean().default(true),
})

r.get('/coupons', async (_req, res) => res.json(await db.select().from(coupons).orderBy(desc(coupons.createdAt))))

r.post('/coupons', validate(couponSchema), async (req, res) => {
  if (await db.query.coupons.findFirst({ where: eq(coupons.code, req.body.code) })) throw conflict('That code already exists')
  const [c] = await db.insert(coupons).values(req.body).returning()
  res.status(201).json(c)
})

r.put('/coupons/:id', validate(couponSchema), async (req, res) => {
  if (await db.query.coupons.findFirst({ where: and(eq(coupons.code, req.body.code), ne(coupons.id, req.params.id)) })) throw conflict('That code already exists')
  const [c] = await db.update(coupons).set(req.body).where(eq(coupons.id, req.params.id)).returning()
  if (!c) throw notFound('Coupon not found')
  res.json(c)
})

r.delete('/coupons/:id', async (req, res) => {
  await db.delete(coupons).where(eq(coupons.id, req.params.id))
  res.json({ ok: true })
})

/* ───────────── Reviews moderation ───────────── */
r.get('/reviews', async (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : null
  const rows = await db
    .select({ review: reviews, productName: products.name, productSlug: products.slug })
    .from(reviews)
    .leftJoin(products, eq(products.id, reviews.productId))
    .where(status ? eq(reviews.status, status) : undefined)
    .orderBy(desc(reviews.createdAt))
    .limit(200)
  res.json(rows.map((x) => ({ ...x.review, productName: x.productName, productSlug: x.productSlug })))
})

r.patch('/reviews/:id', validate(z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional(), featured: z.boolean().optional() })), async (req, res) => {
  const rev = await db.query.reviews.findFirst({ where: eq(reviews.id, req.params.id) })
  if (!rev) throw notFound('Review not found')
  await db.transaction(async (tx) => {
    // Keep the product's average rating in step when a review is approved / un-approved
    if (rev.productId && req.body.status && req.body.status !== rev.status) {
      const delta = req.body.status === 'approved' ? 1 : rev.status === 'approved' ? -1 : 0
      if (delta) {
        await tx
          .update(products)
          .set({
            rating: sql`round(case when ${products.reviewCount} + ${delta} <= 0 then 0 else (${products.rating} * ${products.reviewCount} + ${delta * rev.rating}) * 1.0 / (${products.reviewCount} + ${delta}) end, 1)`,
            reviewCount: sql`max(0, ${products.reviewCount} + ${delta})`,
          })
          .where(eq(products.id, rev.productId))
      }
    }
    await tx.update(reviews).set(req.body).where(eq(reviews.id, rev.id))
  })
  res.json({ ok: true })
})

r.delete('/reviews/:id', async (req, res) => {
  await db.delete(reviews).where(eq(reviews.id, req.params.id))
  res.json({ ok: true })
})

export default r
