import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ChevronDown, SlidersHorizontal, X, SearchX } from 'lucide-react'
import { Breadcrumbs, Button, EmptyState } from '../components/ui'
import { ProductGrid } from '../components/product/ProductCard'
import { Modal } from '../components/layout/Overlays'
import { useAsync, usePageTitle } from '../hooks/useAsync'
import { getFacets, getProducts } from '../services/api'
import { useCatalog, usePrefs } from '../store'
import { cn, formatPrice } from '../lib/utils'

const SORTS = [
  ['featured', 'Featured'],
  ['newest', 'Newest'],
  ['price-asc', 'Price: Low to high'],
  ['price-desc', 'Price: High to low'],
  ['rating', 'Top rated'],
]
const TAG_TITLES = { new: 'New Arrivals', sale: 'Sale', bestseller: 'Bestsellers' }
const PAGE = 12

export default function Shop() {
  const { category } = useParams()
  const [params, setParams] = useSearchParams()
  const currency = usePrefs((s) => s.currency)
  const categories = useCatalog((s) => s.categories)
  const [mobileFilters, setMobileFilters] = useState(false)
  const [visible, setVisible] = useState(PAGE)

  const q = params.get('q') || ''
  const tag = params.get('tag') || ''
  const sub = params.get('sub') || ''
  const sort = params.get('sort') || 'featured'
  const sizes = params.getAll('size')
  const colors = params.getAll('color')
  const maxPrice = Number(params.get('max')) || 0

  const cat = categories.find((c) => c.slug === category)
  const title = q ? `Results for “${q}”` : cat ? cat.name : TAG_TITLES[tag] || 'Shop All'
  usePageTitle(cat?.name || TAG_TITLES[tag] || 'Shop')

  const { data, loading } = useAsync(
    () => getProducts({ category, sub, q, tag, size: sizes, color: colors, max: maxPrice, sort, currency, limit: 100 }).then((r) => r.items),
    [category, params.toString(), currency],
  )

  // Filter options (sizes, colours, sub-categories) for the category in view
  const facets = useAsync(() => getFacets(category), [category])
  const options = { sizes: facets.data?.sizes || [], colors: facets.data?.colors || [], subs: facets.data?.subcategories || [] }

  const update = (fn) => {
    const next = new URLSearchParams(params)
    fn(next)
    setParams(next, { replace: true })
    setVisible(PAGE)
  }
  const toggleMulti = (key, value) =>
    update((n) => {
      const all = n.getAll(key)
      n.delete(key)
      ;(all.includes(value) ? all.filter((v) => v !== value) : [...all, value]).forEach((v) => n.append(key, v))
    })
  const clearAll = () => update((n) => ['size', 'color', 'max', 'sub'].forEach((k) => n.delete(k)))

  const activeChips = [
    ...(sub ? [{ label: sub, clear: () => update((n) => n.delete('sub')) }] : []),
    ...sizes.map((s) => ({ label: `Size ${s}`, clear: () => toggleMulti('size', s) })),
    ...colors.map((c) => ({ label: c, clear: () => toggleMulti('color', c) })),
    ...(maxPrice ? [{ label: `Under ${formatPrice(maxPrice, currency)}`, clear: () => update((n) => n.delete('max')) }] : []),
  ]

  const filters = (
    <Filters
      options={options}
      sub={sub}
      sizes={sizes}
      colors={colors}
      maxPrice={maxPrice}
      currency={currency}
      onSub={(v) => update((n) => (v && v !== sub ? n.set('sub', v) : n.delete('sub')))}
      onSize={(v) => toggleMulti('size', v)}
      onColor={(v) => toggleMulti('color', v)}
      onMax={(v) => update((n) => (v ? n.set('max', v) : n.delete('max')))}
    />
  )

  return (
    <>
      <section className="border-b border-line">
        <div className="container-x py-10">
          <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Shop', to: '/shop' }, ...(cat ? [{ label: cat.name }] : [])]} />
          <h1 className="h-display mt-4 text-4xl md:text-5xl">{title}</h1>
          {cat && <p className="mt-2 text-muted">{cat.blurb}</p>}
          {/* Category pills */}
          <div className="no-scrollbar -mx-4 mt-6 flex gap-2 overflow-x-auto px-4">
            {[{ slug: '', name: 'All' }, ...categories].map((c) => (
              <Link
                key={c.slug}
                to={c.slug ? `/shop/${c.slug}` : '/shop'}
                className={cn(
                  'shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition',
                  (category || '') === c.slug ? 'border-ink bg-ink text-white' : 'border-line hover:border-ink',
                )}
              >
                {c.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="container-x py-10">
        <div className="flex gap-10">
          <aside className="hidden w-60 shrink-0 lg:block">
            <div className="sticky top-28">{filters}</div>
          </aside>

          <div className="min-w-0 flex-1">
            <div className="mb-6 flex items-center justify-between gap-4">
              <p className="text-sm text-muted">{loading ? 'Loading…' : `${data?.length ?? 0} products`}</p>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" className="lg:hidden" onClick={() => setMobileFilters(true)}>
                  <SlidersHorizontal size={15} /> Filters {activeChips.length > 0 && `(${activeChips.length})`}
                </Button>
                <label className="relative">
                  <span className="sr-only">Sort by</span>
                  <select
                    value={sort}
                    onChange={(e) => update((n) => n.set('sort', e.target.value))}
                    className="h-9 cursor-pointer appearance-none rounded-full border border-line bg-white pl-4 pr-9 text-sm outline-none hover:border-ink"
                  >
                    {SORTS.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                </label>
              </div>
            </div>

            {activeChips.length > 0 && (
              <div className="mb-6 flex flex-wrap items-center gap-2">
                {activeChips.map((c) => (
                  <button key={c.label} onClick={c.clear} className="flex items-center gap-1.5 rounded-full bg-sand px-3 py-1.5 text-xs font-medium hover:bg-line">
                    {c.label} <X size={12} />
                  </button>
                ))}
                <button onClick={clearAll} className="text-xs font-semibold underline underline-offset-2">
                  Clear all
                </button>
              </div>
            )}

            {!loading && data?.length === 0 ? (
              <EmptyState
                icon={SearchX}
                title="No products found"
                text="Try removing some filters or searching for something else."
                action={<Button onClick={clearAll}>Clear filters</Button>}
              />
            ) : (
              <>
                <ProductGrid products={data?.slice(0, visible) || []} loading={loading} cols={3} count={6} />
                {data && data.length > visible && (
                  <div className="mt-14 flex flex-col items-center gap-3">
                    <p className="text-xs text-muted">
                      Showing {visible} of {data.length}
                    </p>
                    <div className="h-1 w-48 overflow-hidden rounded-full bg-line">
                      <div className="h-full bg-ink" style={{ width: `${(visible / data.length) * 100}%` }} />
                    </div>
                    <Button variant="outline" onClick={() => setVisible((v) => v + PAGE)}>
                      Load more
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      <Modal open={mobileFilters} onClose={() => setMobileFilters(false)} title="Filters">
        {filters}
        <div className="sticky bottom-0 mt-6 grid grid-cols-2 gap-3 bg-paper pt-4">
          <Button variant="outline" onClick={clearAll}>
            Clear all
          </Button>
          <Button onClick={() => setMobileFilters(false)}>Show {data?.length ?? ''} results</Button>
        </div>
      </Modal>
    </>
  )
}

function Filters({ options, sub, sizes, colors, maxPrice, currency, onSub, onSize, onColor, onMax }) {
  const steps = currency === 'INR' ? [1000, 2500, 5000, 10000] : [25, 50, 100, 250]
  return (
    <div className="space-y-8">
      {options.subs.length > 1 && (
        <FilterGroup title="Category">
          <ul className="space-y-1">
            {options.subs.map((s) => (
              <li key={s}>
                <button onClick={() => onSub(s)} className={cn('w-full rounded-lg px-3 py-2 text-left text-sm transition hover:bg-sand', sub === s && 'bg-sand font-semibold')}>
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </FilterGroup>
      )}
      <FilterGroup title="Size">
        <div className="flex flex-wrap gap-2">
          {options.sizes.map((s) => (
            <button
              key={s}
              onClick={() => onSize(s)}
              className={cn('min-w-11 rounded-lg border px-2.5 py-2 text-xs font-medium transition', sizes.includes(s) ? 'border-ink bg-ink text-white' : 'border-line bg-white hover:border-ink')}
            >
              {s}
            </button>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup title="Colour">
        <div className="grid grid-cols-2 gap-2">
          {options.colors.map((c) => (
            <button key={c.name} onClick={() => onColor(c.name)} className={cn('flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition hover:bg-sand', colors.includes(c.name) && 'bg-sand font-semibold')}>
              <span className={cn('size-5 shrink-0 rounded-full ring-1 ring-black/10', colors.includes(c.name) && 'ring-2 ring-ink ring-offset-2')} style={{ background: c.hex }} />
              {c.name}
            </button>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup title="Price">
        <div className="space-y-1">
          {steps.map((v) => (
            <label key={v} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-sand">
              <input type="radio" name="price" checked={maxPrice === v} onChange={() => onMax(v)} className="size-4 accent-ink" />
              Under {formatPrice(v, currency)}
            </label>
          ))}
          {maxPrice > 0 && (
            <button onClick={() => onMax(0)} className="px-2 pt-1 text-xs font-semibold underline">
              Any price
            </button>
          )}
        </div>
      </FilterGroup>
    </div>
  )
}

function FilterGroup({ title, children }) {
  return (
    <div>
      <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted">{title}</p>
      {children}
    </div>
  )
}
