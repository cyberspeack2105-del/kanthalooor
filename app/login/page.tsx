import type { Metadata } from 'next'
import { OwnerLogin } from '@/components/owner-login'

export const metadata: Metadata = {
  title: 'Farmer Login',
  description: 'Sign in to your approved ROOTQ FarmVisit owner account.',
}

export default function FarmerLoginPage() {
  return <OwnerLogin />
}
