import type { Metadata } from 'next'
import { FarmStoreOrderLookup } from '@/components/farm-store-order-lookup'

export const metadata: Metadata = { title: 'Track Farm Orders' }

export default function FarmStoreOrderStatusPage() {
  return <FarmStoreOrderLookup />
}
