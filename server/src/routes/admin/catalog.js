import { Router } from 'express'
import { z } from 'zod'
import multer from 'multer'
import { randomBytes } from 'node:crypto'
import { Category, Coupon, Order, Product, Review, toId } from '../../db/models.js'
import { hydrateProducts, withId } from '../../lib/serialize.js'
import { blockInDemo } from '../../lib/auth.js'
import { badRequest, conflict, escapeRegex, notFound, validate } from '../../lib/http.js'
import { toMinor } from '../../lib/pricing.js'
import { saveImage } from '../../lib/images.js'
import { config } from '../../config.js'

const r = Router()
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
const mustId = (v, what = 'Item') => toId(v) || (() => { throw notFound(`${what} not found`) })()

/* ───────────── Image uploads (stored in MongoDB GridFS) ───────────── */
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 10 } })

// Uploads are off in the public demo (anyone can sign in as admin); paste image URLs instead
r.post('/uploads', blockInDemo('Image uploads are disabled in the public demo — paste an image URL instead.'), upload.array('images', 10), async (req, res) => {
  const urls = []
  for (const f of req.files || []) urls.push(await saveImage(f.buffer, f.originalname))
  res.status(201).json({ urls })
})

/* ───────────── Products ───────────── */
r.get('/products', async (req, res) => {
  const filter = {}
  if (req.query.q) {
    const re = new RegExp(escapeRegex(String(req.query.q).trim()), 'i')
    filter.$or = [{ name: re }, { slug: re }, { 'variants.sku': re }]
  }
  if (req.query.category && toId(req.query.category)) filter.category = toId(req.query.category)
  if (req.query.status === 'active') filter.isActive = true
  if (req.query.status === 'draft') filter.isActive = false
  const rows = await Product.find(filter).sort({ updatedAt: -1 }).populate('category').lean()
  res.json(await hydrateProducts(rows, { admin: true }))
})

const loadAdminProduct = async (id) => {
  const row = await Product.findById(mustId(id, 'Product')).populate('category').lean()
  if (!row) throw notFound('Product not found')
  const [p] = await hydrateProducts([row], { admin: true })
  return p
}

r.get('/products/:id', async (req, res) => res.json(await loadAdminProduct(req.params.id)))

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

async function productValues(id, body) {
  const slug = slugify(body.slug || body.name)
  if (await Product.exists({ slug, ...(id && { _id: { $ne: id } }) })) throw conflict(`Another product already uses the URL "${slug}"`)
  if (!toId(body.categoryId) || !(await Category.exists({ _id: toId(body.categoryId) }))) throw badRequest('Please check the highlighted fields', { categoryId: 'Choose a category' })
  const combos = new Set(body.variants.map((v) => `${v.size}|${v.color}`))
  if (combos.size !== body.variants.length) throw badRequest('Each size + colour combination must be unique')
  const prefix = slug.split('-').map((w) => w[0]).join('').toUpperCase()
  return {
    slug,
    name: body.name,
    category: toId(body.categoryId),
    subcategory: body.subcategory,
    description: body.description,
    details: body.details,
    care: body.care,
    hsn: body.hsn || '',
    priceInr: toMinor(body.price.INR),
    priceUsd: toMinor(body.price.USD),
    compareInr: toMinor(body.compareAt?.INR) || null,
    compareUsd: toMinor(body.compareAt?.USD) || null,
    tags: body.tags,
    isActive: body.isActive,
    images: body.images, // ordered list; first is the main photo
    // Existing variants keep their _id (orders reference it); removed ones simply disappear
    variants: body.variants.map((v) => ({
      ...(toId(v.id) && { _id: toId(v.id) }),
      size: v.size,
      color: v.color,
      colorHex: v.colorHex,
      stock: v.stock,
      sku: v.sku || `${prefix}-${v.color.replace(/\s/g, '').slice(0, 3).toUpperCase()}-${v.size.replace(/\s/g, '')}-${randomBytes(2).toString('hex')}`,
    })),
  }
}

r.post('/products', validate(productSchema), async (req, res) => {
  const doc = await Product.create(await productValues(null, req.body))
  res.status(201).json(await loadAdminProduct(doc._id))
})

r.put('/products/:id', validate(productSchema), async (req, res) => {
  const id = mustId(req.params.id, 'Product')
  if (!(await Product.exists({ _id: id }))) throw notFound('Product not found')
  await Product.updateOne({ _id: id }, await productValues(id, req.body), { runValidators: true })
  res.json(await loadAdminProduct(id))
})

// Products that have been ordered are archived (hidden) instead of deleted, to keep order history intact.
r.delete('/products/:id', async (req, res) => {
  const id = mustId(req.params.id, 'Product')
  if (await Order.exists({ 'items.productId': id })) {
    await Product.updateOne({ _id: id }, { isActive: false })
    return res.json({ archived: true, message: 'This product has orders, so it was hidden from the store instead of deleted.' })
  }
  await Product.deleteOne({ _id: id })
  res.json({ deleted: true })
})

/* ───────────── Categories ───────────── */
r.get('/categories', async (_req, res) => {
  const [cats, counts] = await Promise.all([Category.find().sort({ sortOrder: 1 }).lean(), Product.aggregate([{ $group: { _id: '$category', n: { $sum: 1 } } }])])
  const byCat = Object.fromEntries(counts.map((c) => [String(c._id), c.n]))
  res.json(cats.map((c) => ({ ...withId(c), productCount: byCat[String(c._id)] || 0 })))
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
  if (await Category.exists({ slug })) throw conflict('A category with this URL already exists')
  const c = await Category.create({ ...req.body, slug })
  res.status(201).json(withId(c.toObject()))
})

r.put('/categories/:id', validate(categorySchema), async (req, res) => {
  const id = mustId(req.params.id, 'Category')
  const slug = slugify(req.body.slug || req.body.name)
  if (await Category.exists({ slug, _id: { $ne: id } })) throw conflict('A category with this URL already exists')
  const c = await Category.findByIdAndUpdate(id, { ...req.body, slug }, { returnDocument: 'after' }).lean()
  if (!c) throw notFound('Category not found')
  res.json(withId(c))
})

r.delete('/categories/:id', async (req, res) => {
  const id = mustId(req.params.id, 'Category')
  const n = await Product.countDocuments({ category: id })
  if (n > 0) throw conflict(`Move or delete the ${n} product(s) in this category first`)
  await Category.deleteOne({ _id: id })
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

r.get('/coupons', async (_req, res) => res.json((await Coupon.find().sort({ createdAt: -1 }).lean()).map(withId)))

r.post('/coupons', validate(couponSchema), async (req, res) => {
  if (await Coupon.exists({ code: req.body.code })) throw conflict('That code already exists')
  const c = await Coupon.create(req.body)
  res.status(201).json(withId(c.toObject()))
})

r.put('/coupons/:id', validate(couponSchema), async (req, res) => {
  const id = mustId(req.params.id, 'Coupon')
  if (await Coupon.exists({ code: req.body.code, _id: { $ne: id } })) throw conflict('That code already exists')
  const c = await Coupon.findByIdAndUpdate(id, { maxUses: null, expiresAt: null, ...req.body }, { returnDocument: 'after' }).lean()
  if (!c) throw notFound('Coupon not found')
  res.json(withId(c))
})

r.delete('/coupons/:id', async (req, res) => {
  await Coupon.deleteOne({ _id: mustId(req.params.id, 'Coupon') })
  res.json({ ok: true })
})

/* ───────────── Reviews moderation ───────────── */
r.get('/reviews', async (req, res) => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : null
  const rows = await Review.find(status ? { status } : {}).sort({ createdAt: -1 }).limit(200).populate('product', 'name slug').lean()
  res.json(rows.map((x) => ({ ...withId(x), product: undefined, productId: x.product?._id && String(x.product._id), productName: x.product?.name, productSlug: x.product?.slug })))
})

r.patch('/reviews/:id', validate(z.object({ status: z.enum(['pending', 'approved', 'rejected']).optional(), featured: z.boolean().optional() })), async (req, res) => {
  const rev = await Review.findById(mustId(req.params.id, 'Review')).lean()
  if (!rev) throw notFound('Review not found')
  // Keep the product's average rating in step when a review is approved / un-approved
  if (rev.product && req.body.status && req.body.status !== rev.status) {
    const delta = req.body.status === 'approved' ? 1 : rev.status === 'approved' ? -1 : 0
    if (delta) {
      await Product.updateOne({ _id: rev.product }, [
        {
          $set: {
            rating: {
              $cond: [
                { $lte: [{ $add: ['$reviewCount', delta] }, 0] },
                0,
                { $round: [{ $divide: [{ $add: [{ $multiply: ['$rating', '$reviewCount'] }, delta * rev.rating] }, { $add: ['$reviewCount', delta] }] }, 1] },
              ],
            },
            reviewCount: { $max: [0, { $add: ['$reviewCount', delta] }] },
          },
        },
      ], { updatePipeline: true })
    }
  }
  await Review.updateOne({ _id: rev._id }, req.body)
  res.json({ ok: true })
})

r.delete('/reviews/:id', async (req, res) => {
  await Review.deleteOne({ _id: mustId(req.params.id, 'Review') })
  res.json({ ok: true })
})

export default r
