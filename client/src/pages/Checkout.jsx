import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { ArrowLeft, Check, ChevronDown, CreditCard, Landmark, Lock, ShieldCheck, Smartphone, Truck, Wallet, Banknote, Zap } from 'lucide-react'
import { Button, Field } from '../components/ui'
import { CouponForm, SummaryRows } from '../components/product/Summary'
import { CurrencySwitcher } from '../components/layout/Header'
import { currencies, site } from '../config/site'
import { usePageTitle } from '../hooks/useAsync'
import { getAddresses, placeOrder } from '../services/api'
import { PaymentCancelled, payForOrder } from '../lib/payments'
import { computeTotals, useAuth, useCart, usePrefs, useUI } from '../store'
import { cn, formatPrice, sizedImage } from '../lib/utils'

const INDIAN_STATES = ['Andhra Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal']
const COUNTRIES = ['India', 'United States', 'United Kingdom', 'Canada', 'Australia', 'United Arab Emirates', 'Singapore', 'Germany', 'France', 'Netherlands', 'Saudi Arabia', 'New Zealand']
const STEPS = ['Information', 'Delivery', 'Payment']

const PAYMENT_METHODS = {
  INR: [
    { id: 'upi', label: 'UPI', desc: 'Google Pay, PhonePe, Paytm & more', icon: Smartphone },
    { id: 'card', label: 'Credit / Debit card', desc: 'Visa, Mastercard, RuPay, Amex', icon: CreditCard },
    { id: 'netbanking', label: 'Net banking', desc: 'All major Indian banks', icon: Landmark },
    { id: 'wallet', label: 'Wallets', desc: 'Paytm, Amazon Pay, Mobikwik', icon: Wallet },
    { id: 'cod', label: 'Cash on delivery', desc: 'Pay when your order arrives', icon: Banknote },
  ],
  USD: [
    { id: 'card', label: 'Credit / Debit card', desc: 'Visa, Mastercard, Amex, Discover', icon: CreditCard },
    { id: 'wallet', label: 'Apple Pay / Google Pay', desc: 'Fast checkout with your device', icon: Smartphone },
  ],
}

export default function Checkout() {
  usePageTitle('Checkout')
  const navigate = useNavigate()
  const { items, coupon, clear } = useCart()
  const currency = usePrefs((s) => s.currency)
  const user = useAuth((s) => s.user)
  const cfg = currencies[currency]
  const toast = useUI((s) => s.toast)
  const [saved, setSaved] = useState([])

  // Returning from a cancelled Stripe payment (?resume=ORDER_ID): restore what the shopper typed
  const [params] = useSearchParams()
  const resumed = useState(() => {
    const s = loadCheckout()
    return params.get('resume') && s?.pending?.id === params.get('resume') ? s : null
  })[0]

  const [step, setStep] = useState(resumed?.step ?? 0)
  const [shippingMethod, setShippingMethod] = useState(resumed?.shippingMethod || 'standard')
  const [paymentMethod, setPaymentMethod] = useState(resumed?.paymentMethod || PAYMENT_METHODS[currency][0].id)
  const [pending, setPending] = useState(resumed?.pending || null)
  const [placing, setPlacing] = useState(false)
  const [showSummary, setShowSummary] = useState(false)
  const [errors, setErrors] = useState({})
  const [form, setForm] = useState(
    resumed?.form || {
      email: user?.email || '', phone: '', newsletter: true,
      firstName: '', lastName: '', address1: '', address2: '', city: '',
      state: '', pincode: '', country: currency === 'INR' ? 'India' : 'United States',
      gstin: '', billingSame: true,
    },
  )

  const applyAddress = (a) =>
    setForm((f) => {
      const [firstName, ...rest] = a.name.split(' ')
      return { ...f, firstName, lastName: rest.join(' '), address1: a.line1, address2: a.line2 || '', city: a.city, state: a.state, pincode: a.pincode, country: a.country, phone: f.phone || a.phone }
    })

  // Signed-in shoppers: prefill contact details and their default saved address
  useEffect(() => {
    if (resumed) toast('Payment was cancelled — your order is saved. You can try again.', 'error')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!user || resumed) return
    setForm((f) => ({ ...f, email: f.email || user.email, phone: f.phone || user.phone || '' }))
    getAddresses()
      .then((list) => {
        setSaved(list)
        const def = list.find((a) => a.isDefault) || list[0]
        if (def) applyAddress(def)
      })
      .catch(() => {})
  }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Keep payment method valid if the shopper switches currency mid-checkout
  const methods = PAYMENT_METHODS[currency]
  const activeMethod = methods.find((m) => m.id === paymentMethod) ? paymentMethod : methods[0].id
  const t = computeTotals(items, coupon, currency, { shippingMethod, paymentMethod: activeMethod })

  if (items.length === 0 && !placing) return <Navigate to="/cart" replace />

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const isIndia = form.country === 'India'

  const validateInfo = () => {
    const e = {}
    if (!/^\S+@\S+\.\S+$/.test(form.email)) e.email = 'Enter a valid email'
    if (!/^[+\d][\d\s-]{7,}$/.test(form.phone)) e.phone = 'Enter a valid phone number'
    ;['firstName', 'lastName', 'address1', 'city', 'state'].forEach((k) => !form[k].trim() && (e[k] = 'Required'))
    if (isIndia ? !/^[1-9][0-9]{5}$/.test(form.pincode) : form.pincode.trim().length < 3) e.pincode = isIndia ? 'Enter a 6-digit PIN code' : 'Enter a valid postal code'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const next = () => {
    if (step === 0 && !validateInfo()) return
    setStep((s) => s + 1)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const orderPayload = () => ({
    currency,
    paymentMethod: activeMethod,
    shippingMethod,
    couponCode: t.couponActive ? coupon.code : null,
    items: items.map((i) => ({ productId: i.productId, size: i.size, color: i.color, qty: i.qty })),
    contact: { email: form.email, phone: form.phone, newsletter: form.newsletter },
    address: { firstName: form.firstName, lastName: form.lastName, line1: form.address1, line2: form.address2, city: form.city, state: form.state, pincode: form.pincode, country: form.country },
    gstin: form.gstin || null,
  })
  // Same bag + address + prepaid → reuse the unpaid order on retry instead of creating a duplicate
  const orderKey = (p) => JSON.stringify({ ...p, paymentMethod: p.paymentMethod === 'cod' ? 'cod' : 'prepaid', contact: { ...p.contact, newsletter: undefined } })

  const pay = async () => {
    setPlacing(true)
    try {
      const payload = orderPayload()
      const key = orderKey(payload)
      let order = pending?.key === key ? { id: pending.id } : null
      // The server re-prices the bag, checks stock, applies the coupon and returns the real totals.
      if (!order) order = await placeOrder(payload)

      if (order.status !== 'confirmed') {
        const next = { id: order.id, key }
        setPending(next)
        saveCheckout({ form, step: 2, shippingMethod, paymentMethod: activeMethod, pending: next })
        order = await payForOrder(order, form.email) // Razorpay modal / Stripe redirect / mock
      }
      clear()
      saveCheckout(null)
      navigate(`/order-success/${order.id}`, { state: { order } })
    } catch (e) {
      setPlacing(false)
      if (e instanceof PaymentCancelled) return toast(e.message, 'error')
      if (e.status === 409 && pending) setPending(null) // order expired / changed — next attempt creates a fresh one
      const f = e.fields || {}
      const mapped = {
        email: f['contact.email'], phone: f['contact.phone'], firstName: f['address.firstName'], lastName: f['address.lastName'],
        address1: f['address.line1'], city: f['address.city'], state: f['address.state'], pincode: f['address.pincode'],
      }
      if (Object.values(mapped).some(Boolean)) {
        setErrors(Object.fromEntries(Object.entries(mapped).filter(([, v]) => v)))
        setStep(0)
      }
      toast(e.message, 'error')
    }
  }

  const err = (k) => errors[k]

  return (
    <>
      <header className="border-b border-line bg-paper">
        <div className="container-x flex h-16 items-center justify-between">
          <Link to="/" className="h-display text-2xl font-semibold tracking-[0.12em]">
            {site.name}
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 text-xs font-medium text-success sm:flex">
              <Lock size={14} /> Secure checkout
            </span>
            <CurrencySwitcher />
          </div>
        </div>
      </header>

      {/* Mobile summary toggle */}
      <button onClick={() => setShowSummary((v) => !v)} className="flex items-center justify-between border-b border-line bg-sand/60 px-4 py-4 text-sm lg:hidden">
        <span className="flex items-center gap-2 font-medium">
          {showSummary ? 'Hide' : 'Show'} order summary <ChevronDown size={16} className={cn('transition', showSummary && 'rotate-180')} />
        </span>
        <span className="font-semibold">{formatPrice(t.total, currency)}</span>
      </button>
      {showSummary && (
        <div className="border-b border-line bg-sand/40 p-4 lg:hidden">
          <OrderSummary items={items} t={t} currency={currency} coupon={coupon} />
        </div>
      )}

      <div className="container-x grid flex-1 grid-cols-1 gap-10 py-8 lg:grid-cols-12 lg:gap-16 lg:py-12">
        <div className="lg:col-span-7">
          {/* Stepper */}
          <ol className="mb-10 flex items-center gap-2 text-sm">
            {STEPS.map((s, i) => (
              <li key={s} className="flex flex-1 items-center gap-2 last:flex-none">
                <button
                  disabled={i > step}
                  onClick={() => setStep(i)}
                  className={cn('flex items-center gap-2 font-medium', i <= step ? 'text-ink' : 'text-muted')}
                >
                  <span className={cn('grid size-7 place-items-center rounded-full text-xs', i < step ? 'bg-success text-white' : i === step ? 'bg-ink text-white' : 'bg-line text-muted')}>
                    {i < step ? <Check size={14} /> : i + 1}
                  </span>
                  <span className="hidden sm:inline">{s}</span>
                </button>
                {i < STEPS.length - 1 && <span className={cn('h-px flex-1', i < step ? 'bg-success' : 'bg-line')} />}
              </li>
            ))}
          </ol>

          {step === 0 && (
            <div className="animate-fade-in space-y-10">
              <section>
                <div className="flex items-baseline justify-between">
                  <h2 className="text-xl font-semibold">Contact</h2>
                  {!user && (
                    <Link to="/login" className="text-sm underline underline-offset-2">
                      Have an account? Log in
                    </Link>
                  )}
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Email" type="email" value={form.email} onChange={set('email')} error={err('email')} autoComplete="email" />
                  <Field label="Phone" type="tel" value={form.phone} onChange={set('phone')} error={err('phone')} autoComplete="tel" hint="For delivery updates via SMS / WhatsApp" placeholder={isIndia ? '+91 98765 43210' : '+1 555 123 4567'} />
                </div>
                <label className="mt-3 flex items-center gap-2 text-sm text-ink-soft">
                  <input type="checkbox" checked={form.newsletter} onChange={set('newsletter')} className="size-4 accent-ink" /> Email me with news and offers
                </label>
              </section>

              <section>
                <h2 className="text-xl font-semibold">Shipping address</h2>
                {saved.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {saved.map((a) => (
                      <button key={a.id} type="button" onClick={() => applyAddress(a)} className="rounded-full border border-line bg-white px-3 py-1.5 text-xs font-medium hover:border-ink">
                        Use {a.label}: {a.line1.length > 26 ? a.line1.slice(0, 26) + '…' : a.line1}
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Country / Region" className="sm:col-span-2">
                    <select className="field" value={form.country} onChange={(e) => setForm((f) => ({ ...f, country: e.target.value, state: '' }))}>
                      {COUNTRIES.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="First name" value={form.firstName} onChange={set('firstName')} error={err('firstName')} autoComplete="given-name" />
                  <Field label="Last name" value={form.lastName} onChange={set('lastName')} error={err('lastName')} autoComplete="family-name" />
                  <Field label="Address" className="sm:col-span-2" value={form.address1} onChange={set('address1')} error={err('address1')} placeholder="House no., building, street" autoComplete="address-line1" />
                  <Field label="Apartment, landmark (optional)" className="sm:col-span-2" value={form.address2} onChange={set('address2')} autoComplete="address-line2" />
                  <Field label="City" value={form.city} onChange={set('city')} error={err('city')} autoComplete="address-level2" />
                  {isIndia ? (
                    <Field label="State" error={err('state')}>
                      <select className={cn('field', err('state') && 'border-danger')} value={form.state} onChange={set('state')}>
                        <option value="">Select state</option>
                        {INDIAN_STATES.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </Field>
                  ) : (
                    <Field label="State / Province" value={form.state} onChange={set('state')} error={err('state')} autoComplete="address-level1" />
                  )}
                  <Field label={isIndia ? 'PIN code' : 'Postal / ZIP code'} value={form.pincode} onChange={set('pincode')} error={err('pincode')} inputMode={isIndia ? 'numeric' : 'text'} autoComplete="postal-code" />
                  {isIndia && <Field label="GSTIN (optional)" value={form.gstin} onChange={set('gstin')} hint="For a GST invoice for your business" />}
                </div>
                {!isIndia && currency === 'INR' && (
                  <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Shipping outside India? Switch currency to USD at the top for international pricing.</p>
                )}
              </section>
              <Nav onNext={next} nextLabel="Continue to delivery" />
            </div>
          )}

          {step === 1 && (
            <div className="animate-fade-in space-y-8">
              <Recap form={form} onEdit={() => setStep(0)} />
              <section>
                <h2 className="text-xl font-semibold">Delivery method</h2>
                <div className="mt-4 space-y-3">
                  {[
                    { id: 'standard', icon: Truck, label: 'Standard delivery', eta: isIndia ? '3–7 business days' : '6–12 business days', price: t.freeShip ? 0 : cfg.shippingFee },
                    { id: 'express', icon: Zap, label: 'Express delivery', eta: isIndia ? '1–3 business days' : '3–5 business days', price: (t.freeShip ? 0 : cfg.shippingFee) + cfg.expressFee },
                  ].map((m) => (
                    <RadioCard key={m.id} checked={shippingMethod === m.id} onChange={() => setShippingMethod(m.id)} name="ship">
                      <m.icon size={20} className="shrink-0" />
                      <div className="flex-1">
                        <p className="text-sm font-semibold">{m.label}</p>
                        <p className="text-xs text-muted">{m.eta}</p>
                      </div>
                      <span className="text-sm font-semibold">{m.price === 0 ? 'Free' : formatPrice(m.price, currency)}</span>
                    </RadioCard>
                  ))}
                </div>
              </section>
              <Nav onBack={() => setStep(0)} onNext={next} nextLabel="Continue to payment" />
            </div>
          )}

          {step === 2 && (
            <div className="animate-fade-in space-y-8">
              <Recap form={form} shipping={shippingMethod} onEdit={() => setStep(0)} />
              <section>
                <div className="flex items-baseline justify-between">
                  <h2 className="text-xl font-semibold">Payment</h2>
                  <span className="flex items-center gap-1 text-xs text-muted">
                    <ShieldCheck size={14} className="text-success" /> Secured by {cfg.gateway}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted">All transactions are encrypted. We never store your card details.</p>
                <div className="mt-5 space-y-3">
                  {methods.map((m) => (
                    <div key={m.id}>
                      <RadioCard checked={activeMethod === m.id} onChange={() => setPaymentMethod(m.id)} name="pay">
                        <m.icon size={20} className="shrink-0" />
                        <div className="flex-1">
                          <p className="text-sm font-semibold">{m.label}</p>
                          <p className="text-xs text-muted">{m.desc}</p>
                        </div>
                        {m.id === 'cod' && <span className="text-xs text-muted">+{formatPrice(cfg.codFee, currency)}</span>}
                      </RadioCard>
                      {activeMethod === m.id && <PaymentDetails method={m.id} currency={currency} />}
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.billingSame} onChange={set('billingSame')} className="size-4 accent-ink" />
                  Billing address same as shipping
                </label>
              </section>

              <div className="space-y-4">
                <Button size="lg" className="w-full" loading={placing} onClick={pay}>
                  <Lock size={16} /> {activeMethod === 'cod' ? 'Place order' : `Pay ${formatPrice(t.total, currency)}`}
                </Button>
                <p className="text-center text-xs text-muted">
                  By placing your order you agree to our <Link to="/terms" className="underline">Terms</Link>, <Link to="/privacy-policy" className="underline">Privacy Policy</Link> and{' '}
                  <Link to="/refund-policy" className="underline">Refund Policy</Link>.
                </p>
                <button onClick={() => setStep(1)} className="flex items-center gap-1 text-sm font-medium">
                  <ArrowLeft size={16} /> Back to delivery
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="hidden lg:col-span-5 lg:block">
          <div className="sticky top-8 rounded-3xl bg-sand/60 p-8">
            <OrderSummary items={items} t={t} currency={currency} coupon={coupon} />
          </div>
        </aside>
      </div>

      <footer className="border-t border-line py-6">
        <div className="container-x flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted">
          <Link to="/refund-policy" className="hover:text-ink">Refund policy</Link>
          <Link to="/shipping-policy" className="hover:text-ink">Shipping policy</Link>
          <Link to="/privacy-policy" className="hover:text-ink">Privacy policy</Link>
          <Link to="/terms" className="hover:text-ink">Terms of service</Link>
          <Link to="/contact" className="hover:text-ink">Contact</Link>
        </div>
      </footer>
    </>
  )
}

function OrderSummary({ items, t, currency, coupon }) {
  return (
    <div className="space-y-6">
      <ul className="space-y-4">
        {items.map((i) => (
          <li key={i.key} className="flex items-center gap-4">
            <div className="relative shrink-0">
              <img src={sizedImage(i.image, 160)} alt={i.name} className="h-20 w-16 rounded-xl object-cover" />
              <span className="absolute -right-2 -top-2 grid size-5 place-items-center rounded-full bg-ink text-[10px] font-bold text-white">{i.qty}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{i.name}</p>
              <p className="text-xs text-muted">
                {i.color} · {i.size}
              </p>
            </div>
            <span className="text-sm font-medium">{formatPrice(i.price[currency] * i.qty, currency)}</span>
          </li>
        ))}
      </ul>
      <CouponForm />
      <SummaryRows totals={t} currency={currency} coupon={coupon} />
    </div>
  )
}

function RadioCard({ checked, onChange, name, children }) {
  return (
    <label className={cn('flex cursor-pointer items-center gap-4 rounded-2xl border bg-white p-4 transition', checked ? 'border-ink ring-1 ring-ink' : 'border-line hover:border-ink/40')}>
      <input type="radio" name={name} checked={checked} onChange={onChange} className="size-4 accent-ink" />
      {children}
    </label>
  )
}

function Nav({ onBack, onNext, nextLabel }) {
  return (
    <div className="flex flex-col-reverse items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
      {onBack ? (
        <button onClick={onBack} className="flex items-center gap-1 text-sm font-medium">
          <ArrowLeft size={16} /> Back
        </button>
      ) : (
        <Link to="/cart" className="flex items-center gap-1 text-sm font-medium">
          <ArrowLeft size={16} /> Return to bag
        </Link>
      )}
      <Button size="lg" onClick={onNext}>
        {nextLabel}
      </Button>
    </div>
  )
}

function Recap({ form, shipping, onEdit }) {
  return (
    <div className="card divide-y divide-line text-sm">
      <div className="flex gap-4 p-4">
        <span className="w-20 shrink-0 text-muted">Contact</span>
        <span className="flex-1 truncate">{form.email}</span>
        <button onClick={onEdit} className="text-xs font-semibold underline">Change</button>
      </div>
      <div className="flex gap-4 p-4">
        <span className="w-20 shrink-0 text-muted">Ship to</span>
        <span className="flex-1">
          {[form.address1, form.address2, form.city, form.state, form.pincode, form.country].filter(Boolean).join(', ')}
        </span>
        <button onClick={onEdit} className="text-xs font-semibold underline">Change</button>
      </div>
      {shipping && (
        <div className="flex gap-4 p-4">
          <span className="w-20 shrink-0 text-muted">Method</span>
          <span className="flex-1 capitalize">{shipping} delivery</span>
        </div>
      )}
    </div>
  )
}

// What happens next for each method. Payment details are entered in the gateway's secure,
// PCI-DSS compliant window (Razorpay) or page (Stripe) — never on our site.
const NOTES = {
  INR: {
    upi: 'Pay with any UPI app — Google Pay, PhonePe, Paytm, BHIM — or scan a QR code in the secure Razorpay window.',
    card: 'Enter your card in the secure Razorpay window. Visa, Mastercard, RuPay and Amex supported; OTP verification as required by RBI.',
    netbanking: 'Choose your bank in the secure Razorpay window and complete payment on your bank’s site.',
    wallet: 'Pick Paytm, Amazon Pay, Mobikwik and more in the secure Razorpay window.',
  },
  USD: {
    card: 'You’ll be taken to Stripe’s secure checkout to enter your card, then brought back here.',
    wallet: 'You’ll be taken to Stripe’s secure checkout, where Apple Pay or Google Pay appear on supported devices.',
  },
}

function PaymentDetails({ method, currency }) {
  const box = 'mt-2 animate-fade-in rounded-2xl border border-line bg-white p-4'
  if (method === 'cod')
    return (
      <div className={box}>
        <p className="text-sm text-muted">
          Pay with cash or UPI when your order is delivered. A {formatPrice(currencies.INR.codFee, 'INR')} handling fee applies. Available for orders up to ₹10,000.
        </p>
      </div>
    )
  const note = NOTES[currency]?.[method]
  return note ? (
    <div className={box}>
      <p className="flex gap-2 text-sm text-muted">
        <Lock size={15} className="mt-0.5 shrink-0 text-success" /> {note}
      </p>
    </div>
  ) : null
}

// Checkout progress survives the round-trip to Stripe (session storage = this tab only)
const STORE_KEY = 'vestra-checkout'
function saveCheckout(v) {
  try {
    if (v) sessionStorage.setItem(STORE_KEY, JSON.stringify(v))
    else sessionStorage.removeItem(STORE_KEY)
  } catch {
    /* storage unavailable — resume just won't prefill */
  }
}
function loadCheckout() {
  try {
    return JSON.parse(sessionStorage.getItem(STORE_KEY) || 'null')
  } catch {
    return null
  }
}
