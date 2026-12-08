// Cloudflare Pages Functions helper: forwards a request to the Express API on Render.
// Because the browser only ever talks to the Pages domain, the login cookie is first-party
// and there are no CORS issues. Configure in Cloudflare → Pages → Settings → Variables:
//   API_ORIGIN   = https://your-api.onrender.com
//   PROXY_SECRET = same value as PROXY_SECRET on Render (lets the API trust the visitor IP below)
export async function proxy({ request, env }) {
  const origin = (env.API_ORIGIN || '').replace(/\/$/, '')
  if (!origin) return Response.json({ error: 'API_ORIGIN is not configured (client/wrangler.jsonc vars, or Cloudflare settings)' }, { status: 500 })

  const url = new URL(request.url)
  const headers = new Headers(request.headers)
  headers.delete('host')
  headers.set('x-forwarded-host', url.host)
  headers.set('x-forwarded-proto', 'https')
  const ip = request.headers.get('cf-connecting-ip')
  if (ip && env.PROXY_SECRET) {
    headers.set('x-client-ip', ip)
    headers.set('x-proxy-secret', env.PROXY_SECRET)
  }

  try {
    const res = await fetch(origin + url.pathname + url.search, {
      method: request.method,
      headers,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
      redirect: 'manual',
    })
    return new Response(res.body, res) // keeps status and every header, including Set-Cookie
  } catch {
    return Response.json({ error: 'The store server is waking up — please try again in a few seconds.' }, { status: 503, headers: { 'Retry-After': '10' } })
  }
}
