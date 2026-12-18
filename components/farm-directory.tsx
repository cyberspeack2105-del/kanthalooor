'use client'

import Link from 'next/link'
import { ArrowRight, BadgeCheck, CalendarDays, MapPin, Search, SlidersHorizontal, Sprout } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { FarmCard, FarmEmptyState } from '@/components/farm-card'
import { Brand } from '@/components/site-header'
import type { Farm, FarmApiResponse } from '@/lib/types'

type FarmFilters = {
  search?: string
  experience?: string
  minPrice?: string
  maxPrice?: string
  date?: string
  visitors?: string
  sort?: string
  page?: string
}

export function FarmDirectory({ initialFilters }: { initialFilters: FarmFilters }) {
  const [farms, setFarms] = useState<Farm[]>([])
  const [experiences, setExperiences] = useState<string[]>([])
  const [crops, setCrops] = useState<string[]>([])
  const [pagination, setPagination] = useState<FarmApiResponse['pagination']>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const query = useMemo(() => new URLSearchParams(
    Object.entries(initialFilters).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length > 0),
  ).toString(), [initialFilters])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    fetch(`/api/farms?${query}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json() as FarmApiResponse
        if (!response.ok) throw new Error(result.error || 'Farm listings are temporarily unavailable.')
        setFarms(result.farms ?? [])
        setExperiences(result.filters?.experiences ?? [])
        setCrops(result.filters?.crops ?? [])
        setPagination(result.pagination)
      })
      .catch((fetchError: unknown) => {
        if (fetchError instanceof DOMException && fetchError.name === 'AbortError') return
        setFarms([])
        setExperiences([])
        setCrops([])
        setPagination(undefined)
        setError(fetchError instanceof Error ? fetchError.message : 'Farm listings are temporarily unavailable.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [query, retry])

  const activeFilters = Boolean(initialFilters.search || initialFilters.experience || initialFilters.minPrice || initialFilters.maxPrice || initialFilters.date)
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const totalFarms = pagination?.total ?? farms.length
  const previewFarms = farms.filter((farm) => farm.photos.length > 0).slice(0, 3)

  return (
    <div className="min-h-screen bg-[#fbf9f4] text-[#1b1c19]">
      <header className="fixed inset-x-0 top-0 z-50 border-b border-[#1b382b]/10 bg-[#fbf9f4]/95 shadow-[0_1px_8px_rgba(4,34,23,.04)] backdrop-blur-xl">
        <div className="mx-auto max-w-[1600px] px-4 sm:px-7 lg:px-12">
          <div className="flex h-16 items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <Brand />
              <span className="hidden items-center gap-1.5 rounded-md bg-[#f0eee9] px-2.5 py-1.5 text-[8px] font-semibold uppercase tracking-wider text-[#424844] sm:inline-flex"><MapPin size={11} className="text-[#486730]" /> Kanthalloor · Idukki</span>
            </div>
            <div className="hidden items-center gap-1 md:flex">
              <Link href="/farms#farms-grid" aria-current="page" className="rounded-md bg-[#1b382b] px-3 py-2 text-[9px] font-semibold text-white">Farm directory</Link>
              <Link href="/shop" className="rounded-md px-3 py-2 text-[9px] font-medium text-[#424844] transition hover:bg-[#eae8e3]">Farm shop</Link>
              <Link href="/my-booking" className="rounded-md px-3 py-2 text-[9px] font-medium text-[#424844] transition hover:bg-[#eae8e3]">My bookings</Link>
              <Link href="/login" className="rounded-md px-3 py-2 text-[9px] font-medium text-[#424844] transition hover:bg-[#eae8e3]">Grower portal</Link>
            </div>
            <Link href="/register" className="shrink-0 rounded-md bg-[#042217] px-3 py-2 text-[9px] font-semibold text-white transition hover:bg-[#1b382b]">Register a farm <ArrowRight size={12} className="ml-1 inline" /></Link>
          </div>
          <nav className="flex items-center gap-1 overflow-x-auto border-t border-[#c2c8c2]/50 py-2 md:hidden" aria-label="FarmVisit navigation">
            <Link href="/farms#farms-grid" aria-current="page" className="shrink-0 rounded-md bg-[#1b382b] px-3 py-1.5 text-[9px] font-semibold text-white">Explore farms</Link>
            <Link href="/shop" className="shrink-0 rounded-md px-3 py-1.5 text-[9px] font-medium text-[#424844]">Farm shop</Link>
            <Link href="/my-booking" className="shrink-0 rounded-md px-3 py-1.5 text-[9px] font-medium text-[#424844]">My bookings</Link>
            <Link href="/login" className="shrink-0 rounded-md px-3 py-1.5 text-[9px] font-medium text-[#424844]">Grower portal</Link>
          </nav>
        </div>
      </header>

      <main className="min-h-screen w-full pt-[104px] md:pt-16">
        <div className="flex w-full items-center justify-between gap-2 bg-[#042217] px-4 py-2 text-[8px] font-semibold uppercase tracking-[.13em] text-[#c9eea9] sm:px-7 lg:px-12">
          <div className="flex min-w-0 items-center gap-2"><span className={`size-1.5 shrink-0 rounded-full ${loading ? 'animate-pulse bg-[#c9eea9]' : error ? 'bg-[#ffdad6]' : 'bg-[#c9eea9]'}`} /><span className="truncate">ROOTQ-approved public farms</span><span className="hidden text-[#82a291] sm:inline">/</span><span className="hidden truncate font-medium text-[#82a291] sm:inline">Farm-submitted details and visit prices</span></div>
          <span className="shrink-0 text-[#c9eea9]">{loading ? 'Loading…' : error ? 'Unavailable' : `${totalFarms} result${totalFarms === 1 ? '' : 's'}`}</span>
        </div>

        <section className="w-full px-4 py-4 sm:px-7 lg:px-12">
          <div className="mx-auto grid max-w-[1600px] gap-4 rounded-lg bg-[#f0eee9] p-4 lg:grid-cols-[1fr_.85fr] lg:items-center lg:p-6">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#c9eea9] px-2 py-1 text-[8px] font-bold uppercase tracking-wider text-[#314e1b]">Farm directory</span>
                <span className="inline-flex items-center gap-1 rounded bg-[#eae8e3] px-2 py-1 text-[8px] font-semibold uppercase tracking-wider text-[#424844]"><MapPin size={10} className="text-[#486730]" /> Kanthalloor, Kerala</span>
              </div>
              <h1 className="mt-2 max-w-3xl font-editorial text-3xl leading-tight tracking-tight text-[#042217] sm:text-4xl lg:text-5xl">Find your farm visit.</h1>
              <p className="mt-2 max-w-2xl text-xs leading-5 text-[#424844] sm:text-sm sm:leading-6">Explore ROOTQ-approved farm profiles, see the crops and experiences growers list, and check visit availability before you book.</p>

              <form action="/farms" method="get" className="mt-4 grid gap-2 rounded-md border border-[#c2c8c2]/70 bg-white p-2 sm:grid-cols-2 xl:grid-cols-6">
                <label className="flex min-h-10 items-center gap-2 rounded bg-[#f5f3ee] px-3 sm:col-span-2">
                  <Search size={14} className="shrink-0 text-[#486730]" />
                  <input name="search" defaultValue={initialFilters.search} className="w-full bg-transparent text-[10px] text-[#042217] outline-none placeholder:text-[#727974]" placeholder="Farm, crop or experience" aria-label="Search farms" />
                </label>
                <label className="flex min-h-10 items-center gap-2 rounded bg-[#f5f3ee] px-2.5">
                  <SlidersHorizontal size={13} className="shrink-0 text-[#486730]" />
                  <select name="experience" defaultValue={initialFilters.experience} className="w-full bg-transparent text-[9px] text-[#424844] outline-none">
                    <option value="">All experiences</option>
                    {experiences.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <label className="flex min-h-10 items-center gap-1.5 rounded bg-[#f5f3ee] px-2.5"><span className="shrink-0 text-[8px] text-[#727974]">From ₹</span><input name="minPrice" type="number" min="0" max="1000000" defaultValue={initialFilters.minPrice} className="w-full min-w-0 bg-transparent text-[9px] text-[#042217] outline-none" placeholder="Min" aria-label="Minimum ticket price" /></label>
                <label className="flex min-h-10 items-center gap-1.5 rounded bg-[#f5f3ee] px-2.5"><span className="shrink-0 text-[8px] text-[#727974]">To ₹</span><input name="maxPrice" type="number" min="0" max="1000000" defaultValue={initialFilters.maxPrice} className="w-full min-w-0 bg-transparent text-[9px] text-[#042217] outline-none" placeholder="Max" aria-label="Maximum ticket price" /></label>
                <label className="flex min-h-10 items-center gap-1.5 rounded bg-[#f5f3ee] px-2.5"><CalendarDays size={13} className="shrink-0 text-[#486730]" /><input name="date" type="date" min={today} defaultValue={initialFilters.date} className="w-full min-w-0 bg-transparent text-[9px] text-[#424844] outline-none" aria-label="Available on date" /></label>
                <label className="flex min-h-10 items-center gap-1.5 rounded bg-[#f5f3ee] px-2.5"><span className="shrink-0 text-[8px] text-[#727974]">Guests</span><input name="visitors" type="number" min="1" max="100" defaultValue={initialFilters.visitors || '1'} className="w-full min-w-0 bg-transparent text-[9px] text-[#042217] outline-none" aria-label="Number of visitors" /></label>
                <label className="flex min-h-10 items-center gap-1.5 rounded bg-[#f5f3ee] px-2.5"><span className="shrink-0 text-[8px] text-[#727974]">Sort</span><select name="sort" defaultValue={initialFilters.sort || 'recommended'} className="w-full bg-transparent text-[9px] text-[#424844] outline-none"><option value="recommended">Recommended</option><option value="price_low">Price: low to high</option><option value="price_high">Price: high to low</option><option value="rating">Top rated</option><option value="name">Name</option></select></label>
                <button className="min-h-10 rounded bg-[#042217] px-4 text-[9px] font-semibold text-white transition hover:bg-[#1b382b] sm:col-span-2 xl:col-span-6">Find farms <ArrowRight size={13} className="ml-1 inline" /></button>
              </form>
            </div>

            <div className="grid min-h-[190px] grid-cols-2 grid-rows-2 gap-2 sm:min-h-[240px]">
              {previewFarms.length ? previewFarms.map((farm, index) => (
                <Link key={farm.id} href={`/farms/${farm.slug ?? farm.id}`} className={`group relative overflow-hidden rounded-md bg-[#eae8e3] ${index === 0 ? 'row-span-2' : ''}`}>
                  <img src={farm.photos[0]} alt={`${farm.name} farm`} className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  <span className="absolute inset-0 bg-gradient-to-t from-[#042217]/70 via-transparent to-transparent" />
                  <span className="absolute bottom-2 left-2 right-2 line-clamp-2 text-[9px] font-semibold text-white">{farm.name}</span>
                </Link>
              )) : <div className="col-span-2 row-span-2 flex flex-col items-center justify-center rounded-md bg-[#eae8e3] p-5 text-center">
                <Sprout size={24} className="text-[#486730]" />
                <p className="mt-2 max-w-xs text-[9px] leading-4 text-[#424844]">{loading ? 'Loading farm-submitted photographs…' : 'Farm photographs will appear here when approved growers add them.'}</p>
              </div>}
            </div>
          </div>
        </section>

        <section id="farms-grid" className="mx-auto max-w-[1600px] scroll-mt-28 px-4 pb-10 pt-2 sm:px-7 lg:px-12">
          <div className="mb-3 grid gap-3 lg:grid-cols-12">
            <div className="rounded-md bg-[#f5f3ee] px-3 py-2 lg:col-span-9">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><h2 className="font-editorial text-xl text-[#042217] sm:text-2xl">Kanthalloor farm visits</h2><p className="mt-0.5 text-[9px] text-[#727974]">{loading ? 'Finding approved farms…' : error ? 'Farm results are unavailable.' : `${totalFarms.toLocaleString('en-IN')} approved farm${totalFarms === 1 ? '' : 's'}${activeFilters ? ' found' : ' listed'}`}</p></div>
                <span className="inline-flex items-center gap-1 rounded bg-white px-2 py-1.5 text-[8px] font-semibold uppercase tracking-wider text-[#486730]"><BadgeCheck size={12} /> Public listings</span>
              </div>
            </div>
            <div className="hidden items-center justify-between gap-2 rounded-md bg-[#042217] px-3 py-2 text-[#c9eea9] lg:col-span-3 lg:flex">
              <div><span className="block text-[7px] font-semibold uppercase tracking-wider text-[#82a291]">Plan a visit</span><span className="mt-1 block text-[9px] font-semibold">Choose a farm, then date &amp; slot</span></div><CalendarDays size={16} />
            </div>
          </div>

          <div className="grid items-start gap-3 lg:grid-cols-12">
            <aside className="space-y-3 lg:col-span-3" aria-label="Browse farm filters">
              <div className="rounded-md bg-[#f5f3ee] p-3">
                <div className="flex items-center justify-between"><h3 className="text-[9px] font-bold uppercase tracking-wider text-[#042217]">Crops grown</h3><span className="text-[8px] text-[#727974]">{crops.length}</span></div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {crops.length ? crops.map((crop) => <Link key={crop} href={`/farms?search=${encodeURIComponent(crop)}`} className="rounded bg-white px-2 py-1 text-[8px] font-medium text-[#424844] transition hover:bg-[#eae8e3] hover:text-[#042217]">{crop}</Link>) : <p className="text-[8px] text-[#727974]">Crop filters appear when farms publish them.</p>}
                </div>
              </div>
              <div className="rounded-md bg-[#f5f3ee] p-3">
                <div className="flex items-center justify-between"><h3 className="text-[9px] font-bold uppercase tracking-wider text-[#042217]">Experiences</h3><span className="text-[8px] text-[#727974]">{experiences.length}</span></div>
                <div className="mt-2 space-y-1">
                  {experiences.length ? experiences.map((experience) => <Link key={experience} href={`/farms?experience=${encodeURIComponent(experience)}`} className={`flex items-center justify-between rounded px-2 py-1.5 text-[8px] transition ${initialFilters.experience === experience ? 'bg-[#042217] font-semibold text-white' : 'text-[#424844] hover:bg-[#eae8e3]'}`}><span className="truncate">{experience}</span><span aria-hidden="true">›</span></Link>) : <p className="text-[8px] text-[#727974]">No experience filters are currently listed.</p>}
                </div>
              </div>
              {activeFilters && <Link href="/farms" className="inline-flex items-center gap-1 text-[8px] font-bold uppercase tracking-wider text-[#486730] hover:text-[#042217]">Clear search filters <ArrowRight size={11} /></Link>}
            </aside>

            <div className="lg:col-span-6">
              {error ? <FarmEmptyState error={error} onRetry={() => setRetry((value) => value + 1)} /> : loading ? (
                <div className="grid gap-2 sm:grid-cols-2" aria-label="Loading farms">
                  {[0, 1, 2, 3].map((item) => <div key={item} className="h-[400px] animate-pulse rounded-md bg-[#f0eee9]" />)}
                </div>
              ) : farms.length > 0 ? (
                <>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {farms.map((farm) => <FarmCard key={farm.id} farm={farm} compact />)}
                  </div>
                  {pagination && pagination.totalPages > 1 && <nav aria-label="Farm listing pages" className="mt-4 flex items-center justify-center gap-3 rounded-md bg-[#f5f3ee] p-2">
                    {pagination.page > 1 && <PageLink filters={initialFilters} page={pagination.page - 1}>Previous</PageLink>}
                    <span className="text-[9px] text-[#424844]">Page {pagination.page} of {pagination.totalPages}</span>
                    {pagination.page < pagination.totalPages && <PageLink filters={initialFilters} page={pagination.page + 1}>Next</PageLink>}
                  </nav>}
                </>
              ) : <FarmEmptyState />}
            </div>

            <aside className="space-y-3 lg:col-span-3">
              <div className="space-y-3 rounded-md bg-white p-3 shadow-sm ring-1 ring-[#c2c8c2]/60 lg:sticky lg:top-28">
                <div className="flex items-center gap-2 border-b border-[#eae8e3] pb-2"><span className="grid size-7 place-items-center rounded bg-[#f0eee9] text-[#486730]"><CalendarDays size={14} /></span><div><h3 className="text-[9px] font-bold uppercase tracking-wider text-[#042217]">Visit planning</h3><p className="text-[8px] text-[#486730]">Guest booking supported</p></div></div>
                <ol className="space-y-2 text-[8px] leading-4 text-[#424844]">
                  <li className="flex gap-2"><span className="font-bold text-[#486730]">01</span><span>Open a farm profile to review its details and prices.</span></li>
                  <li className="flex gap-2"><span className="font-bold text-[#486730]">02</span><span>Choose an available visit date and time slot.</span></li>
                  <li className="flex gap-2"><span className="font-bold text-[#486730]">03</span><span>Submit a guest booking and keep the ticket QR.</span></li>
                </ol>
                <p className="rounded bg-[#f5f3ee] p-2 text-[8px] leading-4 text-[#424844]">Prices and live capacity are set by each farm. UPI or cash payment is handled directly with the grower.</p>
                <Link href="/register" className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded bg-[#042217] px-3 text-[8px] font-semibold text-white transition hover:bg-[#1b382b]">Register a farm <ArrowRight size={12} /></Link>
              </div>
            </aside>
          </div>
        </section>
      </main>

      <footer className="w-full bg-[#f0eee9]">
        <div className="mx-auto max-w-[1600px] px-4 py-7 sm:px-7 lg:px-12">
          <div className="grid gap-5 border-b border-[#c2c8c2]/70 pb-5 sm:grid-cols-2 lg:grid-cols-4">
            <div><Link href="/" className="font-editorial text-lg font-bold text-[#042217]">ROOTQ</Link><p className="mt-2 max-w-xs text-[8px] leading-4 text-[#424844]">Farm visits and grower storefronts for ROOTQ-approved farms in Kanthalloor.</p></div>
            <FooterLinks title="Farm visits" links={[[`Explore farms`, '/farms'], ['My bookings', '/my-booking']]} />
            <FooterLinks title="Farm shop" links={[[`Browse products`, '/shop'], ['Shopping basket', '/shop/cart']]} />
            <FooterLinks title="For growers" links={[[`Farmer portal`, '/login'], ['Register a farm', '/register']]} />
          </div>
          <div className="flex flex-col justify-between gap-2 pt-3 text-[8px] text-[#727974] sm:flex-row"><span>© {new Date().getFullYear()} ROOTQ FarmVisit · Kanthalloor, Kerala</span><span>Farm profiles, visit prices and availability are supplied by growers.</span></div>
        </div>
      </footer>
    </div>
  )
}

function PageLink({ filters, page, children }: { filters: FarmFilters; page: number; children: string }) {
  const params = new URLSearchParams(
    Object.entries({ ...filters, page: String(page) }).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length > 0),
  )
  return <Link href={`/farms?${params}`} className="rounded bg-white px-3 py-1.5 text-[9px] font-semibold text-[#042217] hover:bg-[#eae8e3]">{children}</Link>
}

function FooterLinks({ title, links }: { title: string; links: [string, string][] }) {
  return <div><h2 className="text-[8px] font-bold uppercase tracking-wider text-[#042217]">{title}</h2><ul className="mt-2 space-y-1.5">{links.map(([label, href]) => <li key={`${href}-${label}`}><Link href={href} className="text-[8px] text-[#424844] hover:text-[#042217] hover:underline">{label}</Link></li>)}</ul></div>
}
