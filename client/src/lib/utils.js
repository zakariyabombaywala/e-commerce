import { currencies } from '../config/site'

export const cn = (...c) => c.filter(Boolean).join(' ')

export function formatPrice(amount, currency = 'INR') {
  const cfg = currencies[currency]
  return new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency: cfg.code,
    maximumFractionDigits: currency === 'INR' ? 0 : 2,
    minimumFractionDigits: currency === 'INR' ? 0 : 2,
  }).format(amount)
}

export const discountPercent = (price, compareAt) =>
  compareAt && compareAt > price ? Math.round(((compareAt - price) / compareAt) * 100) : 0

export const unsplash = (id, w = 900) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`

export const sizedImage = (url, w) => (url ? imageUrl(url).replace(/([?&])w=\d+/, `$1w=${w}`) : '')

export function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

export const ORDER_STATUS = {
  pending_payment: { label: 'Awaiting payment', tone: 'warn' },
  confirmed: { label: 'Confirmed', tone: 'muted' },
  processing: { label: 'Packed', tone: 'muted' },
  shipped: { label: 'Shipped', tone: 'warn' },
  out_for_delivery: { label: 'Out for delivery', tone: 'warn' },
  delivered: { label: 'Delivered', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
  returned: { label: 'Returned', tone: 'danger' },
  refunded: { label: 'Refunded', tone: 'danger' },
}
export const PAYMENT_LABELS = { upi: 'UPI', card: 'Card', netbanking: 'Net banking', wallet: 'Wallet', cod: 'Cash on delivery' }
export const PAYMENT_STATUS = { pending: 'Pending', paid: 'Paid', cod_pending: 'Due on delivery', failed: 'Failed', refunded: 'Refunded' }

export const formatDate = (d, withTime = false) =>
  new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', ...(withTime && { hour: '2-digit', minute: '2-digit' }) })

// Uploaded images come back as /uploads/... ; prefix with the API origin when it's on another domain.
export const imageUrl = (u) => (u && u.startsWith('/uploads/') ? (import.meta.env.VITE_API_URL || '') + u : u)
