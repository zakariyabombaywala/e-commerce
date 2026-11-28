import { Link } from 'react-router'
import { ArrowRight, ArrowUpRight, Quote } from 'lucide-react'
import { ButtonLink, Rating, SectionHeading } from '../components/ui'
import { ProductGrid } from '../components/product/ProductCard'
import { TrustStrip } from '../components/layout/Footer'
import { useAsync, usePageTitle } from '../hooks/useAsync'
import { getFeaturedReviews, getProducts } from '../services/api'
import { sizedImage, unsplash } from '../lib/utils'
import { useCatalog, usePrefs } from '../store'

export default function Home() {
  usePageTitle()
  const currency = usePrefs((s) => s.currency)
  const newIn = useAsync(() => getProducts({ tag: 'new', currency, limit: 8 }), [currency])
  const best = useAsync(() => getProducts({ tag: 'bestseller', sort: 'rating', currency, limit: 4 }), [currency])
  const reviews = useAsync(getFeaturedReviews, [])
  const categories = useCatalog((s) => s.categories)

  return (
    <>
      <Hero featured={best.data?.items?.[0]} />
      <TrustStrip />

      {/* Categories */}
      <section className="container-x py-20">
        <SectionHeading eyebrow="Shop by category" title="Find your fit" action={<ViewAll to="/shop" />} />
        <div className="grid grid-cols-2 gap-4 md:gap-6 lg:grid-cols-4">
          {categories.map((c) => (
            <Link key={c.slug} to={`/shop/${c.slug}`} className="group relative overflow-hidden rounded-3xl">
              <img src={c.image} alt={c.name} loading="lazy" className="aspect-[3/4] w-full object-cover transition duration-700 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/5 to-transparent" />
              <div className="absolute inset-x-5 bottom-5 flex items-end justify-between text-white">
                <div>
                  <p className="h-display text-2xl md:text-3xl">{c.name}</p>
                  <p className="mt-1 hidden text-xs text-white/75 sm:block">{c.blurb}</p>
                </div>
                <span className="grid size-10 place-items-center rounded-full bg-white text-ink transition group-hover:bg-accent group-hover:text-white">
                  <ArrowUpRight size={18} />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* New arrivals */}
      <section className="container-x pb-20">
        <SectionHeading eyebrow="Just landed" title="New arrivals" action={<ViewAll to="/shop?tag=new" />} />
        <ProductGrid products={newIn.data?.items || []} loading={newIn.loading} />
      </section>

      {/* Editorial split banner */}
      <section className="container-x pb-20">
        <div className="grid overflow-hidden rounded-3xl bg-sand lg:grid-cols-2">
          <div className="relative min-h-[360px]">
            <img src={unsplash('1544022613-e87ca75a784a', 1200)} alt="Autumn edit" className="absolute inset-0 size-full object-cover" loading="lazy" />
          </div>
          <div className="flex flex-col justify-center p-8 md:p-14">
            <p className="eyebrow">The Autumn Edit</p>
            <h2 className="h-display mt-3 text-4xl leading-tight md:text-5xl">
              Layers worth <em className="text-accent">living in.</em>
            </h2>
            <p className="mt-4 max-w-md text-muted">
              Trench coats, soft knits and leather built for changing seasons. Considered pieces you'll wear for years, not weeks.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to="/shop/women">Shop women</ButtonLink>
              <ButtonLink to="/shop/men" variant="outline">
                Shop men
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>

      {/* Bestsellers */}
      <section className="container-x pb-20">
        <SectionHeading eyebrow="Customer favourites" title="Bestsellers" action={<ViewAll to="/shop?tag=bestseller" />} />
        <ProductGrid products={best.data?.items || []} loading={best.loading} count={4} />
      </section>

      {/* Promo banner */}
      <section className="container-x pb-20">
        <div className="relative overflow-hidden rounded-3xl bg-ink px-8 py-14 text-white md:px-16 md:py-20">
          <img src={unsplash('1441986300917-64674bd600d8', 1600)} alt="" className="absolute inset-0 size-full object-cover opacity-30" loading="lazy" />
          <div className="relative max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/70">Limited time</p>
            <h2 className="h-display mt-3 text-4xl md:text-6xl">Up to 30% off</h2>
            <p className="mt-4 text-white/75">Season-end sale on jackets, sneakers and watches. While stocks last.</p>
            <ButtonLink to="/shop?tag=sale" variant="light" className="mt-8">
              Shop the sale <ArrowRight size={16} />
            </ButtonLink>
          </div>
        </div>
      </section>

      {/* Reviews */}
      <section className="bg-sand/70 py-20">
        <div className="container-x">
          <SectionHeading eyebrow="Loved by 50,000+ customers" title="What people are saying" />
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {(reviews.data || []).map((r) => (
              <figure key={r.id} className="card flex flex-col p-6">
                <Quote size={22} className="text-accent" />
                <Rating value={r.rating} className="mt-4" />
                <p className="mt-3 font-semibold">{r.title}</p>
                <blockquote className="mt-2 flex-1 text-sm leading-6 text-ink-soft">{r.body}</blockquote>
                <figcaption className="mt-6 flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent-dark">{r.name[0]}</span>
                  <div>
                    <p className="text-sm font-semibold">{r.name}</p>
                    <p className="text-xs text-muted">{r.location}{r.verified && ' · Verified buyer'}</p>
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* Instagram-style gallery */}
      <section className="container-x py-20">
        <SectionHeading eyebrow="@vestra.studio" title="Styled by you" />
        <div className="grid grid-cols-3 gap-2 md:grid-cols-6 md:gap-3">
          {['1509631179647-0177331693ae', '1529139574466-a303027c1d8b', '1552374196-1ab2a1c593e8', '1469334031218-e382a71b716b', '1490114538077-0a7f8cb49891', '1548624313-0396c75e4b1a'].map((id) => (
            <div key={id} className="group relative overflow-hidden rounded-2xl">
              <img src={unsplash(id, 500)} alt="Customer style" loading="lazy" className="aspect-square w-full object-cover transition duration-700 group-hover:scale-110" />
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

function ViewAll({ to }) {
  return (
    <Link to={to} className="group hidden shrink-0 items-center gap-1.5 text-sm font-semibold sm:flex">
      View all <ArrowRight size={16} className="transition group-hover:translate-x-1" />
    </Link>
  )
}

function Hero({ featured }) {
  return (
    <section className="container-x pt-4 md:pt-6">
      <div className="relative grid overflow-hidden rounded-[2rem] bg-sand lg:grid-cols-12">
        <div className="relative z-10 flex flex-col justify-center px-6 py-14 sm:px-10 md:py-20 lg:col-span-6 lg:px-14">
          <p className="eyebrow">New Season · AW26</p>
          <h1 className="h-display mt-4 text-5xl leading-[1.02] sm:text-6xl xl:text-7xl">
            Dress for the
            <br />
            life you <em className="text-accent">live.</em>
          </h1>
          <p className="mt-6 max-w-md text-base text-muted md:text-lg">
            Modern essentials in natural fabrics and honest prices — designed in Mumbai, worn around the world.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <ButtonLink to="/shop?tag=new" size="lg">
              Shop new arrivals <ArrowRight size={18} />
            </ButtonLink>
            <ButtonLink to="/shop" size="lg" variant="outline">
              Explore all
            </ButtonLink>
          </div>
          <dl className="mt-12 flex gap-10">
            {[
              ['50k+', 'Happy customers'],
              ['4.8★', 'Average rating'],
              ['50+', 'Countries shipped'],
            ].map(([v, l]) => (
              <div key={l}>
                <dt className="h-display text-2xl md:text-3xl">{v}</dt>
                <dd className="text-xs text-muted">{l}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative min-h-[420px] lg:col-span-6">
          <img src={unsplash('1515886657613-9f3515b0c78f', 1400)} alt="Model wearing the new season collection" className="absolute inset-0 size-full object-cover" fetchPriority="high" />
          {featured && (
            <Link
              to={`/product/${featured.slug}`}
              className="absolute bottom-5 left-5 flex max-w-[260px] items-center gap-3 rounded-2xl bg-white/90 p-3 pr-5 shadow-xl backdrop-blur transition hover:-translate-y-0.5"
            >
              <img src={sizedImage(featured.images[0], 160)} alt="" className="size-14 rounded-xl object-cover" />
              <div>
                <p className="text-xs text-muted">Trending now</p>
                <p className="text-sm font-semibold leading-tight">{featured.name}</p>
              </div>
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}
