import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FarmFacilitiesPage } from '@/components/farm-site-pages'
import { getPublicFarmWebsite } from '@/lib/public-farm-website'

export const metadata: Metadata = { title: 'Farm Facilities' }
export const dynamic = 'force-dynamic'

export default async function FacilitiesPage() {
  const data = await getPublicFarmWebsite()
  if (!data) notFound()
  return <FarmFacilitiesPage data={data} />
}
