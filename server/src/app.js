import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import morgan from 'morgan'
import { rateLimit } from 'express-rate-limit'
import { config, gatewayStatus } from './config.js'
import { loadUser } from './lib/auth.js'
import { HttpError } from './lib/http.js'
import { renderPage, robots, sitemap } from './lib/seo.js'
import { serveImage } from './lib/images.js'
import { timingSafeEqual } from 'node:crypto'
import mongoose from 'mongoose'
import authRoutes from './routes/auth.js'
import catalogRoutes from './routes/catalog.js'
import orderRoutes from './routes/orders.js'
import paymentRoutes from './routes/payments.js'
import webhookRoutes from './routes/webhooks.js'
import accountRoutes from './routes/account.js'
import miscRoutes from './routes/misc.js'
import adminRoutes from './routes/admin/index.js'

export const app = express()

app.set('trust proxy', 1) // correct client IPs + secure cookies behind a load balancer / reverse proxy
app.disable('x-powered-by')

// Security headers. The CSP allows exactly what the storefront needs: Razorpay Checkout,
// product images (Unsplash / uploads), Google Fonts and (optional) Google Analytics.
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'script-src': ["'self'", 'https://checkout.razorpay.com', 'https://www.googletagmanager.com'],
        'frame-src': ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
        'connect-src': ["'self'", 'https://api.razorpay.com', 'https://lumberjack.razorpay.com', 'https://*.google-analytics.com', 'https://www.googletagmanager.com'],
        'img-src': ["'self'", 'data:', 'blob:', 'https:'],
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'https://fonts.gstatic.com'],
        'form-action': ["'self'", 'https://checkout.stripe.com', 'https://api.razorpay.com'],
      },
    },
  }),
)
app.use(cors({ origin: config.clientUrl, credentials: true }))
if (!config.isProd) app.use(morgan('dev'))

// Webhooks need the RAW body for signature checks → mounted before express.json()
app.use('/api/webhooks', webhookRoutes)

app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())

// Uploaded product images
// Uploaded product images (stored in MongoDB GridFS)
app.get('/uploads/:file', serveImage)

// Real visitor IP for rate limiting. Behind the Cloudflare Pages proxy every request would otherwise
// share Cloudflare's IP; the proxy proves itself with PROXY_SECRET and passes the visitor's IP.
const secretOk = (h) => !!config.proxySecret && !!h && h.length === config.proxySecret.length && timingSafeEqual(Buffer.from(h), Buffer.from(config.proxySecret))
app.use((req, _res, next) => {
  req.clientIp = secretOk(req.get('x-proxy-secret')) && req.get('x-client-ip') ? req.get('x-client-ip') : req.ip
  next()
})
const keyGenerator = (req) => req.clientIp

const apiLimiter = rateLimit({ windowMs: 60_000, limit: 300, keyGenerator, standardHeaders: 'draft-8', legacyHeaders: false })
const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 30, keyGenerator, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many attempts, please try again in a few minutes.' } })
const payLimiter = rateLimit({ windowMs: 60_000, limit: 30, keyGenerator, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many payment attempts. Please wait a minute.' } })

app.use('/api', apiLimiter, loadUser)
// 503 when the database is down, so Render's health check (and uptime monitors) notice
app.get('/api/health', (_req, res) =>
  res.status(mongoose.connection.readyState === 1 ? 200 : 503).json({ ok: mongoose.connection.readyState === 1, env: config.env, demo: config.demo, db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected', payments: gatewayStatus() }),
)
app.use('/api/auth', authLimiter, authRoutes)
app.use('/api', catalogRoutes)
app.use('/api/orders', orderRoutes)
app.use('/api/payments', payLimiter, paymentRoutes)
app.use('/api/account', accountRoutes)
app.use('/api', miscRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found' }))

app.get('/sitemap.xml', sitemap)
app.get('/robots.txt', robots)

// Production single-server deploy: serve the built storefront + SPA fallback with SEO tags
if (config.serveClient) {
  app.use(express.static(config.clientDist, { index: false, maxAge: '1y', immutable: true }))
  app.get('/{*page}', renderPage)
}

// Central error handler — Express 5 forwards errors from async routes here automatically.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, fields: err.details })
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: `Image must be under ${config.maxUploadMb} MB` })
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' })
  console.error(`[${req.method} ${req.originalUrl}]`, err)
  res.status(500).json({ error: 'Something went wrong. Please try again.' })
})
