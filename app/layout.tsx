import type { Metadata } from 'next'
import { Inter, Manrope, Playfair_Display, Plus_Jakarta_Sans } from 'next/font/google'
import { StoreCartProvider } from '@/components/store-cart-provider'
import './globals.css'

const playfairDisplay = Playfair_Display({ subsets: ['latin'], variable: '--font-display', display: 'swap' })
const jakartaSans = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-body', display: 'swap' })
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })
const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope', display: 'swap' })

export const metadata: Metadata = {
  title: {
    default: 'Kanthalloor Berries | Farm Visits & Seasonal Produce',
    template: '%s | Kanthalloor Berries',
  },
  description: 'Explore Kanthalloor Berries, seasonal farm produce, and guided farm visits in Idukki, Kerala.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  openGraph: {
    title: 'Kanthalloor Berries | Farm Visits & Seasonal Produce',
    description: 'Explore Kanthalloor Berries, seasonal farm produce, and guided farm visits in Idukki, Kerala.',
    type: 'website',
  },
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;700;800&family=DM+Sans:wght@400;500&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className={`${playfairDisplay.variable} ${jakartaSans.variable} ${inter.variable} ${manrope.variable}`}>
        <StoreCartProvider>{children}</StoreCartProvider>
      </body>
    </html>
  )
}
