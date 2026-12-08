// Demo data: starter catalog, coupons, an admin, a demo customer, customers and ~45 orders.
//   npm run db:seed        → wipes the database and re-seeds it (development / demo only)
// The server also calls seedDatabase() itself in demo mode (see src/index.js).
import bcrypt from 'bcryptjs'
import { pathToFileURL } from 'node:url'
import mongoose from 'mongoose'
import { Category, Counter, Coupon, Message, Order, Product, Review, Subscriber, User, WebhookEvent } from './models.js'
import { products as seedProducts, categories as seedCategories, reviews as seedReviews } from './seed-data.js'
import { config } from '../config.js'
import { computeTotals } from '../lib/pricing.js'

const DEMO_RESET_KEY = 'demo:lastReset'

export async function seedDatabase({ log = console.log } = {}) {
  if (config.isProd && !config.demo) throw new Error('Refusing to seed in production.')
  // Public demo: logins happen through the one-click demo buttons, so random passwords are fine
  if (config.demo) {
    process.env.ADMIN_EMAIL ||= 'admin@vestra.local'
    process.env.DEMO_CUSTOMER_EMAIL ||= 'customer@vestra.local'
    process.env.ADMIN_PASSWORD ||= crypto.randomUUID()
    process.env.DEMO_CUSTOMER_PASSWORD ||= crypto.randomUUID()
  }
  const { ADMIN_EMAIL, ADMIN_PASSWORD, DEMO_CUSTOMER_EMAIL, DEMO_CUSTOMER_PASSWORD } = process.env
  if (!ADMIN_PASSWORD || !DEMO_CUSTOMER_PASSWORD) throw new Error('ADMIN_PASSWORD / DEMO_CUSTOMER_PASSWORD missing — run `npm run setup` first.')

  // Deterministic pseudo-random so every seed produces the same demo data
  let seed = 42
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const pick = (arr) => arr[Math.floor(rand() * arr.length)]
  const int = (min, max) => Math.floor(rand() * (max - min + 1)) + min
  const daysAgo = (d) => new Date(Date.now() - d * 86400000)

  log('Clearing collections…')
  for (const M of [WebhookEvent, Counter, Order, Review, Product, Category, Coupon, Subscriber, Message, User]) await M.deleteMany({})
  for (const name of ['images.files', 'images.chunks']) await mongoose.connection.db.collection(name).deleteMany({})

  log('Categories…')
  const cats = await Category.insertMany(seedCategories.map((c, i) => ({ slug: c.slug, name: c.name, blurb: c.blurb, image: c.image, sortOrder: i })))
  const catId = Object.fromEntries(cats.map((c) => [c.slug, c._id]))

  log('Products & variants…')
  const productDocs = await Product.insertMany(
    seedProducts.map((p) => {
      const prefix = p.slug.split('-').map((w) => w[0]).join('').toUpperCase()
      const variants = p.colors.flatMap((c) =>
        p.sizes.map((size, si) => ({
          sku: `${prefix}-${c.name.replace(/\s/g, '').slice(0, 3).toUpperCase()}-${size.replace(/\s/g, '')}`,
          size,
          color: c.name,
          colorHex: c.hex,
          // Last size of multi-size items is sold out to demo the UI; a few low-stock variants too
          stock: p.sizes.length > 3 && si === p.sizes.length - 1 ? 0 : int(2, 30),
        })),
      )
      return {
        slug: p.slug,
        name: p.name,
        category: catId[p.category],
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
        images: p.images,
        variants,
      }
    }),
  )

  log('Reviews…')
  const pool = seedReviews
  await Review.insertMany([
    ...pool.map((r, i) => ({ product: null, name: r.name, location: r.location, rating: r.rating, title: r.title, body: r.body, verified: true, featured: true, status: 'approved', createdAt: daysAgo((i + 2) * 6) })),
    ...productDocs.flatMap((p, pi) =>
      [0, 1, 2].map((i) => {
        const r = pool[(pi + i) % pool.length]
        return { product: p._id, name: r.name, location: r.location, rating: r.rating, title: r.title, body: r.body, verified: true, status: 'approved', createdAt: daysAgo(int(3, 60)) }
      }),
    ),
    { product: productDocs[0]._id, name: 'Rohan M.', location: 'Pune', rating: 3, title: 'Good but thin', body: 'Nice colour but thinner than expected for the price.', status: 'pending' },
  ])

  log('Coupons…')
  await Coupon.insertMany([
    { code: 'WELCOME10', label: '10% off your first order', type: 'percent', value: 10 },
    { code: 'VESTRA20', label: '20% off (min. 3 items)', type: 'percent', value: 20, minItems: 3 },
    { code: 'FREESHIP', label: 'Free shipping', type: 'shipping', value: 0 },
  ])

  log('Users…')
  const hash = (p) => bcrypt.hash(p, 10)
  await User.create({ name: 'Store Admin', email: ADMIN_EMAIL.toLowerCase(), passwordHash: await hash(ADMIN_PASSWORD), role: 'admin' })
  const demoAddress = { label: 'Home', name: 'Zara Khan', line1: '21 Hill Road, Bandra West', line2: '', city: 'Mumbai', state: 'Maharashtra', pincode: '400050', country: 'India', phone: '+91 98765 00000' }
  const demo = await User.create({
    name: 'Zara Khan',
    email: DEMO_CUSTOMER_EMAIL.toLowerCase(),
    phone: '+91 98765 00000',
    passwordHash: await hash(DEMO_CUSTOMER_PASSWORD),
    marketingOptIn: true,
    addresses: [
      { ...demoAddress, isDefault: true },
      { ...demoAddress, label: 'Work', line1: '5th Floor, One BKC, Bandra Kurla Complex', pincode: '400051' },
    ],
  })

  // Customers without passwords they know — used only to make the admin dashboard look alive
  const names = ['Aarav Shah', 'Isha Patel', 'Kabir Mehta', 'Ananya Rao', 'Vihaan Gupta', 'Diya Nair', 'Emma Wilson', 'Liam Carter', 'Sofia Rossi', 'Noah Kim', 'Meera Iyer', 'Arjun Das']
  const unusable = await hash(crypto.randomUUID())
  const others = await User.insertMany(names.map((n) => ({ name: n, email: `${n.toLowerCase().replace(/\s/g, '.')}@example.com`, passwordHash: unusable, createdAt: daysAgo(int(5, 90)) })))
  const customers = [demo, ...others]

  log('Orders…')
  const cities = [
    ['Mumbai', 'Maharashtra', '400050', 'India'], ['Bengaluru', 'Karnataka', '560038', 'India'], ['Delhi', 'Delhi', '110016', 'India'],
    ['Pune', 'Maharashtra', '411001', 'India'], ['Chennai', 'Tamil Nadu', '600017', 'India'], ['Hyderabad', 'Telangana', '500034', 'India'],
  ]
  const intl = [['London', 'England', 'SW1A 1AA', 'United Kingdom'], ['New York', 'NY', '10001', 'United States'], ['Dubai', 'Dubai', '00000', 'United Arab Emirates']]
  const statusFlow = ['confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered']
  const orders = []

  const makeOrder = (user, age, forced = {}) => {
    const currency = forced.currency || (rand() < 0.78 ? 'INR' : 'USD')
    const lines = []
    for (let i = 0, n = int(1, 3); i < n; i++) {
      const p = pick(productDocs)
      const v = p.variants.find((x) => x.stock > 0)
      if (!v || lines.some((l) => String(l.variantId) === String(v._id))) continue
      lines.push({ productId: p._id, variantId: v._id, slug: p.slug, name: p.name, image: p.images[0], size: v.size, color: v.color, unitPrice: currency === 'INR' ? p.priceInr : p.priceUsd, qty: int(1, 2) })
    }
    if (!lines.length) return
    const paymentMethod = forced.paymentMethod || (currency === 'INR' ? pick(['upi', 'upi', 'card', 'cod', 'netbanking']) : pick(['card', 'wallet']))
    const t = computeTotals(lines, null, currency, { paymentMethod })
    const status = forced.status || (age > 7 ? pick(['delivered', 'delivered', 'delivered', 'cancelled']) : age > 3 ? pick(['shipped', 'out_for_delivery', 'delivered']) : pick(['confirmed', 'processing', 'shipped']))
    const [city, state, pincode, country] = currency === 'INR' ? pick(cities) : pick(intl)
    const created = new Date(Date.now() - age * 86400000 - int(0, 36000) * 1000)
    const steps = status === 'cancelled' ? ['confirmed', 'cancelled'] : statusFlow.slice(0, statusFlow.indexOf(status) + 1)
    const shipped = ['shipped', 'out_for_delivery', 'delivered'].includes(status)
    orders.push({
      _id: 'VST' + String(20000000 + int(0, 9999999)),
      user: user._id,
      email: user.email,
      phone: user.phone || '+91 90000 00000',
      status,
      paymentMethod,
      paymentStatus: paymentMethod === 'cod' ? (status === 'delivered' ? 'paid' : 'cod_pending') : status === 'cancelled' ? 'refunded' : 'paid',
      gateway: paymentMethod === 'cod' ? 'cod' : 'mock',
      paymentRef: paymentMethod === 'cod' ? undefined : 'mock_seed_' + int(100000, 999999),
      paidAt: paymentMethod === 'cod' ? (status === 'delivered' ? created : undefined) : created,
      refundedAmount: paymentMethod !== 'cod' && status === 'cancelled' ? t.total : 0,
      currency,
      subtotal: t.subtotal,
      discount: 0,
      shipping: t.shipping,
      codFee: t.codFee,
      tax: t.tax,
      total: t.total,
      shippingMethod: 'standard',
      shippingAddress: { name: user.name, line1: forced.line1 || `${int(1, 200)} Park Street`, line2: '', city, state, pincode, country, phone: user.phone || '' },
      courier: shipped ? (currency === 'INR' ? 'Delhivery' : 'DHL Express') : undefined,
      awb: shipped ? String(int(1000000000, 9999999999)) : undefined,
      items: lines,
      events: steps.map((st, i) => ({ status: st, at: new Date(created.getTime() + i * 26 * 3600000) })),
      createdAt: created,
      updatedAt: created,
    })
  }

  makeOrder(demo, 4, { currency: 'INR', status: 'shipped', paymentMethod: 'upi', line1: '21 Hill Road, Bandra West' })
  makeOrder(demo, 26, { currency: 'INR', status: 'delivered', paymentMethod: 'card', line1: '21 Hill Road, Bandra West' })
  makeOrder(demo, 78, { currency: 'INR', status: 'cancelled', paymentMethod: 'cod', line1: '21 Hill Road, Bandra West' })
  for (let i = 0; i < 45; i++) makeOrder(pick(others), int(0, 29))
  // Cast through the model, then insert raw so the historical createdAt dates are kept as-is
  await Order.collection.insertMany(orders.map((o) => ({ ...new Order(o).toObject(), createdAt: o.createdAt, updatedAt: o.updatedAt })))

  log('Subscribers & messages…')
  await Subscriber.insertMany(others.slice(0, 6).map((c) => ({ email: c.email })))
  await Message.insertMany([
    { name: 'Isha Patel', email: 'isha.patel@example.com', topic: 'Sizing help', message: 'Is the trench coat true to size? I am usually a medium.' },
    { name: 'Liam Carter', email: 'liam.carter@example.com', orderRef: 'VST2xxxxxxx', topic: 'Order status', message: 'My tracking has not updated in 3 days, can you check?' },
  ])

  await Counter.updateOne({ _id: DEMO_RESET_KEY }, { value: Date.now() }, { upsert: true })
  log(`✓ Seeded ${productDocs.length} products, ${customers.length} customers and ${orders.length} orders.`)
  log(config.demo ? '  Demo mode: use the "Try as Admin / Customer" buttons on /login' : `  Admin login → ${ADMIN_EMAIL} (password in server/.env)`)
}

// True when the database has never been seeded, or (demo) the data is older than DEMO_RESET_HOURS
export async function needsSeed() {
  if (!(await Product.exists({}))) return true
  if (!config.demo) return false
  const last = await Counter.findById(DEMO_RESET_KEY).lean()
  return !last || Date.now() - last.value > config.demoResetHours * 3600_000
}

// CLI: npm run db:seed
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { connectDb, disconnectDb } = await import('./index.js')
  try {
    await connectDb()
    await seedDatabase()
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  } finally {
    await disconnectDb()
  }
}
