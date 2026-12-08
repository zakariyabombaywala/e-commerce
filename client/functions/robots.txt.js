// Served by the API (blocks /admin, /account, /checkout; points to the sitemap)
import { proxy } from '../cf/proxy.js'

export const onRequestGet = proxy
