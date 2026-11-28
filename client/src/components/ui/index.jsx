import { useState } from 'react'
import { Link } from 'react-router'
import { ChevronDown, ChevronRight, Minus, Plus, Star } from 'lucide-react'
import { cn, formatPrice, discountPercent } from '../../lib/utils'
import { usePrefs } from '../../store'

const variants = {
  primary: 'bg-ink text-white hover:bg-ink-soft',
  accent: 'bg-accent text-white hover:bg-accent-dark',
  outline: 'border border-ink text-ink hover:bg-ink hover:text-white',
  ghost: 'text-ink hover:bg-sand',
  light: 'bg-white text-ink hover:bg-sand',
}
const sizes = { sm: 'h-9 px-4 text-sm', md: 'h-11 px-6 text-sm', lg: 'h-13 px-8 text-base' }

export function Button({ as: Comp = 'button', variant = 'primary', size = 'md', className, loading, children, ...props }) {
  return (
    <Comp
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full font-medium transition duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className,
      )}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading && <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />}
      {children}
    </Comp>
  )
}

export function ButtonLink({ to, ...props }) {
  return <Button as={Link} to={to} {...props} />
}

export function Price({ price, compareAt, className, size = 'md' }) {
  const currency = usePrefs((s) => s.currency)
  const value = price?.[currency]
  const compare = compareAt?.[currency]
  const off = discountPercent(value, compare)
  return (
    <div className={cn('flex flex-wrap items-baseline gap-x-2', className)}>
      <span className={cn('font-semibold text-ink', size === 'lg' ? 'text-2xl' : 'text-sm')}>{formatPrice(value, currency)}</span>
      {off > 0 && (
        <>
          <span className={cn('text-muted line-through', size === 'lg' ? 'text-base' : 'text-xs')}>{formatPrice(compare, currency)}</span>
          <span className={cn('font-semibold text-accent', size === 'lg' ? 'text-sm' : 'text-xs')}>{off}% off</span>
        </>
      )}
    </div>
  )
}

export function Rating({ value, count, size = 14, className }) {
  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <div className="flex" aria-label={`${value} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            size={size}
            className={i <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'fill-line text-line'}
          />
        ))}
      </div>
      {count != null && <span className="text-xs text-muted">({count})</span>}
    </div>
  )
}

export function Badge({ children, tone = 'dark', className }) {
  const tones = {
    dark: 'bg-ink text-white',
    accent: 'bg-accent text-white',
    light: 'bg-white/90 text-ink backdrop-blur',
    success: 'bg-green-50 text-success ring-1 ring-green-200',
    warn: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
    danger: 'bg-red-50 text-danger ring-1 ring-red-200',
    muted: 'bg-sand text-ink-soft',
  }
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide', tones[tone], className)}>
      {children}
    </span>
  )
}

export function QuantitySelector({ value, onChange, min = 1, max = 10, size = 'md' }) {
  const h = size === 'sm' ? 'h-9' : 'h-11'
  return (
    <div className={cn('inline-flex items-center rounded-full border border-line bg-white', h)}>
      <button type="button" aria-label="Decrease quantity" onClick={() => onChange(Math.max(min, value - 1))} className="grid h-full w-9 place-items-center rounded-l-full hover:bg-sand disabled:opacity-40" disabled={value <= min}>
        <Minus size={14} />
      </button>
      <span className="w-8 text-center text-sm font-medium tabular-nums">{value}</span>
      <button type="button" aria-label="Increase quantity" onClick={() => onChange(Math.min(max, value + 1))} className="grid h-full w-9 place-items-center rounded-r-full hover:bg-sand disabled:opacity-40" disabled={value >= max}>
        <Plus size={14} />
      </button>
    </div>
  )
}

export function Breadcrumbs({ items }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs text-muted">
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <ChevronRight size={12} />}
          {it.to ? (
            <Link to={it.to} className="hover:text-ink">
              {it.label}
            </Link>
          ) : (
            <span className="text-ink">{it.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}

export function Accordion({ items, defaultOpen = 0 }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="divide-y divide-line border-y border-line">
      {items.map((it, i) => (
        <div key={it.title}>
          <button
            type="button"
            onClick={() => setOpen(open === i ? -1 : i)}
            className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold"
            aria-expanded={open === i}
          >
            {it.title}
            <ChevronDown size={18} className={cn('transition', open === i && 'rotate-180')} />
          </button>
          {open === i && <div className="animate-fade-in pb-5 text-sm leading-6 text-ink-soft">{it.content}</div>}
        </div>
      ))}
    </div>
  )
}

export function Field({ label, error, hint, className, children, ...props }) {
  return (
    <label className={cn('block', className)}>
      {label && <span className="label">{label}</span>}
      {children || <input className={cn('field', error && 'border-danger')} {...props} />}
      {error ? <span className="mt-1 block text-xs text-danger">{error}</span> : hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      {Icon && (
        <div className="mb-5 grid size-16 place-items-center rounded-full bg-sand">
          <Icon size={26} className="text-ink-soft" />
        </div>
      )}
      <h2 className="h-display text-2xl">{title}</h2>
      {text && <p className="mt-2 text-sm text-muted">{text}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function PageHeader({ eyebrow, title, text, children }) {
  return (
    <section className="border-b border-line bg-sand/60">
      <div className="container-x py-12 md:py-16">
        {children}
        {eyebrow && <p className="eyebrow mt-4">{eyebrow}</p>}
        <h1 className="h-display mt-2 text-4xl md:text-5xl">{title}</h1>
        {text && <p className="mt-3 max-w-2xl text-muted">{text}</p>}
      </div>
    </section>
  )
}

export function Skeleton({ className }) {
  return <div className={cn('animate-pulse rounded-xl bg-sand', className)} />
}

export function SectionHeading({ eyebrow, title, action, className }) {
  return (
    <div className={cn('mb-8 flex items-end justify-between gap-4', className)}>
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2 className="h-display mt-2 text-3xl md:text-4xl">{title}</h2>
      </div>
      {action}
    </div>
  )
}
