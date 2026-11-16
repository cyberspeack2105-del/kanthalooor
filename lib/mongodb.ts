import mongoose from 'mongoose'

type MongooseCache = {
  connection: typeof mongoose | null
  promise: Promise<typeof mongoose> | null
}

declare global {
  var mongooseCache: MongooseCache | undefined
}

const cache = globalThis.mongooseCache ?? { connection: null, promise: null }
globalThis.mongooseCache = cache

export async function connectToDatabase() {
  if (cache.connection?.connection.readyState === 1) return cache.connection

  const uri = process.env.MONGODB_URI
  if (!uri) throw new Error('MONGODB_URI is not configured.')

  if (!cache.promise) {
    cache.promise = mongoose.connect(uri, {
      dbName: process.env.MONGODB_DB || 'farmvisit',
      serverSelectionTimeoutMS: 10_000,
    }).then((connection) => {
      cache.connection = connection
      return connection
    }).catch((error: unknown) => {
      cache.promise = null
      throw error
    })
  }

  return cache.promise
}
