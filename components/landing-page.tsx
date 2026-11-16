'use client'

import Link from 'next/link'
import {
  ArrowDown,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Leaf,
  MapPin,
  Pause,
  Play,
  Search,
  Sprout,
  TicketCheck,
  Users,
} from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { FarmCard, FarmEmptyState } from '@/components/farm-card'
import { SiteHeader } from '@/components/site-header'
import type { Farm, FarmApiResponse } from '@/lib/types'

const sliderSpeeds = [
  { label: 'Fast', milliseconds: 2500 },
  { label: 'Normal', milliseconds: 5000 },
  { label: 'Relaxed', milliseconds: 8000 },
]

export function LandingPage() {
  const [farms, setFarms] = useState<Farm[]>([])
  const [experiences, setExperiences] = useState<string[]>([])
  const [crops, setCrops] = useState<string[]>([])
  const [selectedCrop, setSelectedCrop] = useState('all')
  const [activeSlide, setActiveSlide] = useState(0)
  const [sliderSpeed, setSliderSpeed] = useState(5000)
  const [isPlaying, setIsPlaying] = useState(true)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [retry, setRetry] = useState(0)
  const reduceMotion = useReducedMotion()
  const heroSlides = farms.filter((farm) => farm.photos.length > 0)
  const currentFarm = heroSlides[activeSlide]
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ sort: 'rating' })
    if (selectedCrop !== 'all') params.set('search', selectedCrop)

    setLoading(true)
    setError('')
    setActiveSlide(0)
    fetch(`/api/farms?${params}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json() as FarmApiResponse
        if (!response.ok) throw new Error(result.error || 'Farm listings are temporarily unavailable.')
        setFarms(result.farms ?? [])
        setExperiences(result.filters?.experiences ?? [])
        setCrops(result.filters?.crops ?? [])
      })
      .catch((fetchError: unknown) => {
        if (fetchError instanceof DOMException && fetchError.name === 'AbortError') return
        setFarms([])
        setExperiences([])
        setCrops([])
        setError(fetchError instanceof Error ? fetchError.message : 'Farm listings are temporarily unavailable.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [retry, selectedCrop])

  useEffect(() => {
    if (reduceMotion || !isPlaying || heroSlides.length < 2) return
    const timer = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % heroSlides.length)
    }, sliderSpeed)
    return () => window.clearInterval(timer)
  }, [heroSlides.length, isPlaying, reduceMotion, sliderSpeed])

  const changeSlide = (direction: -1 | 1) => {
    if (!heroSlides.length) return
    setActiveSlide((current) => (current + direction + heroSlides.length) % heroSlides.length)
  }

  return (
    <>
      <SiteHeader />
      <main className="w-full pt-20">
        <section className="relative overflow-hidden bg-gradient-to-br from-mist via-white to-sage/40 px-5 py-14 sm:px-8 lg:px-6 lg:py-20">
          <div className="pointer-events-none absolute -left-36 top-12 size-[420px] rounded-full bg-mist/80 blur-3xl" />
          <div className="relative z-10 mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="flex flex-col gap-6 lg:col-span-7"
            >
              <div className="inline-flex w-fit items-center gap-2 rounded-full border border-moss/20 bg-white/80 px-4 py-2 shadow-sm">
                <Sprout className="text-moss" size={18} />
                <span className="text-xs font-bold uppercase tracking-wider text-forest">ROOTQ-approved farm visits in Kanthalloor</span>
              </div>
              <h1 className="max-w-3xl font-editorial text-5xl font-bold leading-[1.05] tracking-tight text-forest sm:text-6xl xl:text-7xl">
                Harvest Stories Directly From The Soil
              </h1>
              <p className="max-w-2xl text-base leading-7 text-ink/70 sm:text-lg sm:leading-8">
                Discover the farms, crops and experiences that local growers have actually shared and ROOTQ has approved.
              </p>

              <form action="/farms" method="get" className="mt-1 grid gap-3 rounded-2xl border border-forest/10 bg-white p-3 shadow-soft md:grid-cols-2 lg:grid-cols-[1.4fr_1.25fr_1.1fr_.7fr_auto] lg:items-center">
                <label className="flex min-h-12 items-center gap-2 rounded-xl border border-forest/10 bg-[#fafafa] px-4">
                  <Search className="shrink-0 text-leaf" size={18} />
                  <input name="search" className="w-full bg-transparent text-sm text-forest outline-none placeholder:text-ink/40" placeholder="Search farms or crops" aria-label="Search farms or crops" />
                </label>
                <label className="flex min-h-12 items-center gap-2 rounded-xl border border-forest/10 bg-[#fafafa] px-4">
                  <Sprout className="shrink-0 text-leaf" size={18} />
                  <select name="experience" defaultValue="" className="w-full bg-transparent text-sm text-forest outline-none" aria-label="Filter by farm experience">
                    <option value="">All experiences</option>
                    {experiences.map((experience) => <option key={experience} value={experience}>{experience}</option>)}
                  </select>
                </label>
                <label className="flex min-h-12 items-center gap-2 rounded-xl border border-forest/10 bg-[#fafafa] px-4">
                  <CalendarDays className="shrink-0 text-leaf" size={18} />
                  <input name="date" type="date" min={today} className="w-full bg-transparent text-sm text-forest outline-none" aria-label="Visit date" />
                </label>
                <label className="flex min-h-12 items-center gap-2 rounded-xl border border-forest/10 bg-[#fafafa] px-4">
                  <Users className="shrink-0 text-leaf" size={18} />
                  <input name="visitors" type="number" min="1" max="100" defaultValue="2" className="w-full bg-transparent text-sm text-forest outline-none" aria-label="Number of visitors" />
                </label>
                <button className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-forest px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-moss">
                  Explore farms <ArrowRight size={17} />
                </button>
              </form>

              <a href="#farms-grid" className="mt-1 inline-flex w-fit items-center gap-2 text-sm font-semibold text-ink/60 transition hover:text-forest">
                Browse approved listings <ArrowDown size={16} />
              </a>
            </motion.div>

            <div className="flex flex-col gap-4 lg:col-span-5">
              <div id="hero-slider-container" className="group relative aspect-[4/3] overflow-hidden rounded-3xl border-4 border-white bg-[#f0f4f1] shadow-2xl sm:aspect-square" role="region" aria-roledescription="carousel" aria-label="Approved farm photographs">
                {currentFarm ? (
                  <>
                    <motion.img
                      key={currentFarm.id}
                      src={currentFarm.photos[0]}
                      alt={`${currentFarm.name}, a ROOTQ-approved farm in Kanthalloor`}
                      initial={reduceMotion ? false : { opacity: 0.6, scale: 1.03 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.6 }}
                      className="absolute inset-0 size-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/20" />
                    <div className="absolute inset-x-4 top-4 z-10 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-3">
                        <span className="max-w-[75%] truncate rounded-full border border-white/20 bg-black/45 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md">
                          {String(activeSlide + 1).padStart(2, '0')} / {String(heroSlides.length).padStart(2, '0')} · {currentFarm.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => changeSlide(-1)} disabled={heroSlides.length < 2} aria-label="Previous farm photo" className="grid size-9 place-items-center rounded-full border border-white/20 bg-black/40 text-white backdrop-blur-md transition hover:bg-black/70 disabled:opacity-40"><ChevronLeft size={18} /></button>
                          <button type="button" onClick={() => changeSlide(1)} disabled={heroSlides.length < 2} aria-label="Next farm photo" className="grid size-9 place-items-center rounded-full border border-white/20 bg-black/40 text-white backdrop-blur-md transition hover:bg-black/70 disabled:opacity-40"><ChevronRight size={18} /></button>
                        </div>
                      </div>
                      {isPlaying && !reduceMotion && heroSlides.length > 1 && <div className="h-1 overflow-hidden rounded-full bg-white/30"><div key={`${activeSlide}-${sliderSpeed}`} className="slide-progress-fill h-full rounded-full bg-emerald-400" style={{ animationDuration: `${sliderSpeed}ms` }} /></div>}
                    </div>
                    <div className="absolute bottom-4 inset-x-4 z-10 flex items-center justify-between gap-4 rounded-2xl border border-white/60 bg-white/95 p-4 shadow-xl backdrop-blur-md sm:bottom-5 sm:inset-x-5 sm:p-5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {currentFarm.category && <span className="truncate text-[10px] font-bold uppercase tracking-wider text-moss">{currentFarm.category}</span>}
                          <span className="inline-flex items-center gap-1 rounded bg-sage/70 px-2 py-0.5 text-[10px] font-semibold text-forest"><CheckCircle2 size={12} /> ROOTQ approved</span>
                        </div>
                        <p className="mt-1 truncate font-editorial text-lg font-bold text-forest sm:text-xl">{currentFarm.name}</p>
                        <p className="mt-1 flex items-center gap-1 truncate text-xs text-ink/65"><MapPin size={13} className="shrink-0 text-moss" />{currentFarm.address}</p>
                        <p className="mt-1 text-xs font-semibold text-forest">{currentFarm.startingPrice === null ? 'Price not listed' : `From ₹${currentFarm.startingPrice.toLocaleString('en-IN')} / person`}</p>
                      </div>
                      <Link href={`/farms/${currentFarm.slug ?? currentFarm.id}`} className="grid size-10 shrink-0 place-items-center rounded-xl bg-forest text-white shadow-sm transition hover:bg-moss" aria-label={`View ${currentFarm.name}`}><ArrowRight size={19} /></Link>
                    </div>
                  </>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-mist via-white to-sage/60 p-8 text-center">
                    <span className="grid size-16 place-items-center rounded-2xl bg-white text-forest shadow-sm"><Leaf size={32} /></span>
                    <p className="mt-4 font-editorial text-4xl font-bold tracking-tight text-forest">ROOTQ</p>
                    <p className="mt-1 text-[10px] font-bold uppercase tracking-[.28em] text-moss">FarmVisit</p>
                    <p className="mt-5 max-w-sm font-editorial text-xl font-semibold text-forest">{loading ? 'Loading approved farm photos…' : 'No approved farm photos yet'}</p>
                    <p className="mt-2 max-w-sm text-sm leading-6 text-ink/65">{loading ? 'Fetching the latest farm listings.' : error ? 'Farm photographs are temporarily unavailable.' : 'Farm photographs will appear here after approved owners upload them.'}</p>
                    {error && <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white">Try again</button>}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-forest/10 bg-white/95 p-3.5 shadow-lg backdrop-blur-md">
                <div className="flex gap-2 overflow-x-auto pb-2" aria-label="Select a farm photo">
                  {heroSlides.map((farm, index) => (
                    <button key={farm.id} type="button" onClick={() => setActiveSlide(index)} aria-pressed={activeSlide === index} className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold transition ${activeSlide === index ? 'border-forest bg-forest text-white shadow-sm' : 'border-forest/10 bg-[#fafafa] text-ink/70 hover:bg-mist hover:text-forest'}`}>
                      {farm.name}
                    </button>
                  ))}
                  {!heroSlides.length && <span className="px-2 py-1 text-xs text-ink/55">{loading ? 'Loading farm photos…' : 'No approved farm photos available yet.'}</span>}
                </div>
                <div className="flex flex-col justify-between gap-3 border-t border-forest/10 pt-3 sm:flex-row sm:items-center">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-ink/55"><Clock3 size={14} className="text-moss" /> Slide speed</span>
                    {sliderSpeeds.map(({ label, milliseconds }) => (
                      <button key={milliseconds} type="button" onClick={() => setSliderSpeed(milliseconds)} aria-pressed={sliderSpeed === milliseconds} className={`rounded-lg px-2.5 py-1.5 text-[11px] transition ${sliderSpeed === milliseconds ? 'bg-white font-bold text-forest shadow-sm' : 'font-medium text-ink/60 hover:text-forest'}`}>{label} ({milliseconds / 1000}s)</button>
                    ))}
                  </div>
                  <button type="button" onClick={() => setIsPlaying((playing) => !playing)} disabled={heroSlides.length < 2 || Boolean(reduceMotion)} className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-forest/10 bg-[#f8faf8] px-3 py-1.5 text-xs font-semibold text-forest transition hover:bg-mist disabled:opacity-50">
                    {isPlaying ? <Pause size={15} /> : <Play size={15} />}{isPlaying ? 'Pause' : 'Play'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-y border-forest/10 bg-mist/60 px-5 py-8 sm:px-8">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 md:grid-cols-3">
            <TrustCard icon={<CheckCircle2 size={24} />} title="ROOTQ-reviewed farms" description="Only farms approved by ROOTQ appear in the public directory." />
            <TrustCard icon={<Sprout size={24} />} title="Owner-submitted details" description="Farm descriptions, crops, photos and prices come from their owners." />
            <TrustCard icon={<TicketCheck size={24} />} title="Guest booking" description="Choose a live time slot and reserve without creating a tourist account." />
          </div>
        </section>

        <section id="farms-grid" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-16 sm:px-8 sm:py-20 lg:px-6">
          <div className="mb-9 flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-moss">Approved farm information</span>
              <h2 className="mt-2 font-editorial text-3xl font-bold text-forest sm:text-4xl">Discover by Crop Type</h2>
              <p className="mt-2 text-sm text-ink/65">{loading ? 'Loading farm listings…' : error ? 'Farm listings are unavailable.' : `${farms.length} farm${farms.length === 1 ? '' : 's'} shown${selectedCrop === 'all' ? '' : ` for ${selectedCrop}`}`}</p>
            </div>
            <div id="crop-filters" className="flex max-w-full flex-wrap gap-2" aria-label="Filter farms by crop">
              <button type="button" onClick={() => setSelectedCrop('all')} aria-pressed={selectedCrop === 'all'} className={`rounded-full px-4 py-2.5 text-sm font-semibold transition ${selectedCrop === 'all' ? 'bg-forest text-white shadow-sm' : 'bg-[#f0f4f1] text-ink/70 hover:bg-mist hover:text-forest'}`}>All crops</button>
              {crops.map((crop) => (
                <button key={crop} type="button" onClick={() => setSelectedCrop(crop)} aria-pressed={selectedCrop === crop} className={`rounded-full px-4 py-2.5 text-sm font-semibold transition ${selectedCrop === crop ? 'bg-forest text-white shadow-sm' : 'bg-[#f0f4f1] text-ink/70 hover:bg-mist hover:text-forest'}`}>{crop}</button>
              ))}
            </div>
          </div>

          {error ? <FarmEmptyState error={error} onRetry={() => setRetry((value) => value + 1)} /> : loading ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3" aria-label="Loading approved farms">
              {[0, 1, 2].map((item) => <div key={item} className="h-[440px] animate-pulse rounded-3xl bg-[#f0f4f1]" />)}
            </div>
          ) : farms.length ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {farms.map((farm, index) => (
                <motion.div key={farm.id} initial={reduceMotion ? false : { opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.35, delay: Math.min(index, 4) * 0.05 }}>
                  <FarmCard farm={farm} />
                </motion.div>
              ))}
            </div>
          ) : (
            <FarmEmptyState />
          )}

          <div className="mt-10 flex justify-center">
            <Link href="/farms" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-forest px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-moss">View all farms <ArrowRight size={17} /></Link>
          </div>
        </section>

        <section className="bg-forest px-5 py-16 text-white sm:px-8 sm:py-20">
          <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[.8fr_1.2fr] lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-sage">Plan with confidence</p>
              <h2 className="mt-3 font-editorial text-3xl font-bold leading-tight sm:text-4xl">A simpler way to plan a farm visit.</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <HowItWorks number="01" title="Explore" description="Browse actual ROOTQ-approved farms and owner-submitted details." />
              <HowItWorks number="02" title="Choose" description="Select a date and a time slot with availability checked by the server." />
              <HowItWorks number="03" title="Reserve" description="Add visitor details and receive your booking reference and QR ticket." />
            </div>
          </div>
        </section>

        <section className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-5 py-14 sm:px-8 md:flex-row md:items-center lg:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-moss">For Kanthalloor growers</p>
            <h2 className="mt-2 font-editorial text-3xl font-bold text-forest">Share your farm with visitors.</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-ink/65">Submit your real farm details for ROOTQ review. Approved farms can publish their information for visitors.</p>
          </div>
          <Link href="/register" className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl bg-forest px-6 text-sm font-semibold text-white transition hover:bg-moss">Register your farm <ArrowRight size={17} /></Link>
        </section>
      </main>
      <Footer />
    </>
  )
}

function TrustCard({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <article className="flex items-center gap-4 rounded-2xl border border-forest/10 bg-white p-5 shadow-sm sm:p-6">
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-mist text-forest">{icon}</span>
      <div><h2 className="font-bold text-forest">{title}</h2><p className="mt-1 text-xs leading-5 text-ink/65">{description}</p></div>
    </article>
  )
}

function HowItWorks({ number, title, description }: { number: string; title: string; description: string }) {
  return (
    <article className="rounded-2xl border border-white/15 bg-white/[.06] p-5">
      <span className="text-xs font-bold tracking-wider text-sage">{number}</span>
      <h3 className="mt-4 text-lg font-semibold">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-white/70">{description}</p>
    </article>
  )
}

function Footer() {
  return (
    <footer className="border-t border-forest/10 bg-[#f8faf8]">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-8 text-xs text-ink/65 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-6">
        <span className="font-semibold text-forest">ROOTQ FarmVisit · Kanthalloor, Idukki</span>
        <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Footer navigation">
          <Link className="transition hover:text-forest" href="/farms">Explore farms</Link>
          <Link className="transition hover:text-forest" href="/my-booking">My bookings</Link>
          <Link className="transition hover:text-forest" href="/login">Farmer login</Link>
          <Link className="transition hover:text-forest" href="/register">Register your farm</Link>
          <Link className="transition hover:text-forest" href="/admin">ROOTQ Admin</Link>
        </nav>
      </div>
    </footer>
  )
}
