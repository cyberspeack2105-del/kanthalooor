import type { Metadata } from 'next'
import { OwnerRegistration } from '@/components/owner-registration'

export const metadata: Metadata = {
  title: 'Register Your Farm',
  description: 'Share your Kanthalloor farm with visitors by submitting a farm owner registration for ROOTQ review.',
}

export default function RegisterPage() {
  return <OwnerRegistration />
}
