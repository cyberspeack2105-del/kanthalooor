import Link from 'next/link'
import Image from 'next/image'
import { ArrowUpRight, MapPin } from 'lucide-react'

type WebsiteData = NonNullable<Awaited<ReturnType<typeof import('@/lib/public-farm-website').getPublicFarmWebsite>>>

export function FarmSiteHeader({ data }: { data: WebsiteData }) {
  const links = [
    ['About', '/about'],
    ['Our farm', '/farm'],
    ['Gallery', '/gallery'],
    ['Experiences', '/experiences'],
    ['Seasons', '/seasons'],
    ['Facilities', '/facilities'],
    ['Products', '/shop'],
    ['Contact', '/contact'],
  ] as const

  return (
    <header className="sticky top-0 z-40 border-b border-forest/10 bg-white/90 backdrop-blur-lg">
      <div className="mx-auto flex min-h-20 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" className="flex min-w-0 items-center gap-3 text-forest">
          <span className="grid h-12 w-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-white">
            <Image src="/kanthalloor-berries-logo.png" alt={data.farm.name} width={1152} height={768} className="h-full w-full object-contain" priority />
          </span>
          <span className="truncate font-editorial text-xl font-bold sm:text-2xl">{data.farm.name}</span>
        </Link>
        <nav className="hidden items-center gap-5 lg:flex" aria-label="Farm website navigation">
          {links.map(([label, href]) => <Link key={href} href={href} className="text-sm font-medium text-ink/70 transition hover:text-forest">{label}</Link>)}
          <Link href={`/farms/${data.farm.slug}`} className="rounded-full bg-forest px-5 py-3 text-sm font-semibold text-white transition hover:bg-moss">Plan a visit</Link>
        </nav>
        <details className="group relative lg:hidden">
          <summary className="cursor-pointer list-none rounded-xl border border-forest/15 px-4 py-2 text-sm font-semibold text-forest">Menu</summary>
          <nav className="absolute right-0 top-14 z-50 grid w-56 gap-1 rounded-2xl border border-forest/10 bg-white p-3 shadow-xl" aria-label="Mobile farm website navigation">
            {links.map(([label, href]) => <Link key={href} href={href} className="rounded-lg px-3 py-2 text-sm text-forest hover:bg-mist">{label}</Link>)}
            <Link href={`/farms/${data.farm.slug}`} className="mt-1 rounded-lg bg-forest px-3 py-2 text-sm font-semibold text-white">Plan a visit</Link>
          </nav>
        </details>
      </div>
    </header>
  )
}

export function FarmSiteFooter({ data }: { data: WebsiteData }) {
  return (
    <footer className="border-t border-forest/10 bg-cream">
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-8 md:grid-cols-3">
        <div>
          <Link href="/" className="font-editorial text-2xl font-bold text-forest">{data.farm.name}</Link>
          {data.farm.description && <p className="mt-3 max-w-md text-sm leading-6 text-ink/65">{data.farm.description}</p>}
        </div>
        <nav className="grid grid-cols-2 gap-3 text-sm" aria-label="Footer navigation">
          <Link href="/about" className="text-ink/70 hover:text-forest">About the farm</Link>
          <Link href="/gallery" className="text-ink/70 hover:text-forest">Gallery</Link>
          <Link href="/experiences" className="text-ink/70 hover:text-forest">Experiences</Link>
          <Link href="/seasons" className="text-ink/70 hover:text-forest">Seasonal updates</Link>
          <Link href="/facilities" className="text-ink/70 hover:text-forest">Facilities</Link>
          <Link href="/contact" className="text-ink/70 hover:text-forest">Contact</Link>
        </nav>
        <div className="text-sm text-ink/70">
          {data.farm.location.address && <p className="flex gap-2"><MapPin size={17} className="mt-0.5 shrink-0 text-moss" />{data.farm.location.address}</p>}
          {data.content.contact.phone && <p className="mt-3"><a href={`tel:${data.content.contact.phone}`} className="hover:text-forest">{data.content.contact.phone}</a></p>}
          {data.content.contact.email && <p className="mt-2"><a href={`mailto:${data.content.contact.email}`} className="hover:text-forest">{data.content.contact.email}</a></p>}
        </div>
      </div>
      <div className="border-t border-forest/10 px-5 py-4 text-center text-xs text-ink/50">
        © {new Date().getFullYear()} {data.farm.name}
      </div>
    </footer>
  )
}

export function FarmSiteFrame({ data, children }: { data: WebsiteData; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-cream text-ink">
      <FarmSiteHeader data={data} />
      {children}
      <FarmSiteFooter data={data} />
    </div>
  )
}

export function PageIntro({ eyebrow, title, description }: { eyebrow: string; title: string; description?: string }) {
  return (
    <div className="mb-10 max-w-3xl">
      <p className="text-xs font-bold uppercase tracking-[.2em] text-moss">{eyebrow}</p>
      <h1 className="mt-3 font-editorial text-4xl leading-tight text-forest sm:text-6xl">{title}</h1>
      {description && <p className="mt-4 text-base leading-7 text-ink/65">{description}</p>}
    </div>
  )
}

export function SectionHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return <div className="mb-6"><h2 className="font-editorial text-3xl text-forest sm:text-4xl">{title}</h2>{subtitle && <p className="mt-2 max-w-2xl text-sm leading-6 text-ink/60">{subtitle}</p>}</div>
}

export function EmptyContent({ message }: { message: string }) {
  return <p className="rounded-2xl border border-dashed border-forest/20 bg-white/70 px-5 py-8 text-center text-sm text-ink/55">{message}</p>
}

export function VisitLink({ slug }: { slug: string }) {
  return <Link href={`/farms/${slug}`} className="inline-flex items-center gap-2 rounded-full bg-forest px-6 py-3 text-sm font-semibold text-white transition hover:bg-moss">Plan a farm visit <ArrowUpRight size={16} /></Link>
}
