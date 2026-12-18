import type { Metadata } from 'next'
import { FarmStoreCart } from '@/components/farm-store-checkout'

export const metadata: Metadata = { title: 'Your Farm Shop Cart' }

export default function FarmStoreCartPage() {
  return <FarmStoreCart />
}
