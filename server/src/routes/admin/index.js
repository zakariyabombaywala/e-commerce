import { Router } from 'express'
import { requireAdmin } from '../../lib/auth.js'
import dashboard from './dashboard.js'
import catalog from './catalog.js'
import ordersAdmin from './orders.js'
import people from './people.js'

const r = Router()
r.use(requireAdmin) // every /api/admin route needs an admin session
r.use(dashboard)
r.use(catalog)
r.use(ordersAdmin)
r.use(people)
export default r
