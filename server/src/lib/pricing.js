import { currencyRules } from '../config.js'

// Authoritative order totals. All amounts in minor units (paise / cents).
// lines: [{ unitPrice, qty }]   coupon: row from `coupons` table or null
export function computeTotals(lines, coupon, currency, { shippingMethod = 'standard', paymentMethod } = {}) {
  const rules = currencyRules[currency]
  if (!rules) throw new Error(`Unsupported currency ${currency}`)
  const count = lines.reduce((n, l) => n + l.qty, 0)
  const subtotal = lines.reduce((n, l) => n + l.unitPrice * l.qty, 0)
  const discount = coupon?.type === 'percent' ? Math.round((subtotal * coupon.value) / 100) : 0
  const afterDiscount = subtotal - discount
  const freeShip = coupon?.type === 'shipping' || afterDiscount >= rules.freeShippingThreshold
  let shipping = count === 0 || freeShip ? 0 : rules.shippingFee
  if (count && shippingMethod === 'express') shipping += rules.expressFee
  const codFee = paymentMethod === 'cod' ? rules.codFee : 0
  const tax = rules.taxIncluded ? 0 : Math.round(afterDiscount * rules.taxRate)
  const total = afterDiscount + shipping + codFee + tax
  return { count, subtotal, discount, shipping, codFee, tax, total }
}

// Minor units (DB) ⇄ major units (API / UI)
export const toMajor = (minor) => (minor == null ? null : minor / 100)
export const toMinor = (major) => (major == null || major === '' ? null : Math.round(Number(major) * 100))
