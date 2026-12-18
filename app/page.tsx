import type { Metadata } from 'next'
import { LandingPage } from '@/components/landing'

export const metadata: Metadata = {
  title: 'KANTHALLOOR BERRIES — Artisanal Highlands Estate',
  description: 'Discover Kanthalloor Berries, explore seasonal harvests, and plan a farm visit in the Western Ghats.',
  openGraph: {
    title: 'KANTHALLOOR BERRIES — Artisanal Highlands Estate',
    description: 'Discover Kanthalloor Berries, explore seasonal harvests, and plan a farm visit in the Western Ghats.',
  },
}

export default function HomePage() {
  return <LandingPage />
}
