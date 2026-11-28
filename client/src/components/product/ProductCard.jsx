import { Link } from 'react-router'
import { Heart, Plus } from 'lucide-react'
import { Badge, Price, Rating, Skeleton } from '../ui'
import { useCart, useUI, useWishlist } from '../../store'
import { cn, sizedImage } from '../../lib/utils'

export function ProductCard({ product, className }) {
  const wished = useWishlist((s) => s.ids.includes(product.id))
  const toggleWish = useWishlist((s) => s.toggle)
  const add = useCart((s) => s.add)
  const { toast, setCartOpen } = useUI()
  const [img1, img2] = product.images
  const isNew = product.tags.includes('new')
  const onSale = product.tags.includes('sale')

  const quickAdd = (size) => {
    add(product, { size, color: product.colors[0].name, qty: 1 })
    toast(`${product.name} (${size}) added to bag`)
    setCartOpen(true)
  }

  return (
    <article className={cn('group relative', className)}>
      <div className="relative overflow-hidden rounded-2xl bg-sand">
        <Link to={`/product/${product.slug}`} className="block aspect-[3/4]" aria-label={product.name}>
          <img
            src={sizedImage(img1, 600)}
            alt={product.name}
            loading="lazy"
            className={cn('size-full object-cover transition duration-700 group-hover:scale-105', img2 && 'group-hover:opacity-0')}
          />
          {img2 && (
            <img
              src={sizedImage(img2, 600)}
              alt=""
              loading="lazy"
              className="absolute inset-0 size-full object-cover opacity-0 transition duration-700 group-hover:scale-105 group-hover:opacity-100"
            />
          )}
        </Link>

        <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5">
          {isNew && <Badge tone="light">New</Badge>}
          {onSale && <Badge tone="accent">Sale</Badge>}
        </div>

        <button
          type="button"
          onClick={() => {
            const added = toggleWish(product.id)
            toast(added ? 'Saved to wishlist' : 'Removed from wishlist')
          }}
          aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'}
          className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white/90 shadow-sm backdrop-blur transition hover:scale-110"
        >
          <Heart size={16} className={wished ? 'fill-accent text-accent' : 'text-ink'} />
        </button>

        {/* Quick add — sizes slide up on hover (desktop) */}
        <div className="absolute inset-x-3 bottom-3 hidden translate-y-3 rounded-xl bg-white/95 p-3 opacity-0 shadow-lg backdrop-blur transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 md:block">
          <p className="mb-2 flex items-center gap-1 text-xs font-semibold">
            <Plus size={12} /> Quick add
          </p>
          <div className="flex flex-wrap gap-1.5">
            {product.sizes.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => quickAdd(s)}
                className="min-w-9 rounded-md border border-line px-2 py-1 text-xs font-medium transition hover:border-ink hover:bg-ink hover:text-white"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-1 px-0.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-muted">{product.subcategory}</p>
          <Rating value={product.rating} size={11} />
        </div>
        <h3 className="text-sm font-medium leading-snug">
          <Link to={`/product/${product.slug}`} className="hover:underline">
            {product.name}
          </Link>
        </h3>
        <Price price={product.price} compareAt={product.compareAt} />
        <div className="flex gap-1.5 pt-1">
          {product.colors.map((c) => (
            <span key={c.name} title={c.name} className="size-3.5 rounded-full ring-1 ring-black/10" style={{ background: c.hex }} />
          ))}
        </div>
      </div>
    </article>
  )
}

export function ProductGrid({ products, loading, cols = 4, count = 8 }) {
  const grid = cols === 3 ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
  if (loading)
    return (
      <div className={cn('grid gap-x-4 gap-y-10 md:gap-x-6', grid)}>
        {Array.from({ length: count }).map((_, i) => (
          <div key={i}>
            <Skeleton className="aspect-[3/4] rounded-2xl" />
            <Skeleton className="mt-3 h-3 w-1/3" />
            <Skeleton className="mt-2 h-4 w-2/3" />
          </div>
        ))}
      </div>
    )
  return (
    <div className={cn('grid gap-x-4 gap-y-10 md:gap-x-6', grid)}>
      {products.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  )
}
