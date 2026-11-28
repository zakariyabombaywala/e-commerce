import { useEffect } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router'
import { CheckCircle2, Mail, Package, Truck } from 'lucide-react'
import { ButtonLink, Skeleton } from '../components/ui'
import { useAsync, usePageTitle } from '../hooks/useAsync'
import { confirmStripe, getOrder } from '../services/api'
import { useAuth, useCart } from '../store'
import { PAYMENT_LABELS, PAYMENT_STATUS, formatPrice, sizedImage } from '../lib/utils'

export default function OrderSuccess() {
  usePageTitle('Order confirmed')
  const { id } = useParams()
  const { state } = useLocation()
  const user = useAuth((s) => s.user)
  const clearCart = useCart((s) => s.clear)
  const [params] = useSearchParams()
  const sessionId = params.get('session_id') // set when Stripe redirects back
  // Stripe return → confirm with our server. Refresh → signed-in shoppers reload from the API.
  const fetched = useAsync(() => {
    if (sessionId) return confirmStripe(id, sessionId)
    if (state?.order || !user) return Promise.resolve(null)
    return getOrder(id).catch(() => null)
  }, [id, user?.id, sessionId])
  const order = state?.order || fetched.data
  const paid = order && order.paymentStatus !== 'pending' && order.paymentStatus !== 'failed'

  useEffect(() => {
    if (sessionId && fetched.data?.paymentStatus === 'paid') {
      clearCart()
      try {
        sessionStorage.removeItem('vestra-checkout')
      } catch {
        /* ignore */
      }
    }
  }, [sessionId, fetched.data, clearCart])

  if (sessionId && fetched.loading) return <div className="container-x max-w-3xl py-24"><Skeleton className="h-64" /></div>
  if (sessionId && fetched.error)
    return (
      <div className="container-x max-w-xl py-24 text-center">
        <h1 className="h-display text-3xl">We couldn't confirm your payment yet</h1>
        <p className="mt-3 text-muted">{fetched.error.message} If money was deducted, your order will be confirmed automatically within a few minutes and you'll get an email.</p>
        <ButtonLink to="/track-order" className="mt-8">Track your order</ButtonLink>
      </div>
    )
  const eta = new Date()
  eta.setDate(eta.getDate() + (order?.currency === 'USD' ? 9 : 5))
  const firstName = order?.address?.firstName || order?.address?.name?.split(' ')[0]

  return (
    <div className="container-x max-w-3xl py-16 md:py-24">
      <div className="text-center">
        <div className="mx-auto grid size-20 animate-slide-up place-items-center rounded-full bg-green-50">
          <CheckCircle2 size={40} className="text-success" />
        </div>
        <p className="eyebrow mt-6">{order && !paid ? 'Payment processing' : 'Order confirmed'}</p>
        <h1 className="h-display mt-2 text-4xl md:text-5xl">Thank you{firstName ? `, ${firstName}` : ''}!</h1>
        <p className="mt-3 text-muted">
          Your order <strong className="text-ink">#{id}</strong> has been placed. We've sent a confirmation to {order?.email || 'your email'}.
        </p>
      </div>

      <div className="mt-12 grid gap-4 sm:grid-cols-3">
        {[
          [Mail, 'Confirmation sent', 'Check your inbox for details'],
          [Package, 'Packing soon', 'Usually within 24 hours'],
          [Truck, 'Estimated delivery', eta.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })],
        ].map(([Icon, t, s]) => (
          <div key={t} className="card p-5 text-center">
            <Icon size={22} className="mx-auto text-accent" />
            <p className="mt-3 text-sm font-semibold">{t}</p>
            <p className="text-xs text-muted">{s}</p>
          </div>
        ))}
      </div>

      {fetched.loading && !order && <Skeleton className="mt-8 h-48" />}
      {order && (
        <div className="card mt-8 p-6">
          <h2 className="font-semibold">Order summary</h2>
          <ul className="mt-4 divide-y divide-line">
            {order.items.map((i) => (
              <li key={i.id} className="flex items-center gap-4 py-3">
                <img src={sizedImage(i.image, 160)} alt="" className="h-16 w-12 rounded-lg object-cover" />
                <div className="flex-1 text-sm">
                  <p className="font-medium">{i.name}</p>
                  <p className="text-xs text-muted">
                    {i.color} · {i.size} · Qty {i.qty}
                  </p>
                </div>
                <span className="text-sm font-medium">{formatPrice(i.unitPrice * i.qty, order.currency)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm">
            {order.totals.discount > 0 && (
              <div className="flex justify-between text-success">
                <span>Discount ({order.couponCode})</span>
                <span>− {formatPrice(order.totals.discount, order.currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-muted">
              <span>Shipping</span>
              <span>{order.totals.shipping ? formatPrice(order.totals.shipping, order.currency) : 'Free'}</span>
            </div>
            {order.totals.codFee > 0 && (
              <div className="flex justify-between text-muted">
                <span>COD fee</span>
                <span>{formatPrice(order.totals.codFee, order.currency)}</span>
              </div>
            )}
            {order.totals.tax > 0 && (
              <div className="flex justify-between text-muted">
                <span>Tax</span>
                <span>{formatPrice(order.totals.tax, order.currency)}</span>
              </div>
            )}
            <div className="flex justify-between pt-1 text-base font-semibold">
              <span>{order.paymentMethod === 'cod' ? 'Pay on delivery' : 'Total paid'}</span>
              <span>{formatPrice(order.totals.total, order.currency)}</span>
            </div>
          </div>
          <p className="mt-2 text-xs text-muted">
            Payment: {PAYMENT_LABELS[order.paymentMethod]} · {PAYMENT_STATUS[order.paymentStatus]} · <span className="capitalize">{order.shippingMethod}</span> delivery
          </p>
        </div>
      )}

      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <ButtonLink to={user ? `/account/orders/${id}` : '/track-order'}>{user ? 'View order' : 'Track your order'}</ButtonLink>
        <ButtonLink to="/shop" variant="outline">
          Continue shopping
        </ButtonLink>
      </div>
    </div>
  )
}
