import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router'
import { Heart, Menu, Search, ShoppingBag, User, X, ChevronDown, Truck } from 'lucide-react'
import { currencies, site } from '../../config/site'
import { useAuth, useCart, useCatalog, usePrefs, useUI, useWishlist } from '../../store'
import { cn } from '../../lib/utils'

const nav = [
  { label: 'New In', to: '/shop?tag=new' },
  { label: 'Women', to: '/shop/women', mega: 'women' },
  { label: 'Men', to: '/shop/men', mega: 'men' },
  { label: 'Footwear', to: '/shop/footwear', mega: 'footwear' },
  { label: 'Accessories', to: '/shop/accessories', mega: 'accessories' },
  { label: 'Sale', to: '/shop?tag=sale', accent: true },
]

export function AnnouncementBar() {
  const currency = usePrefs((s) => s.currency)
  const cfg = currencies[currency]
  const msgs = [
    `Free shipping on orders over ${cfg.symbol}${cfg.freeShippingThreshold.toLocaleString()}`,
    'Easy 15-day returns & exchanges',
    'Use code WELCOME10 for 10% off your first order',
    currency === 'INR' ? 'Cash on Delivery available across India' : 'We ship to 50+ countries',
  ]
  return (
    <div className="overflow-hidden bg-ink text-[12px] text-white/90">
      <div className="flex w-max animate-marquee gap-12 py-2">
        {[...msgs, ...msgs].map((m, i) => (
          <span key={i} className="flex items-center gap-2 whitespace-nowrap">
            <Truck size={13} className="opacity-70" /> {m}
          </span>
        ))}
      </div>
    </div>
  )
}

export function CurrencySwitcher({ className }) {
  const { currency, setCurrency } = usePrefs()
  return (
    <label className={cn('relative flex items-center', className)}>
      <span className="sr-only">Currency</span>
      <select
        value={currency}
        onChange={(e) => setCurrency(e.target.value)}
        className="cursor-pointer appearance-none rounded-full border border-line bg-transparent py-1.5 pl-3 pr-7 text-xs font-medium outline-none hover:border-ink"
      >
        {Object.values(currencies).map((c) => (
          <option key={c.code} value={c.code}>
            {c.symbol} {c.code}
          </option>
        ))}
      </select>
      <ChevronDown size={12} className="pointer-events-none absolute right-2.5" />
    </label>
  )
}

export function Header() {
  const [scrolled, setScrolled] = useState(false)
  const [mega, setMega] = useState(null)
  const count = useCart((s) => s.items.reduce((n, i) => n + i.qty, 0))
  const wishCount = useWishlist((s) => s.ids.length)
  const user = useAuth((s) => s.user)
  const { setCartOpen, setSearchOpen, setMenuOpen } = useUI()
  const categories = useCatalog((s) => s.categories)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const megaCat = categories.find((c) => c.slug === mega)

  return (
    <header
      className={cn('sticky top-0 z-40 border-b transition-colors duration-300', scrolled ? 'border-line bg-paper/85 backdrop-blur-xl' : 'border-transparent bg-paper')}
      onMouseLeave={() => setMega(null)}
    >
      <div className="container-x flex h-16 items-center gap-4 md:h-[72px]">
        <button className="-ml-2 grid size-10 place-items-center rounded-full hover:bg-sand lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu">
          <Menu size={20} />
        </button>

        <Link to="/" className="h-display text-2xl font-semibold tracking-[0.12em] md:text-[26px]">
          {site.name}
        </Link>

        <nav className="ml-8 hidden items-center gap-1 lg:flex" aria-label="Main">
          {nav.map((n) => (
            <NavLink
              key={n.label}
              to={n.to}
              onMouseEnter={() => setMega(n.mega || null)}
              className={({ isActive }) =>
                cn('rounded-full px-3.5 py-2 text-sm font-medium transition hover:bg-sand', n.accent && 'text-accent', isActive && !n.to.includes('?') && 'bg-sand')
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1">
          <CurrencySwitcher className="mr-1 hidden md:flex" />
          <IconBtn label="Search" onClick={() => setSearchOpen(true)}>
            <Search size={19} />
          </IconBtn>
          {user?.role === 'admin' && (
            <Link to="/admin" className="mr-1 hidden rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-white hover:bg-ink-soft md:block">
              Admin
            </Link>
          )}
          <IconBtn as={Link} to={user ? '/account' : '/login'} label="Account" className="hidden sm:grid">
            <User size={19} />
          </IconBtn>
          <IconBtn as={Link} to="/wishlist" label="Wishlist" count={wishCount} className="hidden sm:grid">
            <Heart size={19} />
          </IconBtn>
          <IconBtn label="Open bag" onClick={() => setCartOpen(true)} count={count}>
            <ShoppingBag size={19} />
          </IconBtn>
        </div>
      </div>

      {/* Mega menu */}
      {megaCat && (
        <div className="absolute inset-x-0 top-full hidden animate-fade-in border-b border-line bg-paper shadow-xl shadow-black/5 lg:block">
          <div className="container-x grid grid-cols-12 gap-8 py-10">
            <div className="col-span-3">
              <p className="eyebrow mb-4">Shop {megaCat.name}</p>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link to={`/shop/${megaCat.slug}`} onClick={() => setMega(null)} className="font-semibold hover:text-accent">
                    View all
                  </Link>
                </li>
                {megaCat.subcategories.map((s) => (
                  <li key={s}>
                    <Link to={`/shop/${megaCat.slug}?sub=${encodeURIComponent(s)}`} onClick={() => setMega(null)} className="text-ink-soft hover:text-accent">
                      {s}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className="col-span-3">
              <p className="eyebrow mb-4">Featured</p>
              <ul className="space-y-2.5 text-sm text-ink-soft">
                <li><Link to="/shop?tag=new" onClick={() => setMega(null)} className="hover:text-accent">New arrivals</Link></li>
                <li><Link to="/shop?tag=bestseller" onClick={() => setMega(null)} className="hover:text-accent">Bestsellers</Link></li>
                <li><Link to="/shop?tag=sale" onClick={() => setMega(null)} className="hover:text-accent">On sale</Link></li>
                <li><Link to="/size-guide" onClick={() => setMega(null)} className="hover:text-accent">Size guide</Link></li>
              </ul>
            </div>
            <Link to={`/shop/${megaCat.slug}`} onClick={() => setMega(null)} className="group relative col-span-6 overflow-hidden rounded-2xl">
              <img src={megaCat.image} alt="" className="h-64 w-full object-cover transition duration-700 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
              <div className="absolute bottom-5 left-6 text-white">
                <p className="h-display text-3xl">{megaCat.name}</p>
                <p className="text-sm text-white/80">{megaCat.blurb}</p>
              </div>
            </Link>
          </div>
        </div>
      )}
    </header>
  )
}

function IconBtn({ as: Comp = 'button', label, count, className, children, ...props }) {
  return (
    <Comp aria-label={label} className={cn('relative grid size-10 place-items-center rounded-full transition hover:bg-sand', className)} {...props}>
      {children}
      {count > 0 && (
        <span className="absolute right-0.5 top-0.5 grid min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[10px] font-bold leading-[18px] text-white">
          {count}
        </span>
      )}
    </Comp>
  )
}

export function MobileMenu() {
  const { menuOpen, setMenuOpen } = useUI()
  const user = useAuth((s) => s.user)
  if (!menuOpen) return null
  const close = () => setMenuOpen(false)
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div className="absolute inset-0 animate-fade-in bg-black/40" onClick={close} />
      <aside className="absolute inset-y-0 left-0 flex w-[86%] max-w-sm animate-slide-in-left flex-col bg-paper">
        <div className="flex h-16 items-center justify-between border-b border-line px-5">
          <span className="h-display text-xl tracking-[0.12em]">{site.name}</span>
          <button onClick={close} className="grid size-10 place-items-center rounded-full hover:bg-sand" aria-label="Close menu">
            <X size={20} />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-5 py-6">
          <ul className="space-y-1">
            {nav.map((n) => (
              <li key={n.label}>
                <Link to={n.to} onClick={close} className={cn('block rounded-xl px-3 py-3 text-lg font-medium hover:bg-sand', n.accent && 'text-accent')}>
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-6 space-y-1 border-t border-line pt-6 text-sm">
            <Link to={user ? '/account' : '/login'} onClick={close} className="block rounded-lg px-3 py-2.5 hover:bg-sand">
              {user ? 'My account' : 'Sign in / Register'}
            </Link>
            {user?.role === 'admin' && (
              <Link to="/admin" onClick={close} className="block rounded-lg px-3 py-2.5 font-semibold hover:bg-sand">Admin panel</Link>
            )}
            <Link to="/wishlist" onClick={close} className="block rounded-lg px-3 py-2.5 hover:bg-sand">Wishlist</Link>
            <Link to="/track-order" onClick={close} className="block rounded-lg px-3 py-2.5 hover:bg-sand">Track order</Link>
            <Link to="/contact" onClick={close} className="block rounded-lg px-3 py-2.5 hover:bg-sand">Help & contact</Link>
          </div>
        </nav>
        <div className="flex items-center justify-between border-t border-line p-5">
          <span className="text-sm text-muted">Currency</span>
          <CurrencySwitcher />
        </div>
      </aside>
    </div>
  )
}
