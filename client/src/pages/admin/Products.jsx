import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ArrowLeft, ArrowRight, ImagePlus, Link2, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react'
import { Badge, Button, ButtonLink, Field, Skeleton } from '../../components/ui'
import { useAsync, usePageTitle } from '../../hooks/useAsync'
import { api } from '../../services/api'
import { useCatalog, useUI } from '../../store'
import { cn, formatPrice, sizedImage } from '../../lib/utils'
import { AdminTitle, Panel, SearchInput, Table } from './AdminLayout'

export function AdminProducts() {
  usePageTitle('Admin · Products')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const cats = useAsync(() => api.get('/admin/categories'), [])
  const { data, loading } = useAsync(() => api.get('/admin/products', { q, status, category }), [q, status, category])

  return (
    <>
      <AdminTitle title="Products" text={data ? `${data.length} products` : ' '}>
        <ButtonLink to="/admin/products/new" size="sm">
          <Plus size={16} /> Add product
        </ButtonLink>
      </AdminTitle>
      <Panel padded={false}>
        <div className="flex flex-wrap gap-2 border-b border-line p-4">
          <SearchInput value={q} onChange={setQ} placeholder="Search name or SKU…" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="field h-10 w-auto py-2">
            <option value="">All categories</option>
            {cats.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="field h-10 w-auto py-2">
            <option value="">Any status</option>
            <option value="active">Active</option>
            <option value="draft">Hidden</option>
          </select>
        </div>
        {loading && !data ? (
          <div className="p-5">
            <Skeleton className="h-64" />
          </div>
        ) : (
          <Table head={['Product', 'Category', 'Price', 'Stock', 'Status']} empty={data?.length === 0 && <p className="p-8 text-center text-sm text-muted">No products match.</p>}>
            {data?.map((p) => (
              <tr key={p.id} className="hover:bg-paper">
                <td className="px-5 py-3">
                  <Link to={`/admin/products/${p.id}`} className="flex items-center gap-3">
                    <img src={sizedImage(p.images[0], 100)} alt="" className="size-12 rounded-lg bg-sand object-cover" />
                    <span>
                      <span className="block font-medium hover:underline">{p.name}</span>
                      <span className="text-xs text-muted">
                        {p.variants.length} variants{p.tags.length > 0 && ` · ${p.tags.join(', ')}`}
                      </span>
                    </span>
                  </Link>
                </td>
                <td className="px-5 py-3 text-muted">
                  {p.categoryName} / {p.subcategory}
                </td>
                <td className="whitespace-nowrap px-5 py-3">
                  {formatPrice(p.price.INR, 'INR')}
                  <span className="block text-xs text-muted">{formatPrice(p.price.USD, 'USD')}</span>
                </td>
                <td className="px-5 py-3">
                  <span className={cn('font-medium', p.stock === 0 ? 'text-danger' : p.variants.some((v) => v.stock <= 3) && 'text-amber-700')}>{p.stock}</span>
                  {p.variants.some((v) => v.stock === 0) && p.stock > 0 && <span className="block text-xs text-muted">{p.variants.filter((v) => v.stock === 0).length} sold out</span>}
                </td>
                <td className="px-5 py-3">{p.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="muted">Hidden</Badge>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </>
  )
}

const empty = {
  name: '', slug: '', categoryId: '', subcategory: '', description: '', details: [], care: '',
  price: { INR: '', USD: '' }, compareAt: { INR: '', USD: '' }, tags: [], isActive: true, images: [], variants: [],
}

export function AdminProductEditor() {
  const { id } = useParams()
  const isNew = id === 'new'
  const { data, loading } = useAsync(() => (isNew ? Promise.resolve(null) : api.get(`/admin/products/${id}`)), [id])
  const cats = useAsync(() => api.get('/admin/categories'), [])
  usePageTitle(isNew ? 'Admin · New product' : `Admin · ${data?.name || 'Product'}`)
  if ((!isNew && loading) || cats.loading) return <Skeleton className="h-96" />
  if (!isNew && !data) return <p>Product not found.</p>
  return <ProductForm key={id} initial={isNew ? empty : data} categories={cats.data || []} isNew={isNew} />
}

function ProductForm({ initial, categories, isNew }) {
  const navigate = useNavigate()
  const toast = useUI((s) => s.toast)
  const reloadCatalog = useCatalog((s) => s.load)
  const [p, setP] = useState(() => ({
    ...initial,
    compareAt: initial.compareAt || { INR: '', USD: '' },
    variants: initial.variants.map((v) => ({ ...v, colorHex: v.colorHex || initial.colors?.find((c) => c.name === v.color)?.hex || '#cccccc' })),
  }))
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})
  const set = (k, v) => setP((x) => ({ ...x, [k]: v }))
  const storeCats = useCatalog((s) => s.categories)
  const subSuggestions = useMemo(() => storeCats.find((c) => c.id === p.categoryId)?.subcategories || [], [storeCats, p.categoryId])

  const save = async () => {
    setSaving(true)
    setErrors({})
    const body = {
      ...p,
      details: p.details.map((d) => d.trim()).filter(Boolean),
      compareAt: p.compareAt.INR || p.compareAt.USD ? { INR: p.compareAt.INR || null, USD: p.compareAt.USD || null } : null,
      variants: p.variants.map(({ id, size, color, colorHex, stock, sku }) => ({ id, size, color, colorHex, stock: Number(stock) || 0, sku })),
    }
    try {
      const saved = isNew ? await api.post('/admin/products', body) : await api.put(`/admin/products/${p.id}`, body)
      toast(isNew ? 'Product created' : 'Changes saved')
      reloadCatalog(true)
      if (isNew) navigate(`/admin/products/${saved.id}`, { replace: true })
      else setP((x) => ({ ...x, variants: saved.variants.map((v) => ({ ...v })) }))
    } catch (e) {
      setErrors(e.fields || {})
      toast(e.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!window.confirm(`Delete "${p.name}"? Products with orders are hidden instead of deleted.`)) return
    const res = await api.del(`/admin/products/${p.id}`)
    toast(res.message || 'Product deleted')
    navigate('/admin/products')
  }

  const err = (k) => errors[k]

  return (
    <>
      <Link to="/admin/products" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft size={15} /> Products
      </Link>
      <AdminTitle title={isNew ? 'New product' : p.name || 'Edit product'}>
        {!isNew && (
          <>
            <ButtonLink to={`/product/${initial.slug}`} target="_blank" variant="ghost" size="sm">
              View in store
            </ButtonLink>
            <Button variant="outline" size="sm" onClick={remove} className="border-danger text-danger hover:bg-danger hover:text-white">
              <Trash2 size={15} /> Delete
            </Button>
          </>
        )}
        <Button size="sm" onClick={save} loading={saving}>
          {isNew ? 'Create product' : 'Save changes'}
        </Button>
      </AdminTitle>

      {Object.keys(errors).length > 0 && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-danger">
          <p className="font-semibold">Please fix the following:</p>
          <ul className="mt-1 list-disc pl-5">
            {Object.entries(errors).map(([k, v]) => (
              <li key={k}>
                {k.replace(/\.(\d+)\./, (_, n) => ` #${Number(n) + 1} `)}: {v}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title="Details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" className="sm:col-span-2" value={p.name} onChange={(e) => set('name', e.target.value)} error={err('name')} />
              <Field label="URL slug" value={p.slug} onChange={(e) => set('slug', e.target.value)} hint="Leave blank to generate from the name" />
              <Field label="Category" error={err('categoryId')}>
                <select className="field" value={p.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
                  <option value="">Choose…</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Sub-category" value={p.subcategory} onChange={(e) => set('subcategory', e.target.value)} list="subs" error={err('subcategory')} placeholder="e.g. T-Shirts" />
              <datalist id="subs">
                {(subSuggestions.length ? subSuggestions : storeCats.flatMap((c) => c.subcategories)).map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
              <Field label="Description" className="sm:col-span-2">
                <textarea rows={4} className="field resize-y" value={p.description} onChange={(e) => set('description', e.target.value)} />
              </Field>
              <Field label="Details & fit (one per line)" className="sm:col-span-2">
                <textarea rows={4} className="field resize-y" value={p.details.join('\n')} onChange={(e) => set('details', e.target.value.split('\n'))} />
              </Field>
              <Field label="Care instructions" value={p.care} onChange={(e) => set('care', e.target.value)} />
              <Field label="HSN code (GST)" value={p.hsn || ''} onChange={(e) => set('hsn', e.target.value)} placeholder="Auto from sub-category" error={err('hsn')} hint="Printed on GST invoices" />
            </div>
          </Panel>

          <ImagesPanel images={p.images} onChange={(images) => set('images', images)} />
          <VariantsPanel variants={p.variants} onChange={(v) => set('variants', v)} error={err('variants')} />
        </div>

        <div className="space-y-6">
          <Panel title="Visibility">
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>
                <span className="block font-medium">Show in store</span>
                <span className="text-xs text-muted">Hidden products can't be bought</span>
              </span>
              <input type="checkbox" checked={p.isActive} onChange={(e) => set('isActive', e.target.checked)} className="size-5 accent-ink" />
            </label>
            <div className="mt-5 border-t border-line pt-4">
              <p className="mb-2 text-sm font-medium">Labels</p>
              <div className="flex flex-wrap gap-2">
                {['new', 'sale', 'bestseller'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => set('tags', p.tags.includes(t) ? p.tags.filter((x) => x !== t) : [...p.tags, t])}
                    className={cn('rounded-full border px-3 py-1.5 text-xs font-medium capitalize', p.tags.includes(t) ? 'border-ink bg-ink text-white' : 'border-line hover:border-ink')}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </Panel>
          <Panel title="Pricing">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Price ₹ (incl. GST)" type="number" min="0" step="1" value={p.price.INR} onChange={(e) => set('price', { ...p.price, INR: e.target.value })} error={err('price.INR')} />
              <Field label="Compare-at ₹" type="number" min="0" step="1" value={p.compareAt.INR ?? ''} onChange={(e) => set('compareAt', { ...p.compareAt, INR: e.target.value })} />
              <Field label="Price $" type="number" min="0" step="0.01" value={p.price.USD} onChange={(e) => set('price', { ...p.price, USD: e.target.value })} error={err('price.USD')} />
              <Field label="Compare-at $" type="number" min="0" step="0.01" value={p.compareAt.USD ?? ''} onChange={(e) => set('compareAt', { ...p.compareAt, USD: e.target.value })} />
            </div>
            <p className="mt-3 text-xs text-muted">Set a compare-at price higher than the price to show a sale discount.</p>
          </Panel>
          {!isNew && (
            <Panel title="Stats">
              <p className="text-sm">
                Rating <strong>{initial.rating}</strong> from {initial.reviewCount} reviews
              </p>
              <p className="mt-1 text-sm">
                Total stock <strong>{p.variants.reduce((n, v) => n + (Number(v.stock) || 0), 0)}</strong>
              </p>
            </Panel>
          )}
        </div>
      </div>
    </>
  )
}

function ImagesPanel({ images, onChange }) {
  const fileRef = useRef(null)
  const [uploading, setUploading] = useState(false)
  const [url, setUrl] = useState('')
  const toast = useUI((s) => s.toast)

  const upload = async (files) => {
    if (!files?.length) return
    const form = new FormData()
    for (const f of files) form.append('images', f)
    setUploading(true)
    try {
      const { urls } = await api.upload('/admin/uploads', form)
      onChange([...images, ...urls])
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }
  const move = (i, d) => {
    const next = [...images]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    onChange(next)
  }

  return (
    <Panel title="Images" action={<span className="text-xs text-muted">First image is the main photo</span>}>
      <div
        className="grid grid-cols-3 gap-3 sm:grid-cols-4"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          upload(e.dataTransfer.files)
        }}
      >
        {images.map((img, i) => (
          <div key={img + i} className="group relative overflow-hidden rounded-xl bg-sand">
            <img src={sizedImage(img, 300)} alt="" className="aspect-[3/4] w-full object-cover" />
            {i === 0 && <span className="absolute left-2 top-2 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold">MAIN</span>}
            <div className="absolute inset-x-2 bottom-2 flex justify-between opacity-0 transition group-hover:opacity-100">
              <div className="flex gap-1">
                {i > 0 && (
                  <button type="button" onClick={() => move(i, -1)} className="grid size-7 place-items-center rounded-full bg-white shadow" aria-label="Move left">
                    <ArrowLeft size={13} />
                  </button>
                )}
                {i < images.length - 1 && (
                  <button type="button" onClick={() => move(i, 1)} className="grid size-7 place-items-center rounded-full bg-white shadow" aria-label="Move right">
                    <ArrowRight size={13} />
                  </button>
                )}
              </div>
              <button type="button" onClick={() => onChange(images.filter((_, j) => j !== i))} className="grid size-7 place-items-center rounded-full bg-white text-danger shadow" aria-label="Remove image">
                <X size={13} />
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="grid aspect-[3/4] place-items-center rounded-xl border-2 border-dashed border-line text-muted transition hover:border-ink hover:text-ink"
        >
          <span className="flex flex-col items-center gap-2 text-xs font-medium">
            {uploading ? <span className="size-5 animate-spin rounded-full border-2 border-current border-r-transparent" /> : <ImagePlus size={22} />}
            {uploading ? 'Uploading…' : 'Upload or drop'}
          </span>
        </button>
      </div>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={(e) => upload(e.target.files)} />
      <div className="mt-4 flex gap-2">
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="…or paste an image URL" className="field h-10 py-2" />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!/^https?:\/\//.test(url)}
          onClick={() => {
            onChange([...images, url.trim()])
            setUrl('')
          }}
        >
          <Link2 size={14} /> Add
        </Button>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
        <Upload size={12} /> JPG, PNG, WebP or AVIF up to 5 MB. Use portrait 3:4 photos for best results.
      </p>
    </Panel>
  )
}

function VariantsPanel({ variants, onChange, error }) {
  const [gen, setGen] = useState({ sizes: 'S, M, L, XL', colors: 'Black:#141414, White:#f5f5f2', stock: 10 })
  const update = (i, k, v) => onChange(variants.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  const generate = () => {
    const sizes = gen.sizes.split(',').map((s) => s.trim()).filter(Boolean)
    const colors = gen.colors
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean)
      .map((c) => {
        const [name, hex] = c.split(':').map((s) => s.trim())
        return { name, hex: /^#[0-9a-f]{6}$/i.test(hex || '') ? hex : '#cccccc' }
      })
    const existing = new Set(variants.map((v) => `${v.size}|${v.color}`))
    const added = colors.flatMap((c) => sizes.filter((s) => !existing.has(`${s}|${c.name}`)).map((s) => ({ size: s, color: c.name, colorHex: c.hex, stock: Number(gen.stock) || 0 })))
    onChange([...variants, ...added])
  }

  return (
    <Panel title="Variants & stock" action={<span className="text-xs text-muted">{variants.length} variants</span>} padded={false}>
      <div className="grid gap-3 border-b border-line bg-paper p-4 sm:grid-cols-[1fr_1.4fr_80px_auto] sm:items-end">
        <Field label="Sizes" value={gen.sizes} onChange={(e) => setGen({ ...gen, sizes: e.target.value })} hint="Comma separated" />
        <Field label="Colours" value={gen.colors} onChange={(e) => setGen({ ...gen, colors: e.target.value })} hint="Name:#hex, comma separated" />
        <Field label="Stock" type="number" min="0" value={gen.stock} onChange={(e) => setGen({ ...gen, stock: e.target.value })} hint=" " />
        <Button type="button" variant="outline" size="sm" onClick={generate} className="mb-5">
          <Sparkles size={14} /> Generate
        </Button>
      </div>
      {error && <p className="px-5 pt-3 text-sm text-danger">{error}</p>}
      <Table head={['Size', 'Colour', 'Swatch', 'Stock', 'SKU', '']}>
        {variants.map((v, i) => (
          <tr key={v.id || i}>
            <td className="px-5 py-2">
              <input className="field h-9 w-24 py-1" value={v.size} onChange={(e) => update(i, 'size', e.target.value)} />
            </td>
            <td className="px-5 py-2">
              <input className="field h-9 w-32 py-1" value={v.color} onChange={(e) => update(i, 'color', e.target.value)} />
            </td>
            <td className="px-5 py-2">
              <input type="color" value={v.colorHex} onChange={(e) => update(i, 'colorHex', e.target.value)} className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-white p-1" aria-label="Colour swatch" />
            </td>
            <td className="px-5 py-2">
              <input type="number" min="0" className={cn('field h-9 w-24 py-1', Number(v.stock) === 0 && 'border-danger/50 text-danger')} value={v.stock} onChange={(e) => update(i, 'stock', e.target.value)} />
            </td>
            <td className="px-5 py-2 font-mono text-xs text-muted">{v.sku || 'auto'}</td>
            <td className="px-5 py-2">
              <button type="button" onClick={() => onChange(variants.filter((_, j) => j !== i))} className="grid size-8 place-items-center rounded-full text-muted hover:bg-red-50 hover:text-danger" aria-label="Remove variant">
                <Trash2 size={15} />
              </button>
            </td>
          </tr>
        ))}
      </Table>
      <div className="p-4">
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange([...variants, { size: '', color: '', colorHex: '#cccccc', stock: 0 }])}>
          <Plus size={14} /> Add variant
        </Button>
      </div>
    </Panel>
  )
}
