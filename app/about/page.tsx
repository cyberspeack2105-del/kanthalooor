import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FarmAboutPage } from '@/components/farm-site-pages'
import { getPublicFarmWebsite } from '@/lib/public-farm-website'

export const metadata: Metadata = { title: 'About the Farm' }
export const dynamic = 'force-dynamic'

export default async function AboutPage() {
  const data = await getPublicFarmWebsite()
  if (!data) notFound()
  return <FarmAboutPage data={data} />
}
