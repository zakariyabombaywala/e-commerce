import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Heart, MapPin, Ruler, Share2, ShieldCheck, Truck, RefreshCw, Check, PackageX } from 'lucide-react'
import { Accordion, Badge, Breadcrumbs, Button, ButtonLink, EmptyState, Field, Price, QuantitySelector, Rating, SectionHeading, Skeleton } from '../components/ui'
import { ProductGrid } from '../components/product/ProductCard'
import { Modal } from '../components/layout/Overlays'
import { SizeTable } from './Info'
import { currencies } from '../config/site'
import { useAsync, usePageTitle } from '../hooks/useAsync'
import { getProduct, getProductReviews, getRelated, postReview } from '../services/api'
import { useAuth, useCart, usePrefs, useUI, useWishlist } from '../store'
import { cn, sizedImage } from '../lib/utils'

export default function Product() {
  const { slug } = useParams()
  const { data: product, loading } = useAsync(() => getProduct(slug), [slug])
  usePageTitle(product?.name)

  if (loading) return <ProductSkeleton />
  if (!product)
    return (
      <div className="container-x">
        <EmptyState icon={PackageX} title="Product not found" text="It may have sold out or been removed." action={<ButtonLink to="/shop">Back to shop</ButtonLink>} />
      </div>
    )
  return <ProductView key={product.id} product={product} />
}

function ProductView({ product }) {
  const navigate = useNavigate()
  const currency = usePrefs((s) => s.currency)
  const add = useCart((s) => s.add)
  const { toast, setCartOpen } = useUI()
  const wished = useWishlist((s) => s.ids.includes(product.id))
  const toggleWish = useWishlist((s) => s.toggle)
  const [active, setActive] = useState(0)
  const [color, setColor] = useState(product.colors[0].name)
  const [size, setSize] = useState(product.sizes.length === 1 ? product.sizes[0] : '')
  const [qty, setQty] = useState(1)
  const [sizeError, setSizeError] = useState(false)
  const [guide, setGuide] = useState(false)
  const related = useAsync(() => getRelated(product.slug), [product.slug])
  const cfg = currencies[currency]

  const stockOf = (s, c = color) => product.variants.find((v) => v.size === s && v.color === c)?.stock ?? 0
  const selectedStock = size ? stockOf(size) : null
  const validate = () => {
    if (!size) {
      setSizeError(true)
      document.getElementById('size-picker')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return false
    }
    return true
  }
  const addToBag = () => {
    if (!validate()) return
    add(product, { size, color, qty })
    toast(`Added to bag — ${product.name}`)
    setCartOpen(true)
  }
  const buyNow = () => {
    if (!validate()) return
    add(product, { size, color, qty })
    navigate('/checkout')
  }
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: product.name, url: location.href })
      else {
        await navigator.clipboard.writeText(location.href)
        toast('Link copied to clipboard')
      }
    } catch {
      /* user cancelled */
    }
  }

  return (
    <>
      <div className="container-x pt-6">
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: product.categoryName, to: `/shop/${product.category}` }, { label: product.name }]} />
      </div>

      <section className="container-x grid grid-cols-1 gap-10 py-8 lg:grid-cols-12 lg:gap-14">
        {/* Gallery */}
        <div className="lg:col-span-7">
          <div className="flex flex-col-reverse gap-3 md:flex-row">
            {product.images.length > 1 && (
              <div className="no-scrollbar flex gap-3 overflow-x-auto md:w-20 md:flex-col">
                {product.images.map((img, i) => (
                  <button
                    key={img}
                    onClick={() => setActive(i)}
                    className={cn('shrink-0 overflow-hidden rounded-xl ring-2 ring-offset-2 ring-offset-paper transition', active === i ? 'ring-ink' : 'ring-transparent opacity-70 hover:opacity-100')}
                    aria-label={`View image ${i + 1}`}
                  >
                    <img src={sizedImage(img, 160)} alt="" className="aspect-[3/4] w-16 object-cover md:w-20" />
                  </button>
                ))}
              </div>
            )}
            <ZoomImage src={product.images[active]} alt={product.name} />
          </div>
        </div>

        {/* Info */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-28">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-muted">{product.subcategory}</p>
                <h1 className="h-display mt-1 text-3xl md:text-4xl">{product.name}</h1>
              </div>
              <button onClick={share} className="grid size-10 shrink-0 place-items-center rounded-full border border-line hover:border-ink" aria-label="Share">
                <Share2 size={16} />
              </button>
            </div>
            <a href="#reviews" className="mt-3 inline-flex items-center gap-2 text-sm">
              <Rating value={product.rating} />
              <span className="text-muted underline-offset-2 hover:underline">
                {product.rating} · {product.reviewCount} reviews
              </span>
            </a>
            <div className="mt-5">
              <Price price={product.price} compareAt={product.compareAt} size="lg" />
              <p className="mt-1 text-xs text-muted">{cfg.taxNote}</p>
            </div>

            {/* Colour */}
            <div className="mt-8">
              <p className="text-sm">
                Colour: <span className="font-semibold">{color}</span>
              </p>
              <div className="mt-3 flex gap-3">
                {product.colors.map((c) => (
                  <button
                    key={c.name}
                    onClick={() => {
                      setColor(c.name)
                      if (size && stockOf(size, c.name) === 0) setSize('')
                    }}
                    title={c.name}
                    aria-label={c.name}
                    aria-pressed={color === c.name}
                    className={cn('size-9 rounded-full ring-1 ring-black/10 transition', color === c.name && 'ring-2 ring-ink ring-offset-2 ring-offset-paper')}
                    style={{ background: c.hex }}
                  />
                ))}
              </div>
            </div>

            {/* Size */}
            <div className="mt-7" id="size-picker">
              <div className="flex items-center justify-between">
                <p className="text-sm">
                  Size: <span className="font-semibold">{size || 'Select a size'}</span>
                </p>
                <button onClick={() => setGuide(true)} className="flex items-center gap-1.5 text-xs font-semibold underline underline-offset-2">
                  <Ruler size={14} /> Size guide
                </button>
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
                {product.sizes.map((s) => {
                  const soldOut = stockOf(s) === 0
                  return (
                    <button
                      key={s}
                      disabled={soldOut}
                      onClick={() => {
                        setSize(s)
                        setSizeError(false)
                      }}
                      className={cn(
                        'relative h-11 rounded-xl border text-sm font-medium transition',
                        size === s ? 'border-ink bg-ink text-white' : 'border-line bg-white hover:border-ink',
                        soldOut && 'cursor-not-allowed text-muted/50 line-through hover:border-line',
                        sizeError && !size && 'border-danger/50',
                      )}
                    >
                      {s}
                    </button>
                  )
                })}
              </div>
              {sizeError && <p className="mt-2 text-xs font-medium text-danger">Please select a size.</p>}
              {selectedStock > 0 && selectedStock <= 5 && <p className="mt-2 text-xs font-medium text-accent">Only {selectedStock} left in this size — order soon.</p>}
            </div>

            {/* Actions */}
            <div className="mt-8 flex gap-3">
              <QuantitySelector value={qty} onChange={setQty} max={Math.min(10, selectedStock || 10)} />
              <Button className="flex-1" size="md" onClick={addToBag}>
                Add to bag
              </Button>
              <button
                onClick={() => {
                  const added = toggleWish(product.id)
                  toast(added ? 'Saved to wishlist' : 'Removed from wishlist')
                }}
                className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-white transition hover:border-ink"
                aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'}
              >
                <Heart size={18} className={wished ? 'fill-accent text-accent' : ''} />
              </button>
            </div>
            <Button variant="accent" className="mt-3 w-full" onClick={buyNow}>
              Buy it now
            </Button>

            {/* Delivery */}
            <DeliveryCheck currency={currency} />

            <div className="mt-6 grid grid-cols-3 gap-2 text-center text-[11px] text-ink-soft">
              {[
                [Truck, `Free shipping over ${cfg.symbol}${cfg.freeShippingThreshold.toLocaleString()}`],
                [RefreshCw, '15-day easy returns'],
                [ShieldCheck, 'Secure checkout'],
              ].map(([Icon, t]) => (
                <div key={t} className="rounded-xl bg-sand/70 px-2 py-3">
                  <Icon size={18} className="mx-auto mb-1.5" />
                  {t}
                </div>
              ))}
            </div>

            <div className="mt-8">
              <Accordion
                items={[
                  { title: 'Description', content: <p>{product.description}</p> },
                  {
                    title: 'Details & fit',
                    content: (
                      <ul className="space-y-1.5">
                        {product.details.map((d) => (
                          <li key={d} className="flex gap-2">
                            <Check size={16} className="mt-0.5 shrink-0 text-success" /> {d}
                          </li>
                        ))}
                      </ul>
                    ),
                  },
                  { title: 'Care', content: <p>{product.care}</p> },
                  {
                    title: 'Shipping & returns',
                    content: (
                      <p>
                        Standard delivery in 3–7 business days within India and 6–12 business days internationally. Free returns within 15 days of delivery on unworn
                        items with tags attached. See our <Link to="/refund-policy" className="underline">Returns policy</Link>.
                      </p>
                    ),
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </section>

      <Reviews product={product} />

      <section className="container-x py-16">
        <SectionHeading eyebrow="Complete the look" title="You may also like" />
        <ProductGrid products={related.data || []} loading={related.loading} count={4} />
      </section>

      {/* Mobile sticky bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-line bg-paper/95 p-3 backdrop-blur lg:hidden">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{product.name}</p>
          <Price price={product.price} compareAt={product.compareAt} />
        </div>
        <Button onClick={addToBag}>Add to bag</Button>
      </div>
      <div className="h-20 lg:hidden" />

      <Modal open={guide} onClose={() => setGuide(false)} title="Size guide">
        <SizeTable type={product.category === 'footwear' ? 'shoes' : product.subcategory === 'Jeans' ? 'bottoms' : 'apparel'} />
      </Modal>
    </>
  )
}

function ZoomImage({ src, alt }) {
  const [pos, setPos] = useState(null)
  return (
    <div
      className="relative flex-1 cursor-zoom-in overflow-hidden rounded-3xl bg-sand"
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        setPos({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 })
      }}
      onMouseLeave={() => setPos(null)}
    >
      <img
        src={sizedImage(src, 1200)}
        alt={alt}
        className="aspect-[4/5] w-full object-cover transition-transform duration-300"
        style={pos ? { transform: 'scale(1.8)', transformOrigin: `${pos.x}% ${pos.y}%` } : undefined}
      />
    </div>
  )
}

function DeliveryCheck({ currency }) {
  const [pin, setPin] = useState('')
  const [result, setResult] = useState(null)
  const check = (e) => {
    e.preventDefault()
    const valid = currency === 'INR' ? /^[1-9][0-9]{5}$/.test(pin) : pin.trim().length >= 3
    if (!valid) return setResult({ ok: false, text: currency === 'INR' ? 'Enter a valid 6-digit pincode.' : 'Enter a valid postal / ZIP code.' })
    const d = new Date()
    d.setDate(d.getDate() + (currency === 'INR' ? 4 : 8))
    setResult({
      ok: true,
      text: `Delivery by ${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}${currency === 'INR' ? ' · COD available' : ''}`,
    })
  }
  return (
    <form onSubmit={check} className="mt-8 rounded-2xl border border-line bg-white p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <MapPin size={16} /> Check delivery
      </p>
      <div className="mt-3 flex gap-2">
        <input
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder={currency === 'INR' ? 'Enter pincode' : 'Postal / ZIP code'}
          inputMode={currency === 'INR' ? 'numeric' : 'text'}
          maxLength={currency === 'INR' ? 6 : 10}
          className="field py-2.5"
        />
        <Button type="submit" variant="outline" size="sm" className="h-auto">
          Check
        </Button>
      </div>
      {result && <p className={cn('mt-2 text-xs font-medium', result.ok ? 'text-success' : 'text-danger')}>{result.text}</p>}
    </form>
  )
}

function Reviews({ product }) {
  const { data: reviews, loading } = useAsync(() => getProductReviews(product.slug), [product.slug])
  const user = useAuth((s) => s.user)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const [writing, setWriting] = useState(false)
  const list = reviews || []
  const dist = [5, 4, 3, 2, 1].map((star) => (list.length ? Math.round((list.filter((r) => r.rating === star).length / list.length) * 100) : 0))
  return (
    <section id="reviews" className="scroll-mt-24 border-t border-line bg-white">
      <div className="container-x grid grid-cols-1 gap-12 py-16 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="h-display text-3xl">Customer reviews</h2>
          <div className="mt-6 flex items-center gap-4">
            <p className="h-display text-6xl">{product.rating}</p>
            <div>
              <Rating value={product.rating} size={18} />
              <p className="mt-1 text-sm text-muted">Based on {product.reviewCount} reviews</p>
            </div>
          </div>
          <div className="mt-6 space-y-2">
            {dist.map((pct, i) => (
              <div key={i} className="flex items-center gap-3 text-xs">
                <span className="w-6">{5 - i}★</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-sand">
                  <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                </div>
                <span className="w-8 text-right text-muted">{pct}%</span>
              </div>
            ))}
          </div>
          <Button variant="outline" className="mt-8 w-full" onClick={() => (user ? setWriting(true) : navigate('/login', { state: { from: `/product/${product.slug}` } }))}>
            Write a review
          </Button>
        </div>
        <div className="divide-y divide-line lg:col-span-8">
          {loading && <Skeleton className="h-32" />}
          {!loading && list.length === 0 && <p className="text-sm text-muted">No reviews yet — be the first to share your thoughts.</p>}
          {list.map((r) => (
            <article key={r.id} className="py-6 first:pt-0">
              <div className="flex items-center justify-between">
                <Rating value={r.rating} />
                <span className="text-xs text-muted">{r.date}</span>
              </div>
              <p className="mt-3 font-semibold">{r.title}</p>
              <p className="mt-1 text-sm leading-6 text-ink-soft">{r.body}</p>
              <p className="mt-3 flex items-center gap-2 text-xs text-muted">
                {r.name}
                {r.location && ` · ${r.location}`} {r.verified && <Badge tone="success">Verified buyer</Badge>}
              </p>
            </article>
          ))}
        </div>
      </div>
      <Modal open={writing} onClose={() => setWriting(false)} title="Write a review">
        <ReviewForm
          onSubmit={async (body) => {
            const res = await postReview(product.slug, body)
            setWriting(false)
            toast(res.message)
          }}
        />
      </Modal>
    </section>
  )
}

function ReviewForm({ onSubmit }) {
  const [rating, setRating] = useState(5)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        const f = Object.fromEntries(new FormData(e.currentTarget))
        setBusy(true)
        setError(null)
        try {
          await onSubmit({ rating, title: f.title, body: f.body, location: f.location || undefined })
        } catch (err) {
          setError(err)
        } finally {
          setBusy(false)
        }
      }}
    >
      <div>
        <span className="label">Your rating</span>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((i) => (
            <button key={i} type="button" onClick={() => setRating(i)} aria-label={`${i} stars`} className="text-3xl leading-none">
              <span className={i <= rating ? 'text-amber-400' : 'text-line'}>★</span>
            </button>
          ))}
        </div>
      </div>
      <Field label="Title" name="title" required maxLength={100} error={error?.fields?.title} />
      <Field label="Your review" error={error?.fields?.body}>
        <textarea name="body" required minLength={10} rows={5} className="field resize-none" placeholder="How was the fit, fabric and quality?" />
      </Field>
      <Field label="City (optional)" name="location" maxLength={60} />
      {error && !error.fields?.body && !error.fields?.title && <p className="text-sm text-danger">{error.message}</p>}
      <p className="text-xs text-muted">Reviews are checked by our team before they appear.</p>
      <Button type="submit" loading={busy} className="w-full">
        Submit review
      </Button>
    </form>
  )
}

function ProductSkeleton() {
  return (
    <div className="container-x grid grid-cols-1 gap-10 py-14 lg:grid-cols-12">
      <Skeleton className="aspect-[4/5] rounded-3xl lg:col-span-7" />
      <div className="space-y-4 lg:col-span-5">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-6 w-32" />
        <Skeleton className="mt-8 h-24 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
  )
}
