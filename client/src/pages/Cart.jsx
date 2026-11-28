import { Link, useNavigate } from 'react-router'
import { Heart, Lock, ShoppingBag, Trash2 } from 'lucide-react'
import { Breadcrumbs, Button, ButtonLink, EmptyState, QuantitySelector, SectionHeading } from '../components/ui'
import { ProductGrid } from '../components/product/ProductCard'
import { CouponForm, SummaryRows } from '../components/product/Summary'
import { FreeShippingBar } from '../components/layout/Overlays'
import { PAYMENT_BADGES } from '../components/layout/Footer'
import { getProducts } from '../services/api'
import { useAsync, usePageTitle } from '../hooks/useAsync'
import { computeTotals, useCart, usePrefs, useUI, useWishlist } from '../store'
import { formatPrice, sizedImage } from '../lib/utils'

export default function Cart() {
  usePageTitle('Your bag')
  const navigate = useNavigate()
  const { items, coupon, updateQty, remove } = useCart()
  const currency = usePrefs((s) => s.currency)
  const toggleWish = useWishlist((s) => s.toggle)
  const wishIds = useWishlist((s) => s.ids)
  const toast = useUI((s) => s.toast)
  const t = computeTotals(items, coupon, currency)
  const best = useAsync(() => getProducts({ tag: 'bestseller', limit: 8 }), [])
  const suggestions = (best.data?.items || []).filter((p) => !items.some((i) => i.productId === p.id)).slice(0, 4)

  if (items.length === 0)
    return (
      <div className="container-x">
        <EmptyState
          icon={ShoppingBag}
          title="Your bag is empty"
          text="Find something you love — new arrivals land every week."
          action={<ButtonLink to="/shop">Continue shopping</ButtonLink>}
        />
        <section className="pb-20">
          <SectionHeading title="Popular right now" />
          <ProductGrid products={suggestions} />
        </section>
      </div>
    )

  const moveToWishlist = (i) => {
    if (!wishIds.includes(i.productId)) toggleWish(i.productId)
    remove(i.key)
    toast('Moved to wishlist')
  }

  return (
    <div className="container-x py-10">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Bag' }]} />
      <h1 className="h-display mt-4 text-4xl md:text-5xl">Your bag</h1>

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="card mb-6 p-5">
            <FreeShippingBar remaining={t.remainingForFree} currency={currency} />
          </div>
          <ul className="card divide-y divide-line">
            {items.map((i) => (
              <li key={i.key} className="flex gap-4 p-5 sm:gap-6">
                <Link to={`/product/${i.slug}`} className="shrink-0">
                  <img src={sizedImage(i.image, 300)} alt={i.name} className="h-36 w-28 rounded-xl object-cover sm:h-40 sm:w-32" />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex flex-col justify-between gap-1 sm:flex-row sm:gap-4">
                    <div>
                      <Link to={`/product/${i.slug}`} className="font-medium hover:underline">
                        {i.name}
                      </Link>
                      <p className="mt-1 text-sm text-muted">
                        Colour: {i.color} · Size: {i.size}
                      </p>
                      <p className="mt-1 text-sm text-muted">{formatPrice(i.price[currency], currency)} each</p>
                    </div>
                    <p className="font-semibold">{formatPrice(i.price[currency] * i.qty, currency)}</p>
                  </div>
                  <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-4">
                    <QuantitySelector size="sm" value={i.qty} onChange={(q) => updateQty(i.key, q)} />
                    <button onClick={() => moveToWishlist(i)} className="flex items-center gap-1.5 text-xs font-medium text-ink-soft hover:text-ink">
                      <Heart size={14} /> Save for later
                    </button>
                    <button onClick={() => remove(i.key)} className="flex items-center gap-1.5 text-xs font-medium text-ink-soft hover:text-danger">
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Link to="/shop" className="mt-6 inline-block text-sm font-semibold underline underline-offset-4">
            ← Continue shopping
          </Link>
        </div>

        <aside className="lg:col-span-4">
          <div className="card sticky top-28 space-y-6 p-6">
            <h2 className="text-lg font-semibold">Order summary</h2>
            <CouponForm />
            <SummaryRows totals={t} currency={currency} coupon={coupon} showShippingAsEstimate />
            <Button size="lg" className="w-full" onClick={() => navigate('/checkout')}>
              <Lock size={16} /> Secure checkout
            </Button>
            <div>
              <p className="mb-2 text-center text-xs text-muted">We accept</p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {PAYMENT_BADGES.map((p) => (
                  <span key={p} className="rounded-md border border-line bg-paper px-2 py-1 text-[10px] font-semibold text-ink-soft">
                    {p}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>

      {suggestions.length > 0 && (
        <section className="pt-20">
          <SectionHeading eyebrow="Before you go" title="You might also like" />
          <ProductGrid products={suggestions} />
        </section>
      )}
    </div>
  )
}
