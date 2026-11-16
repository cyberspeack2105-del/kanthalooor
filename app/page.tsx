import type { Metadata } from 'next'
import { LandingPage } from '@/components/landing-page'

export const metadata: Metadata = {
  title: 'ROOTQ FarmVisit — Kanthalloor Farm Experiences',
  description: 'Explore real farm visits, crops and experiences shared by approved growers in Kanthalloor, Kerala.',
}

export default function HomePage() {
  return <LandingPage />
}
