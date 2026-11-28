// Transactional email templates (inline styles = renders in Gmail/Outlook/Apple Mail).
import { business, config } from '../config.js'
import { sendMail } from './mailer.js'

const money = (v, cur) => new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency: cur }).format(v)
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const STATUS_TEXT = {
  confirmed: 'Your order is confirmed',
  processing: 'Your order is being packed',
  shipped: 'Your order has shipped',
  out_for_delivery: 'Your order is out for delivery',
  delivered: 'Your order was delivered',
  cancelled: 'Your order was cancelled',
  returned: 'Your return was received',
  refunded: 'Your refund has been processed',
}

function layout({ heading, intro, body = '', cta }) {
  return `<!doctype html><html><body style="margin:0;background:#f2eee7;font-family:Helvetica,Arial,sans-serif;color:#121110">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
    <tr><td style="background:#121110;padding:22px 28px;color:#fff;font-family:Georgia,serif;font-size:22px;letter-spacing:4px">${esc(business.name)}</td></tr>
    <tr><td style="padding:28px">
      <h1 style="margin:0 0 8px;font-family:Georgia,serif;font-size:24px;font-weight:normal">${heading}</h1>
      <p style="margin:0 0 20px;color:#6f6a62;font-size:14px;line-height:22px">${intro}</p>
      ${body}
      ${cta ? `<p style="margin:24px 0 0"><a href="${cta.href}" style="display:inline-block;background:#121110;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-size:14px">${cta.label}</a></p>` : ''}
    </td></tr>
    <tr><td style="padding:18px 28px;border-top:1px solid #e6e1d8;color:#6f6a62;font-size:12px;line-height:18px">
      Questions? Reply to this email or contact ${esc(business.email)} · ${esc(business.phone)}<br>${esc(business.legalName)} · ${esc(business.address)}
    </td></tr>
  </table></td></tr></table></body></html>`
}

function itemsTable(o) {
  const rows = o.items
    .map(
      (i) => `<tr>
      <td style="padding:8px 0;border-bottom:1px solid #f2eee7;font-size:14px">${esc(i.name)}<br><span style="color:#6f6a62;font-size:12px">${esc(i.color)} · ${esc(i.size)} · Qty ${i.qty}</span></td>
      <td style="padding:8px 0;border-bottom:1px solid #f2eee7;font-size:14px;text-align:right;white-space:nowrap">${money(i.unitPrice * i.qty, o.currency)}</td></tr>`,
    )
    .join('')
  const t = o.totals
  const line = (l, v, bold) => `<tr><td style="padding:4px 0;font-size:${bold ? 15 : 13}px;${bold ? 'font-weight:bold' : 'color:#6f6a62'}">${l}</td><td style="padding:4px 0;text-align:right;font-size:${bold ? 15 : 13}px;${bold ? 'font-weight:bold' : ''}">${v}</td></tr>`
  return `<table width="100%" cellpadding="0" cellspacing="0">${rows}
    ${line('Subtotal', money(t.subtotal, o.currency))}
    ${t.discount ? line(`Discount (${esc(o.couponCode)})`, '− ' + money(t.discount, o.currency)) : ''}
    ${line('Shipping', t.shipping ? money(t.shipping, o.currency) : 'Free')}
    ${t.codFee ? line('COD fee', money(t.codFee, o.currency)) : ''}
    ${t.tax ? line('Tax', money(t.tax, o.currency)) : ''}
    ${line(o.paymentMethod === 'cod' ? 'Pay on delivery' : 'Total paid', money(t.total, o.currency), true)}
  </table>`
}

const addressBlock = (a) =>
  `<p style="margin:20px 0 0;font-size:13px;line-height:20px;color:#2a2826"><strong>Delivering to</strong><br>${esc(a.name)}<br>${esc(a.line1)}${a.line2 ? ', ' + esc(a.line2) : ''}<br>${esc(a.city)}, ${esc(a.state)} ${esc(a.pincode)}, ${esc(a.country)}</p>`

const orderLink = (o) => `${config.clientUrl}/track-order`

export async function sendOrderEmail(kind, o, extra = {}) {
  const first = o.address?.name?.split(' ')[0] || 'there'
  let subject, html, text

  if (kind === 'confirmation') {
    subject = `Order #${o.id} confirmed`
    html = layout({
      heading: `Thanks, ${esc(first)}!`,
      intro: `We've received your order <strong>#${o.id}</strong>${o.paymentMethod === 'cod' ? ' — please keep the exact amount ready for Cash on Delivery' : ''}. We'll email you again when it ships.`,
      body: itemsTable(o) + addressBlock(o.address),
      cta: { label: 'Track your order', href: orderLink(o) },
    })
    text = `Thanks for your order #${o.id}. Total: ${money(o.totals.total, o.currency)}. Track it at ${orderLink(o)}`
  } else if (kind === 'status') {
    subject = `Order #${o.id}: ${STATUS_TEXT[o.status] || 'status update'}`
    const tracking = o.awb ? `<p style="margin:0;font-size:14px">Courier: <strong>${esc(o.courier || '')}</strong><br>Tracking number: <strong>${esc(o.awb)}</strong></p>` : ''
    html = layout({ heading: STATUS_TEXT[o.status] || 'Order update', intro: `Hi ${esc(first)}, here's the latest on order <strong>#${o.id}</strong>.${extra.note ? ' ' + esc(extra.note) : ''}`, body: tracking, cta: { label: 'Track your order', href: orderLink(o) } })
    text = `${STATUS_TEXT[o.status] || 'Order update'} — order #${o.id}.${o.awb ? ` Tracking: ${o.courier || ''} ${o.awb}` : ''}`
  } else if (kind === 'refund') {
    subject = `Refund for order #${o.id}`
    html = layout({
      heading: 'Your refund is on its way',
      intro: `We've refunded <strong>${money(extra.amount, o.currency)}</strong> for order #${o.id} to your original payment method. It usually reaches your account in 5–7 business days.`,
    })
    text = `We've refunded ${money(extra.amount, o.currency)} for order #${o.id}. It usually takes 5–7 business days to appear.`
  } else throw new Error(`Unknown email kind ${kind}`)

  await sendMail({ to: o.email, subject, html, text, attachments: extra.attachments })
}

export async function sendPasswordResetEmail(to, link) {
  await sendMail({
    to,
    subject: `Reset your ${business.name} password`,
    text: `Reset your password (valid 30 minutes): ${link}\n\nIf you didn't ask for this, you can ignore this email.`,
    html: layout({
      heading: 'Reset your password',
      intro: "Click the button below to choose a new password. The link is valid for 30 minutes. If you didn't request this, you can safely ignore this email.",
      cta: { label: 'Choose a new password', href: link },
    }),
  })
}
