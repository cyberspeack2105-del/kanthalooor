import type { Metadata } from 'next'
import { Plus_Jakarta_Sans, Source_Serif_4 } from 'next/font/google'
import './globals.css'

const sourceSerif = Source_Serif_4({ subsets: ['latin'], variable: '--font-display', display: 'swap' })
const jakartaSans = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-body', display: 'swap' })

export const metadata: Metadata = {
  title: {
    default: 'ROOTQ FarmVisit | Kanthalloor Farm Experiences',
    template: '%s | ROOTQ FarmVisit',
  },
  description: 'Explore ROOTQ-approved farm visits and owner-shared crops and experiences in Kanthalloor, Kerala.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  openGraph: {
    title: 'ROOTQ FarmVisit | Discover Kanthalloor Farms',
    description: 'Discover approved farms and plan a guest visit in Kanthalloor, Kerala.',
    type: 'website',
  },
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
        <body className={`${sourceSerif.variable} ${jakartaSans.variable}`}>{children}</body>
    </html>
  )
}
