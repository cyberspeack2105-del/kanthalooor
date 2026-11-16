'use client'

import Link from 'next/link'
import { CalendarDays, Search, SlidersHorizontal } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { FarmCard, FarmEmptyState } from '@/components/farm-card'
import { SiteHeader } from '@/components/site-header'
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
        setPagination(result.pagination)
      })
      .catch((fetchError: unknown) => {
        if (fetchError instanceof DOMException && fetchError.name === 'AbortError') return
        setFarms([])
        setExperiences([])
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

  return (
    <>
      <SiteHeader active="farms" />
      <main className="min-h-screen bg-cream pt-20">
        <section className="relative overflow-hidden border-b border-forest/10 bg-mist">
          <div className="absolute -right-24 -top-32 size-[440px] rounded-full bg-sky-100 blur-3xl" />
          <div className="relative mx-auto max-w-[1320px] px-5 pb-12 pt-14 sm:px-8 sm:pb-16 sm:pt-20 lg:px-12">
            <p className="text-xs font-bold uppercase tracking-[.2em] text-leaf">Rooted in Kanthalloor, Idukki</p>
            <h1 className="mt-4 max-w-3xl font-editorial text-5xl leading-[1.04] tracking-[-.04em] text-forest sm:text-6xl">Find your kind of farm.</h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-ink/70">Browse real, ROOTQ-approved farm profiles. Discover what is grown, meet local growers and choose a visit date with live availability.</p>
            <form action="/farms" method="get" className="mt-8 grid max-w-5xl gap-3 rounded-[22px] border border-forest/10 bg-white p-3 shadow-[0_12px_38px_rgba(27,55,37,.06)] sm:grid-cols-2 lg:grid-cols-6">
              <label className="flex min-h-12 items-center gap-3 rounded-xl px-3 sm:col-span-2">
                <Search size={18} className="shrink-0 text-leaf" />
                <input name="search" defaultValue={initialFilters.search} className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink/40" placeholder="Search farm, crop or experience" aria-label="Search farms" />
              </label>
              <label className="flex min-h-12 items-center gap-3 rounded-xl border border-forest/10 px-4">
                <SlidersHorizontal size={16} className="shrink-0 text-leaf" />
                <select name="experience" defaultValue={initialFilters.experience} className="w-full bg-transparent text-sm text-forest outline-none">
                  <option value="">All experiences</option>
                  {experiences.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label className="flex min-h-12 items-center gap-2 rounded-xl border border-forest/10 px-3">
                <span className="text-xs text-ink/50">From ₹</span><input name="minPrice" type="number" min="0" max="1000000" defaultValue={initialFilters.minPrice} className="w-full min-w-0 bg-transparent text-sm outline-none" placeholder="Min" aria-label="Minimum ticket price" />
              </label>
              <label className="flex min-h-12 items-center gap-2 rounded-xl border border-forest/10 px-3">
                <span className="text-xs text-ink/50">To ₹</span><input name="maxPrice" type="number" min="0" max="1000000" defaultValue={initialFilters.maxPrice} className="w-full min-w-0 bg-transparent text-sm outline-none" placeholder="Max" aria-label="Maximum ticket price" />
              </label>
              <label className="flex min-h-12 items-center gap-2 rounded-xl border border-forest/10 px-3">
                <CalendarDays size={15} className="shrink-0 text-leaf" /><input name="date" type="date" min={today} defaultValue={initialFilters.date} className="w-full min-w-0 bg-transparent text-xs text-forest outline-none" aria-label="Available on date" />
              </label>
              <label className="flex min-h-12 items-center gap-2 rounded-xl border border-forest/10 px-3">
                <span className="text-xs text-ink/50">Visitors</span><input name="visitors" type="number" min="1" max="100" defaultValue={initialFilters.visitors || '1'} className="w-full min-w-0 bg-transparent text-sm outline-none" aria-label="Number of visitors" />
              </label>
              <label className="flex min-h-12 items-center gap-2 rounded-xl border border-forest/10 px-3">
                <span className="text-xs text-ink/50">Sort</span>
                <select name="sort" defaultValue={initialFilters.sort || 'recommended'} className="w-full bg-transparent text-sm text-forest outline-none">
                  <option value="recommended">Recommended</option><option value="price_low">Price: low to high</option><option value="price_high">Price: high to low</option><option value="rating">Top rated</option><option value="name">Name</option>
                </select>
              </label>
              <button className="min-h-12 rounded-xl bg-forest px-5 text-sm font-semibold text-white transition hover:bg-leaf sm:col-span-2 lg:col-span-6">Find farms</button>
            </form>
          </div>
        </section>

        <section id="farms-grid" className="mx-auto max-w-[1320px] scroll-mt-24 px-5 py-10 sm:px-8 sm:py-14 lg:px-12">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
            <div><h2 className="font-editorial text-3xl text-forest">Kanthalloor farm visits</h2><p className="mt-2 text-sm text-ink/60">{loading ? 'Finding approved farms…' : error ? 'Farm results are unavailable.' : `${pagination?.total ?? farms.length} ${pagination?.total === 1 ? 'approved farm' : 'approved farms'}${activeFilters ? ' found' : ' listed'}`}</p></div>
            <span className="rounded-full border border-forest/10 bg-white px-3.5 py-2 text-xs font-semibold text-forest">ROOTQ verified listings</span>
          </div>

          {error ? <FarmEmptyState error={error} onRetry={() => setRetry((value) => value + 1)} /> : loading ? (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading farms">
              {[0, 1, 2].map((item) => <div key={item} className="h-[450px] animate-pulse rounded-[26px] bg-white" />)}
            </div>
          ) : farms.length > 0 ? (
            <>
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {farms.map((farm) => <FarmCard key={farm.id} farm={farm} />)}
              </div>
              {pagination && pagination.totalPages > 1 && <nav aria-label="Farm listing pages" className="mt-10 flex items-center justify-center gap-4">
                {pagination.page > 1 && <PageLink filters={initialFilters} page={pagination.page - 1}>Previous</PageLink>}
                <span className="text-sm text-ink/60">Page {pagination.page} of {pagination.totalPages}</span>
                {pagination.page < pagination.totalPages && <PageLink filters={initialFilters} page={pagination.page + 1}>Next</PageLink>}
              </nav>}
            </>
          ) : (
            <FarmEmptyState />
          )}
        </section>
      </main>
      <footer className="border-t border-forest/10 bg-white">
        <div className="mx-auto flex max-w-[1320px] flex-col gap-4 px-5 py-7 text-sm text-ink/60 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
          <span>ROOTQ FarmVisit · Kanthalloor, Idukki</span><a className="font-semibold text-forest hover:text-leaf" href="/register">Grow with ROOTQ ↗</a>
        </div>
      </footer>
    </>
  )
}

function PageLink({ filters, page, children }: { filters: FarmFilters; page: number; children: string }) {
  const params = new URLSearchParams(
    Object.entries({ ...filters, page: String(page) }).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length > 0),
  )
  return <Link href={`/farms?${params}`} className="rounded-full border border-forest/15 bg-white px-5 py-2.5 text-sm font-semibold text-forest hover:bg-mist">{children}</Link>
}
