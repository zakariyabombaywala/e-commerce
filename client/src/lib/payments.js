// Opens the right payment UI for an order and resolves with the PAID order (verified by our server).
//   Razorpay (INR) → in-page modal (UPI, cards, netbanking, wallets)
//   Stripe (USD)   → redirect to Stripe Checkout (cards, Apple Pay, Google Pay) → back to /order-success
//   mock           → local development without gateway keys
// Card numbers never touch our site or server — the gateways handle them (PCI-DSS compliant).
import { mockConfirm, razorpayFailed, startPayment, verifyRazorpay } from '../services/api'

let razorpayScript
function loadRazorpay() {
  razorpayScript ??= new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve()
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.onload = resolve
    s.onerror = () => {
      razorpayScript = null
      reject(new Error('Could not load Razorpay. Check your connection and try again.'))
    }
    document.body.appendChild(s)
  })
  return razorpayScript
}

export class PaymentCancelled extends Error {}

export async function payForOrder(order, email) {
  const start = await startPayment(order.id, email)
  if (start.alreadyPaid) return order
  if (start.gateway === 'mock') return mockConfirm(order.id, email)

  if (start.gateway === 'stripe') {
    window.location.assign(start.url) // Stripe sends the shopper back to /order-success/:id
    return new Promise(() => {}) // page is navigating away
  }

  await loadRazorpay()
  return new Promise((resolve, reject) => {
    let settled = false
    const rzp = new window.Razorpay({
      key: start.keyId,
      order_id: start.razorpayOrderId,
      amount: start.amount,
      currency: start.currency,
      name: start.name,
      description: start.description,
      prefill: start.prefill,
      config: start.method && start.method !== 'cod' ? { display: { preferences: { show_default_blocks: true }, sequence: [`block.${start.method}`], blocks: { [start.method]: { name: 'Recommended', instruments: [{ method: start.method }] } } } } : undefined,
      theme: { color: '#121110' },
      retry: { enabled: true, max_count: 3 },
      handler: async (resp) => {
        settled = true
        try {
          resolve(await verifyRazorpay(order.id, { ...resp, email }))
        } catch (e) {
          reject(e)
        }
      },
      modal: {
        ondismiss: () => {
          if (settled) return
          settled = true
          razorpayFailed(order.id, { email, reason: 'Payment window closed' }).catch(() => {})
          reject(new PaymentCancelled('Payment was not completed. You can try again.'))
        },
      },
    })
    rzp.on('payment.failed', (r) => {
      razorpayFailed(order.id, { email, reason: r?.error?.description }).catch(() => {})
    })
    rzp.open()
  })
}
