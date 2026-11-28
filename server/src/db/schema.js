// Database schema (Drizzle ORM, SQLite/libSQL dialect).
// Money is stored as INTEGER minor units (paise / cents) to avoid floating-point errors.
// To move to PostgreSQL later, port this file to drizzle-orm/pg-core — the routes don't change.
import { sqliteTable, text, integer, real, uniqueIndex, index } from 'drizzle-orm/sqlite-core'
import { sql } from 'drizzle-orm'

const id = () => text('id').primaryKey().$defaultFn(() => crypto.randomUUID())
const createdAt = () => integer('created_at', { mode: 'timestamp_ms' }).notNull().$defaultFn(() => new Date())
const updatedAt = () => integer('updated_at', { mode: 'timestamp_ms' }).notNull().$defaultFn(() => new Date()).$onUpdateFn(() => new Date())

export const users = sqliteTable('users', {
  id: id(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  phone: text('phone'),
  dob: text('dob'),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['customer', 'admin'] }).notNull().default('customer'),
  marketingOptIn: integer('marketing_opt_in', { mode: 'boolean' }).notNull().default(false),
  resetTokenHash: text('reset_token_hash'),
  resetTokenExpires: integer('reset_token_expires', { mode: 'timestamp_ms' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

export const addresses = sqliteTable(
  'addresses',
  {
    id: id(),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    label: text('label').notNull().default('Home'),
    name: text('name').notNull(),
    line1: text('line1').notNull(),
    line2: text('line2'),
    city: text('city').notNull(),
    state: text('state').notNull(),
    pincode: text('pincode').notNull(),
    country: text('country').notNull().default('India'),
    phone: text('phone').notNull(),
    isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index('addresses_user_idx').on(t.userId)],
)

export const categories = sqliteTable('categories', {
  id: id(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  blurb: text('blurb'),
  image: text('image'),
  sortOrder: integer('sort_order').notNull().default(0),
})

export const products = sqliteTable(
  'products',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    categoryId: text('category_id').notNull().references(() => categories.id),
    subcategory: text('subcategory').notNull(),
    description: text('description').notNull().default(''),
    details: text('details', { mode: 'json' }).$type().notNull().default(sql`'[]'`),
    care: text('care').default(''),
    hsn: text('hsn'), // HSN code for GST invoices; falls back to the sub-category default in config.js
    priceInr: integer('price_inr').notNull(), // paise
    priceUsd: integer('price_usd').notNull(), // cents
    compareInr: integer('compare_inr'),
    compareUsd: integer('compare_usd'),
    tags: text('tags', { mode: 'json' }).$type().notNull().default(sql`'[]'`),
    rating: real('rating').notNull().default(0),
    reviewCount: integer('review_count').notNull().default(0),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('products_category_idx').on(t.categoryId)],
)

export const productImages = sqliteTable(
  'product_images',
  {
    id: id(),
    productId: text('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('images_product_idx').on(t.productId)],
)

// One row per size × colour combination, each with its own stock.
export const variants = sqliteTable(
  'variants',
  {
    id: id(),
    productId: text('product_id').notNull().references(() => products.id, { onDelete: 'cascade' }),
    sku: text('sku').notNull().unique(),
    size: text('size').notNull(),
    color: text('color').notNull(),
    colorHex: text('color_hex').notNull().default('#cccccc'),
    stock: integer('stock').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('variants_product_idx').on(t.productId), uniqueIndex('variants_combo_idx').on(t.productId, t.size, t.color)],
)

export const orders = sqliteTable(
  'orders',
  {
    id: text('id').primaryKey(), // human friendly, e.g. VST20481937
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    status: text('status', {
      enum: ['pending_payment', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned', 'refunded'],
    })
      .notNull()
      .default('pending_payment'),
    paymentMethod: text('payment_method').notNull(), // upi | card | netbanking | wallet | cod
    paymentStatus: text('payment_status', { enum: ['pending', 'paid', 'cod_pending', 'failed', 'refunded'] }).notNull().default('pending'),
    paymentRef: text('payment_ref'), // gateway payment id (Razorpay pay_… / Stripe pi_…)
    gateway: text('gateway', { enum: ['razorpay', 'stripe', 'mock', 'cod'] }),
    gatewayOrderId: text('gateway_order_id'), // Razorpay order_… / Stripe Checkout session cs_…
    paidAt: integer('paid_at', { mode: 'timestamp_ms' }),
    refundedAmount: integer('refunded_amount').notNull().default(0),
    invoiceNumber: text('invoice_number').unique(),
    currency: text('currency', { enum: ['INR', 'USD'] }).notNull(),
    subtotal: integer('subtotal').notNull(),
    discount: integer('discount').notNull().default(0),
    shipping: integer('shipping').notNull().default(0),
    codFee: integer('cod_fee').notNull().default(0),
    tax: integer('tax').notNull().default(0),
    total: integer('total').notNull(),
    couponCode: text('coupon_code'),
    shippingMethod: text('shipping_method').notNull().default('standard'),
    shippingAddress: text('shipping_address', { mode: 'json' }).$type().notNull(),
    gstin: text('gstin'),
    courier: text('courier'),
    awb: text('awb'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('orders_user_idx').on(t.userId), index('orders_status_idx').on(t.status), index('orders_created_idx').on(t.createdAt)],
)

export const orderItems = sqliteTable(
  'order_items',
  {
    id: id(),
    orderId: text('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
    productId: text('product_id').references(() => products.id, { onDelete: 'set null' }),
    variantId: text('variant_id').references(() => variants.id, { onDelete: 'set null' }),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    image: text('image'),
    size: text('size').notNull(),
    color: text('color').notNull(),
    unitPrice: integer('unit_price').notNull(),
    qty: integer('qty').notNull(),
  },
  (t) => [index('items_order_idx').on(t.orderId)],
)

export const orderEvents = sqliteTable(
  'order_events',
  {
    id: id(),
    orderId: text('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
    status: text('status').notNull(),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [index('events_order_idx').on(t.orderId)],
)

export const coupons = sqliteTable('coupons', {
  id: id(),
  code: text('code').notNull().unique(),
  label: text('label').notNull(),
  type: text('type', { enum: ['percent', 'shipping'] }).notNull(),
  value: integer('value').notNull().default(0), // percent off for "percent"
  minItems: integer('min_items').notNull().default(0),
  maxUses: integer('max_uses'), // null = unlimited
  usedCount: integer('used_count').notNull().default(0),
  expiresAt: integer('expires_at', { mode: 'timestamp_ms' }),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: createdAt(),
})

export const reviews = sqliteTable(
  'reviews',
  {
    id: id(),
    productId: text('product_id').references(() => products.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    location: text('location'),
    rating: integer('rating').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    verified: integer('verified', { mode: 'boolean' }).notNull().default(false),
    featured: integer('featured', { mode: 'boolean' }).notNull().default(false),
    status: text('status', { enum: ['pending', 'approved', 'rejected'] }).notNull().default('pending'),
    createdAt: createdAt(),
  },
  (t) => [index('reviews_product_idx').on(t.productId)],
)

// Sequential counters (e.g. GST invoice numbers must be consecutive per financial year)
export const counters = sqliteTable('counters', {
  key: text('key').primaryKey(),
  value: integer('value').notNull().default(0),
})

// Every webhook event we've processed — makes webhook handling idempotent (gateways retry)
export const webhookEvents = sqliteTable('webhook_events', {
  id: text('id').primaryKey(), // gateway event id
  gateway: text('gateway').notNull(),
  type: text('type').notNull(),
  createdAt: createdAt(),
})

export const subscribers = sqliteTable('subscribers', {
  id: id(),
  email: text('email').notNull().unique(),
  createdAt: createdAt(),
})

export const messages = sqliteTable('messages', {
  id: id(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  orderRef: text('order_ref'),
  topic: text('topic'),
  message: text('message').notNull(),
  status: text('status', { enum: ['new', 'resolved'] }).notNull().default('new'),
  createdAt: createdAt(),
})
