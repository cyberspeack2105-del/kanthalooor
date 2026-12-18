import type { Metadata } from 'next'
import { OwnerOverview } from '@/components/owner-dashboard-pages'

export const metadata: Metadata = {
  title: 'Farmer Dashboard',
  description: 'Live farm bookings, visitor, revenue and product overview.',
}

export default function DashboardPage() {
  return <OwnerOverview />
}
