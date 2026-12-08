// Product images stored in MongoDB GridFS — free hosting has no permanent disk,
// so images live in the database and survive restarts and redeploys.
import { Readable } from 'node:stream'
import mongoose from 'mongoose'
import { badRequest } from './http.js'

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'images' })

// Detect the real file type from its first bytes — never trust the browser's claimed type or file name
function sniff(buf) {
  if (buf.length < 12) return null
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  if (buf.toString('ascii', 4, 8) === 'ftyp' && /^avi[fs]/.test(buf.toString('ascii', 8, 12))) return 'image/avif'
  return null
}

export async function saveImage(buffer, originalName = 'image') {
  const contentType = sniff(buffer)
  if (!contentType) throw badRequest('Only JPG, PNG, WebP or AVIF images are allowed')
  const ext = contentType.split('/')[1].replace('jpeg', 'jpg')
  const stream = bucket().openUploadStream(`${Date.now()}.${ext}`, { metadata: { contentType, originalName: String(originalName).slice(0, 120) } })
  await new Promise((resolve, reject) => Readable.from(buffer).pipe(stream).on('finish', resolve).on('error', reject))
  return `/uploads/${stream.id}.${ext}`
}

// GET /uploads/:file — streams an image from GridFS with long-lived caching (ids never change)
export async function serveImage(req, res, next) {
  const id = String(req.params.file).split('.')[0]
  if (!mongoose.isValidObjectId(id)) return next()
  const _id = new mongoose.Types.ObjectId(id)
  const [file] = await bucket().find({ _id }).limit(1).toArray()
  if (!file) return res.status(404).end()
  res.set({
    'Content-Type': file.metadata?.contentType || 'application/octet-stream',
    'Content-Length': file.length,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  })
  bucket().openDownloadStream(_id).on('error', next).pipe(res)
}
