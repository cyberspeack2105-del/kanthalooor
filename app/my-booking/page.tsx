import type { Metadata } from 'next'
import { BookingLookup } from '@/components/booking-lookup'

export const metadata: Metadata = {
  title: 'Find my booking',
  description: 'Look up a ROOTQ FarmVisit reservation using its booking ID and your phone number.',
  robots: { index: false, follow: false },
}

export default function MyBookingPage() {
  return <BookingLookup />
}
