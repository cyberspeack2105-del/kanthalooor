import type { Metadata } from 'next'
import { FarmDirectory } from '@/components/farm-directory'

export const metadata: Metadata = {
  title: 'Explore Farms in Kanthalloor',
  description: 'Search approved Kanthalloor farms and discover real crops, experiences, locations and farm-submitted photographs.',
}

type FarmsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function FarmsPage({ searchParams }: FarmsPageProps) {
  const params = await searchParams
  const get = (key: string) => typeof params[key] === 'string' ? params[key] as string : undefined
  return <FarmDirectory initialFilters={{
    search: get('search'),
    experience: get('experience'),
    minPrice: get('minPrice'),
    maxPrice: get('maxPrice'),
    date: get('date'),
    visitors: get('visitors'),
    sort: get('sort'),
    page: get('page'),
  }} />
}
