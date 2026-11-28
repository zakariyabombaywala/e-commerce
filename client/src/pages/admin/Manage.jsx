// Admin pages: customers, categories, coupons, reviews, messages, subscribers
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, Check, Download, Pencil, Plus, Star, Trash2, X } from 'lucide-react'
import { Badge, Button, Field, Rating, Skeleton } from '../../components/ui'
import { Modal } from '../../components/layout/Overlays'
import { useAsync, usePageTitle } from '../../hooks/useAsync'
import { api } from '../../services/api'
import { useCatalog, useUI } from '../../store'
import { cn, formatDate, formatPrice, sizedImage } from '../../lib/utils'
import { StatusBadge } from '../account/Account'
import { AdminTitle, Panel, SearchInput, Table } from './AdminLayout'

const Loading = () => (
  <div className="p-5">
    <Skeleton className="h-48" />
  </div>
)

// Re-fetch helper: bump a counter to reload a list after a change
const useReload = () => {
  const [v, setV] = useState(0)
  return [v, () => setV((x) => x + 1)]
}

/* ───────────── Customers ───────────── */
export function AdminCustomers() {
  usePageTitle('Admin · Customers')
  const [q, setQ] = useState('')
  const { data, loading } = useAsync(() => api.get('/admin/customers', { q }), [q])
  return (
    <>
      <AdminTitle title="Customers" text={data ? `${data.length} accounts` : ' '} />
      <Panel padded={false}>
        <div className="border-b border-line p-4">
          <SearchInput value={q} onChange={setQ} placeholder="Name, email or phone" />
        </div>
        {loading && !data ? (
          <Loading />
        ) : (
          <Table head={['Customer', 'Joined', 'Orders', 'Spent (₹)', 'Spent ($)', 'Last order']}>
            {data?.map((c) => (
              <tr key={c.id} className="hover:bg-paper">
                <td className="px-5 py-3">
                  <Link to={`/admin/customers/${c.id}`} className="font-medium hover:underline">
                    {c.name}
                  </Link>
                  {c.role === 'admin' && <Badge tone="dark" className="ml-2">Admin</Badge>}
                  <span className="block text-xs text-muted">{c.email}</span>
                </td>
                <td className="whitespace-nowrap px-5 py-3 text-muted">{formatDate(c.createdAt)}</td>
                <td className="px-5 py-3">{c.orders}</td>
                <td className="px-5 py-3">{c.spentInr ? formatPrice(c.spentInr, 'INR') : '—'}</td>
                <td className="px-5 py-3">{c.spentUsd ? formatPrice(c.spentUsd, 'USD') : '—'}</td>
                <td className="whitespace-nowrap px-5 py-3 text-muted">{c.lastOrder ? formatDate(c.lastOrder) : '—'}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </>
  )
}

export function AdminCustomerDetail() {
  const { id } = useParams()
  const { data: c, loading } = useAsync(() => api.get(`/admin/customers/${id}`), [id])
  usePageTitle(`Admin · ${c?.name || 'Customer'}`)
  if (loading && !c) return <Skeleton className="h-96" />
  if (!c) return <p>Customer not found.</p>
  return (
    <>
      <Link to="/admin/customers" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft size={15} /> Customers
      </Link>
      <AdminTitle title={c.name} text={`Customer since ${formatDate(c.createdAt)}`} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title={`Orders (${c.orders.length})`} padded={false}>
          <Table head={['Order', 'Date', 'Total', 'Status']} empty={!c.orders.length && <p className="p-8 text-center text-sm text-muted">No orders yet.</p>}>
            {c.orders.map((o) => (
              <tr key={o.id} className="hover:bg-paper">
                <td className="px-5 py-3 font-medium">
                  <Link to={`/admin/orders/${o.id}`} className="hover:underline">
                    #{o.id}
                  </Link>
                </td>
                <td className="px-5 py-3 text-muted">{formatDate(o.createdAt)}</td>
                <td className="px-5 py-3">{formatPrice(o.total, o.currency)}</td>
                <td className="px-5 py-3">
                  <StatusBadge status={o.status} />
                </td>
              </tr>
            ))}
          </Table>
        </Panel>
        <div className="space-y-6">
          <Panel title="Contact">
            <p className="text-sm">{c.email}</p>
            <p className="text-sm text-muted">{c.phone || 'No phone'}</p>
            <p className="mt-2 text-xs text-muted">Marketing emails: {c.marketingOptIn ? 'subscribed' : 'not subscribed'}</p>
          </Panel>
          <Panel title="Addresses">
            {c.addresses.length ? (
              <ul className="space-y-3 text-sm">
                {c.addresses.map((a) => (
                  <li key={a.id}>
                    <span className="font-medium">{a.label}</span> {a.isDefault && <Badge tone="muted">Default</Badge>}
                    <p className="text-muted">
                      {a.line1}, {a.city}, {a.state} {a.pincode}, {a.country}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No saved addresses.</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  )
}

/* ───────────── Categories ───────────── */
export function AdminCategories() {
  usePageTitle('Admin · Categories')
  const [v, reload] = useReload()
  const { data, loading } = useAsync(() => api.get('/admin/categories'), [v])
  const [editing, setEditing] = useState(null)
  const reloadStore = useCatalog((s) => s.load)
  const toast = useUI((s) => s.toast)

  const done = (msg) => {
    toast(msg)
    reload()
    reloadStore(true)
  }

  return (
    <>
      <AdminTitle title="Categories" text="Top-level sections shown in the store menu">
        <Button size="sm" onClick={() => setEditing({})}>
          <Plus size={16} /> Add category
        </Button>
      </AdminTitle>
      {loading && !data ? (
        <Loading />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {data?.map((c) => (
            <div key={c.id} className="overflow-hidden rounded-2xl border border-line bg-white">
              {c.image ? <img src={sizedImage(c.image, 500)} alt="" className="aspect-[4/3] w-full object-cover" /> : <div className="aspect-[4/3] bg-sand" />}
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-xs text-muted">
                      /shop/{c.slug} · {c.productCount} products
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => setEditing(c)} className="grid size-8 place-items-center rounded-full hover:bg-sand" aria-label="Edit">
                      <Pencil size={14} />
                    </button>
                    <button
                      onClick={async () => {
                        if (!window.confirm(`Delete category "${c.name}"?`)) return
                        try {
                          await api.del(`/admin/categories/${c.id}`)
                          done('Category deleted')
                        } catch (e) {
                          toast(e.message, 'error')
                        }
                      }}
                      className="grid size-8 place-items-center rounded-full hover:bg-red-50 hover:text-danger"
                      aria-label="Delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                {c.blurb && <p className="mt-2 text-sm text-ink-soft">{c.blurb}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
      <EditModal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit category' : 'New category'}
        onSubmit={async (f) => {
          const body = { ...f, sortOrder: Number(f.sortOrder) || 0 }
          if (editing.id) await api.put(`/admin/categories/${editing.id}`, body)
          else await api.post('/admin/categories', body)
          setEditing(null)
          done('Category saved')
        }}
      >
        {(err) => (
          <>
            <Field label="Name" name="name" defaultValue={editing?.name} required error={err('name')} />
            <Field label="URL slug" name="slug" defaultValue={editing?.slug} hint="Leave blank to generate" />
            <Field label="Short description" name="blurb" defaultValue={editing?.blurb} className="sm:col-span-2" />
            <Field label="Image URL" name="image" defaultValue={editing?.image} className="sm:col-span-2" hint="Tip: upload an image in a product, then copy its URL here" />
            <Field label="Menu order" name="sortOrder" type="number" defaultValue={editing?.sortOrder ?? 0} />
          </>
        )}
      </EditModal>
    </>
  )
}

/* ───────────── Coupons ───────────── */
export function AdminCoupons() {
  usePageTitle('Admin · Coupons')
  const [v, reload] = useReload()
  const { data, loading } = useAsync(() => api.get('/admin/coupons'), [v])
  const [editing, setEditing] = useState(null)
  const toast = useUI((s) => s.toast)

  const toggle = async (c) => {
    await api.put(`/admin/coupons/${c.id}`, { ...pickCoupon(c), isActive: !c.isActive })
    reload()
  }

  return (
    <>
      <AdminTitle title="Coupons" text="Discount codes customers can apply in the bag or at checkout">
        <Button size="sm" onClick={() => setEditing({ type: 'percent', value: 10, isActive: true })}>
          <Plus size={16} /> New coupon
        </Button>
      </AdminTitle>
      <Panel padded={false}>
        {loading && !data ? (
          <Loading />
        ) : (
          <Table head={['Code', 'Discount', 'Rules', 'Used', 'Expires', 'Active', '']}>
            {data?.map((c) => (
              <tr key={c.id} className="hover:bg-paper">
                <td className="px-5 py-3">
                  <span className="rounded-md bg-sand px-2 py-1 font-mono text-xs font-semibold">{c.code}</span>
                  <span className="mt-1 block text-xs text-muted">{c.label}</span>
                </td>
                <td className="px-5 py-3">{c.type === 'percent' ? `${c.value}% off` : 'Free shipping'}</td>
                <td className="px-5 py-3 text-muted">{c.minItems ? `Min ${c.minItems} items` : '—'}</td>
                <td className="px-5 py-3">
                  {c.usedCount}
                  {c.maxUses ? ` / ${c.maxUses}` : ''}
                </td>
                <td className="whitespace-nowrap px-5 py-3 text-muted">{c.expiresAt ? formatDate(c.expiresAt) : 'Never'}</td>
                <td className="px-5 py-3">
                  <input type="checkbox" checked={c.isActive} onChange={() => toggle(c)} className="size-4 accent-ink" aria-label="Active" />
                </td>
                <td className="px-5 py-3">
                  <div className="flex gap-1">
                    <button onClick={() => setEditing(c)} className="grid size-8 place-items-center rounded-full hover:bg-sand" aria-label="Edit">
                      <Pencil size={14} />
                    </button>
                    <button
                      onClick={async () => {
                        if (!window.confirm(`Delete coupon ${c.code}?`)) return
                        await api.del(`/admin/coupons/${c.id}`)
                        toast('Coupon deleted')
                        reload()
                      }}
                      className="grid size-8 place-items-center rounded-full hover:bg-red-50 hover:text-danger"
                      aria-label="Delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <EditModal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Edit ${editing.code}` : 'New coupon'}
        onSubmit={async (f) => {
          const body = {
            code: f.code,
            label: f.label,
            type: f.type,
            value: Number(f.value) || 0,
            minItems: Number(f.minItems) || 0,
            maxUses: f.maxUses ? Number(f.maxUses) : null,
            expiresAt: f.expiresAt ? new Date(`${f.expiresAt}T23:59:59`).toISOString() : null,
            isActive: f.isActive === 'on',
          }
          if (editing.id) await api.put(`/admin/coupons/${editing.id}`, body)
          else await api.post('/admin/coupons', body)
          setEditing(null)
          toast('Coupon saved')
          reload()
        }}
      >
        {(err) => (
          <>
            <Field label="Code" name="code" defaultValue={editing?.code} required className="[&_input]:uppercase" error={err('code')} />
            <Field label="Label shown to customers" name="label" defaultValue={editing?.label} required error={err('label')} />
            <Field label="Type">
              <select name="type" defaultValue={editing?.type} className="field">
                <option value="percent">Percentage off</option>
                <option value="shipping">Free shipping</option>
              </select>
            </Field>
            <Field label="Percent off" name="value" type="number" min="0" max="90" defaultValue={editing?.value} hint="Ignored for free shipping" error={err('value')} />
            <Field label="Minimum items" name="minItems" type="number" min="0" defaultValue={editing?.minItems ?? 0} />
            <Field label="Usage limit (blank = unlimited)" name="maxUses" type="number" min="1" defaultValue={editing?.maxUses ?? ''} />
            <Field label="Expires on (optional)" name="expiresAt" type="date" defaultValue={editing?.expiresAt ? new Date(editing.expiresAt).toISOString().slice(0, 10) : ''} />
            <label className="flex items-center gap-2 self-end pb-3 text-sm">
              <input type="checkbox" name="isActive" defaultChecked={editing?.isActive ?? true} className="size-4 accent-ink" /> Active
            </label>
          </>
        )}
      </EditModal>
    </>
  )
}

const pickCoupon = (c) => ({ code: c.code, label: c.label, type: c.type, value: c.value, minItems: c.minItems, maxUses: c.maxUses, expiresAt: c.expiresAt, isActive: c.isActive })

/* ───────────── Reviews ───────────── */
export function AdminReviews() {
  usePageTitle('Admin · Reviews')
  const [status, setStatus] = useState('pending')
  const [v, reload] = useReload()
  const { data, loading } = useAsync(() => api.get('/admin/reviews', { status }), [status, v])
  const toast = useUI((s) => s.toast)
  const act = async (id, body, msg) => {
    await api.patch(`/admin/reviews/${id}`, body)
    toast(msg)
    reload()
  }

  return (
    <>
      <AdminTitle title="Reviews" text="Approve reviews before they appear on product pages" />
      <div className="mb-4 flex gap-1.5">
        {['pending', 'approved', 'rejected', ''].map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={cn('rounded-full px-3 py-1.5 text-xs font-medium capitalize', status === s ? 'bg-ink text-white' : 'bg-white hover:bg-sand')}>
            {s || 'All'}
          </button>
        ))}
      </div>
      {loading && !data ? (
        <Loading />
      ) : data?.length ? (
        <div className="space-y-3">
          {data.map((r) => (
            <div key={r.id} className="rounded-2xl border border-line bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Rating value={r.rating} />
                    <Badge tone={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'danger' : 'warn'}>{r.status}</Badge>
                    {r.verified && <Badge tone="muted">Verified buyer</Badge>}
                    {r.featured && <Badge tone="accent">Homepage</Badge>}
                  </div>
                  <p className="mt-2 font-semibold">{r.title}</p>
                  <p className="mt-1 max-w-2xl text-sm text-ink-soft">{r.body}</p>
                  <p className="mt-2 text-xs text-muted">
                    {r.name} · {formatDate(r.createdAt)} ·{' '}
                    {r.productSlug ? (
                      <Link to={`/product/${r.productSlug}`} target="_blank" className="underline">
                        {r.productName}
                      </Link>
                    ) : (
                      'Store review'
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {r.status !== 'approved' && (
                    <Button size="sm" onClick={() => act(r.id, { status: 'approved' }, 'Review approved')}>
                      <Check size={14} /> Approve
                    </Button>
                  )}
                  {r.status !== 'rejected' && (
                    <Button size="sm" variant="outline" onClick={() => act(r.id, { status: 'rejected' }, 'Review rejected')}>
                      <X size={14} /> Reject
                    </Button>
                  )}
                  {r.status === 'approved' && (
                    <Button size="sm" variant="ghost" onClick={() => act(r.id, { featured: !r.featured }, r.featured ? 'Removed from homepage' : 'Featured on homepage')}>
                      <Star size={14} /> {r.featured ? 'Unfeature' : 'Feature'}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      if (!window.confirm('Delete this review permanently?')) return
                      await api.del(`/admin/reviews/${r.id}`)
                      toast('Review deleted')
                      reload()
                    }}
                    aria-label="Delete review"
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-line bg-white p-10 text-center text-sm text-muted">No {status} reviews.</p>
      )}
    </>
  )
}

/* ───────────── Messages & subscribers ───────────── */
export function AdminMessages() {
  usePageTitle('Admin · Messages')
  const [v, reload] = useReload()
  const { data, loading } = useAsync(() => api.get('/admin/messages'), [v])
  return (
    <>
      <AdminTitle title="Messages" text="Sent from the Contact page" />
      {loading && !data ? (
        <Loading />
      ) : data?.length ? (
        <div className="space-y-3">
          {data.map((m) => (
            <div key={m.id} className={cn('rounded-2xl border bg-white p-5', m.status === 'new' ? 'border-ink' : 'border-line opacity-70')}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    {m.name} <span className="font-normal text-muted">· {m.email}</span>
                  </p>
                  <p className="text-xs text-muted">
                    {formatDate(m.createdAt, true)} · {m.topic}
                    {m.orderRef && (
                      <>
                        {' · '}
                        <Link to={`/admin/orders/${m.orderRef}`} className="underline">
                          #{m.orderRef}
                        </Link>
                      </>
                    )}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button as="a" href={`mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.topic || 'Your message'}`)}`} size="sm" variant="outline">
                    Reply
                  </Button>
                  <Button
                    size="sm"
                    variant={m.status === 'new' ? 'primary' : 'ghost'}
                    onClick={async () => {
                      await api.patch(`/admin/messages/${m.id}`, { status: m.status === 'new' ? 'resolved' : 'new' })
                      reload()
                    }}
                  >
                    {m.status === 'new' ? 'Mark resolved' : 'Reopen'}
                  </Button>
                </div>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm text-ink-soft">{m.message}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-line bg-white p-10 text-center text-sm text-muted">No messages yet.</p>
      )}
    </>
  )
}

export function AdminSubscribers() {
  usePageTitle('Admin · Subscribers')
  const { data, loading } = useAsync(() => api.get('/admin/subscribers'), [])
  const exportCsv = () => {
    const csv = 'email,subscribed_at\n' + data.map((s) => `${s.email},${new Date(s.createdAt).toISOString()}`).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = 'subscribers.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }
  return (
    <>
      <AdminTitle title="Newsletter subscribers" text={data ? `${data.length} subscribers` : ' '}>
        <Button size="sm" variant="outline" onClick={exportCsv} disabled={!data?.length}>
          <Download size={15} /> Export CSV
        </Button>
      </AdminTitle>
      <Panel padded={false}>
        {loading && !data ? (
          <Loading />
        ) : (
          <Table head={['Email', 'Subscribed']}>
            {data?.map((s) => (
              <tr key={s.id}>
                <td className="px-5 py-3">{s.email}</td>
                <td className="px-5 py-3 text-muted">{formatDate(s.createdAt, true)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </>
  )
}

/* ───────────── Shared modal form ───────────── */
function EditModal({ open, onClose, title, onSubmit, children }) {
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const err = (k) => error?.fields?.[k]
  return (
    <Modal
      open={open}
      onClose={() => {
        setError(null)
        onClose()
      }}
      title={title}
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault()
          setSaving(true)
          setError(null)
          try {
            await onSubmit(Object.fromEntries(new FormData(e.currentTarget)))
          } catch (er) {
            setError(er)
          } finally {
            setSaving(false)
          }
        }}
      >
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-danger sm:col-span-2">{error.message}</p>}
        {children(err)}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  )
}
