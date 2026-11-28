// Seeds the database with the starter catalog, coupons, an admin, a demo customer and demo orders.
// Usage: npm run db:seed   (wipes existing data first — development only!)
import bcrypt from 'bcryptjs'
import { db, client } from './index.js'
import * as s from './schema.js'
import { products as seedProducts, categories as seedCategories, reviews as seedReviews } from './seed-data.js'
import { config } from '../config.js'
import { computeTotals } from '../lib/pricing.js'

if (config.isProd && !config.demo) {
  console.error('Refusing to seed in production.')
  process.exit(1)
}
// Public demo: logins happen through the one-click demo buttons, so random passwords are fine
if (config.demo) {
  process.env.ADMIN_EMAIL ||= 'admin@vestra.local'
  process.env.DEMO_CUSTOMER_EMAIL ||= 'customer@vestra.local'
  process.env.ADMIN_PASSWORD ||= crypto.randomUUID()
  process.env.DEMO_CUSTOMER_PASSWORD ||= crypto.randomUUID()
}
const { ADMIN_EMAIL, ADMIN_PASSWORD, DEMO_CUSTOMER_EMAIL, DEMO_CUSTOMER_PASSWORD } = process.env
if (!ADMIN_PASSWORD || !DEMO_CUSTOMER_PASSWORD) {
  console.error('ADMIN_PASSWORD / DEMO_CUSTOMER_PASSWORD missing — run `npm run setup` first.')
  process.exit(1)
}

// Deterministic pseudo-random so every seed produces the same demo data
let seed = 42
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const pick = (arr) => arr[Math.floor(rand() * arr.length)]
const int = (min, max) => Math.floor(rand() * (max - min + 1)) + min

console.log('Clearing tables…')
for (const t of [s.webhookEvents, s.counters, s.orderEvents, s.orderItems, s.orders, s.reviews, s.productImages, s.variants, s.products, s.categories, s.addresses, s.coupons, s.subscribers, s.messages, s.users]) {
  await db.delete(t)
}

console.log('Categories…')
const catIds = {}
for (const [i, c] of seedCategories.entries()) {
  const [row] = await db.insert(s.categories).values({ slug: c.slug, name: c.name, blurb: c.blurb, image: c.image, sortOrder: i }).returning()
  catIds[c.slug] = row.id
}

console.log('Products, variants, images…')
const productRows = []
for (const p of seedProducts) {
  const [row] = await db
    .insert(s.products)
    .values({
      slug: p.slug,
      name: p.name,
      categoryId: catIds[p.category],
      subcategory: p.subcategory,
      description: p.description,
      details: p.details,
      care: p.care,
      priceInr: p.price.INR * 100,
      priceUsd: p.price.USD * 100,
      compareInr: p.compareAt ? p.compareAt.INR * 100 : null,
      compareUsd: p.compareAt ? p.compareAt.USD * 100 : null,
      tags: p.tags,
      rating: p.rating,
      reviewCount: p.reviewCount,
    })
    .returning()
  productRows.push({ ...row, seed: p })
  await db.insert(s.productImages).values(p.images.map((url, i) => ({ productId: row.id, url, sortOrder: i })))
  const vals = []
  let order = 0
  for (const c of p.colors) {
    for (const [si, size] of p.sizes.entries()) {
      // Last size of multi-size items is sold out to demo the UI; a few low-stock variants too
      const stock = p.sizes.length > 3 && si === p.sizes.length - 1 ? 0 : int(2, 30)
      vals.push({
        productId: row.id,
        sku: `${p.slug.split('-').map((w) => w[0]).join('').toUpperCase()}-${c.name.replace(/\s/g, '').slice(0, 3).toUpperCase()}-${size.replace(/\s/g, '')}-${row.id.slice(0, 4)}`,
        size,
        color: c.name,
        colorHex: c.hex,
        stock,
        sortOrder: order++,
      })
    }
  }
  await db.insert(s.variants).values(vals)
}

console.log('Reviews…')
const pool = seedReviews
for (const [i, r] of pool.entries()) {
  await db.insert(s.reviews).values({ productId: null, name: r.name, location: r.location, rating: r.rating, title: r.title, body: r.body, verified: true, featured: true, status: 'approved', createdAt: new Date(Date.now() - (i + 2) * 86400000 * 6) })
}
for (const p of productRows) {
  for (let i = 0; i < 3; i++) {
    const r = pool[(productRows.indexOf(p) + i) % pool.length]
    await db.insert(s.reviews).values({ productId: p.id, name: r.name, location: r.location, rating: r.rating, title: r.title, body: r.body, verified: true, status: 'approved', createdAt: new Date(Date.now() - int(3, 60) * 86400000) })
  }
}
await db.insert(s.reviews).values({ productId: productRows[0].id, name: 'Rohan M.', location: 'Pune', rating: 3, title: 'Good but thin', body: 'Nice colour but thinner than expected for the price.', status: 'pending' })

console.log('Coupons…')
await db.insert(s.coupons).values([
  { code: 'WELCOME10', label: '10% off your first order', type: 'percent', value: 10 },
  { code: 'VESTRA20', label: '20% off (min. 3 items)', type: 'percent', value: 20, minItems: 3 },
  { code: 'FREESHIP', label: 'Free shipping', type: 'shipping', value: 0 },
])

console.log('Users…')
const hash = (p) => bcrypt.hash(p, 10)
await db.insert(s.users).values({ name: 'Store Admin', email: ADMIN_EMAIL.toLowerCase(), passwordHash: await hash(ADMIN_PASSWORD), role: 'admin' })
const [demo] = await db
  .insert(s.users)
  .values({ name: 'Zara Khan', email: DEMO_CUSTOMER_EMAIL.toLowerCase(), phone: '+91 98765 00000', passwordHash: await hash(DEMO_CUSTOMER_PASSWORD), marketingOptIn: true })
  .returning()
const demoAddress = { label: 'Home', name: 'Zara Khan', line1: '21 Hill Road, Bandra West', line2: '', city: 'Mumbai', state: 'Maharashtra', pincode: '400050', country: 'India', phone: '+91 98765 00000' }
await db.insert(s.addresses).values([
  { ...demoAddress, userId: demo.id, isDefault: true },
  { ...demoAddress, userId: demo.id, label: 'Work', line1: '5th Floor, One BKC, Bandra Kurla Complex', pincode: '400051' },
])

// Customers without passwords they know — used only to make the admin dashboard look alive.
const names = ['Aarav Shah', 'Isha Patel', 'Kabir Mehta', 'Ananya Rao', 'Vihaan Gupta', 'Diya Nair', 'Emma Wilson', 'Liam Carter', 'Sofia Rossi', 'Noah Kim', 'Meera Iyer', 'Arjun Das']
const customers = [demo]
const unusable = await hash(crypto.randomUUID())
for (const n of names) {
  const [u] = await db.insert(s.users).values({ name: n, email: `${n.toLowerCase().replace(/\s/g, '.')}@example.com`, passwordHash: unusable, createdAt: new Date(Date.now() - int(5, 90) * 86400000) }).returning()
  customers.push(u)
}

console.log('Orders…')
const cities = [
  ['Mumbai', 'Maharashtra', '400050', 'India'], ['Bengaluru', 'Karnataka', '560038', 'India'], ['Delhi', 'Delhi', '110016', 'India'],
  ['Pune', 'Maharashtra', '411001', 'India'], ['Chennai', 'Tamil Nadu', '600017', 'India'], ['Hyderabad', 'Telangana', '500034', 'India'],
]
const intl = [['London', 'England', 'SW1A 1AA', 'United Kingdom'], ['New York', 'NY', '10001', 'United States'], ['Dubai', 'Dubai', '00000', 'United Arab Emirates']]
const statusFlow = ['confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered']
const allVariants = await db.select().from(s.variants)

const makeOrder = async (user, daysAgo, forced = {}) => {
  const currency = forced.currency || (rand() < 0.78 ? 'INR' : 'USD')
  const lines = []
  for (let i = 0, n = int(1, 3); i < n; i++) {
    const p = pick(productRows)
    const v = allVariants.find((x) => x.productId === p.id && x.stock > 0)
    if (!v || lines.some((l) => l.variantId === v.id)) continue
    lines.push({ productId: p.id, variantId: v.id, slug: p.slug, name: p.name, image: p.seed.images[0], size: v.size, color: v.color, unitPrice: currency === 'INR' ? p.priceInr : p.priceUsd, qty: int(1, 2) })
  }
  if (!lines.length) return
  const paymentMethod = forced.paymentMethod || (currency === 'INR' ? pick(['upi', 'upi', 'card', 'cod', 'netbanking']) : pick(['card', 'wallet']))
  const t = computeTotals(lines.map((l) => ({ unitPrice: l.unitPrice, qty: l.qty })), null, currency, { paymentMethod })
  const age = daysAgo
  const status = forced.status || (age > 7 ? pick(['delivered', 'delivered', 'delivered', 'cancelled']) : age > 3 ? pick(['shipped', 'out_for_delivery', 'delivered']) : pick(['confirmed', 'processing', 'shipped']))
  const [city, state, pincode, country] = currency === 'INR' ? pick(cities) : pick(intl)
  const created = new Date(Date.now() - age * 86400000 - int(0, 36000) * 1000)
  const id = 'VST' + String(20000000 + int(0, 9999999))
  await db.insert(s.orders).values({
    id, userId: user.id, email: user.email, phone: user.phone || '+91 90000 00000', status,
    paymentMethod, paymentStatus: paymentMethod === 'cod' ? (status === 'delivered' ? 'paid' : 'cod_pending') : status === 'cancelled' ? 'refunded' : 'paid',
    gateway: paymentMethod === 'cod' ? 'cod' : 'mock', paymentRef: paymentMethod === 'cod' ? null : 'mock_seed_' + int(100000, 999999),
    paidAt: paymentMethod === 'cod' ? (status === 'delivered' ? created : null) : created,
    refundedAmount: paymentMethod !== 'cod' && status === 'cancelled' ? t.total : 0,
    currency, subtotal: t.subtotal, discount: 0, shipping: t.shipping, codFee: t.codFee, tax: t.tax, total: t.total,
    shippingMethod: 'standard', shippingAddress: { name: user.name, line1: forced.line1 || `${int(1, 200)} Park Street`, line2: '', city, state, pincode, country, phone: user.phone || '' },
    courier: ['shipped', 'out_for_delivery', 'delivered'].includes(status) ? (currency === 'INR' ? 'Delhivery' : 'DHL Express') : null,
    awb: ['shipped', 'out_for_delivery', 'delivered'].includes(status) ? String(int(1000000000, 9999999999)) : null,
    createdAt: created, updatedAt: created,
  })
  await db.insert(s.orderItems).values(lines.map((l) => ({ ...l, orderId: id })))
  const steps = status === 'cancelled' ? ['confirmed', 'cancelled'] : statusFlow.slice(0, statusFlow.indexOf(status) + 1)
  await db.insert(s.orderEvents).values(steps.map((st, i) => ({ orderId: id, status: st, createdAt: new Date(created.getTime() + i * 26 * 3600000) })))
}

await makeOrder(demo, 4, { currency: 'INR', status: 'shipped', paymentMethod: 'upi', line1: '21 Hill Road, Bandra West' })
await makeOrder(demo, 26, { currency: 'INR', status: 'delivered', paymentMethod: 'card', line1: '21 Hill Road, Bandra West' })
await makeOrder(demo, 78, { currency: 'INR', status: 'cancelled', paymentMethod: 'cod', line1: '21 Hill Road, Bandra West' })
for (let i = 0; i < 45; i++) await makeOrder(pick(customers.slice(1)), int(0, 29))

console.log('Subscribers & messages…')
await db.insert(s.subscribers).values(customers.slice(1, 7).map((c) => ({ email: c.email })))
await db.insert(s.messages).values([
  { name: 'Isha Patel', email: 'isha.patel@example.com', topic: 'Sizing help', message: 'Is the trench coat true to size? I am usually a medium.' },
  { name: 'Liam Carter', email: 'liam.carter@example.com', orderRef: 'VST2xxxxxxx', topic: 'Order status', message: 'My tracking has not updated in 3 days, can you check?' },
])

console.log(`✓ Seeded ${productRows.length} products, ${customers.length} customers and demo orders.`)
console.log(config.demo ? '  Demo mode: use the "Try as Admin / Customer" buttons on /login' : `  Admin login → ${ADMIN_EMAIL} (password in server/.env)`)
client.close()
