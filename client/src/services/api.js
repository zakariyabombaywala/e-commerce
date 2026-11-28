// API client. Every page talks to the backend through this file.
// In development Vite proxies /api and /uploads to the Express server (see vite.config.js).
// In production set VITE_API_URL if the API lives on a different domain.
const BASE = (import.meta.env.VITE_API_URL || '') + '/api'

export class ApiError extends Error {
  constructor(status, message, fields) {
    super(message)
    this.status = status
    this.fields = fields || {}
  }
}

async function request(path, { method = 'GET', body, query, form } = {}) {
  let url = BASE + path
  if (query) {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(query)) {
      if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue
      for (const item of [].concat(v)) qs.append(k, item)
    }
    const s = qs.toString()
    if (s) url += `?${s}`
  }
  let res
  try {
    res = await fetch(url, {
      method,
      credentials: 'include', // send the httpOnly session cookie
      headers: form ? undefined : { 'Content-Type': 'application/json' },
      body: form || (body ? JSON.stringify(body) : undefined),
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is the API running?')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, data?.error || 'Something went wrong', data?.fields)
  return data
}

export const api = {
  get: (p, query) => request(p, { query }),
  post: (p, body) => request(p, { method: 'POST', body }),
  put: (p, body) => request(p, { method: 'PUT', body }),
  patch: (p, body) => request(p, { method: 'PATCH', body }),
  del: (p) => request(p, { method: 'DELETE' }),
  upload: (p, form) => request(p, { method: 'POST', form }),
}

/* ── Catalog ── */
export const getCategories = () => api.get('/categories')
export const getProducts = (params = {}) => api.get('/products', params) // → { items, total, page, limit }
export const getFacets = (category) => api.get('/products/facets', { category })
export const getProduct = (slug) => api.get(`/products/${slug}`).catch((e) => (e.status === 404 ? null : Promise.reject(e)))
export const getRelated = (slug) => api.get(`/products/${slug}/related`)
export const getProductReviews = (slug) => api.get(`/products/${slug}/reviews`)
export const postReview = (slug, body) => api.post(`/products/${slug}/reviews`, body)
export const getFeaturedReviews = () => api.get('/reviews/featured')

/* ── Auth & account ── */
export const authMe = () => api.get('/auth/me')
export const authLogin = (body) => api.post('/auth/login', body)
export const authRegister = (body) => api.post('/auth/register', body)
export const authLogout = () => api.post('/auth/logout')
export const demoLogin = (role) => api.post('/auth/demo', { role })
export const forgotPassword = (email) => api.post('/auth/forgot-password', { email })
export const resetPassword = (body) => api.post('/auth/reset-password', body)
export const updateProfile = (body) => api.patch('/account/profile', body)
export const changePassword = (body) => api.post('/account/password', body)
export const deleteAccount = (password) => api.post('/account/delete', { password })
export const getAddresses = () => api.get('/account/addresses')
export const addAddress = (body) => api.post('/account/addresses', body)
export const updateAddress = (id, body) => api.put(`/account/addresses/${id}`, body)
export const removeAddress = (id) => api.del(`/account/addresses/${id}`)

/* ── Orders ── */
export const validateCoupon = (code, itemCount) => api.post('/coupons/validate', { code, itemCount })
export const placeOrder = (body) => api.post('/orders', body)
export const startPayment = (id, email) => api.post(`/payments/${id}/start`, { email })
export const verifyRazorpay = (id, body) => api.post(`/payments/${id}/razorpay/verify`, body)
export const razorpayFailed = (id, body) => api.post(`/payments/${id}/razorpay/failed`, body)
export const confirmStripe = (id, sessionId) => api.post(`/payments/${id}/stripe/confirm`, { sessionId })
export const mockConfirm = (id, email) => api.post(`/payments/${id}/mock-confirm`, { email })
export const invoiceUrl = (id, admin = false) => `${BASE}${admin ? '/admin' : ''}/orders/${id}/invoice`
export const getOrders = () => api.get('/orders')
export const getOrder = (id) => api.get(`/orders/${id}`).catch((e) => (e.status === 404 ? null : Promise.reject(e)))
export const cancelOrder = (id) => api.post(`/orders/${id}/cancel`)
export const trackOrder = (orderId, contact) => api.post('/orders/track', { orderId, contact })

/* ── Misc ── */
export const subscribeNewsletter = (email) => api.post('/newsletter', { email })
export const sendContactMessage = (body) => api.post('/contact', body)
