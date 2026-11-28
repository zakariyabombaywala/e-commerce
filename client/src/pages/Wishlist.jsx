import { Heart } from 'lucide-react'
import { ButtonLink, EmptyState, PageHeader, Breadcrumbs } from '../components/ui'
import { ProductGrid } from '../components/product/ProductCard'
import { getProducts } from '../services/api'
import { useAsync, usePageTitle } from '../hooks/useAsync'
import { useWishlist } from '../store'

export default function Wishlist() {
  usePageTitle('Wishlist')
  const ids = useWishlist((s) => s.ids)
  const { data, loading } = useAsync(() => (ids.length ? getProducts({ ids: ids.join(','), limit: 100 }) : Promise.resolve({ items: [] })), [ids.join(',')])
  const list = (data?.items || []).filter((p) => ids.includes(p.id))
  return (
    <>
      <PageHeader title="Wishlist" text={list.length ? `${list.length} saved item${list.length === 1 ? '' : 's'}` : undefined}>
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Wishlist' }]} />
      </PageHeader>
      <div className="container-x py-12">
        {loading && !data && ids.length > 0 ? (
          <ProductGrid loading count={Math.min(ids.length, 4)} products={[]} />
        ) : list.length === 0 ? (
          <EmptyState icon={Heart} title="No saved items yet" text="Tap the heart on any product to save it here for later." action={<ButtonLink to="/shop">Discover products</ButtonLink>} />
        ) : (
          <ProductGrid products={list} />
        )}
      </div>
    </>
  )
}
