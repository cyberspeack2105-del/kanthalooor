import type { Metadata } from 'next'
import { BookingConfirmation } from '@/components/booking-confirmation'

type ConfirmationProps = { params: Promise<{ bookingId: string }> }

export async function generateMetadata({ params }: ConfirmationProps): Promise<Metadata> {
  const { bookingId } = await params
  return {
    title: `Booking ${bookingId}`,
    description: 'View your ROOTQ FarmVisit booking confirmation and QR ticket.',
    robots: { index: false, follow: false },
  }
}

export default async function ConfirmationPage({ params }: ConfirmationProps) {
  const { bookingId } = await params
  return <BookingConfirmation bookingId={bookingId} />
}
