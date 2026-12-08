// Central server configuration. Values come from environment variables (see .env.example).
const env = process.env

export const config = {
  env: env.NODE_ENV || 'development',
  isProd: env.NODE_ENV === 'production',
  // Public portfolio demo: re-seeds on start, one-click demo logins, simulated payments allowed,
  // and visitors can't lock the demo accounts. Never enable this for a real store.
  demo: env.DEMO_MODE === 'true',
  port: Number(env.PORT) || 4000,
  // Render / Railway expose the public URL automatically
  clientUrl: env.CLIENT_URL || env.RENDER_EXTERNAL_URL || (env.RAILWAY_PUBLIC_DOMAIN && `https://${env.RAILWAY_PUBLIC_DOMAIN}`) || 'http://localhost:5173',
  // MongoDB Atlas connection string. Leave blank in development to use a local MongoDB automatically.
  mongoUri: env.MONGODB_URI,
  mongoDb: env.MONGODB_DB || 'vestra',
  // Shared secret the Cloudflare Pages proxy sends, so the API can trust its X-Client-IP header
  proxySecret: env.PROXY_SECRET,
  demoResetHours: Number(env.DEMO_RESET_HOURS) || 3,
  jwtSecret: env.JWT_SECRET,
  jwtExpiresDays: 7,
  // "live" uses Razorpay (INR) and Stripe (USD). "mock" simulates payment — local development only.
  paymentsMode: env.PAYMENTS_MODE || 'mock',
  pendingOrderMinutes: Number(env.PENDING_ORDER_MINUTES) || 30, // unpaid orders release their stock after this
  maxUploadMb: 5, // product images are stored in MongoDB (GridFS), so they survive free-hosting restarts
  serveClient: env.SERVE_CLIENT === 'true', // serve client/dist from this server (single-server deploy)
  clientDist: env.CLIENT_DIST || '../client/dist',

  razorpay: {
    keyId: env.RAZORPAY_KEY_ID,
    keySecret: env.RAZORPAY_KEY_SECRET,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
  },
  stripe: {
    secretKey: env.STRIPE_SECRET_KEY,
    webhookSecret: env.STRIPE_WEBHOOK_SECRET,
  },
  mail: {
    from: env.MAIL_FROM || 'VESTRA <orders@vestra.example>',
    replyTo: env.MAIL_REPLY_TO,
    smtp: env.SMTP_HOST
      ? { host: env.SMTP_HOST, port: Number(env.SMTP_PORT) || 587, secure: env.SMTP_SECURE === 'true', auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } }
      : null,
    resendKey: env.RESEND_API_KEY,
  },
}

// Seller details printed on GST invoices. Replace with your registered business details.
export const business = {
  name: env.BUSINESS_NAME || 'VESTRA',
  legalName: env.BUSINESS_LEGAL_NAME || 'Vestra Retail Private Limited',
  gstin: env.BUSINESS_GSTIN || '27ABCDE1234F1Z5',
  address: env.BUSINESS_ADDRESS || '2nd Floor, 14 Linking Road, Bandra West, Mumbai 400050',
  state: env.BUSINESS_STATE || 'Maharashtra', // decides CGST+SGST (same state) vs IGST (other state)
  email: env.BUSINESS_EMAIL || 'support@vestra.example',
  phone: env.BUSINESS_PHONE || '+91 98765 43210',
  lutNumber: env.BUSINESS_LUT || '', // Letter of Undertaking for zero-rated exports (USD orders)
}

// GST settings for invoices. ⚠️ Rates change — confirm with your CA before going live.
// Apparel & footwear: 5% when the per-piece price is ≤ ₹2,500, otherwise 18% (GST rates from 22 Sep 2025).
export const gst = {
  textileThreshold: 2500_00, // paise
  textileLow: 5,
  textileHigh: 18,
  otherRates: { Bags: 18, Watches: 18, Eyewear: 18, 'Caps & Hats': 5 },
  serviceRate: 18, // shipping & COD charges
  hsnBySubcategory: {
    'T-Shirts': '6109', 'Hoodies & Sweats': '6110', Shirts: '6205', 'Tops & Shirts': '6206', Jeans: '6203', Bottoms: '6204',
    Jackets: '6201', 'Coats & Jackets': '6202', Dresses: '6204', Knitwear: '6110', Sneakers: '6404', Heels: '6403',
    Bags: '4202', Watches: '9102', Eyewear: '9004', 'Caps & Hats': '6505',
  },
  defaultHsn: '6211',
  shippingSac: '996812',
}

// Each gateway switches on independently once its keys are set, so you can connect Razorpay
// before Stripe (or vice versa). In development a gateway without keys falls back to mock payments.
const hasRazorpay = !!(config.razorpay.keyId && config.razorpay.keySecret)
const hasStripe = !!config.stripe.secretKey
// Simulated payments: always in development; in production only for the public demo
export const allowMockPayments = !config.isProd || config.demo
export const gatewayStatus = () => ({ INR: gatewayFor('INR'), USD: gatewayFor('USD') })

export const gatewayFor = (currency) => {
  if (config.paymentsMode !== 'live') return 'mock'
  if (currency === 'INR' && hasRazorpay) return 'razorpay'
  if (currency === 'USD' && hasStripe) return 'stripe'
  if (!allowMockPayments) throw new Error(`No payment gateway configured for ${currency}`)
  return 'mock'
}

if (config.paymentsMode === 'live') {
  if (config.razorpay.keyId && !config.razorpay.keySecret) throw new Error('RAZORPAY_KEY_SECRET is missing')
  if (config.isProd && !config.demo && (!hasRazorpay || !hasStripe)) throw new Error('Production needs both RAZORPAY_KEY_ID/SECRET and STRIPE_SECRET_KEY')
  const mode = (key) => (key?.includes('_live_') ? 'LIVE' : 'test')
  console.log(
    `[payments] INR → ${hasRazorpay ? `Razorpay (${mode(config.razorpay.keyId)} keys)` : 'mock'} · USD → ${hasStripe ? `Stripe (${mode(config.stripe.secretKey)} keys)` : 'mock'}`,
  )
  if (hasRazorpay && !config.razorpay.webhookSecret) console.warn('[payments] RAZORPAY_WEBHOOK_SECRET not set — checkout works, Razorpay webhooks will be rejected')
  if (hasStripe && !config.stripe.webhookSecret) console.warn('[payments] STRIPE_WEBHOOK_SECRET not set — Stripe webhooks will be rejected')
}
if (config.isProd && !config.demo && config.paymentsMode !== 'live') throw new Error('Production requires PAYMENTS_MODE=live (mock payments are for development only)')

if (!config.jwtSecret || config.jwtSecret.length < 32) {
  if (config.isProd) throw new Error('JWT_SECRET must be set (32+ chars) in production')
  console.warn('[config] JWT_SECRET missing or short — run `npm run setup` to generate a .env')
  config.jwtSecret = config.jwtSecret || 'dev-only-insecure-secret-change-me-please-0000'
}

// Store rules — the server is the source of truth for totals.
// Amounts are in MINOR units (paise / cents). Keep client/src/config/site.js in sync for display.
export const currencyRules = {
  INR: { freeShippingThreshold: 1999_00, shippingFee: 99_00, expressFee: 199_00, codFee: 49_00, codMaxTotal: 10000_00, taxRate: 0, taxIncluded: true },
  USD: { freeShippingThreshold: 75_00, shippingFee: 8_00, expressFee: 18_00, codFee: 0, codMaxTotal: 0, taxRate: 0.08, taxIncluded: false },
}

export const ORDER_STATUSES = ['pending_payment', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned', 'refunded']
