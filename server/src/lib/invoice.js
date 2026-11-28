// GST tax invoice (India) / export invoice (international) as a PDF.
// ⚠️ Tax rules here are a sensible default — have your CA confirm rates, HSN codes and wording before launch.
import PDFDocument from 'pdfkit'
import { eq, inArray, sql } from 'drizzle-orm'
import { db } from '../db/index.js'
import { counters, orderItems, orders, products } from '../db/schema.js'
import { business, gst } from '../config.js'
import { HttpError } from './http.js'

const FINAL = ['shipped', 'out_for_delivery', 'delivered', 'returned']

// Indian financial year runs April → March, e.g. "26-27"
const financialYear = (d) => {
  const y = d.getFullYear() % 100
  return d.getMonth() >= 3 ? `${y}-${y + 1}` : `${y - 1}-${y}`
}

// Assigns the next consecutive invoice number (max 16 chars as required by GST rules)
export async function ensureInvoiceNumber(orderId) {
  const o = await db.query.orders.findFirst({ where: eq(orders.id, orderId) })
  if (!o) throw new HttpError(404, 'Order not found')
  if (o.invoiceNumber) return o
  const eligible = o.paymentStatus === 'paid' || o.paymentStatus === 'refunded' || (o.paymentMethod === 'cod' && FINAL.includes(o.status))
  if (!eligible) throw new HttpError(409, o.paymentMethod === 'cod' ? 'The invoice is issued when a Cash on Delivery order ships.' : 'The invoice is available once payment is received.')

  const issued = o.paidAt || new Date()
  const fy = financialYear(issued)
  return db.transaction(async (tx) => {
    const [{ value }] = await tx
      .insert(counters)
      .values({ key: `invoice:${fy}`, value: 1 })
      .onConflictDoUpdate({ target: counters.key, set: { value: sql`${counters.value} + 1` } })
      .returning({ value: counters.value })
    const invoiceNumber = `VST/${fy}/${String(value).padStart(5, '0')}`
    const [row] = await tx.update(orders).set({ invoiceNumber }).where(eq(orders.id, o.id)).returning()
    return row
  })
}

const rateFor = (subcategory, perPiece) => gst.otherRates[subcategory] ?? (perPiece <= gst.textileThreshold ? gst.textileLow : gst.textileHigh)

// Splits GST-inclusive amounts into taxable value + tax, spreading the discount proportionally.
export function gstBreakdown(o, items, productInfo, intraState) {
  const export_ = o.currency !== 'INR'
  let remaining = o.discount
  const lines = items.map((it, idx) => {
    const gross = it.unitPrice * it.qty
    const disc = idx === items.length - 1 ? remaining : Math.round((o.discount * gross) / (o.subtotal || 1))
    remaining -= disc
    const net = gross - disc
    const info = productInfo[it.productId] || {}
    const rate = export_ ? 0 : rateFor(info.subcategory, net / it.qty)
    const taxable = Math.round((net * 100) / (100 + rate))
    return { description: `${it.name} (${it.color}, ${it.size})`, hsn: info.hsn || gst.hsnBySubcategory[info.subcategory] || gst.defaultHsn, qty: it.qty, rate, taxable, tax: net - taxable, total: net }
  })
  for (const [label, amount] of [['Shipping charges', o.shipping], ['Cash on Delivery charges', o.codFee]]) {
    if (!amount) continue
    const rate = export_ ? 0 : gst.serviceRate
    const taxable = Math.round((amount * 100) / (100 + rate))
    lines.push({ description: label, hsn: gst.shippingSac, qty: 1, rate, taxable, tax: amount - taxable, total: amount })
  }
  if (export_ && o.tax) lines.push({ description: 'Duties & taxes (collected for destination)', hsn: '', qty: 1, rate: 0, taxable: o.tax, tax: 0, total: o.tax })
  const sum = (k) => lines.reduce((n, l) => n + l[k], 0)
  return { lines, taxable: sum('taxable'), tax: sum('tax'), total: sum('total'), intraState, export: export_ }
}

export async function buildInvoicePdf(orderId) {
  const o = await ensureInvoiceNumber(orderId)
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, o.id))
  const ids = items.map((i) => i.productId).filter(Boolean)
  const prods = ids.length ? await db.select({ id: products.id, subcategory: products.subcategory, hsn: products.hsn }).from(products).where(inArray(products.id, ids)) : []
  const info = Object.fromEntries(prods.map((p) => [p.id, p]))
  const a = o.shippingAddress
  const intraState = a.country === 'India' && a.state?.trim().toLowerCase() === business.state.toLowerCase()
  const g = gstBreakdown(o, items, info, intraState)
  const cur = o.currency
  const fmt = (minor) => (minor / 100).toLocaleString(cur === 'INR' ? 'en-IN' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: `Invoice ${o.invoiceNumber}`, Author: business.legalName } })
  const chunks = []
  doc.on('data', (c) => chunks.push(c))
  const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))))

  const W = doc.page.width - 80
  // Header
  doc.font('Helvetica-Bold').fontSize(20).text(business.name, 40, 40)
  doc.font('Helvetica').fontSize(9).fillColor('#555').text(business.legalName).text(business.address).text(`GSTIN: ${business.gstin}  ·  ${business.email}  ·  ${business.phone}`)
  doc.font('Helvetica-Bold').fontSize(14).fillColor('#000').text(g.export ? 'INVOICE (EXPORT)' : 'TAX INVOICE', 40, 40, { width: W, align: 'right' })
  doc.font('Helvetica').fontSize(9).fillColor('#333')
  const meta = [
    ['Invoice no.', o.invoiceNumber],
    ['Invoice date', new Date(o.paidAt || o.updatedAt).toLocaleDateString('en-GB')],
    ['Order no.', `#${o.id}`],
    ['Order date', new Date(o.createdAt).toLocaleDateString('en-GB')],
    ['Place of supply', g.export ? a.country : a.state],
  ]
  meta.forEach(([k, v], i) => doc.text(`${k}: ${v}`, 40, 62 + i * 12, { width: W, align: 'right' }))

  // Parties
  let y = 140
  doc.moveTo(40, y).lineTo(40 + W, y).strokeColor('#ddd').stroke()
  y += 10
  const party = (title, x, lines) => {
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#000').text(title, x, y)
    doc.font('Helvetica').fontSize(9).fillColor('#333').text(lines.filter(Boolean).join('\n'), x, y + 13, { width: W / 2 - 10 })
  }
  const addr = [a.name, a.line1, a.line2, `${a.city}, ${a.state} ${a.pincode}`, a.country, a.phone]
  party('Bill to', 40, [...addr, o.email, o.gstin && `GSTIN: ${o.gstin}`])
  party('Ship to', 40 + W / 2, addr)
  y += 105

  // Items table
  const cols = g.export
    ? [['#', 18], ['Description', 230], ['HSN', 45], ['Qty', 30], [`Amount (${cur})`, 192]]
    : [['#', 18], ['Description', 170], ['HSN/SAC', 48], ['Qty', 26], ['Taxable', 62], ['GST %', 36], [g.intraState ? 'CGST+SGST' : 'IGST', 60], [`Total (${cur})`, 95]]
  const row = (vals, bold) => {
    let x = 40
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor('#000')
    const h = Math.max(...vals.map((v, i) => doc.heightOfString(String(v), { width: cols[i][1] - 6 })))
    vals.forEach((v, i) => {
      doc.text(String(v), x + 3, y + 4, { width: cols[i][1] - 6, align: i >= 3 ? 'right' : 'left' })
      x += cols[i][1]
    })
    y += h + 8
    doc.moveTo(40, y).lineTo(40 + W, y).strokeColor('#eee').stroke()
  }
  doc.rect(40, y, W, 18).fill('#f2eee7')
  row(cols.map((c) => c[0]), true)
  g.lines.forEach((l, i) =>
    row(g.export ? [i + 1, l.description, l.hsn, l.qty, fmt(l.total)] : [i + 1, l.description, l.hsn, l.qty, fmt(l.taxable), `${l.rate}%`, fmt(l.tax), fmt(l.total)]),
  )

  // Totals
  y += 8
  const totals = g.export
    ? [['Total', fmt(g.total)]]
    : [
        ['Taxable value', fmt(g.taxable)],
        ...(g.intraState ? [['CGST', fmt(Math.floor(g.tax / 2))], ['SGST', fmt(g.tax - Math.floor(g.tax / 2))]] : [['IGST', fmt(g.tax)]]),
        ...(o.discount ? [[`Discount applied (${o.couponCode})`, fmt(o.discount)]] : []),
        ['Invoice total', fmt(g.total)],
      ]
  totals.forEach(([k, v], i) => {
    const last = i === totals.length - 1
    doc.font(last ? 'Helvetica-Bold' : 'Helvetica').fontSize(last ? 11 : 9).fillColor('#000')
    doc.text(k, 40 + W - 260, y, { width: 160, align: 'right' })
    doc.text(`${cur} ${v}`, 40 + W - 100, y, { width: 100, align: 'right' })
    y += last ? 18 : 14
  })
  if (o.refundedAmount) {
    doc.font('Helvetica').fontSize(9).fillColor('#b4532a').text(`Refunded: ${cur} ${fmt(o.refundedAmount)} (credit note issued separately)`, 40, y, { width: W, align: 'right' })
    y += 14
  }

  y += 16
  doc.font('Helvetica').fontSize(8.5).fillColor('#555')
  const pay = o.paymentMethod === 'cod' ? 'Cash on Delivery' : `${o.paymentMethod.toUpperCase()} via ${o.gateway || 'gateway'}${o.paymentRef ? ` (${o.paymentRef})` : ''}`
  doc.text(`Payment: ${pay}`, 40, y)
  if (g.export) doc.text(`Supply meant for export under LUT${business.lutNumber ? ` ${business.lutNumber}` : ''} without payment of IGST.`)
  else doc.text('Prices are inclusive of GST. Whether tax is payable on reverse charge basis: No.')
  doc.text('This is a computer-generated invoice and does not require a signature.')
  doc.end()
  return { buffer: await done, filename: `${o.invoiceNumber.replace(/\//g, '-')}.pdf` }
}
