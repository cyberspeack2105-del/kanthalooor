import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FarmOverviewPage } from '@/components/farm-site-pages'
import { getPublicFarmWebsite } from '@/lib/public-farm-website'

export const metadata: Metadata = { title: 'Our Farm' }
export const dynamic = 'force-dynamic'

export default async function FarmPage() {
  const data = await getPublicFarmWebsite()
  if (!data) notFound()
  return <FarmOverviewPage data={data} />
}
