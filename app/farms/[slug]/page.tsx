import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FarmDetail } from '@/components/farm-detail'
import { connectToDatabase } from '@/lib/mongodb'
import { getPublicFarmDetail } from '@/lib/farm-data'

type FarmPageProps = { params: Promise<{ slug: string }> }

async function loadFarm(slug: string) {
  await connectToDatabase()
  return getPublicFarmDetail(slug)
}

export async function generateMetadata({ params }: FarmPageProps): Promise<Metadata> {
  const { slug } = await params
  const farm = await loadFarm(slug)
  if (!farm) return { title: 'Farm not found' }
  return {
    title: farm.name,
    description: farm.description.slice(0, 160),
    openGraph: {
      title: `${farm.name} | ROOTQ FarmVisit`,
      description: farm.description.slice(0, 160),
      images: farm.images[0] ? [`/api/images/${farm.images[0].id}`] : undefined,
    },
  }
}

export default async function FarmPage({ params }: FarmPageProps) {
  const { slug } = await params
  const farm = await loadFarm(slug)
  if (!farm) notFound()
  return <FarmDetail farm={farm} />
}
