import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FarmExperiencesPage } from '@/components/farm-site-pages'
import { getPublicFarmWebsite } from '@/lib/public-farm-website'

export const metadata: Metadata = { title: 'Farm Experiences' }
export const dynamic = 'force-dynamic'

export default async function ExperiencesPage() {
  const data = await getPublicFarmWebsite()
  if (!data) notFound()
  return <FarmExperiencesPage data={data} />
}
