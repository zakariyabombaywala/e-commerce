import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ArrowLeft, ChevronLeft, ChevronRight, Copy, FileText, Printer, RotateCcw } from 'lucide-react'
import { Button, Field, Skeleton } from '../../components/ui'
import { useAsync, usePageTitle } from '../../hooks/useAsync'
import { api, invoiceUrl } from '../../services/api'
import { useUI } from '../../store'
import { ORDER_STATUS, PAYMENT_LABELS, PAYMENT_STATUS, cn, formatDate, formatPrice, sizedImage } from '../../lib/utils'
import { StatusBadge } from '../account/Account'
import { AdminTitle, Panel, SearchInput, Table } from './AdminLayout'

const FILTERS = [
  ['', 'All'],
  ['to_ship', 'To ship'],
  ['pending_payment', 'Awaiting payment'],
  ['shipped', 'Shipped'],
  ['delivered', 'Delivered'],
  ['cancelled', 'Cancelled'],
]

export function AdminOrders() {
  usePageTitle('Admin · Orders')
  const [params, setParams] = useSearchParams()
  const status = params.get('status') || ''
  const page = Number(params.get('page')) || 1
  const [q, setQ] = useState('')
  const { data, loading } = useAsync(() => api.get('/admin/orders', { status, q, page }), [status, q, page])
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1
  const go = (patch) => setParams({ ...Object.fromEntries(params), ...patch })

  return (
    <>
      <AdminTitle title="Orders" text={data ? `${data.total} orders` : ' '} />
      <Panel padded={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {FILTERS.map(([v, l]) => (
              <button key={v} onClick={() => go({ status: v, page: 1 })} className={cn('shrink-0 rounded-full px-3 py-1.5 text-xs font-medium', status === v ? 'bg-ink text-white' : 'bg-sand hover:bg-line')}>
                {l}
              </button>
            ))}
          </div>
          <div className="ml-auto w-full sm:w-auto">
            <SearchInput value={q} onChange={setQ} placeholder="Order #, name, email, phone" />
          </div>
        </div>
        {loading && !data ? (
          <div className="p-5">
            <Skeleton className="h-64" />
          </div>
        ) : (
          <Table head={['Order', 'Date', 'Customer', 'Items', 'Payment', 'Total', 'Status']} empty={data?.items.length === 0 && <p className="p-8 text-center text-sm text-muted">No orders found.</p>}>
            {data?.items.map((o) => (
              <tr key={o.id} className="hover:bg-paper">
                <td className="px-5 py-3 font-medium">
                  <Link to={`/admin/orders/${o.id}`} className="hover:underline">
                    #{o.id}
                  </Link>
                </td>
                <td className="whitespace-nowrap px-5 py-3 text-muted">{formatDate(o.createdAt, true)}</td>
                <td className="px-5 py-3">
                  {o.customer}
                  <span className="block text-xs text-muted">{o.email}</span>
                </td>
                <td className="px-5 py-3">{o.items}</td>
                <td className="whitespace-nowrap px-5 py-3">
                  {PAYMENT_LABELS[o.paymentMethod]}
                  <span className={cn('block text-xs', o.paymentStatus === 'paid' ? 'text-success' : 'text-muted')}>{PAYMENT_STATUS[o.paymentStatus]}</span>
                </td>
                <td className="whitespace-nowrap px-5 py-3 font-medium">{formatPrice(o.total, o.currency)}</td>
                <td className="px-5 py-3">
                  <StatusBadge status={o.status} />
                </td>
              </tr>
            ))}
          </Table>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-end gap-2 border-t border-line p-3 text-sm">
            <span className="mr-2 text-muted">
              Page {page} of {pages}
            </span>
            <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => go({ page: page - 1 })} aria-label="Previous page">
              <ChevronLeft size={16} />
            </Button>
            <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => go({ page: page + 1 })} aria-label="Next page">
              <ChevronRight size={16} />
            </Button>
          </div>
        )}
      </Panel>
    </>
  )
}

function RefundForm({ order, onDone }) {
  const toast = useUI((s) => s.toast)
  const remaining = Math.round((order.total - (order.refunded || 0)) * 100) / 100
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState(remaining)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  if (!open)
    return (
      <Button size="sm" variant="outline" className="mt-3" onClick={() => setOpen(true)}>
        <RotateCcw size={14} /> Refund…
      </Button>
    )
  return (
    <form
      className="mt-4 space-y-3 rounded-xl bg-paper p-3"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!window.confirm(`Refund ${formatPrice(amount, order.currency)} to the customer's ${PAYMENT_LABELS[order.paymentMethod]}? This cannot be undone.`)) return
        setBusy(true)
        try {
          await api.post(`/admin/orders/${order.id}/refund`, { amount: Number(amount), reason: reason || undefined })
          toast('Refund issued')
          setOpen(false)
          onDone()
        } catch (err) {
          toast(err.message, 'error')
        } finally {
          setBusy(false)
        }
      }}
    >
      <Field label={`Amount (${order.currency}) · max ${formatPrice(remaining, order.currency)}`} type="number" min="0.01" max={remaining} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
      <Field label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Return, damaged item…" />
      <div className="flex gap-2">
        <Button size="sm" type="submit" loading={busy} className="bg-danger hover:bg-danger/90">
          Issue refund
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

// What an admin can move an order to next
const NEXT = {
  pending_payment: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'shipped', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['out_for_delivery', 'delivered', 'returned'],
  out_for_delivery: ['delivered', 'returned'],
  delivered: ['returned', 'refunded'],
  returned: ['refunded'],
  cancelled: [],
  refunded: [],
}

export function AdminOrderDetail() {
  const { id } = useParams()
  usePageTitle(`Admin · Order #${id}`)
  const toast = useUI((s) => s.toast)
  const [version, setVersion] = useState(0)
  const { data: o, loading } = useAsync(() => api.get(`/admin/orders/${id}`), [id, version])
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)

  if (loading && !o) return <Skeleton className="h-96" />
  if (!o) return <p>Order not found.</p>
  const f = form || { status: o.status, courier: o.courier || '', awb: o.awb || '', note: '', notifyCustomer: true }
  const setF = (k, v) => setForm({ ...f, [k]: v })

  const save = async () => {
    setSaving(true)
    try {
      await api.patch(`/admin/orders/${o.id}`, { status: f.status, courier: f.courier || null, awb: f.awb || null, note: f.note || undefined, notifyCustomer: f.notifyCustomer })
      toast('Order updated')
      setForm(null)
      setVersion((v) => v + 1)
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setSaving(false)
    }
  }
  const markPaid = async () => {
    await api.patch(`/admin/orders/${o.id}`, { paymentStatus: 'paid', note: 'Payment marked as received' })
    toast('Marked as paid')
    setVersion((v) => v + 1)
  }
  const a = o.address
  const addressText = [a.name, a.line1, a.line2, `${a.city}, ${a.state} ${a.pincode}`, a.country, a.phone].filter(Boolean).join('\n')

  return (
    <>
      <Link to="/admin/orders" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft size={15} /> Orders
      </Link>
      <AdminTitle title={`Order #${o.id}`} text={`${formatDate(o.createdAt, true)} · ${o.currency}`}>
        <StatusBadge status={o.status} />
        <Button size="sm" variant="ghost" onClick={() => window.print()}>
          <Printer size={15} /> Print
        </Button>
      </AdminTitle>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title={`Items (${o.items.reduce((n, i) => n + i.qty, 0)})`} padded={false}>
            <ul className="divide-y divide-line">
              {o.items.map((i) => (
                <li key={i.id} className="flex items-center gap-4 px-5 py-3">
                  <img src={sizedImage(i.image, 120)} alt="" className="h-16 w-12 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1 text-sm">
                    {i.productId ? (
                      <Link to={`/admin/products/${i.productId}`} className="font-medium hover:underline">
                        {i.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{i.name}</span>
                    )}
                    <p className="text-xs text-muted">
                      {i.color} · {i.size}
                    </p>
                  </div>
                  <span className="text-sm text-muted">
                    {formatPrice(i.unitPrice, o.currency)} × {i.qty}
                  </span>
                  <span className="w-24 text-right text-sm font-medium">{formatPrice(i.unitPrice * i.qty, o.currency)}</span>
                </li>
              ))}
            </ul>
            <div className="space-y-1.5 border-t border-line px-5 py-4 text-sm">
              {[
                ['Subtotal', o.totals.subtotal],
                o.totals.discount > 0 && [`Discount (${o.couponCode})`, -o.totals.discount],
                ['Shipping', o.totals.shipping, o.shippingMethod],
                o.totals.codFee > 0 && ['COD fee', o.totals.codFee],
                o.totals.tax > 0 && ['Tax', o.totals.tax],
              ]
                .filter(Boolean)
                .map(([l, v, extra]) => (
                  <div key={l} className="flex justify-between text-muted">
                    <span>
                      {l} {extra && <span className="capitalize">({extra})</span>}
                    </span>
                    <span>{v === 0 ? 'Free' : (v < 0 ? '− ' : '') + formatPrice(Math.abs(v), o.currency)}</span>
                  </div>
                ))}
              <div className="flex justify-between pt-1 text-base font-semibold">
                <span>Total</span>
                <span>{formatPrice(o.total, o.currency)}</span>
              </div>
            </div>
          </Panel>

          <Panel title="Update fulfilment">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Status">
                <select className="field" value={f.status} onChange={(e) => setF('status', e.target.value)}>
                  <option value={o.status}>{ORDER_STATUS[o.status].label} (current)</option>
                  {NEXT[o.status].map((s) => (
                    <option key={s} value={s}>
                      → {ORDER_STATUS[s].label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Courier" value={f.courier} onChange={(e) => setF('courier', e.target.value)} placeholder="Delhivery, Blue Dart, DHL…" />
              <Field label="Tracking number (AWB)" value={f.awb} onChange={(e) => setF('awb', e.target.value)} />
              <Field label="Internal / customer note (optional)" className="sm:col-span-3" value={f.note} onChange={(e) => setF('note', e.target.value)} />
            </div>
            {['cancelled', 'returned'].includes(f.status) && f.status !== o.status && (
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Items will be returned to stock. If the customer paid online, issue the refund from the Payment panel.</p>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={f.notifyCustomer} onChange={(e) => setF('notifyCustomer', e.target.checked)} className="size-4 accent-ink" /> Email the customer about this update
              </label>
              <Button size="sm" onClick={save} loading={saving} disabled={!form}>
                Save update
              </Button>
            </div>
          </Panel>

          <Panel title="Timeline">
            <ol className="relative space-y-4 border-l border-line pl-5">
              {[...o.events].reverse().map((e, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[25px] top-1 size-2.5 rounded-full bg-ink ring-4 ring-white" />
                  <p className="text-sm font-medium">{ORDER_STATUS[e.status]?.label || e.status}</p>
                  {e.note && <p className="text-sm text-ink-soft">{e.note}</p>}
                  <p className="text-xs text-muted">{formatDate(e.at, true)}</p>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Customer">
            {o.customer ? (
              <Link to={`/admin/customers/${o.customer.id}`} className="font-medium hover:underline">
                {o.customer.name}
              </Link>
            ) : (
              <p className="font-medium">
                {a.name} <span className="text-xs font-normal text-muted">(guest)</span>
              </p>
            )}
            <p className="mt-1 text-sm text-muted">{o.email}</p>
            <p className="text-sm text-muted">{o.phone}</p>
          </Panel>
          <Panel
            title="Shipping address"
            action={
              <button
                onClick={() => {
                  navigator.clipboard.writeText(addressText)
                  toast('Address copied')
                }}
                className="text-muted hover:text-ink"
                aria-label="Copy address"
              >
                <Copy size={15} />
              </button>
            }
          >
            <p className="whitespace-pre-line text-sm text-ink-soft">{addressText}</p>
            {o.gstin && <p className="mt-3 text-xs">GSTIN: {o.gstin}</p>}
          </Panel>
          <Panel title="Payment">
            <p className="text-sm">
              {PAYMENT_LABELS[o.paymentMethod]}
              {o.gateway && o.gateway !== 'cod' && <span className="text-muted"> · via {o.gateway === 'mock' ? 'test mode' : o.gateway}</span>}
            </p>
            <p className={cn('text-sm', o.paymentStatus === 'paid' ? 'text-success' : 'text-muted')}>{PAYMENT_STATUS[o.paymentStatus]}</p>
            {o.paidAt && <p className="text-xs text-muted">Paid {formatDate(o.paidAt, true)}</p>}
            {o.paymentRef && <p className="mt-2 break-all font-mono text-xs text-muted">{o.paymentRef}</p>}
            {o.refunded > 0 && (
              <p className="mt-2 text-sm text-accent">
                Refunded {formatPrice(o.refunded, o.currency)} of {formatPrice(o.total, o.currency)}
              </p>
            )}
            {o.paymentStatus === 'cod_pending' && (
              <Button size="sm" variant="outline" className="mt-3" onClick={markPaid}>
                Mark cash received
              </Button>
            )}
            {o.paymentStatus === 'paid' && o.gateway !== 'cod' && <RefundForm order={o} onDone={() => setVersion((v) => v + 1)} />}
          </Panel>
          <Panel title="GST invoice">
            {o.invoiceNumber && <p className="mb-2 font-mono text-sm">{o.invoiceNumber}</p>}
            {['paid', 'refunded'].includes(o.paymentStatus) || (o.paymentMethod === 'cod' && ['shipped', 'out_for_delivery', 'delivered', 'returned'].includes(o.status)) ? (
              <Button
                as="a"
                href={invoiceUrl(o.id, true)}
                size="sm"
                variant="outline"
                onClick={() => setTimeout(() => setVersion((v) => v + 1), 1500)} // shows the newly issued number
              >
                <FileText size={15} /> {o.invoiceNumber ? 'Download invoice' : 'Issue & download invoice'}
              </Button>
            ) : (
              <p className="text-sm text-muted">{o.paymentMethod === 'cod' ? 'Available once the order ships.' : 'Available once payment is received.'}</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  )
}
