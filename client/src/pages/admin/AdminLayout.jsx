import { useState } from 'react'
import { Link, Navigate, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router'
import { BarChart3, Boxes, FolderTree, LogOut, Mail, Menu, MessageSquareText, Package, Star, Store, Ticket, Users, X } from 'lucide-react'
import { Toaster } from '../../components/layout/Overlays'
import { Skeleton } from '../../components/ui'
import { site } from '../../config/site'
import { useAuth } from '../../store'
import { cn } from '../../lib/utils'

const nav = [
  { to: '/admin', label: 'Dashboard', icon: BarChart3, end: true },
  { to: '/admin/orders', label: 'Orders', icon: Package },
  { to: '/admin/products', label: 'Products', icon: Boxes },
  { to: '/admin/categories', label: 'Categories', icon: FolderTree },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/coupons', label: 'Coupons', icon: Ticket },
  { to: '/admin/reviews', label: 'Reviews', icon: Star },
  { to: '/admin/messages', label: 'Messages', icon: MessageSquareText },
  { to: '/admin/subscribers', label: 'Subscribers', icon: Mail },
]

export function AdminLayout() {
  const { user, ready, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  if (!ready) return <div className="p-10"><Skeleton className="h-64" /></div>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (user.role !== 'admin')
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <h1 className="h-display text-3xl">Admins only</h1>
          <p className="mt-2 text-muted">Your account doesn't have access to the admin panel.</p>
          <Link to="/" className="mt-6 inline-block underline">Back to store</Link>
        </div>
      </div>
    )

  const sidebar = (
    <nav className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <Link to="/admin" className="h-display text-xl font-semibold tracking-[0.12em] text-white">
          {site.name} <span className="ml-1 rounded bg-white/15 px-1.5 py-0.5 align-middle font-sans text-[10px] tracking-normal">ADMIN</span>
        </Link>
        <button className="text-white/70 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X size={20} />
        </button>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              onClick={() => setOpen(false)}
              className={({ isActive }) => cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition', isActive ? 'bg-white text-ink' : 'text-white/70 hover:bg-white/10 hover:text-white')}
            >
              <Icon size={17} /> {label}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="space-y-0.5 border-t border-white/10 p-3">
        <Link to="/" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-white/70 hover:bg-white/10 hover:text-white">
          <Store size={17} /> View store
        </Link>
        <button
          onClick={async () => {
            await logout()
            navigate('/')
          }}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-white/70 hover:bg-white/10 hover:text-white"
        >
          <LogOut size={17} /> Sign out
        </button>
      </div>
    </nav>
  )

  return (
    <div className="min-h-dvh bg-[#f6f5f2]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 bg-ink lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 animate-slide-in-left bg-ink">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white/80 px-4 backdrop-blur md:px-8">
          <button className="grid size-10 place-items-center rounded-full hover:bg-sand lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>
          <p className="ml-auto text-sm text-muted">
            Signed in as <span className="font-medium text-ink">{user.name}</span>
          </p>
        </header>
        <main className="p-4 md:p-8">
          <Outlet />
        </main>
      </div>
      <Toaster side="right" />
      <ScrollRestoration />
    </div>
  )
}

export function AdminTitle({ title, text, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {text && <p className="mt-1 text-sm text-muted">{text}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  )
}

export function Panel({ title, action, children, className, padded = true }) {
  return (
    <section className={cn('rounded-2xl border border-line bg-white', className)}>
      {title && (
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-sm font-semibold">{title}</h2>
          {action}
        </div>
      )}
      <div className={padded ? 'p-5' : ''}>{children}</div>
    </section>
  )
}

// Simple responsive table: horizontal scroll on small screens
export function Table({ head, children, empty }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
          <tr>
            {head.map((h, i) => (
              <th key={i} className={cn('whitespace-nowrap px-5 py-3 font-medium', h === '' && 'w-0')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
      {empty}
    </div>
  )
}

export function SearchInput({ value, onChange, placeholder = 'Search…' }) {
  return (
    <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="field h-10 w-full py-2 sm:w-64" type="search" />
  )
}
