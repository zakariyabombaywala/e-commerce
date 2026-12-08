import { Router } from 'express'
import { z } from 'zod'
import { Category, Order, Product, Review, toId } from '../db/models.js'
import { hydrateProducts, sizeRank } from '../lib/serialize.js'
import { escapeRegex, notFound, requireAuthError, validate } from '../lib/http.js'

const r = Router()
const arr = (v) => (v == null || v === '' ? [] : Array.isArray(v) ? v.map(String) : [String(v)])

r.get('/categories', async (_req, res) => {
  const [cats, subs] = await Promise.all([
    Category.find().sort({ sortOrder: 1 }).lean(),
    Product.aggregate([{ $match: { isActive: true } }, { $group: { _id: '$category', subs: { $addToSet: '$subcategory' } } }]),
  ])
  const subsByCat = Object.fromEntries(subs.map((s) => [String(s._id), s.subs.sort()]))
  res.json(cats.map((c) => ({ id: String(c._id), slug: c.slug, name: c.name, blurb: c.blurb, image: c.image, sortOrder: c.sortOrder, subcategories: subsByCat[String(c._id)] || [] })))
})

// Product listing with filters, search, sort and pagination
r.get('/products', async (req, res) => {
  const q = req.query
  const currency = q.currency === 'USD' ? 'USD' : 'INR'
  const priceField = currency === 'USD' ? 'priceUsd' : 'priceInr'
  const match = { isActive: true }

  if (q.category) {
    const cat = await Category.findOne({ slug: String(q.category) }).lean()
    if (!cat) return res.json({ items: [], total: 0 })
    match.category = cat._id
  }
  if (q.sub) match.subcategory = String(q.sub)
  if (q.tag) match.tags = String(q.tag)
  if (q.q) {
    const re = new RegExp(escapeRegex(String(q.q).trim().slice(0, 60)), 'i')
    match.$or = [{ name: re }, { subcategory: re }, { description: re }]
  }
  if (q.ids) match._id = { $in: arr(q.ids).flatMap((s) => s.split(',')).map(toId).filter(Boolean) }
  if (q.exclude && toId(q.exclude)) match._id = { ...(match._id || {}), $ne: toId(q.exclude) }
  const sizes = arr(q.size)
  const colors = arr(q.color)
  if (sizes.length) match['variants.size'] = { $in: sizes }
  if (colors.length) match['variants.color'] = { $in: colors }
  if (Number(q.max) > 0) match[priceField] = { $lte: Math.round(Number(q.max) * 100) }

  const sort = {
    featured: { createdAt: 1, _id: 1 },
    newest: { _isNew: -1, createdAt: -1, _id: -1 },
    'price-asc': { [priceField]: 1, _id: 1 },
    'price-desc': { [priceField]: -1, _id: 1 },
    rating: { rating: -1, _id: 1 },
  }[q.sort] || { createdAt: 1, _id: 1 }

  const limit = Math.min(Number(q.limit) || 48, 100)
  const page = Math.max(Number(q.page) || 1, 1)
  const [result] = await Product.aggregate([
    { $match: match },
    { $addFields: { _isNew: { $in: ['new', '$tags'] } } },
    { $sort: sort },
    {
      $facet: {
        items: [{ $skip: (page - 1) * limit }, { $limit: limit }, { $lookup: { from: 'categories', localField: 'category', foreignField: '_id', as: 'category' } }, { $set: { category: { $first: '$category' } } }],
        total: [{ $count: 'n' }],
      },
    },
  ])
  res.json({ items: await hydrateProducts(result.items), total: result.total[0]?.n || 0, page, limit })
})

// Filter options for a category (sizes, colours, sub-categories, max price)
r.get('/products/facets', async (req, res) => {
  const match = { isActive: true }
  if (req.query.category) {
    const cat = await Category.findOne({ slug: String(req.query.category) }).lean()
    if (cat) match.category = cat._id
  }
  const ps = await Product.find(match, { subcategory: 1, priceInr: 1, priceUsd: 1, variants: 1 }).lean()
  const vs = ps.flatMap((p) => p.variants)
  res.json({
    subcategories: [...new Set(ps.map((p) => p.subcategory))],
    sizes: [...new Set(vs.map((v) => v.size))].sort((a, b) => sizeRank(a) - sizeRank(b)),
    colors: [...new Map(vs.map((v) => [v.color, { name: v.color, hex: v.colorHex }])).values()],
    maxPrice: { INR: Math.max(0, ...ps.map((p) => p.priceInr)) / 100, USD: Math.max(0, ...ps.map((p) => p.priceUsd)) / 100 },
  })
})

async function findActive(slug) {
  const p = await Product.findOne({ slug: String(slug), isActive: true }).populate('category').lean()
  if (!p) throw notFound('Product not found')
  return p
}

r.get('/products/:slug', async (req, res) => {
  const [p] = await hydrateProducts([await findActive(req.params.slug)])
  res.json(p)
})

r.get('/products/:slug/related', async (req, res) => {
  const p = await findActive(req.params.slug)
  const rows = await Product.find({ category: p.category._id, _id: { $ne: p._id }, isActive: true }).sort({ rating: -1 }).limit(4).populate('category').lean()
  res.json(await hydrateProducts(rows))
})

r.get('/products/:slug/reviews', async (req, res) => {
  const p = await findActive(req.params.slug)
  const list = await Review.find({ product: p._id, status: 'approved' }).sort({ createdAt: -1 }).limit(20).lean()
  res.json(list.map(publicReview))
})

r.post(
  '/products/:slug/reviews',
  validate(z.object({ rating: z.number().int().min(1).max(5), title: z.string().trim().min(2).max(100), body: z.string().trim().min(10, 'Tell us a bit more (10+ characters)').max(2000), location: z.string().trim().max(60).optional() })),
  async (req, res) => {
    if (!req.user) throw requireAuthError()
    const p = await findActive(req.params.slug)
    // "Verified buyer" if this user has a delivered order containing the product
    const bought = await Order.exists({ user: req.user._id, status: 'delivered', 'items.productId': p._id })
    await Review.create({ ...req.body, product: p._id, user: req.user._id, name: shortName(req.user.name), verified: !!bought, status: 'pending' })
    res.status(201).json({ ok: true, message: 'Thanks! Your review will appear once approved.' })
  },
)

r.get('/reviews/featured', async (_req, res) => {
  const list = await Review.find({ featured: true, status: 'approved' }).sort({ createdAt: -1 }).limit(4).lean()
  res.json(list.map(publicReview))
})

const shortName = (n) => {
  const [first, last] = n.trim().split(/\s+/)
  return last ? `${first} ${last[0]}.` : first
}
const publicReview = (r) => ({
  id: String(r._id),
  name: r.name,
  location: r.location,
  rating: r.rating,
  title: r.title,
  body: r.body,
  verified: r.verified,
  date: new Date(r.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
})

export default r
