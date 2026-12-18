import type { Metadata } from 'next'
import { FarmShop } from '@/components/farm-shop'

export const metadata: Metadata = {
  title: 'Farm Shop',
  description: 'Shop ROOTQ-reviewed produce from real farms in Kanthalloor, Kerala.',
}

export default function FarmShopPage() {
  return <FarmShop />
}
