import { connectToDatabase } from '@/lib/mongodb'
import { getPublicFarmDetail } from '@/lib/farm-data'
import { jsonResponse } from '@/lib/server-utils'
import { farmSlugSchema } from '@/lib/validation/farm'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!farmSlugSchema.safeParse(slug).success) {
    return jsonResponse({ error: 'Farm was not found.' }, 404)
  }

  try {
    await connectToDatabase()
    const farm = await getPublicFarmDetail(slug)
    if (!farm) return jsonResponse({ error: 'Farm was not found.' }, 404)
    return jsonResponse({ farm })
  } catch (error) {
    console.error('Farm detail request failed:', error instanceof Error ? error.name : 'Unknown error')
    return jsonResponse({ error: 'Farm details are temporarily unavailable.' }, 503)
  }
}
