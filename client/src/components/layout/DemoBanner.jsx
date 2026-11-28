import { useState } from 'react'
import { Link } from 'react-router'
import { FlaskConical, X } from 'lucide-react'
import { useSiteInfo } from '../../store'

// Shown only when the API runs with DEMO_MODE=true (public portfolio demo)
export function DemoBanner({ checkout = false }) {
  const { demo, payments } = useSiteInfo()
  const [hidden, setHidden] = useState(() => {
    try {
      return sessionStorage.getItem('vestra-demo-banner') === 'hidden'
    } catch {
      return false
    }
  })
  if (!demo || (hidden && !checkout)) return null

  const razorpay = payments?.INR === 'razorpay'
  const payHint = razorpay ? (
    <>
      ₹ payments use <strong>Razorpay test mode</strong> — pay with UPI ID <code className="rounded bg-white/15 px-1">success@razorpay</code>. No real money is charged.
    </>
  ) : (
    <>Payments are simulated — no real money is charged.</>
  )

  return (
    <div className="relative bg-accent px-10 py-2 text-center text-[12px] leading-5 text-white">
      <FlaskConical size={14} className="mr-1.5 inline -mt-0.5" />
      {checkout ? (
        payHint
      ) : (
        <>
          <strong>Live demo store.</strong> {payHint}{' '}
          <Link to="/login" className="font-semibold underline underline-offset-2">
            Try the admin panel →
          </Link>
        </>
      )}
      {!checkout && (
        <button
          onClick={() => {
            setHidden(true)
            try {
              sessionStorage.setItem('vestra-demo-banner', 'hidden')
            } catch {
              /* ignore */
            }
          }}
          className="absolute right-3 top-1/2 -translate-y-1/2 opacity-80 hover:opacity-100"
          aria-label="Hide demo notice"
        >
          <X size={14} />
        </button>
      )}
    </div>
  )
}
