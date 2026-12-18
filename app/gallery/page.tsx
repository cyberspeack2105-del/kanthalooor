import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FarmGalleryPage } from '@/components/farm-site-pages'
import { getPublicFarmWebsite } from '@/lib/public-farm-website'

export const metadata: Metadata = { title: 'Farm Gallery' }
export const dynamic = 'force-dynamic'

export default async function GalleryPage() {
  const data = await getPublicFarmWebsite()
  if (!data) notFound()
  return <FarmGalleryPage data={data} />
}
