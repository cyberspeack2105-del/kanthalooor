import type { MetadataRoute } from 'next'
import Farm from '@/lib/models/Farm'
import FarmProduct from '@/lib/models/FarmProduct'
import { connectToDatabase } from '@/lib/mongodb'
import { realFarmFilter } from '@/lib/farm-data'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
  try {
    await connectToDatabase()
    const [farms, products] = await Promise.all([
      Farm.find({ ...realFarmFilter, status: 'approved', 'location.address': /kanthalloor/i })
      .select('slug updatedAt')
      .lean(),
      FarmProduct.find({ status: 'approved', stock: { $gt: 0 } })
        .select('_id updatedAt')
        .sort({ updatedAt: -1 })
        .limit(2000)
        .lean(),
    ])
    return [
      { url: baseUrl, changeFrequency: 'weekly', priority: 1 },
      ...['about', 'farm', 'gallery', 'experiences', 'seasons', 'facilities', 'contact'].map((path) => ({
        url: `${baseUrl}/${path}`,
        changeFrequency: 'monthly' as const,
        priority: 0.6,
      })),
      { url: `${baseUrl}/farms`, changeFrequency: 'daily', priority: 0.9 },
      { url: `${baseUrl}/shop`, changeFrequency: 'daily', priority: 0.9 },
      { url: `${baseUrl}/shop/delivery-info`, changeFrequency: 'monthly', priority: 0.4 },
      ...farms.map((farm) => ({
        url: `${baseUrl}/farms/${farm.slug}`,
        lastModified: farm.updatedAt,
        changeFrequency: 'weekly' as const,
        priority: 0.8,
      })),
      ...products.map((product) => ({
        url: `${baseUrl}/shop/products/${String(product._id)}`,
        lastModified: product.updatedAt,
        changeFrequency: 'weekly' as const,
        priority: 0.7,
      })),
    ]
  } catch (error) {
    console.error('Sitemap farm lookup failed:', error instanceof Error ? error.name : 'Unknown error')
    return [
      { url: baseUrl, changeFrequency: 'weekly', priority: 1 },
      ...['about', 'farm', 'gallery', 'experiences', 'seasons', 'facilities', 'contact'].map((path) => ({
        url: `${baseUrl}/${path}`,
        changeFrequency: 'monthly' as const,
        priority: 0.6,
      })),
      { url: `${baseUrl}/farms`, changeFrequency: 'daily', priority: 0.9 },
      { url: `${baseUrl}/shop`, changeFrequency: 'daily', priority: 0.9 },
    ]
  }
}
