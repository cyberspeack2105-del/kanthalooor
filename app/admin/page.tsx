import type { Metadata } from 'next'
import { AdminReview } from '@/components/admin-review'

export const metadata: Metadata = {
  title: 'ROOTQ Farm Review',
  description: 'ROOTQ administrator review of registered Kanthalloor farm applications.',
}

export default function AdminPage() {
  return <AdminReview />
}
