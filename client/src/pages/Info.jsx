import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Clock, Leaf, Mail, MapPin, MessageCircle, Phone, Recycle, Search, Sparkles, Users } from 'lucide-react'
import { Accordion, Breadcrumbs, Button, ButtonLink, Field, PageHeader } from '../components/ui'
import { site } from '../config/site'
import { usePageTitle } from '../hooks/useAsync'
import { sendContactMessage, trackOrder } from '../services/api'
import { useAuth, useUI } from '../store'
import { OrderTimeline, StatusBadge } from './account/Account'
import { cn, formatDate, formatPrice, sizedImage, unsplash } from '../lib/utils'

const crumbs = (label) => <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label }]} />

export function About() {
  usePageTitle('About us')
  return (
    <>
      <section className="container-x grid items-center gap-12 py-16 md:py-24 lg:grid-cols-2">
        <div>
          {crumbs('About')}
          <p className="eyebrow mt-6">Our story</p>
          <h1 className="h-display mt-3 text-5xl leading-tight md:text-6xl">
            Fewer, better <em className="text-accent">things.</em>
          </h1>
          <p className="mt-6 text-lg leading-8 text-muted">
            {site.name} started in 2021 in a small Mumbai studio with one idea: everyday clothing should be beautifully made, fairly priced and built to last.
            Today we design for 50,000+ customers across India and 50 countries — still obsessing over every seam.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <img src={unsplash('1490481651871-ab68de25d43d', 700)} alt="Our studio" className="aspect-[3/4] rounded-3xl object-cover" />
          <img src={unsplash('1445205170230-053b83016050', 700)} alt="Our store" className="mt-12 aspect-[3/4] rounded-3xl object-cover" />
        </div>
      </section>
      <section className="bg-sand/70 py-20">
        <div className="container-x grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {[
            [Leaf, 'Natural fabrics', 'Organic cotton, linen and responsibly sourced leather.'],
            [Users, 'Fair production', 'Audited partner factories paying living wages.'],
            [Recycle, 'Less waste', 'Plastic-free packaging and small-batch production.'],
            [Sparkles, 'Built to last', 'Tested for 50+ washes before anything goes on sale.'],
          ].map(([Icon, t, d]) => (
            <div key={t} className="card p-7">
              <Icon className="text-accent" />
              <h3 className="mt-4 font-semibold">{t}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{d}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="container-x py-20 text-center">
        <h2 className="h-display text-4xl">Join the community</h2>
        <p className="mx-auto mt-3 max-w-lg text-muted">Be the first to know about new drops, behind-the-scenes stories and members-only offers.</p>
        <ButtonLink to="/register" className="mt-8">
          Create an account
        </ButtonLink>
      </section>
    </>
  )
}

export function Contact() {
  usePageTitle('Contact us')
  const user = useAuth((s) => s.user)
  const [params] = useSearchParams()
  const toast = useUI((s) => s.toast)
  const [loading, setLoading] = useState(false)
  return (
    <>
      <PageHeader title="Get in touch" text="Questions about an order, sizing or a collaboration? We usually reply within 24 hours.">
        {crumbs('Contact')}
      </PageHeader>
      <section className="container-x grid grid-cols-1 gap-10 py-14 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-4">
          {[
            [Mail, 'Email', site.email, `mailto:${site.email}`],
            [Phone, 'Phone', site.phone, `tel:${site.phone.replace(/\s/g, '')}`],
            [MessageCircle, 'WhatsApp', 'Chat with us', '#'],
            [MapPin, 'Studio', site.address],
            [Clock, 'Hours', 'Mon–Sat, 10:00 AM – 7:00 PM IST'],
          ].map(([Icon, t, v, href]) => (
            <div key={t} className="card flex gap-4 p-5">
              <div className="grid size-11 shrink-0 place-items-center rounded-full bg-sand">
                <Icon size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold">{t}</p>
                {href ? (
                  <a href={href} className="break-words text-sm text-muted hover:text-ink">
                    {v}
                  </a>
                ) : (
                  <p className="text-sm text-muted">{v}</p>
                )}
              </div>
            </div>
          ))}
        </div>
        <form
          className="card p-6 md:p-10 lg:col-span-8"
          onSubmit={async (e) => {
            e.preventDefault()
            const formEl = e.currentTarget
            setLoading(true)
            try {
              await sendContactMessage(Object.fromEntries(new FormData(formEl)))
              formEl.reset()
              toast("Message sent — we'll get back to you soon.")
            } catch (err) {
              toast(err.fields?.message || err.message, 'error')
            } finally {
              setLoading(false)
            }
          }}
        >
          <h2 className="text-xl font-semibold">Send us a message</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <Field label="Name" name="name" required defaultValue={user?.name} />
            <Field label="Email" name="email" type="email" required defaultValue={user?.email} />
            <Field label="Order number (optional)" name="order" placeholder="e.g. VST20481937" defaultValue={params.get('order') || ''} />
            <Field label="Topic">
              <select name="topic" className="field">
                <option>Order status</option>
                <option>Returns & exchanges</option>
                <option>Sizing help</option>
                <option>Payment issue</option>
                <option>Wholesale / collaborations</option>
                <option>Other</option>
              </select>
            </Field>
            <Field label="Message" className="sm:col-span-2">
              <textarea name="message" required minLength={10} rows={6} className="field resize-none" />
            </Field>
          </div>
          <Button type="submit" size="lg" className="mt-6" loading={loading}>
            Send message
          </Button>
        </form>
      </section>
    </>
  )
}

const FAQS = {
  'Orders & payment': [
    ['What payment methods do you accept?', 'In India we accept UPI, all major credit/debit cards (Visa, Mastercard, RuPay, Amex), net banking, wallets and Cash on Delivery via Razorpay. Internationally we accept cards, Apple Pay and Google Pay via Stripe.'],
    ['Is it safe to pay on your website?', 'Yes. Payments are processed by PCI-DSS Level 1 certified gateways. We never see or store your full card details.'],
    ['Can I change or cancel my order?', 'You can cancel any time before the order is shipped from My Account → Orders, or by contacting support. Once shipped, you can return it after delivery.'],
    ['Do you offer Cash on Delivery?', 'Yes, COD is available across most Indian PIN codes for orders up to ₹10,000. A small handling fee applies.'],
  ],
  'Shipping & delivery': [
    ['How long does delivery take?', 'Within India: 3–7 business days (express 1–3). International: 6–12 business days (express 3–5).'],
    ['Do you ship internationally?', 'Yes — we ship to 50+ countries. Duties and taxes are shown at checkout where applicable.'],
    ['How do I track my order?', 'You will receive tracking details by email and SMS once your order ships. You can also use the Track Order page.'],
  ],
  'Returns & exchanges': [
    ['What is your return policy?', 'Unworn items with original tags can be returned within 15 days of delivery for a full refund or exchange.'],
    ['How long do refunds take?', 'Refunds are initiated within 48 hours of the return passing quality check and typically reflect in 5–7 business days. COD refunds are made to your bank account or as store credit.'],
    ['Are sale items returnable?', 'Yes, unless marked “Final sale” on the product page.'],
  ],
}

export function FAQ() {
  usePageTitle('FAQs')
  return (
    <>
      <PageHeader title="Frequently asked questions" text="Can't find what you're looking for? Our team is happy to help.">
        {crumbs('FAQ')}
      </PageHeader>
      <section className="container-x grid grid-cols-1 gap-12 py-14 lg:grid-cols-12">
        <div className="space-y-12 lg:col-span-8">
          {Object.entries(FAQS).map(([group, qs]) => (
            <div key={group}>
              <h2 className="h-display mb-4 text-2xl">{group}</h2>
              <Accordion defaultOpen={-1} items={qs.map(([q, a]) => ({ title: q, content: a }))} />
            </div>
          ))}
        </div>
        <aside className="lg:col-span-4">
          <div className="card sticky top-28 p-7">
            <h3 className="h-display text-2xl">Still need help?</h3>
            <p className="mt-2 text-sm text-muted">Our support team is available Monday to Saturday, 10 AM – 7 PM IST.</p>
            <ButtonLink to="/contact" className="mt-6 w-full">
              Contact support
            </ButtonLink>
          </div>
        </aside>
      </section>
    </>
  )
}

const SIZE_TABLES = {
  apparel: {
    head: ['Size', 'Chest (in)', 'Waist (in)', 'Hip (in)', 'IN / UK', 'US', 'EU'],
    rows: [
      ['XS', '32–34', '26–28', '33–35', '6', '2', '34'],
      ['S', '35–37', '29–31', '36–38', '8', '4', '36'],
      ['M', '38–40', '32–34', '39–41', '10', '6', '38'],
      ['L', '41–43', '35–37', '42–44', '12', '8', '40'],
      ['XL', '44–46', '38–40', '45–47', '14', '10', '42'],
      ['XXL', '47–49', '41–43', '48–50', '16', '12', '44'],
    ],
  },
  bottoms: {
    head: ['Size', 'Waist (in)', 'Hip (in)', 'Inseam (in)'],
    rows: [
      ['28', '28', '35', '31'],
      ['30', '30', '37', '32'],
      ['32', '32', '39', '32'],
      ['34', '34', '41', '33'],
      ['36', '36', '43', '33'],
    ],
  },
  shoes: {
    head: ['UK / IN', 'US (M)', 'US (W)', 'EU', 'Foot length (cm)'],
    rows: [
      ['6', '7', '8.5', '40', '24.6'],
      ['7', '8', '9.5', '41', '25.4'],
      ['8', '9', '10.5', '42', '26.2'],
      ['9', '10', '11.5', '43', '27.1'],
      ['10', '11', '12.5', '44.5', '27.9'],
      ['11', '12', '13.5', '45.5', '28.8'],
    ],
  },
}

export function SizeTable({ type = 'apparel' }) {
  const t = SIZE_TABLES[type]
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-sand/70">
          <tr>
            {t.head.map((h) => (
              <th key={h} className="whitespace-nowrap px-4 py-3 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {t.rows.map((r) => (
            <tr key={r[0]} className="hover:bg-paper">
              {r.map((c, i) => (
                <td key={i} className={cn('whitespace-nowrap px-4 py-3', i === 0 ? 'font-semibold' : 'text-ink-soft')}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function SizeGuide() {
  usePageTitle('Size guide')
  const [tab, setTab] = useState('apparel')
  return (
    <>
      <PageHeader title="Size guide" text="Measurements are body measurements. If you're between sizes, we recommend sizing up for a relaxed fit.">
        {crumbs('Size guide')}
      </PageHeader>
      <section className="container-x py-14">
        <div className="mb-6 flex gap-2">
          {[
            ['apparel', 'Clothing'],
            ['bottoms', 'Jeans & bottoms'],
            ['shoes', 'Footwear'],
          ].map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={cn('rounded-full px-4 py-2 text-sm font-medium', tab === k ? 'bg-ink text-white' : 'bg-sand hover:bg-line')}>
              {l}
            </button>
          ))}
        </div>
        <SizeTable type={tab} />
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            ['Chest', 'Measure around the fullest part of your chest, keeping the tape horizontal.'],
            ['Waist', 'Measure around your natural waistline, the narrowest part of your torso.'],
            ['Hip', 'Stand with feet together and measure around the fullest part of your hips.'],
          ].map(([t, d]) => (
            <div key={t} className="card p-6">
              <h3 className="font-semibold">How to measure: {t}</h3>
              <p className="mt-2 text-sm text-muted">{d}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

export function TrackOrder() {
  usePageTitle('Track your order')
  const [error, setError] = useState('')
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(false)
  return (
    <>
      <PageHeader title="Track your order" text="Enter your order number and the email or phone used at checkout.">
        {crumbs('Track order')}
      </PageHeader>
      <section className="container-x max-w-3xl py-14">
        <form
          className="card mx-auto max-w-xl space-y-4 p-6 md:p-8"
          onSubmit={async (e) => {
            e.preventDefault()
            const f = Object.fromEntries(new FormData(e.currentTarget))
            setLoading(true)
            setError('')
            try {
              setOrder(await trackOrder(f.order, f.contact))
            } catch (err) {
              setOrder(null)
              setError(err.message)
            } finally {
              setLoading(false)
            }
          }}
        >
          <Field label="Order number" name="order" required placeholder="e.g. VST20481937" />
          <Field label="Email or phone" name="contact" required />
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button type="submit" size="lg" className="w-full" loading={loading}>
            <Search size={16} /> Track order
          </Button>
        </form>

        {order && (
          <div className="card mt-8 animate-slide-up p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">Order #{order.id}</h2>
                <p className="text-sm text-muted">
                  Placed {formatDate(order.createdAt)} · {order.items.reduce((n, i) => n + i.qty, 0)} item(s) · {formatPrice(order.total, order.currency)}
                </p>
              </div>
              <StatusBadge status={order.status} />
            </div>
            <OrderTimeline order={order} />
            {order.awb && (
              <p className="mt-6 rounded-xl bg-sand/70 p-3 text-sm">
                Shipped with <strong>{order.courier}</strong> · Tracking no. <strong>{order.awb}</strong>
              </p>
            )}
            <ul className="mt-6 flex flex-wrap gap-3">
              {order.items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 rounded-xl bg-sand/50 p-2 pr-4 text-xs">
                  <img src={sizedImage(i.image, 100)} alt="" className="size-10 rounded-lg object-cover" />
                  <span>
                    {i.name} · {i.size} × {i.qty}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </>
  )
}

export function NotFound() {
  usePageTitle('Page not found')
  return (
    <div className="container-x flex flex-col items-center py-28 text-center">
      <p className="h-display text-[120px] leading-none text-line md:text-[180px]">404</p>
      <h1 className="h-display -mt-4 text-4xl">Page not found</h1>
      <p className="mt-3 max-w-md text-muted">The page you're looking for doesn't exist or has moved. Let's get you back on track.</p>
      <div className="mt-8 flex gap-3">
        <ButtonLink to="/">Go home</ButtonLink>
        <ButtonLink to="/shop" variant="outline">
          Browse shop
        </ButtonLink>
      </div>
      <Link to="/contact" className="mt-6 text-sm underline">
        Report a broken link
      </Link>
    </div>
  )
}
