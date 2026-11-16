import type { MetadataRoute } from 'next'
import Farm from '@/lib/models/Farm'
import { connectToDatabase } from '@/lib/mongodb'
import { realFarmFilter } from '@/lib/farm-data'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
  try {
    await connectToDatabase()
    const farms = await Farm.find({ ...realFarmFilter, status: 'approved', 'location.address': /kanthalloor/i })
      .select('slug updatedAt')
      .lean()
    return [
      { url: baseUrl, changeFrequency: 'weekly', priority: 1 },
      { url: `${baseUrl}/farms`, changeFrequency: 'daily', priority: 0.9 },
      ...farms.map((farm) => ({
        url: `${baseUrl}/farms/${farm.slug}`,
        lastModified: farm.updatedAt,
        changeFrequency: 'weekly' as const,
        priority: 0.8,
      })),
    ]
  } catch (error) {
    console.error('Sitemap farm lookup failed:', error instanceof Error ? error.name : 'Unknown error')
    return [
      { url: baseUrl, changeFrequency: 'weekly', priority: 1 },
      { url: `${baseUrl}/farms`, changeFrequency: 'daily', priority: 0.9 },
    ]
  }
}
