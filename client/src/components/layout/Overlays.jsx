import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { CheckCircle2, Cookie, Search, ShoppingBag, Trash2, X, AlertCircle } from 'lucide-react'
import { Button, QuantitySelector } from '../ui'
import { computeTotals, useCart, usePrefs, useUI } from '../../store'
import { getProducts } from '../../services/api'
import { currencies } from '../../config/site'
import { cn, formatPrice, sizedImage } from '../../lib/utils'

function useLockScroll(locked) {
  useEffect(() => {
    if (!locked) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [locked])
}

function useEscape(onEscape, active) {
  useEffect(() => {
    if (!active) return
    const h = (e) => e.key === 'Escape' && onEscape()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [active, onEscape])
}

export function FreeShippingBar({ remaining, currency }) {
  const cfg = currencies[currency]
  const pct = Math.min(100, ((cfg.freeShippingThreshold - remaining) / cfg.freeShippingThreshold) * 100)
  return (
    <div>
      <p className="text-xs text-ink-soft">
        {remaining > 0 ? (
          <>
            You're <strong className="text-ink">{formatPrice(remaining, currency)}</strong> away from free shipping
          </>
        ) : (
          <span className="font-medium text-success">🎉 You've unlocked free shipping</span>
        )}
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export function CartDrawer() {
  const { cartOpen, setCartOpen } = useUI()
  const { items, coupon, updateQty, remove } = useCart()
  const currency = usePrefs((s) => s.currency)
  const t = computeTotals(items, coupon, currency)
  const navigate = useNavigate()
  const close = () => setCartOpen(false)
  useLockScroll(cartOpen)
  useEscape(close, cartOpen)
  if (!cartOpen) return null

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Shopping bag">
      <div className="absolute inset-0 animate-fade-in bg-black/40" onClick={close} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-md animate-slide-in-right flex-col bg-paper shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-6 py-5">
          <h2 className="text-lg font-semibold">
            Your bag <span className="text-muted">({t.count})</span>
          </h2>
          <button onClick={close} className="grid size-10 place-items-center rounded-full hover:bg-sand" aria-label="Close bag">
            <X size={20} />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="mb-4 grid size-16 place-items-center rounded-full bg-sand">
              <ShoppingBag size={26} />
            </div>
            <p className="h-display text-2xl">Your bag is empty</p>
            <p className="mt-2 text-sm text-muted">Looks like you haven't added anything yet.</p>
            <Button className="mt-6" onClick={() => { close(); navigate('/shop') }}>
              Start shopping
            </Button>
          </div>
        ) : (
          <>
            <div className="border-b border-line px-6 py-4">
              <FreeShippingBar remaining={t.remainingForFree} currency={currency} />
            </div>
            <ul className="flex-1 divide-y divide-line overflow-y-auto px-6">
              {items.map((i) => (
                <li key={i.key} className="flex gap-4 py-5">
                  <Link to={`/product/${i.slug}`} onClick={close} className="shrink-0">
                    <img src={sizedImage(i.image, 200)} alt={i.name} className="h-28 w-22 rounded-xl object-cover" />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex justify-between gap-2">
                      <Link to={`/product/${i.slug}`} onClick={close} className="text-sm font-medium leading-snug hover:underline">
                        {i.name}
                      </Link>
                      <span className="text-sm font-semibold">{formatPrice(i.price[currency] * i.qty, currency)}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {i.color} · {i.size}
                    </p>
                    <div className="mt-auto flex items-center justify-between pt-3">
                      <QuantitySelector size="sm" value={i.qty} onChange={(q) => updateQty(i.key, q)} />
                      <button onClick={() => remove(i.key)} className="grid size-9 place-items-center rounded-full text-muted hover:bg-sand hover:text-danger" aria-label={`Remove ${i.name}`}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="space-y-4 border-t border-line bg-white px-6 py-5">
              <div className="flex justify-between text-sm">
                <span className="text-muted">Subtotal</span>
                <span className="font-semibold">{formatPrice(t.subtotal, currency)}</span>
              </div>
              <p className="text-xs text-muted">Shipping, taxes & discounts calculated at checkout.</p>
              <div className="grid grid-cols-2 gap-3">
                <Button variant="outline" onClick={() => { close(); navigate('/cart') }}>
                  View bag
                </Button>
                <Button onClick={() => { close(); navigate('/checkout') }}>Checkout</Button>
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  )
}

export function SearchOverlay() {
  const { searchOpen, setSearchOpen } = useUI()
  const currency = usePrefs((s) => s.currency)
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const inputRef = useRef(null)
  const close = () => {
    setSearchOpen(false)
    setQ('')
  }
  useLockScroll(searchOpen)
  useEscape(close, searchOpen)
  useEffect(() => {
    if (searchOpen) setTimeout(() => inputRef.current?.focus(), 50)
  }, [searchOpen])

  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  // Debounced live search against the API
  useEffect(() => {
    const s = q.trim()
    if (!s) return setResults([])
    setSearching(true)
    const t = setTimeout(() => {
      getProducts({ q: s, limit: 6 })
        .then((r) => setResults(r.items))
        .catch(() => setResults([]))
        .finally(() => setSearching(false))
    }, 250)
    return () => clearTimeout(t)
  }, [q])

  if (!searchOpen) return null
  const submit = (e) => {
    e.preventDefault()
    if (!q.trim()) return
    navigate(`/shop?q=${encodeURIComponent(q.trim())}`)
    close()
  }
  const popular = ['Hoodie', 'Sneakers', 'Dress', 'Jeans', 'Watch', 'Jacket']

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Search">
      <div className="absolute inset-0 animate-fade-in bg-black/40" onClick={close} />
      <div className="relative animate-slide-up bg-paper shadow-2xl">
        <div className="container-x py-6">
          <form onSubmit={submit} className="flex items-center gap-3 border-b-2 border-ink pb-3">
            <Search size={22} />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search for products, categories…"
              className="flex-1 bg-transparent text-xl outline-none placeholder:text-muted/60 md:text-2xl"
            />
            <button type="button" onClick={close} className="grid size-10 place-items-center rounded-full hover:bg-sand" aria-label="Close search">
              <X size={20} />
            </button>
          </form>
          {!q && (
            <div className="py-6">
              <p className="eyebrow mb-3">Popular searches</p>
              <div className="flex flex-wrap gap-2">
                {popular.map((p) => (
                  <button key={p} onClick={() => setQ(p)} className="rounded-full border border-line px-4 py-2 text-sm hover:border-ink">
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}
          {q && (
            <div className="py-6">
              {searching && results.length === 0 ? (
                <p className="text-sm text-muted">Searching…</p>
              ) : results.length === 0 ? (
                <p className="text-sm text-muted">No products found for “{q}”.</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                    {results.map((p) => (
                      <Link key={p.id} to={`/product/${p.slug}`} onClick={close} className="group">
                        <img src={sizedImage(p.images[0], 300)} alt={p.name} className="aspect-[3/4] w-full rounded-xl object-cover" />
                        <p className="mt-2 text-sm font-medium group-hover:underline">{p.name}</p>
                        <p className="text-xs text-muted">{formatPrice(p.price[currency], currency)}</p>
                      </Link>
                    ))}
                  </div>
                  <button onClick={submit} className="mt-6 text-sm font-semibold underline underline-offset-4">
                    See all results for “{q}”
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function Toaster({ side = 'left' }) {
  const toasts = useUI((s) => s.toasts)
  return (
    <div
      className={cn(
        'pointer-events-none fixed bottom-24 left-1/2 z-[60] flex w-full max-w-sm -translate-x-1/2 flex-col gap-2 px-4 lg:bottom-6 lg:translate-x-0',
        side === 'right' ? 'lg:left-auto lg:right-6' : 'lg:left-6',
      )}
    >
      {toasts.map((t) => (
        <div key={t.id} className="flex animate-slide-up items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-sm text-white shadow-2xl">
          {t.type === 'error' ? <AlertCircle size={18} className="text-red-300" /> : <CheckCircle2 size={18} className="text-green-300" />}
          {t.message}
        </div>
      ))}
    </div>
  )
}

export function CookieBanner() {
  const { cookieConsent, setCookieConsent } = usePrefs()
  if (cookieConsent) return null
  return (
    <div className="fixed inset-x-4 bottom-4 z-50 animate-slide-up md:left-auto md:right-6 md:max-w-md">
      <div className="card p-5 shadow-2xl">
        <div className="flex gap-3">
          <Cookie size={22} className="mt-0.5 shrink-0 text-accent" />
          <div>
            <p className="font-semibold">We value your privacy</p>
            <p className="mt-1 text-sm text-muted">
              We use essential cookies to run the store, and optional cookies for analytics and personalised offers. See our{' '}
              <Link to="/cookie-policy" className="underline">
                Cookie Policy
              </Link>
              .
            </p>
          </div>
        </div>
        <div className="mt-4 flex gap-2">
          <Button size="sm" variant="outline" className="flex-1" onClick={() => setCookieConsent('essential')}>
            Essential only
          </Button>
          <Button size="sm" className="flex-1" onClick={() => setCookieConsent('all')}>
            Accept all
          </Button>
        </div>
      </div>
    </div>
  )
}

export function Modal({ open, onClose, title, children, className }) {
  useLockScroll(open)
  useEscape(onClose, open)
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 animate-fade-in bg-black/40" onClick={onClose} />
      <div className={cn('relative max-h-[90vh] w-full max-w-2xl animate-slide-up overflow-y-auto rounded-3xl bg-paper p-6 shadow-2xl md:p-8', className)}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="h-display text-2xl">{title}</h2>
          <button onClick={onClose} className="grid size-10 place-items-center rounded-full hover:bg-sand" aria-label="Close">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
