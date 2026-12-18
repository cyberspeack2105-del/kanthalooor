import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FarmSeasonsPage } from '@/components/farm-site-pages'
import { getPublicFarmWebsite } from '@/lib/public-farm-website'

export const metadata: Metadata = { title: 'Seasonal Information' }
export const dynamic = 'force-dynamic'

export default async function SeasonsPage() {
  const data = await getPublicFarmWebsite()
  if (!data) notFound()
  return <FarmSeasonsPage data={data} />
}
