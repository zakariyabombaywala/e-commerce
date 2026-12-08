// Product pages: serve the normal app, but with the product's title, description, Open Graph
// image and Product JSON-LD in the HTML — so Google and WhatsApp/Instagram/X link previews
// show real product info without running JavaScript.
const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export async function onRequestGet({ request, env, params }) {
  const url = new URL(request.url)
  const page = await env.ASSETS.fetch(new URL('/', url)) // the built index.html
  const origin = (env.API_ORIGIN || '').replace(/\/$/, '')
  if (!origin) return page

  let p
  try {
    // Short timeout: if the free API is asleep, show the page immediately without the extra tags
    const res = await fetch(`${origin}/api/products/${encodeURIComponent(params.slug)}`, { signal: AbortSignal.timeout(2500), cf: { cacheTtl: 300 } })
    if (res.ok) p = await res.json()
  } catch {
    /* API asleep or unreachable */
  }
  if (!p) return page

  const store = env.STORE_NAME || 'VESTRA'
  const title = `${p.name} | ${store}`
  const description = (p.description || '').slice(0, 160)
  const image = p.images?.[0]?.startsWith('/') ? url.origin + p.images[0] : p.images?.[0]
  const canonical = `${url.origin}/product/${p.slug}`
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: p.description,
    image: image ? [image] : undefined,
    sku: p.slug,
    brand: { '@type': 'Brand', name: store },
    aggregateRating: p.reviewCount ? { '@type': 'AggregateRating', ratingValue: p.rating, reviewCount: p.reviewCount } : undefined,
    offers: { '@type': 'Offer', url: canonical, priceCurrency: 'INR', price: p.price?.INR, availability: p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
  }
  const tags = [
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:type" content="product" />`,
    `<meta property="og:url" content="${esc(canonical)}" />`,
    image && `<meta property="og:image" content="${esc(image)}" />`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`,
    `<link rel="canonical" href="${esc(canonical)}" />`,
    `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`,
  ]
    .filter(Boolean)
    .join('\n    ')

  const html = new HTMLRewriter()
    .on('title', { element: (e) => e.setInnerContent(title) })
    .on('meta[name="description"]', { element: (e) => e.setAttribute('content', description) })
    .on('head', { element: (e) => e.append(tags, { html: true }) })
    .transform(page)
  return new Response(html.body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } })
}
