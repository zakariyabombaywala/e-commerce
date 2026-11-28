import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Eye, EyeOff, FlaskConical, MailCheck, Shield, UserRound } from 'lucide-react'
import { Button, Field } from '../components/ui'
import { site } from '../config/site'
import { usePageTitle } from '../hooks/useAsync'
import { useAuth, useSiteInfo, useUI } from '../store'
import { forgotPassword, resetPassword } from '../services/api'
import { unsplash } from '../lib/utils'

function AuthShell({ title, subtitle, children, image = '1490481651871-ab68de25d43d' }) {
  return (
    <div className="container-x py-10 md:py-16">
      <div className="grid overflow-hidden rounded-[2rem] border border-line bg-white lg:grid-cols-2">
        <div className="relative hidden min-h-[600px] lg:block">
          <img src={unsplash(image, 1200)} alt="" className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
          <div className="absolute bottom-10 left-10 right-10 text-white">
            <p className="h-display text-4xl">{site.name}</p>
            <p className="mt-2 max-w-sm text-white/80">Members get early access to drops, faster checkout and exclusive offers.</p>
          </div>
        </div>
        <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
          <h1 className="h-display text-4xl">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  )
}

function PasswordField({ label = 'Password', error, minLength = 8, ...props }) {
  const [show, setShow] = useState(false)
  return (
    <Field label={label} error={error}>
      <div className="relative">
        <input type={show ? 'text' : 'password'} className="field pr-12" required minLength={minLength} {...props} />
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </Field>
  )
}

const FormError = ({ error }) =>
  error && !Object.keys(error.fields || {}).length ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-danger">{error.message}</p> : null

// Public demo only: one-click access to the shared demo accounts
function DemoLogins({ onError }) {
  const demo = useSiteInfo((s) => s.demo)
  const demoLogin = useAuth((s) => s.demoLogin)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const [busy, setBusy] = useState(null)
  if (!demo) return null

  const go = async (role) => {
    setBusy(role)
    try {
      await demoLogin(role)
      toast(role === 'admin' ? 'Signed in as the demo admin' : 'Signed in as the demo customer')
      navigate(role === 'admin' ? '/admin' : '/account', { replace: true })
    } catch (err) {
      onError(err)
      setBusy(null)
    }
  }

  return (
    <div className="mb-8 rounded-2xl border border-dashed border-accent/40 bg-accent-soft/60 p-5">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <FlaskConical size={16} className="text-accent" /> Exploring the demo?
      </p>
      <p className="mt-1 text-xs text-ink-soft">Jump straight in — no sign-up needed. Demo data resets regularly.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Button type="button" onClick={() => go('admin')} loading={busy === 'admin'} disabled={!!busy}>
          <Shield size={15} /> Try as Admin
        </Button>
        <Button type="button" variant="outline" onClick={() => go('customer')} loading={busy === 'customer'} disabled={!!busy}>
          <UserRound size={15} /> Try as Customer
        </Button>
      </div>
    </div>
  )
}

export function Login() {
  usePageTitle('Sign in')
  const login = useAuth((s) => s.login)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const { state } = useLocation()
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    setLoading(true)
    setError(null)
    try {
      const user = await login(f.email, f.password)
      toast(`Welcome back, ${user.name.split(' ')[0]}!`)
      navigate(state?.from || (user.role === 'admin' ? '/admin' : '/account'), { replace: true })
    } catch (err) {
      setError(err)
      setLoading(false)
    }
  }

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to track orders, save addresses and check out faster.">
      <DemoLogins onError={setError} />
      <form onSubmit={submit} className="space-y-4">
        <FormError error={error} />
        <Field label="Email" name="email" type="email" required autoComplete="email" error={error?.fields?.email} />
        <PasswordField name="password" autoComplete="current-password" minLength={1} />
        <div className="text-right text-sm">
          <Link to="/forgot-password" className="font-medium underline underline-offset-2">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Sign in
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        New to {site.name}?{' '}
        <Link to="/register" state={state} className="font-semibold text-ink underline underline-offset-2">
          Create an account
        </Link>
      </p>
    </AuthShell>
  )
}

export function Register() {
  usePageTitle('Create account')
  const register = useAuth((s) => s.register)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const { state } = useLocation()
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    setLoading(true)
    setError(null)
    try {
      await register({ name: f.name, email: f.email, phone: f.phone, password: f.password })
      toast(`Account created — welcome to ${site.name}!`)
      navigate(state?.from || '/account', { replace: true })
    } catch (err) {
      setError(err)
      setLoading(false)
    }
  }

  return (
    <AuthShell title="Create account" subtitle="Join for 10% off your first order and early access to new drops." image="1445205170230-053b83016050">
      <form onSubmit={submit} className="space-y-4">
        <FormError error={error} />
        <Field label="Full name" name="name" required autoComplete="name" error={error?.fields?.name} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" name="email" type="email" required autoComplete="email" error={error?.fields?.email} />
          <Field label="Phone (optional)" name="phone" type="tel" autoComplete="tel" />
        </div>
        <PasswordField name="password" autoComplete="new-password" error={error?.fields?.password} />
        <p className="-mt-2 text-xs text-muted">At least 8 characters with a number and a letter.</p>
        <label className="flex items-start gap-2 text-sm text-ink-soft">
          <input type="checkbox" required className="mt-0.5 size-4 accent-ink" />
          <span>
            I agree to the <Link to="/terms" className="underline">Terms & Conditions</Link> and <Link to="/privacy-policy" className="underline">Privacy Policy</Link>.
          </span>
        </label>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Create account
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" state={state} className="font-semibold text-ink underline underline-offset-2">
          Sign in
        </Link>
      </p>
    </AuthShell>
  )
}

export function ForgotPassword() {
  usePageTitle('Reset password')
  const [sent, setSent] = useState(false)
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  return (
    <AuthShell title={sent ? 'Check your email' : 'Reset password'} subtitle={sent ? undefined : "Enter your email and we'll send you a link to reset your password."} image="1523381210434-271e8be1f52b">
      {sent ? (
        <div>
          <div className="grid size-14 place-items-center rounded-full bg-green-50">
            <MailCheck className="text-success" />
          </div>
          <p className="mt-4 text-sm text-muted">
            If an account exists for <strong className="text-ink">{email}</strong>, you'll receive a reset link within a few minutes. The link expires in 30 minutes.
          </p>
          <p className="mt-3 text-xs text-muted">(Development: the link is printed in the API server's console until email is set up in Phase 3.)</p>
          <Link to="/login" className="mt-8 inline-block text-sm font-semibold underline">
            ← Back to sign in
          </Link>
        </div>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            setLoading(true)
            try {
              await forgotPassword(email)
              setSent(true)
            } catch (err) {
              setError(err)
            } finally {
              setLoading(false)
            }
          }}
          className="space-y-4"
        >
          <FormError error={error} />
          <Field label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" size="lg" className="w-full" loading={loading}>
            Send reset link
          </Button>
          <Link to="/login" className="block text-center text-sm font-medium underline">
            Back to sign in
          </Link>
        </form>
      )}
    </AuthShell>
  )
}

export function ResetPassword() {
  usePageTitle('Choose a new password')
  const [params] = useSearchParams()
  const setUser = useAuth((s) => s.setUser)
  const toast = useUI((s) => s.toast)
  const navigate = useNavigate()
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const token = params.get('token') || ''

  return (
    <AuthShell title="Choose a new password" subtitle="Pick something you haven't used before." image="1523381210434-271e8be1f52b">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault()
          const f = Object.fromEntries(new FormData(e.currentTarget))
          if (f.password !== f.confirm) return setError({ message: '', fields: { confirm: 'Passwords do not match' } })
          setLoading(true)
          setError(null)
          try {
            const { user } = await resetPassword({ token, password: f.password })
            setUser(user)
            toast('Password updated — you are signed in')
            navigate('/account', { replace: true })
          } catch (err) {
            setError(err)
            setLoading(false)
          }
        }}
      >
        {!token && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-danger">This link is missing its reset token. Please request a new link.</p>}
        <FormError error={error} />
        <PasswordField label="New password" name="password" autoComplete="new-password" error={error?.fields?.password} />
        <PasswordField label="Confirm new password" name="confirm" autoComplete="new-password" error={error?.fields?.confirm} />
        <Button type="submit" size="lg" className="w-full" loading={loading} disabled={!token}>
          Update password
        </Button>
        <Link to="/forgot-password" className="block text-center text-sm font-medium underline">
          Request a new link
        </Link>
      </form>
    </AuthShell>
  )
}

