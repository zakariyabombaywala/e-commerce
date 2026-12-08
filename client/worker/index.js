// Cloudflare Worker entry (used when the storefront is deployed as a Worker with static assets).
// It does the same job as the Pages Functions in ../functions:
//   /api/*, /uploads/*, /sitemap.xml, /robots.txt → forwarded to the Express API on Render
//   /product/:slug                               → app HTML + product SEO tags
//   everything else                              → the built React app (dist/), SPA fallback
// Settings → Variables and secrets:  API_ORIGIN (text), PROXY_SECRET (secret)
import { proxy } from '../cf/proxy.js'
import { onRequestGet as productPage } from '../functions/product/[slug].js'

const API_PATHS = /^\/(api|uploads)(\/|$)|^\/(sitemap\.xml|robots\.txt)$/
const PRODUCT = /^\/product\/([^/]+)\/?$/

// Security headers for HTML the Worker builds itself (static files get them from public/_headers)
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' https://checkout.razorpay.com https://www.googletagmanager.com; frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com; connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://*.google-analytics.com https://www.googletagmanager.com; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; form-action 'self' https://checkout.stripe.com https://api.razorpay.com; base-uri 'self'; object-src 'none'; frame-ancestors 'self'",
}
const withSecurity = (res) => {
  const out = new Response(res.body, res)
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!out.headers.has(k)) out.headers.set(k, v)
  return out
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)

    if (API_PATHS.test(url.pathname)) return proxy({ request, env, ctx })

    const m = url.pathname.match(PRODUCT)
    if (m && request.method === 'GET') return withSecurity(await productPage({ request, env, params: { slug: decodeURIComponent(m[1]) } }))

    // Static files; unknown paths (e.g. /shop/women, /account) get index.html so React Router can handle them
    const res = await env.ASSETS.fetch(request)
    if (res.status === 404 && request.method === 'GET' && !/\.[a-z0-9]+$/i.test(url.pathname)) {
      return withSecurity(await env.ASSETS.fetch(new Request(new URL('/', url), request)))
    }
    return res
  },
}
