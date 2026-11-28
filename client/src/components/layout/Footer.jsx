import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, Headphones, RefreshCw, ShieldCheck, Truck } from 'lucide-react'
import { site } from '../../config/site'
import { subscribeNewsletter } from '../../services/api'
import { useUI } from '../../store'

const columns = [
  {
    title: 'Shop',
    links: [
      ['New arrivals', '/shop?tag=new'],
      ['Women', '/shop/women'],
      ['Men', '/shop/men'],
      ['Footwear', '/shop/footwear'],
      ['Accessories', '/shop/accessories'],
      ['Sale', '/shop?tag=sale'],
    ],
  },
  {
    title: 'Help',
    links: [
      ['Contact us', '/contact'],
      ['FAQs', '/faq'],
      ['Track your order', '/track-order'],
      ['Shipping policy', '/shipping-policy'],
      ['Returns & refunds', '/refund-policy'],
      ['Size guide', '/size-guide'],
    ],
  },
  {
    title: 'Company',
    links: [
      ['About us', '/about'],
      ['My account', '/account'],
      ['Wishlist', '/wishlist'],
      ['Privacy policy', '/privacy-policy'],
      ['Terms & conditions', '/terms'],
      ['Cookie policy', '/cookie-policy'],
    ],
  },
]

export const PAYMENT_BADGES = ['UPI', 'Visa', 'Mastercard', 'RuPay', 'Amex', 'Apple Pay', 'G Pay', 'COD']

const socials = {
  Instagram: 'M7 2h10a5 5 0 015 5v10a5 5 0 01-5 5H7a5 5 0 01-5-5V7a5 5 0 015-5zm5 5.5a4.5 4.5 0 100 9 4.5 4.5 0 000-9zm5.25-1.5a1.25 1.25 0 100 2.5 1.25 1.25 0 000-2.5zM12 9.5a2.5 2.5 0 110 5 2.5 2.5 0 010-5z',
  Facebook: 'M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v2.4H7.6V14h2.7v8h3.2z',
  X: 'M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.2-8.3L1.8 3h6.4l4.4 5.8L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z',
  YouTube: 'M23 7.2a3 3 0 00-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 001 7.2 31 31 0 00.5 12a31 31 0 00.5 4.8 3 3 0 002.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 002.1-2.1 31 31 0 00.5-4.8 31 31 0 00-.5-4.8zM9.7 15.1V8.9L15.5 12l-5.8 3.1z',
}

export function TrustStrip() {
  const items = [
    { icon: Truck, title: 'Free shipping', text: 'On orders above ₹1,999 / $75' },
    { icon: RefreshCw, title: '15-day returns', text: 'Easy, no-questions-asked' },
    { icon: ShieldCheck, title: 'Secure payments', text: 'PCI-DSS compliant gateways' },
    { icon: Headphones, title: 'Real human support', text: 'Mon–Sat, 10am – 7pm IST' },
  ]
  return (
    <section className="border-y border-line bg-white">
      <div className="container-x grid grid-cols-2 gap-6 py-8 lg:grid-cols-4">
        {items.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex items-center gap-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-full bg-sand">
              <Icon size={20} />
            </div>
            <div>
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-xs text-muted">{text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

export function Footer() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const toast = useUI((s) => s.toast)

  const subscribe = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      await subscribeNewsletter(email)
      setEmail('')
      toast('Thanks for subscribing! Use code WELCOME10 for 10% off.')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <footer className="bg-ink text-white">
      <div className="container-x grid gap-12 py-16 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Link to="/" className="h-display text-3xl tracking-[0.12em]">
            {site.name}
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-6 text-white/60">
            {site.tagline} Thoughtfully designed clothing, footwear and accessories — shipped across India and worldwide.
          </p>
          <form onSubmit={subscribe} className="mt-8">
            <label htmlFor="nl" className="text-sm font-semibold">
              Get 10% off your first order
            </label>
            <div className="mt-3 flex overflow-hidden rounded-full border border-white/20 bg-white/5 focus-within:border-white/60">
              <input
                id="nl"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Your email address"
                className="min-w-0 flex-1 bg-transparent px-5 py-3 text-sm outline-none placeholder:text-white/40"
              />
              <button disabled={loading} className="m-1 grid size-10 shrink-0 place-items-center rounded-full bg-white text-ink transition hover:bg-accent hover:text-white" aria-label="Subscribe">
                <ArrowRight size={18} />
              </button>
            </div>
            <p className="mt-2 text-xs text-white/40">By subscribing you agree to our Privacy Policy. Unsubscribe anytime.</p>
          </form>
        </div>

        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-8 lg:pl-12">
          {columns.map((col) => (
            <div key={col.title}>
              <p className="mb-4 text-sm font-semibold">{col.title}</p>
              <ul className="space-y-2.5 text-sm text-white/60">
                {col.links.map(([label, to]) => (
                  <li key={label}>
                    <Link to={to} className="transition hover:text-white">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="container-x flex flex-col gap-6 py-6 md:flex-row md:items-center md:justify-between">
          <div className="flex gap-2">
            {Object.entries(socials).map(([name, d]) => (
              <a key={name} href={site.social[name.toLowerCase()] || '#'} aria-label={name} className="grid size-9 place-items-center rounded-full bg-white/5 transition hover:bg-white/15">
                <svg viewBox="0 0 24 24" className="size-4 fill-white" aria-hidden="true">
                  <path d={d} fillRule="evenodd" />
                </svg>
              </a>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PAYMENT_BADGES.map((p) => (
              <span key={p} className="rounded-md border border-white/15 px-2 py-1 text-[10px] font-semibold tracking-wide text-white/70">
                {p}
              </span>
            ))}
          </div>
        </div>
        <div className="container-x flex flex-col gap-2 pb-8 text-xs text-white/40 md:flex-row md:justify-between">
          <p>
            © {new Date().getFullYear()} {site.legalName}. All rights reserved.
          </p>
          <p>GSTIN: {site.gstin}</p>
        </div>
      </div>
    </footer>
  )
}
