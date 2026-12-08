import { Router } from 'express'
import { Message, Order, Product, Review, User } from '../../db/models.js'
import { loadOrders } from '../../lib/orders.js'

const r = Router()
const NOT_REVENUE = ['pending_payment', 'cancelled', 'refunded', 'returned']
const TZ = process.env.STORE_TIMEZONE || 'Asia/Kolkata' // days in the sales chart follow the store's timezone
const dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d) // YYYY-MM-DD

r.get('/dashboard', async (_req, res) => {
  const since30 = new Date(Date.now() - 30 * 86400000)
  const since14 = new Date(Date.now() - 13 * 86400000)
  since14.setHours(0, 0, 0, 0)
  const counted = { createdAt: { $gte: since30 }, status: { $nin: NOT_REVENUE } }

  const [revenue, orders30, toShip, customers, lowStock, recent, top, daily, pendingReviews, newMessages] = await Promise.all([
    Order.aggregate([{ $match: counted }, { $group: { _id: '$currency', total: { $sum: '$total' }, n: { $sum: 1 } } }]),
    Order.countDocuments({ createdAt: { $gte: since30 } }),
    Order.countDocuments({ status: { $in: ['confirmed', 'processing'] } }),
    User.countDocuments({ role: 'customer' }),
    Product.aggregate([
      { $match: { isActive: true } },
      { $unwind: '$variants' },
      { $match: { 'variants.stock': { $lte: 3 } } },
      { $sort: { 'variants.stock': 1 } },
      { $limit: 10 },
      { $project: { _id: 0, id: '$variants._id', sku: '$variants.sku', size: '$variants.size', color: '$variants.color', stock: '$variants.stock', productId: '$_id', name: 1 } },
    ]),
    loadOrders({}, { limit: 8 }),
    Order.aggregate([
      { $match: counted },
      { $unwind: '$items' },
      { $group: { _id: '$items.productId', name: { $first: '$items.name' }, image: { $first: '$items.image' }, units: { $sum: '$items.qty' } } },
      { $sort: { units: -1 } },
      { $limit: 5 },
    ]),
    Order.aggregate([
      { $match: { createdAt: { $gte: since14 }, status: { $nin: NOT_REVENUE } } },
      { $group: { _id: { day: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } }, currency: '$currency' }, total: { $sum: '$total' }, n: { $sum: 1 } } },
    ]),
    Review.countDocuments({ status: 'pending' }),
    Message.countDocuments({ status: 'new' }),
  ])

  // Fill all 14 days so the chart has no gaps
  const days = Array.from({ length: 14 }, (_, i) => {
    const key = dayKey(new Date(Date.now() - (13 - i) * 86400000))
    const rows = daily.filter((x) => x._id.day === key)
    return {
      date: key,
      INR: (rows.find((x) => x._id.currency === 'INR')?.total || 0) / 100,
      USD: (rows.find((x) => x._id.currency === 'USD')?.total || 0) / 100,
      orders: rows.reduce((n, x) => n + x.n, 0),
    }
  })

  const rev = (c) => revenue.find((x) => x._id === c)
  res.json({
    revenue: { INR: (rev('INR')?.total || 0) / 100, USD: (rev('USD')?.total || 0) / 100 },
    paidOrders30: revenue.reduce((n, x) => n + x.n, 0),
    orders30,
    toShip,
    customers,
    pendingReviews,
    newMessages,
    lowStock: lowStock.map((v) => ({ ...v, id: String(v.id), productId: String(v.productId) })),
    recent,
    top: top.map((t) => ({ productId: t._id && String(t._id), name: t.name, image: t.image, units: t.units })),
    daily: days,
  })
})

export default r
