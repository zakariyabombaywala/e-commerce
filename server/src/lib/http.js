import { z } from 'zod'

// Throw an HttpError anywhere in a route; the error middleware turns it into JSON.
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    this.details = details
  }
}
export const badRequest = (msg, details) => new HttpError(400, msg, details)
export const unauthorized = (msg = 'Please sign in to continue') => new HttpError(401, msg)
export const requireAuthError = () => unauthorized('Please sign in to write a review')
export const forbidden = (msg = 'You do not have access to this resource') => new HttpError(403, msg)
export const notFound = (msg = 'Not found') => new HttpError(404, msg)
export const conflict = (msg) => new HttpError(409, msg)

// Validate req.body / req.query with a zod schema. Parsed values replace the originals.
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source])
  if (!result.success) {
    const fields = {}
    for (const issue of result.error.issues) fields[issue.path.join('.') || '_'] ??= issue.message
    return next(badRequest('Please check the highlighted fields', fields))
  }
  if (source === 'query') req.validQuery = result.data
  else req[source] = result.data
  next()
}

// User text used inside a MongoDB regex must be escaped (prevents regex injection / ReDoS)
export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const zEmail = z.string().trim().toLowerCase().email('Enter a valid email')
export const zPassword = z.string().min(8, 'At least 8 characters').max(128).regex(/[a-zA-Z]/, 'Include a letter').regex(/\d/, 'Include a number')
