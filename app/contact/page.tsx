import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FarmContactPage } from '@/components/farm-site-pages'
import { getPublicFarmWebsite } from '@/lib/public-farm-website'

export const metadata: Metadata = { title: 'Contact the Farm' }
export const dynamic = 'force-dynamic'

export default async function ContactPage() {
  const data = await getPublicFarmWebsite()
  if (!data) notFound()
  return <FarmContactPage data={data} />
}
