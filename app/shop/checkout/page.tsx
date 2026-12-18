import type { Metadata } from 'next'
import { FarmStoreCheckout } from '@/components/farm-store-checkout'

export const metadata: Metadata = { title: 'Request Farm Orders' }

export default function FarmStoreCheckoutPage() {
  return <FarmStoreCheckout />
}
