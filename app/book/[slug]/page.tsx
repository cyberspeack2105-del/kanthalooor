import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { BookingWizard } from '@/components/booking-wizard'
import { connectToDatabase } from '@/lib/mongodb'
import { getPublicFarmDetail } from '@/lib/farm-data'

type BookingPageProps = {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ date?: string; slotId?: string }>
}

export async function generateMetadata({ params }: BookingPageProps): Promise<Metadata> {
  const { slug } = await params
  await connectToDatabase()
  const farm = await getPublicFarmDetail(slug)
  return {
    title: farm ? `Book a visit at ${farm.name}` : 'Book a farm visit',
    description: farm ? `Choose a date and time for your visit to ${farm.name}.` : 'Book an approved Kanthalloor farm visit.',
  }
}

export default async function BookingPage({ params, searchParams }: BookingPageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams])
  await connectToDatabase()
  const farm = await getPublicFarmDetail(slug)
  if (!farm) notFound()
  return <BookingWizard farm={farm} initialDate={query.date ?? ''} initialSlotId={query.slotId ?? ''} />
}
