import type { Metadata } from 'next'
import { FarmerDashboard } from '@/components/farmer-dashboard'

export const metadata: Metadata = {
  title: 'Farmer Dashboard',
  description: 'ROOTQ dashboard for approved farm owners.',
}

export default function FarmerDashboardPage() {
  return <FarmerDashboard />
}
