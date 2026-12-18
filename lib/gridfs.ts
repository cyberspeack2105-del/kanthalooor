import { GridFSBucket } from 'mongodb'
import { connectToDatabase } from '@/lib/mongodb'

type BucketCache = {
  publicImages?: GridFSBucket
  publicProductImages?: GridFSBucket
}

declare global {
  var rootqGridFsBuckets: BucketCache | undefined
}

const buckets = globalThis.rootqGridFsBuckets ?? {}
globalThis.rootqGridFsBuckets = buckets

export async function getImageBucket() {
  const mongoose = await connectToDatabase()
  if (!mongoose.connection.db) throw new Error('MongoDB database connection is unavailable.')
  return buckets.publicImages ??= new GridFSBucket(mongoose.connection.db, { bucketName: 'farmImages' })
}

export async function getProductImageBucket() {
  const mongoose = await connectToDatabase()
  if (!mongoose.connection.db) throw new Error('MongoDB database connection is unavailable.')
  return buckets.publicProductImages ??= new GridFSBucket(mongoose.connection.db, { bucketName: 'farmProductImages' })
}
