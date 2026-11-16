import { Readable } from 'node:stream'
import { GridFSBucket } from 'mongodb'
import sharp from 'sharp'

export type SourceImageType = 'image/jpeg' | 'image/png' | 'image/webp'

export function detectImageType(bytes: Buffer): SourceImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

export async function processFarmImage(source: Buffer) {
  const image = sharp(source, { failOn: 'error', limitInputPixels: 40_000_000 }).rotate()
  const metadata = await image.metadata()
  if (!metadata.width || !metadata.height || !metadata.format) throw new Error('Image file is invalid.')

  const optimized = await sharp(source, { failOn: 'error', limitInputPixels: 40_000_000 })
    .rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer({ resolveWithObject: true })
  const thumbnail = await sharp(source, { failOn: 'error', limitInputPixels: 40_000_000 })
    .rotate()
    .resize({ width: 400, height: 400, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 76 })
    .toBuffer({ resolveWithObject: true })
  const blur = await sharp(source, { failOn: 'error', limitInputPixels: 40_000_000 })
    .rotate()
    .resize({ width: 24, height: 24, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 35 })
    .toBuffer()

  return {
    optimized: optimized.data,
    width: optimized.info.width,
    height: optimized.info.height,
    thumbnail: thumbnail.data,
    blurDataUrl: `data:image/webp;base64,${blur.toString('base64')}`,
  }
}

export async function uploadGridFsBuffer(
  bucket: GridFSBucket,
  filename: string,
  bytes: Buffer,
  metadata: Record<string, unknown>,
) {
  return new Promise<import('mongodb').ObjectId>((resolve, reject) => {
    const stream = bucket.openUploadStream(filename, {
      contentType: 'image/webp',
      metadata,
    })
    stream.once('error', reject)
    stream.once('finish', () => resolve(stream.id as import('mongodb').ObjectId))
    Readable.from(bytes).pipe(stream)
  })
}
