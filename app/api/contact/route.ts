import { validateContactEnquiry } from '@/lib/farm-website.mjs'
import { getPublicFarmWebsite, saveContactEnquiry } from '@/lib/public-farm-website'
import { enforceRateLimit, jsonResponse, readJson, RequestError } from '@/lib/server-utils'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    if (!await enforceRateLimit(request, 'farm-contact', 5, 60 * 60_000)) {
      return jsonResponse({ error: 'Too many enquiries. Please try again later.' }, 429)
    }
    const body = await readJson(request, 8 * 1024) as Record<string, unknown>
    if (typeof body.company === 'string' && body.company.trim()) {
      return jsonResponse({ error: 'The enquiry could not be accepted.' }, 400)
    }
    const validation = validateContactEnquiry(body)
    if ('error' in validation) return jsonResponse({ error: validation.error }, 400)
    const enquiry = validation.value
    const website = await getPublicFarmWebsite()
    if (!website) return jsonResponse({ error: 'Farm contact is not available.' }, 404)
    await saveContactEnquiry({
      tenantId: website.farm.tenantId,
      farmId: website.farm.id,
      ...enquiry,
    })
    return jsonResponse({ submitted: true }, 201)
  } catch (error) {
    if (error instanceof RequestError) return jsonResponse({ error: error.message }, error.status)
    console.error('Farm contact enquiry failed:', error instanceof Error ? error.name : 'Unknown error')
    return jsonResponse({ error: 'Your enquiry could not be saved. Please try again later.' }, 503)
  }
}
