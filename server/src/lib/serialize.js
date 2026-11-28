// Shapes DB rows into the JSON the storefront expects (major currency units, nested images/variants).
import { inArray, asc } from 'drizzle-orm'
import { db } from '../db/index.js'
import { productImages, variants, categories } from '../db/schema.js'
import { toMajor } from './pricing.js'

const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']
export const sizeRank = (x) => (SIZE_ORDER.includes(x) ? SIZE_ORDER.indexOf(x) : /\d/.test(x) ? 100 + parseFloat(x.replace(/[^\d.]/g, '')) : 1000)

// Loads images, variants and category slugs for many products in 3 queries (no N+1).
export async function hydrateProducts(rows, { admin = false } = {}) {
  if (!rows.length) return []
  const ids = rows.map((r) => r.id)
  const [imgs, vars, cats] = await Promise.all([
    db.select().from(productImages).where(inArray(productImages.productId, ids)).orderBy(asc(productImages.sortOrder)),
    db.select().from(variants).where(inArray(variants.productId, ids)).orderBy(asc(variants.sortOrder)),
    db.select().from(categories),
  ])
  const catById = Object.fromEntries(cats.map((c) => [c.id, c]))
  return rows.map((p) => {
    const pv = vars.filter((v) => v.productId === p.id)
    const colors = [...new Map(pv.map((v) => [v.color, { name: v.color, hex: v.colorHex }])).values()]
    const sizes = [...new Set(pv.map((v) => v.size))].sort((a, b) => sizeRank(a) - sizeRank(b))
    const stock = pv.reduce((n, v) => n + v.stock, 0)
    const out = {
      id: p.id,
      slug: p.slug,
      name: p.name,
      category: catById[p.categoryId]?.slug,
      categoryName: catById[p.categoryId]?.name,
      subcategory: p.subcategory,
      description: p.description,
      details: p.details || [],
      care: p.care || '',
      price: { INR: toMajor(p.priceInr), USD: toMajor(p.priceUsd) },
      compareAt: p.compareInr || p.compareUsd ? { INR: toMajor(p.compareInr), USD: toMajor(p.compareUsd) } : null,
      tags: p.tags || [],
      rating: p.rating,
      reviewCount: p.reviewCount,
      images: imgs.filter((i) => i.productId === p.id).map((i) => i.url),
      colors,
      sizes,
      variants: pv.map((v) => ({ id: v.id, size: v.size, color: v.color, stock: v.stock, ...(admin && { sku: v.sku, colorHex: v.colorHex }) })),
      stock,
      createdAt: p.createdAt,
    }
    if (admin) {
      out.isActive = p.isActive
      out.hsn = p.hsn || ''
      out.categoryId = p.categoryId
      out.imageRows = imgs.filter((i) => i.productId === p.id)
    }
    return out
  })
}

export function serializeOrder(o, items = [], events = []) {
  const m = (v) => toMajor(v)
  return {
    id: o.id,
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    currency: o.currency,
    email: o.email,
    phone: o.phone,
    totals: { subtotal: m(o.subtotal), discount: m(o.discount), shipping: m(o.shipping), codFee: m(o.codFee), tax: m(o.tax), total: m(o.total) },
    total: m(o.total),
    couponCode: o.couponCode,
    shippingMethod: o.shippingMethod,
    address: o.shippingAddress,
    gstin: o.gstin,
    courier: o.courier,
    awb: o.awb,
    createdAt: o.createdAt,
    items: items.map((i) => ({ id: i.id, productId: i.productId, slug: i.slug, name: i.name, image: i.image, size: i.size, color: i.color, qty: i.qty, unitPrice: m(i.unitPrice) })),
    events: events.map((e) => ({ status: e.status, note: e.note, at: e.createdAt })),
  }
}
