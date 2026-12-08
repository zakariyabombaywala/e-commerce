// /uploads/* → product images stored in MongoDB, served by the API
import { proxy } from '../../cf/proxy.js'

export const onRequest = proxy
