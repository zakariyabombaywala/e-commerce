// Server-side SEO for the single-page storefront:
//  - sitemap.xml and robots.txt
//  - per-page <title>, description, Open Graph tags and Product JSON-LD injected into index.html,
//    so Google and social networks (WhatsApp, Instagram, X) see real product info without running JS.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Category, Product } from '../db/models.js'
import { business, config } from '../config.js'

const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const origin = () => config.clientUrl.replace(/\/$/, '')

let template
const indexHtml = () => (template ??= readFileSync(join(config.clientDist, 'index.html'), 'utf8'))

export async function sitemap(_req, res) {
  const [prods, cats] = await Promise.all([
    Product.find({ isActive: true }, { slug: 1, updatedAt: 1 }).lean(),
    Category.find({}, { slug: 1 }).lean(),
  ])
  const pages = ['/', '/shop', '/about', '/contact', '/faq', '/size-guide', '/shipping-policy', '/refund-policy', '/privacy-policy', '/terms']
  const url = (loc, lastmod, priority) => `<url><loc>${origin()}${loc}</loc>${lastmod ? `<lastmod>${new Date(lastmod).toISOString().slice(0, 10)}</lastmod>` : ''}<priority>${priority}</priority></url>`
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[
    ...pages.map((p) => url(p, null, p === '/' ? '1.0' : '0.5')),
    ...cats.map((c) => url(`/shop/${c.slug}`, null, '0.8')),
    ...prods.map((p) => url(`/product/${p.slug}`, p.updatedAt, '0.9')),
  ].join('')}</urlset>`
  res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(xml)
}

export function robots(_req, res) {
  res.type('text/plain').send(`User-agent: *\nDisallow: /admin\nDisallow: /account\nDisallow: /checkout\nDisallow: /api/\nSitemap: ${origin()}/sitemap.xml\n`)
}

// Builds the HTML for any storefront URL (SPA fallback with page-specific meta tags)
export async function renderPage(req, res) {
  let html = indexHtml()
  const meta = { title: `${business.name} — Modern Fashion Store`, description: 'Modern essentials for everyday style. Shop clothing, footwear and accessories with free shipping and easy returns.', image: null, jsonLd: null, type: 'website' }

  const m = req.path.match(/^\/product\/([a-z0-9-]+)\/?$/)
  if (m) {
    const p = await Product.findOne({ slug: m[1], isActive: true }).lean()
    if (p) {
      const img = p.images[0]
      meta.title = `${p.name} | ${business.name}`
      meta.description = p.description.slice(0, 160)
      meta.image = img?.startsWith('/') ? origin() + img : img
      meta.type = 'product'
      meta.jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: p.name,
        description: p.description,
        image: meta.image ? [meta.image] : undefined,
        sku: p.slug,
        brand: { '@type': 'Brand', name: business.name },
        aggregateRating: p.reviewCount ? { '@type': 'AggregateRating', ratingValue: p.rating, reviewCount: p.reviewCount } : undefined,
        offers: {
          '@type': 'Offer',
          url: `${origin()}/product/${p.slug}`,
          priceCurrency: 'INR',
          price: (p.priceInr / 100).toFixed(2),
          availability: 'https://schema.org/InStock',
        },
      }
    } else res.status(404)
  }

  const tags = [
    `<meta name="description" content="${esc(meta.description)}" />`,
    `<meta property="og:title" content="${esc(meta.title)}" />`,
    `<meta property="og:description" content="${esc(meta.description)}" />`,
    `<meta property="og:type" content="${meta.type}" />`,
    `<meta property="og:url" content="${esc(origin() + req.path)}" />`,
    `<link rel="canonical" href="${esc(origin() + req.path)}" />`,
    meta.image && `<meta property="og:image" content="${esc(meta.image)}" />`,
    `<meta name="twitter:card" content="${meta.image ? 'summary_large_image' : 'summary'}" />`,
    meta.jsonLd && `<script type="application/ld+json">${JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c')}</script>`,
  ]
    .filter(Boolean)
    .join('\n    ')

  html = html
    .replace(/<title>.*?<\/title>/, `<title>${esc(meta.title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, '')
    .replace('</head>', `    ${tags}\n  </head>`)
  res.type('html').set('Cache-Control', 'no-cache').send(html)
}
