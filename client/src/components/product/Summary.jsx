import { useState } from 'react'
import { Tag, X } from 'lucide-react'
import { useCart } from '../../store'
import { currencies } from '../../config/site'
import { cn, formatPrice } from '../../lib/utils'

export function CouponForm() {
  const { coupon, applyCoupon, removeCoupon } = useCart()
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  if (coupon)
    return (
      <div className="flex items-center justify-between rounded-xl border border-dashed border-success/40 bg-green-50 px-4 py-3 text-sm">
        <span className="flex items-center gap-2 text-success">
          <Tag size={15} /> <strong>{coupon.code}</strong> · {coupon.label}
        </span>
        <button onClick={removeCoupon} className="text-muted hover:text-ink" aria-label="Remove coupon">
          <X size={16} />
        </button>
      </div>
    )

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        const r = await applyCoupon(code)
        setBusy(false)
        setMsg(r)
        if (r.ok) setCode('')
      }}
    >
      <div className="flex gap-2">
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Discount code" className="field py-2.5 uppercase placeholder:normal-case" aria-label="Discount code" />
        <button className="shrink-0 rounded-xl bg-ink px-5 text-sm font-medium text-white hover:bg-ink-soft disabled:opacity-40" disabled={!code.trim() || busy}>
          {busy ? '…' : 'Apply'}
        </button>
      </div>
      {msg && !msg.ok && <p className="mt-2 text-xs text-danger">{msg.message}</p>}
      <p className="mt-2 text-xs text-muted">Try WELCOME10, VESTRA20 or FREESHIP</p>
    </form>
  )
}

export function SummaryRows({ totals: t, currency, coupon, showShippingAsEstimate }) {
  const cfg = currencies[currency]
  const Row = ({ label, value, className }) => (
    <div className={cn('flex justify-between text-sm', className)}>
      <span className="text-muted">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  )
  return (
    <div className="space-y-3">
      <Row label={`Subtotal (${t.count} item${t.count === 1 ? '' : 's'})`} value={formatPrice(t.subtotal, currency)} />
      {coupon && !t.couponActive && <p className="text-xs text-amber-700">Code {coupon.code} needs at least {coupon.minItems} items.</p>}
      {t.discount > 0 && <Row label={`Discount (${coupon.code})`} value={`− ${formatPrice(t.discount, currency)}`} className="[&>span]:text-success" />}
      <Row label={showShippingAsEstimate ? 'Shipping (est.)' : 'Shipping'} value={t.shipping === 0 ? 'Free' : formatPrice(t.shipping, currency)} />
      {t.cod > 0 && <Row label="COD handling fee" value={formatPrice(t.cod, currency)} />}
      {!cfg.taxIncluded && <Row label="Estimated tax" value={formatPrice(t.tax, currency)} />}
      <div className="flex items-baseline justify-between border-t border-line pt-4">
        <span className="font-semibold">Total</span>
        <span className="text-right">
          <span className="text-xs text-muted">{cfg.code} </span>
          <span className="text-2xl font-semibold">{formatPrice(t.total, currency)}</span>
        </span>
      </div>
      {cfg.taxIncluded && <p className="text-xs text-muted">Inclusive of all taxes (GST)</p>}
    </div>
  )
}
