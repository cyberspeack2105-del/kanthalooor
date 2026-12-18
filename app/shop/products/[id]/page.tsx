import type { Metadata } from 'next'
import { FarmProductDetail } from '@/components/farm-shop'

export const metadata: Metadata = { title: 'Farm Product' }

type ProductPageProps = { params: Promise<{ id: string }> }

export default async function FarmProductPage({ params }: ProductPageProps) {
  const { id } = await params
  return <FarmProductDetail productId={id} />
}
