// /api/* → Express API on Render (see ../../cf/proxy.js)
import { proxy } from '../../cf/proxy.js'

export const onRequest = proxy
