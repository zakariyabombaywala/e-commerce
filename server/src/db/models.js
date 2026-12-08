// MongoDB models (Mongoose).
// Money is stored as INTEGER minor units (paise / cents) to avoid floating-point errors.
// MongoDB-style design: variants & images live inside the product, addresses inside the user,
// items & status history inside the order — one read returns everything a page needs.
import mongoose from 'mongoose'

const { Schema, model } = mongoose
const ObjectId = Schema.Types.ObjectId
const withTimestamps = { timestamps: true }

/* ── Users ── */
const AddressSchema = new Schema(
  {
    label: { type: String, default: 'Home' },
    name: { type: String, required: true },
    line1: { type: String, required: true },
    line2: { type: String, default: '' },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true },
    country: { type: String, default: 'India' },
    phone: { type: String, required: true },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

export const User = model(
  'User',
  new Schema(
    {
      name: { type: String, required: true },
      email: { type: String, required: true, unique: true, lowercase: true, trim: true },
      phone: { type: String, default: '' },
      dob: { type: String, default: '' },
      passwordHash: { type: String, required: true },
      role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
      marketingOptIn: { type: Boolean, default: false },
      resetTokenHash: { type: String, index: true },
      resetTokenExpires: Date,
      addresses: [AddressSchema],
    },
    withTimestamps,
  ),
)

/* ── Catalog ── */
export const Category = model(
  'Category',
  new Schema({
    slug: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    blurb: { type: String, default: '' },
    image: { type: String, default: '' },
    sortOrder: { type: Number, default: 0 },
  }),
)

// One entry per size × colour, each with its own stock
const VariantSchema = new Schema({
  sku: { type: String, required: true },
  size: { type: String, required: true },
  color: { type: String, required: true },
  colorHex: { type: String, default: '#cccccc' },
  stock: { type: Number, default: 0, min: 0 },
})

const ProductSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    category: { type: ObjectId, ref: 'Category', required: true, index: true },
    subcategory: { type: String, required: true },
    description: { type: String, default: '' },
    details: { type: [String], default: [] },
    care: { type: String, default: '' },
    hsn: { type: String, default: '' }, // HSN code for GST invoices (falls back to config.js)
    priceInr: { type: Number, required: true }, // paise
    priceUsd: { type: Number, required: true }, // cents
    compareInr: { type: Number, default: null },
    compareUsd: { type: Number, default: null },
    tags: { type: [String], default: [], index: true },
    rating: { type: Number, default: 0 },
    reviewCount: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
    images: { type: [String], default: [] }, // ordered; first is the main photo
    variants: { type: [VariantSchema], default: [] },
  },
  withTimestamps,
)
ProductSchema.index({ 'variants.sku': 1 }, { unique: true })
export const Product = model('Product', ProductSchema)

/* ── Orders ── */
const OrderItemSchema = new Schema(
  {
    productId: { type: ObjectId, ref: 'Product' },
    variantId: ObjectId,
    slug: String,
    name: String,
    image: String,
    size: String,
    color: String,
    unitPrice: Number,
    qty: Number,
  },
  { _id: true },
)

export const ORDER_STATUSES = ['pending_payment', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned', 'refunded']

const OrderSchema = new Schema(
  {
    _id: { type: String }, // human friendly, e.g. VST20481937
    user: { type: ObjectId, ref: 'User', default: null, index: true },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    status: { type: String, enum: ORDER_STATUSES, default: 'pending_payment', index: true },
    paymentMethod: { type: String, required: true }, // upi | card | netbanking | wallet | cod
    paymentStatus: { type: String, enum: ['pending', 'paid', 'cod_pending', 'failed', 'refunded'], default: 'pending' },
    paymentRef: String, // Razorpay pay_… / Stripe pi_…
    gateway: { type: String, enum: ['razorpay', 'stripe', 'mock', 'cod', null], default: null },
    gatewayOrderId: { type: String, index: true }, // Razorpay order_… / Stripe cs_…
    paidAt: Date,
    refundedAmount: { type: Number, default: 0 },
    invoiceNumber: { type: String, unique: true, sparse: true },
    currency: { type: String, enum: ['INR', 'USD'], required: true },
    subtotal: Number,
    discount: { type: Number, default: 0 },
    shipping: { type: Number, default: 0 },
    codFee: { type: Number, default: 0 },
    tax: { type: Number, default: 0 },
    total: { type: Number, required: true },
    couponCode: String,
    shippingMethod: { type: String, default: 'standard' },
    shippingAddress: { type: Object, required: true },
    gstin: String,
    courier: String,
    awb: String,
    items: [OrderItemSchema],
    events: [{ status: String, note: String, at: { type: Date, default: Date.now } }],
  },
  withTimestamps,
)
OrderSchema.index({ createdAt: -1 })
export const Order = model('Order', OrderSchema)

/* ── Marketing & support ── */
export const Coupon = model(
  'Coupon',
  new Schema(
    {
      code: { type: String, required: true, unique: true, uppercase: true, trim: true },
      label: { type: String, required: true },
      type: { type: String, enum: ['percent', 'shipping'], required: true },
      value: { type: Number, default: 0 },
      minItems: { type: Number, default: 0 },
      maxUses: { type: Number, default: null },
      usedCount: { type: Number, default: 0 },
      expiresAt: { type: Date, default: null },
      isActive: { type: Boolean, default: true },
    },
    withTimestamps,
  ),
)

export const Review = model(
  'Review',
  new Schema(
    {
      product: { type: ObjectId, ref: 'Product', default: null, index: true },
      user: { type: ObjectId, ref: 'User', default: null },
      name: { type: String, required: true },
      location: String,
      rating: { type: Number, min: 1, max: 5, required: true },
      title: { type: String, required: true },
      body: { type: String, required: true },
      verified: { type: Boolean, default: false },
      featured: { type: Boolean, default: false },
      status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    },
    withTimestamps,
  ),
)

export const Subscriber = model('Subscriber', new Schema({ email: { type: String, required: true, unique: true, lowercase: true } }, withTimestamps))

export const Message = model(
  'Message',
  new Schema(
    {
      name: String,
      email: String,
      orderRef: String,
      topic: String,
      message: String,
      status: { type: String, enum: ['new', 'resolved'], default: 'new' },
    },
    withTimestamps,
  ),
)

// Sequential counters (GST invoice numbers must be consecutive per financial year) and app flags
export const Counter = model('Counter', new Schema({ _id: String, value: { type: Number, default: 0 } }))

// Processed webhook event ids — makes webhook handling idempotent (gateways retry)
export const WebhookEvent = model('WebhookEvent', new Schema({ _id: String, gateway: String, type: String }, withTimestamps))

export const toId = (v) => (mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(String(v)) : null)
