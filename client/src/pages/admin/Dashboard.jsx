import { useState } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, IndianRupee, DollarSign, PackageCheck, ShoppingBag, Users, Star, MessageSquareText } from 'lucide-react'
import { Skeleton } from '../../components/ui'
import { useAsync, usePageTitle } from '../../hooks/useAsync'
import { api } from '../../services/api'
import { cn, formatDate, formatPrice, sizedImage } from '../../lib/utils'
import { StatusBadge } from '../account/Account'
import { AdminTitle, Panel } from './AdminLayout'

export default function AdminDashboard() {
  usePageTitle('Admin · Dashboard')
  const { data: d, loading, error } = useAsync(() => api.get('/admin/dashboard'), [])
  const [chartCur, setChartCur] = useState('INR')

  if (error) return <p className="text-danger">{error.message}</p>
  if (loading || !d)
    return (
      <div className="grid gap-4 md:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
    )

  const max = Math.max(1, ...d.daily.map((x) => x[chartCur]))
  const stats = [
    { label: 'Revenue (30d) · INR', value: formatPrice(d.revenue.INR, 'INR'), icon: IndianRupee },
    { label: 'Revenue (30d) · USD', value: formatPrice(d.revenue.USD, 'USD'), icon: DollarSign },
    { label: 'Orders (30d)', value: d.orders30, icon: ShoppingBag, to: '/admin/orders' },
    { label: 'Ready to ship', value: d.toShip, icon: PackageCheck, to: '/admin/orders?status=to_ship', alert: d.toShip > 0 },
    { label: 'Customers', value: d.customers, icon: Users, to: '/admin/customers' },
    { label: 'Reviews to moderate', value: d.pendingReviews, icon: Star, to: '/admin/reviews', alert: d.pendingReviews > 0 },
    { label: 'New messages', value: d.newMessages, icon: MessageSquareText, to: '/admin/messages', alert: d.newMessages > 0 },
    { label: 'Low-stock variants', value: d.lowStock.length, icon: AlertTriangle, alert: d.lowStock.length > 0 },
  ]

  return (
    <>
      <AdminTitle title="Dashboard" text="Last 30 days at a glance" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, to, alert }) => {
          const body = (
            <>
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted">{label}</p>
                <Icon size={16} className={alert ? 'text-accent' : 'text-muted'} />
              </div>
              <p className="mt-3 text-2xl font-semibold tracking-tight">{value}</p>
            </>
          )
          return to ? (
            <Link key={label} to={to} className="rounded-2xl border border-line bg-white p-5 transition hover:border-ink">
              {body}
            </Link>
          ) : (
            <div key={label} className="rounded-2xl border border-line bg-white p-5">
              {body}
            </div>
          )
        })}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Sales · last 14 days"
          action={
            <div className="flex rounded-full bg-sand p-0.5 text-xs">
              {['INR', 'USD'].map((c) => (
                <button key={c} onClick={() => setChartCur(c)} className={cn('rounded-full px-3 py-1 font-medium', chartCur === c && 'bg-white shadow-sm')}>
                  {c}
                </button>
              ))}
            </div>
          }
        >
          <div className="flex h-56 items-end gap-1.5">
            {d.daily.map((x) => (
              <div key={x.date} className="group relative flex h-full flex-1 flex-col justify-end">
                <div className="rounded-t-md bg-ink/85 transition group-hover:bg-accent" style={{ height: `${Math.max(2, (x[chartCur] / max) * 100)}%` }} />
                <div className="pointer-events-none absolute -top-2 left-1/2 z-10 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-[11px] text-white group-hover:block">
                  {formatDate(x.date)} · {formatPrice(x[chartCur], chartCur)} · {x.orders} orders
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-muted">
            <span>{formatDate(d.daily[0].date)}</span>
            <span>Today</span>
          </div>
        </Panel>

        <Panel title="Top products (30d)">
          <ul className="space-y-3">
            {d.top.map((t, i) => (
              <li key={t.productId || i} className="flex items-center gap-3">
                <span className="w-4 text-xs text-muted">{i + 1}</span>
                <img src={sizedImage(t.image, 100)} alt="" className="size-10 rounded-lg object-cover" />
                <span className="min-w-0 flex-1 truncate text-sm">{t.name}</span>
                <span className="text-sm font-semibold">{t.units}</span>
              </li>
            ))}
            {!d.top.length && <p className="text-sm text-muted">No sales yet.</p>}
          </ul>
        </Panel>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title="Recent orders" action={<Link to="/admin/orders" className="text-xs font-semibold underline">View all</Link>} padded={false}>
          <ul className="divide-y divide-line">
            {d.recent.map((o) => (
              <li key={o.id}>
                <Link to={`/admin/orders/${o.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-paper">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      #{o.id} <span className="font-normal text-muted">· {o.address?.name}</span>
                    </p>
                    <p className="text-xs text-muted">{formatDate(o.createdAt, true)}</p>
                  </div>
                  <span className="text-sm font-medium">{formatPrice(o.total, o.currency)}</span>
                  <StatusBadge status={o.status} />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Low stock" padded={false}>
          <ul className="divide-y divide-line">
            {d.lowStock.map((v) => (
              <li key={v.id}>
                <Link to={`/admin/products/${v.productId}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-paper">
                  <span className="min-w-0">
                    <span className="block truncate">{v.name}</span>
                    <span className="text-xs text-muted">
                      {v.color} · {v.size}
                    </span>
                  </span>
                  <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', v.stock === 0 ? 'bg-red-50 text-danger' : 'bg-amber-50 text-amber-700')}>
                    {v.stock === 0 ? 'Sold out' : `${v.stock} left`}
                  </span>
                </Link>
              </li>
            ))}
            {!d.lowStock.length && <p className="p-5 text-sm text-muted">All variants are well stocked.</p>}
          </ul>
        </Panel>
      </div>
    </>
  )
}
