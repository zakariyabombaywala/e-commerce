// Shapes MongoDB documents into the JSON the storefront expects
// (string ids, major currency units, colours/sizes derived from variants).
import { Category } from '../db/models.js'
import { toMajor } from './pricing.js'

const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL']
export const sizeRank = (x) => (SIZE_ORDER.includes(x) ? SIZE_ORDER.indexOf(x) : /\d/.test(x) ? 100 + parseFloat(x.replace(/[^\d.]/g, '')) : 1000)

const str = (id) => (id == null ? null : String(id))

// rows: lean product documents. Category may be populated or just an id.
export async function hydrateProducts(rows, { admin = false } = {}) {
  if (!rows.length) return []
  const needCats = rows.some((p) => !p.category?.slug)
  const cats = needCats ? Object.fromEntries((await Category.find().lean()).map((c) => [String(c._id), c])) : {}
  return rows.map((p) => {
    const cat = p.category?.slug ? p.category : cats[String(p.category)]
    const pv = p.variants || []
    const colors = [...new Map(pv.map((v) => [v.color, { name: v.color, hex: v.colorHex }])).values()]
    const sizes = [...new Set(pv.map((v) => v.size))].sort((a, b) => sizeRank(a) - sizeRank(b))
    const out = {
      id: str(p._id),
      slug: p.slug,
      name: p.name,
      category: cat?.slug,
      categoryName: cat?.name,
      subcategory: p.subcategory,
      description: p.description,
      details: p.details || [],
      care: p.care || '',
      price: { INR: toMajor(p.priceInr), USD: toMajor(p.priceUsd) },
      compareAt: p.compareInr || p.compareUsd ? { INR: toMajor(p.compareInr), USD: toMajor(p.compareUsd) } : null,
      tags: p.tags || [],
      rating: p.rating,
      reviewCount: p.reviewCount,
      images: p.images || [],
      colors,
      sizes,
      variants: pv.map((v) => ({ id: str(v._id), size: v.size, color: v.color, stock: v.stock, ...(admin && { sku: v.sku, colorHex: v.colorHex }) })),
      stock: pv.reduce((n, v) => n + v.stock, 0),
      createdAt: p.createdAt,
    }
    if (admin) {
      out.isActive = p.isActive
      out.hsn = p.hsn || ''
      out.categoryId = str(cat?._id || p.category)
    }
    return out
  })
}

export function serializeOrder(o) {
  const m = toMajor
  return {
    id: o._id,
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
    items: (o.items || []).map((i) => ({
      id: str(i._id),
      productId: str(i.productId),
      slug: i.slug,
      name: i.name,
      image: i.image,
      size: i.size,
      color: i.color,
      qty: i.qty,
      unitPrice: m(i.unitPrice),
    })),
    events: (o.events || []).map((e) => ({ status: e.status, note: e.note, at: e.at })),
  }
}

export const serializeAddress = (a) => ({ ...a, id: str(a._id), _id: undefined })

// Generic: Mongo document → JSON with a string `id` (and no _id / __v)
export const withId = (d) => {
  const { _id, __v, ...rest } = d
  return { ...rest, id: str(_id) }
}
