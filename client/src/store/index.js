import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { currencies } from '../config/site'
import * as api from '../services/api'

const lineKey = (productId, size, color) => `${productId}__${size}__${color}`

// The bag lives in the browser (localStorage). At checkout the server re-prices
// every line and checks stock, so client-side numbers are only for display.
export const useCart = create(
  persist(
    (set, get) => ({
      items: [], // { key, productId, slug, name, image, price:{INR,USD}, size, color, qty }
      coupon: null, // { code, type, value, label, minItems }
      add: (product, { size, color, qty = 1 }) => {
        const key = lineKey(product.id, size, color)
        const items = get().items
        const existing = items.find((i) => i.key === key)
        set({
          items: existing
            ? items.map((i) => (i.key === key ? { ...i, qty: Math.min(i.qty + qty, 10) } : i))
            : [
                ...items,
                { key, productId: product.id, slug: product.slug, name: product.name, image: product.images[0], price: product.price, size, color, qty },
              ],
        })
      },
      updateQty: (key, qty) =>
        set({ items: get().items.map((i) => (i.key === key ? { ...i, qty: Math.max(1, Math.min(qty, 10)) } : i)) }),
      remove: (key) => set({ items: get().items.filter((i) => i.key !== key) }),
      clear: () => set({ items: [], coupon: null }),
      applyCoupon: async (code) => {
        const count = get().items.reduce((s, i) => s + i.qty, 0)
        try {
          const coupon = await api.validateCoupon(code, count)
          set({ coupon })
          return { ok: true, message: coupon.label }
        } catch (e) {
          return { ok: false, message: e.message }
        }
      },
      removeCoupon: () => set({ coupon: null }),
    }),
    { name: 'vestra-cart' },
  ),
)

// Display totals. The server recalculates the real totals when the order is placed.
export function computeTotals(items, coupon, currency, { shippingMethod = 'standard', paymentMethod } = {}) {
  const cfg = currencies[currency]
  const count = items.reduce((s, i) => s + i.qty, 0)
  const activeCoupon = coupon && (!coupon.minItems || count >= coupon.minItems) ? coupon : null
  const subtotal = items.reduce((s, i) => s + i.price[currency] * i.qty, 0)
  const discount = activeCoupon?.type === 'percent' ? Math.round(subtotal * activeCoupon.value) / 100 : 0
  const afterDiscount = subtotal - discount
  const freeShip = activeCoupon?.type === 'shipping' || afterDiscount >= cfg.freeShippingThreshold
  let shipping = count === 0 ? 0 : freeShip ? 0 : cfg.shippingFee
  if (count && shippingMethod === 'express') shipping += cfg.expressFee
  const cod = paymentMethod === 'cod' ? cfg.codFee : 0
  const tax = cfg.taxIncluded ? 0 : Math.round(afterDiscount * cfg.taxRate * 100) / 100
  const total = afterDiscount + shipping + cod + tax
  const remainingForFree = Math.max(0, cfg.freeShippingThreshold - afterDiscount)
  return { count, subtotal, discount, shipping, cod, tax, total, freeShip, remainingForFree, couponActive: !!activeCoupon }
}

export const useWishlist = create(
  persist(
    (set, get) => ({
      ids: [],
      toggle: (id) => {
        const has = get().ids.includes(id)
        set({ ids: has ? get().ids.filter((x) => x !== id) : [...get().ids, id] })
        return !has
      },
    }),
    { name: 'vestra-wishlist' },
  ),
)

export const usePrefs = create(
  persist(
    (set) => ({
      currency: 'INR',
      cookieConsent: null, // null | 'all' | 'essential'
      setCurrency: (currency) => set({ currency }),
      setCookieConsent: (cookieConsent) => set({ cookieConsent }),
    }),
    { name: 'vestra-prefs' },
  ),
)

// Session lives in an httpOnly cookie set by the server; this store only mirrors the signed-in user.
export const useAuth = create((set) => ({
  user: null,
  ready: false,
  init: async () => {
    try {
      const { user } = await api.authMe()
      set({ user, ready: true })
    } catch {
      set({ user: null, ready: true })
    }
  },
  login: async (email, password) => {
    const { user } = await api.authLogin({ email, password })
    set({ user })
    return user
  },
  register: async (body) => {
    const { user } = await api.authRegister(body)
    set({ user })
    return user
  },
  setUser: (user) => set({ user }),
  demoLogin: async (role) => {
    const { user } = await api.demoLogin(role)
    set({ user })
    return user
  },
  logout: async () => {
    await api.authLogout().catch(() => {})
    set({ user: null })
  },
}))

// Categories (with sub-categories) are loaded once and shared by the header, shop and admin.
export const useCatalog = create((set, get) => ({
  categories: [],
  loaded: false,
  load: async (force = false) => {
    if (get().loaded && !force) return
    try {
      set({ categories: await api.getCategories(), loaded: true })
    } catch {
      /* header still renders without categories */
    }
  },
}))

let toastId = 0
export const useUI = create((set, get) => ({
  cartOpen: false,
  searchOpen: false,
  menuOpen: false,
  toasts: [],
  setCartOpen: (cartOpen) => set({ cartOpen }),
  setSearchOpen: (searchOpen) => set({ searchOpen }),
  setMenuOpen: (menuOpen) => set({ menuOpen }),
  toast: (message, type = 'success') => {
    const id = ++toastId
    set({ toasts: [...get().toasts, { id, message, type }] })
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 3500)
  },
}))

// Server info (demo mode, which gateways are live) — loaded once at startup
export const useSiteInfo = create((set) => ({
  demo: false,
  payments: null,
  load: async () => {
    try {
      const info = await api.api.get('/health')
      set({ demo: !!info.demo, payments: info.payments })
    } catch {
      /* offline — keep defaults */
    }
  },
}))
