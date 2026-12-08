import jwt from 'jsonwebtoken'
import { config } from '../config.js'
import { User, toId } from '../db/models.js'
import { forbidden, unauthorized } from './http.js'

export const COOKIE = 'vestra_session'

// Session = signed JWT in an httpOnly cookie (not readable by JavaScript → safe from XSS token theft).
export function setSession(res, user) {
  const token = jwt.sign({ sub: String(user._id ?? user.id), role: user.role }, config.jwtSecret, { expiresIn: `${config.jwtExpiresDays}d` })
  res.cookie(COOKIE, token, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'lax',
    maxAge: config.jwtExpiresDays * 86400000,
    path: '/',
  })
}

export const clearSession = (res) => res.clearCookie(COOKIE, { path: '/' })

export const publicUser = (u) => u && { id: String(u._id ?? u.id), name: u.name, email: u.email, phone: u.phone || '', dob: u.dob || '', role: u.role, marketingOptIn: u.marketingOptIn }

// Attaches req.user if a valid session cookie is present. Never fails the request.
export async function loadUser(req, _res, next) {
  const token = req.cookies?.[COOKIE]
  if (token) {
    try {
      const { sub } = jwt.verify(token, config.jwtSecret)
      const doc = toId(sub) && (await User.findById(toId(sub)).lean())
      // req.user.id is the string id used throughout the routes
      if (doc) req.user = { ...doc, id: String(doc._id) }
    } catch {
      /* expired or tampered token → treat as signed out */
    }
  }
  next()
}

export const requireAuth = (req, _res, next) => (req.user ? next() : next(unauthorized()))
export const requireAdmin = (req, _res, next) => (!req.user ? next(unauthorized()) : req.user.role !== 'admin' ? next(forbidden()) : next())

// Public demo: the two seeded accounts are shared by every visitor, so nobody may change
// their password/email or delete them.
export const isDemoAccount = (user) =>
  config.demo && !!user && [process.env.ADMIN_EMAIL || 'admin@vestra.local', process.env.DEMO_CUSTOMER_EMAIL || 'customer@vestra.local'].includes(user.email)

export const blockInDemo = (message = 'This action is disabled in the public demo.') => (req, _res, next) =>
  config.demo && (isDemoAccount(req.user) || req.baseUrl.includes('/admin')) ? next(forbidden(message)) : next()
