'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Clock3, MapPin, MessageCircle, Star, Sprout, X } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import type { PublicFarmDetail } from '@/lib/farm-data'

const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function FarmDetail({ farm }: { farm: PublicFarmDetail }) {
  const [activeImage, setActiveImage] = useState<number | null>(null)
  const adultPrice = farm.pricing.find((price) => price.visitorType === 'adult')
  const childPrice = farm.pricing.find((price) => price.visitorType === 'child')
  const phone = farm.whatsappNumber?.replace(/\D/g, '')
  const canBook = Boolean(adultPrice)

  return (
    <>
      <SiteHeader active="farms" />
      <main className="min-h-screen bg-cream pb-24 pt-20 md:pb-12">
        <div className="mx-auto max-w-[1320px] px-5 pt-6 sm:px-8 lg:px-12">
          <Link href="/farms" className="inline-flex items-center gap-2 text-sm font-semibold text-forest hover:text-leaf"><ArrowLeft size={16} /> Explore farms</Link>
          <section className="mt-5 grid gap-3 md:grid-cols-[1.4fr_.8fr] md:grid-rows-2">
            {farm.images.length ? farm.images.slice(0, 3).map((image, index) => (
              <button key={image.id} type="button" onClick={() => setActiveImage(index)} className={`farm-image relative block min-h-[220px] overflow-hidden rounded-3xl bg-mist text-left ${index === 0 ? 'md:row-span-2 md:min-h-[490px]' : 'md:min-h-[240px]'}`} aria-label={`View image ${index + 1} of ${farm.name}`}>
                <img src={`/api/images/${image.id}`} alt={image.altText} width={image.width} height={image.height} fetchPriority={index === 0 ? 'high' : 'auto'} className="absolute inset-0 h-full w-full object-cover" />
              </button>
            )) : (
              <div className="grid min-h-[340px] place-items-center rounded-3xl bg-mist p-8 text-center md:row-span-2 md:min-h-[490px]">
                <div><Sprout className="mx-auto text-leaf" size={42} /><p className="mt-3 text-sm text-ink/60">This farm has not added public photographs yet.</p></div>
              </div>
            )}
          </section>

          <div className="mt-9 grid gap-10 lg:grid-cols-[1fr_390px]">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full bg-mist px-3 py-1.5 text-xs font-bold uppercase tracking-[.12em] text-forest">ROOTQ approved</span>
                <span className="inline-flex items-center gap-1 text-sm text-ink/60"><Star size={15} className="fill-sunrise text-sunrise" />{farm.ratingAvg > 0 ? farm.ratingAvg.toFixed(1) : 'No rating yet'}</span>
              </div>
              <h1 className="mt-4 font-editorial text-5xl leading-tight tracking-[-.03em] text-forest sm:text-6xl">{farm.name}</h1>
              <p className="mt-4 flex items-start gap-2 text-sm leading-6 text-ink/65"><MapPin className="mt-0.5 shrink-0 text-leaf" size={17} />{farm.location.address}</p>
              <p className="mt-7 max-w-3xl whitespace-pre-line text-base leading-8 text-ink/75">{farm.description}</p>

              <section className="mt-10 border-t border-forest/10 pt-8">
                <h2 className="font-editorial text-3xl text-forest">Crops & experiences</h2>
                {farm.crops.length > 0 && <div className="mt-5"><h3 className="text-xs font-bold uppercase tracking-[.14em] text-ink/50">Crops grown</h3><div className="mt-3 flex flex-wrap gap-2">{farm.crops.map((crop) => <span key={crop} className="rounded-full border border-forest/15 bg-white px-4 py-2 text-sm text-forest">{crop}</span>)}</div></div>}
                {farm.experiences.length > 0 && <div className="mt-6"><h3 className="text-xs font-bold uppercase tracking-[.14em] text-ink/50">Experiences offered</h3><div className="mt-3 flex flex-wrap gap-2">{farm.experiences.map((experience) => <span key={experience} className="rounded-full bg-mist px-4 py-2 text-sm text-forest">{experience}</span>)}</div></div>}
                {!farm.crops.length && !farm.experiences.length && <p className="mt-3 text-sm text-ink/55">The farm has not added crop or experience details yet.</p>}
              </section>

              <section className="mt-10 border-t border-forest/10 pt-8">
                <h2 className="font-editorial text-3xl text-forest">Ticket prices</h2>
                {adultPrice ? (
                  <div className="mt-5 overflow-hidden rounded-2xl border border-forest/10 bg-white">
                    <div className="grid grid-cols-3 gap-3 border-b border-forest/10 bg-mist px-4 py-3 text-xs font-bold uppercase tracking-wide text-forest sm:px-6"><span>Visitor</span><span>Base price</span><span>Weekend</span></div>
                    <PriceRow label="Adult" price={adultPrice.basePrice} weekend={adultPrice.weekendMultiplier} />
                    {childPrice && <PriceRow label="Child" price={childPrice.basePrice} weekend={childPrice.weekendMultiplier} />}
                    {adultPrice.seasonalRules.map((rule) => <p key={`${rule.from}-${rule.to}`} className="border-t border-forest/10 px-4 py-3 text-xs leading-5 text-ink/60 sm:px-6">Seasonal pricing: {rule.from} to {rule.to} · ×{rule.multiplier}</p>)}
                  </div>
                ) : <p className="mt-4 rounded-2xl bg-white p-5 text-sm text-ink/60">The farm has not configured ticket prices yet. Please check back later.</p>}
              </section>

              <section className="mt-10 border-t border-forest/10 pt-8">
                <h2 className="font-editorial text-3xl text-forest">Choose a time to visit</h2>
                <p className="mt-2 text-sm leading-6 text-ink/60">Live availability is shown below. Available places update as visitors book.</p>
                <AvailabilityCalendar slug={farm.slug} canBook={canBook} />
              </section>

              <section className="mt-10 grid gap-5 border-t border-forest/10 pt-8 sm:grid-cols-2">
                <div className="rounded-2xl bg-white p-5"><h2 className="font-editorial text-2xl text-forest">Visiting hours</h2><p className="mt-3 flex items-center gap-2 text-sm text-ink/65"><Clock3 size={16} className="text-leaf" />{farm.visitingHours.length ? farm.visitingHours.map((hours) => `${hours.startTime}–${hours.endTime}`).join(', ') : 'Not set by farm owner'}</p><p className="mt-2 text-xs leading-5 text-ink/50">Open: {farm.openDays.length ? farm.openDays.map((day) => dayLabels[day]).join(', ') : 'Availability calendar'}</p></div>
                <div className="rounded-2xl bg-white p-5"><h2 className="font-editorial text-2xl text-forest">Location</h2><p className="mt-3 flex items-start gap-2 text-sm leading-6 text-ink/65"><MapPin size={16} className="mt-0.5 shrink-0 text-leaf" />{farm.location.address}</p>{farm.location.mapUrl && <a className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-forest hover:text-leaf" href={farm.location.mapUrl} target="_blank" rel="noreferrer">Get directions <ArrowUpRight size={15} /></a>}</div>
                {phone && <a href={`https://wa.me/${phone}?text=${encodeURIComponent(`Hello, I am interested in visiting ${farm.name}.`)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-forest/15 bg-white px-5 text-sm font-semibold text-forest hover:bg-mist sm:col-span-2"><MessageCircle size={17} /> Ask the farm on WhatsApp</a>}
              </section>

              {farm.rules.length > 0 && <section className="mt-10 border-t border-forest/10 pt-8"><h2 className="font-editorial text-3xl text-forest">Farm rules & tips</h2><ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-6 text-ink/65">{farm.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul></section>}
            </div>

            <aside className="hidden h-fit rounded-3xl border border-forest/10 bg-white p-6 shadow-soft lg:sticky lg:top-6 lg:block">
              <p className="text-xs font-bold uppercase tracking-[.16em] text-leaf">Plan your visit</p>
              <p className="mt-3 font-editorial text-3xl text-forest">{adultPrice ? `From ₹${adultPrice.basePrice.toLocaleString('en-IN')}` : 'Pricing not set'}</p>
              <p className="mt-2 text-sm leading-6 text-ink/60">Select an available time slot and reserve your visit.</p>
              {canBook ? <Link href={`/book/${farm.slug}`} className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white hover:bg-leaf">Book this farm <CalendarDays size={16} /></Link> : <span className="mt-6 block rounded-full bg-mist px-5 py-3 text-center text-sm font-semibold text-ink/50">Bookings unavailable</span>}
              <p className="mt-4 text-center text-xs text-ink/45">No account needed. Pay by UPI or at the farm.</p>
            </aside>
          </div>
        </div>
      </main>
      {adultPrice && <div className="fixed inset-x-0 bottom-0 z-30 border-t border-forest/10 bg-white/95 p-3 backdrop-blur md:hidden"><div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4"><span className="text-sm font-bold text-forest">{adultPrice.basePrice ? `From ₹${adultPrice.basePrice.toLocaleString('en-IN')}` : 'Select a slot'}</span><Link href={`/book/${farm.slug}`} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-forest px-6 text-sm font-semibold text-white">Book now <CalendarDays size={16} /></Link></div></div>}
      {activeImage !== null && farm.images[activeImage] && <div className="fixed inset-0 z-50 grid place-items-center bg-[#102418]/90 p-4" role="dialog" aria-modal="true" aria-label={`${farm.name} photo gallery`} onKeyDown={(event) => {
        if (event.key === 'Escape') setActiveImage(null)
        if (event.key === 'ArrowRight') setActiveImage((activeImage + 1) % farm.images.length)
        if (event.key === 'ArrowLeft') setActiveImage((activeImage + farm.images.length - 1) % farm.images.length)
      }}>
        <button className="absolute right-5 top-5 rounded-full bg-white/15 p-3 text-white hover:bg-white/25" onClick={() => setActiveImage(null)} aria-label="Close gallery"><X size={22} /></button>
        <button className="absolute left-3 rounded-full bg-white/15 p-3 text-white hover:bg-white/25 sm:left-8" onClick={() => setActiveImage((activeImage + farm.images.length - 1) % farm.images.length)} aria-label="Previous image"><ChevronLeft size={24} /></button>
        <img src={`/api/images/${farm.images[activeImage].id}`} alt={farm.images[activeImage].altText} width={farm.images[activeImage].width} height={farm.images[activeImage].height} className="max-h-[82vh] max-w-[88vw] rounded-xl object-contain" />
        <button className="absolute right-3 rounded-full bg-white/15 p-3 text-white hover:bg-white/25 sm:right-8" onClick={() => setActiveImage((activeImage + 1) % farm.images.length)} aria-label="Next image"><ChevronRight size={24} /></button>
      </div>}
    </>
  )
}

function PriceRow({ label, price, weekend }: { label: string; price: number; weekend: number }) {
  return <div className="grid grid-cols-3 gap-3 border-b border-forest/10 px-4 py-4 text-sm last:border-0 sm:px-6"><span className="font-semibold text-ink">{label}</span><span className="text-ink/70">₹{price.toLocaleString('en-IN')}</span><span className="text-ink/70">{weekend === 1 ? 'Same price' : `×${weekend}`}</span></div>
}

function AvailabilityCalendar({ slug, canBook }: { slug: string; canBook: boolean }) {
  const [month, setMonth] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7))
  const [selectedDate, setSelectedDate] = useState('')
  const [slots, setSlots] = useState<{ id: string; date: string; startTime: string; endTime: string; remaining: number }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    fetch(`/api/farms/${encodeURIComponent(slug)}/availability?month=${month}`, {
      signal: controller.signal,
      cache: 'no-store',
    }).then(async (response) => {
      const result = await response.json() as { slots?: typeof slots; error?: string }
      if (!response.ok) throw new Error(result.error || 'Availability could not be loaded.')
      const nextSlots = result.slots ?? []
      setSlots(nextSlots)
      setSelectedDate((current) => !current || !nextSlots.some((slot) => slot.date === current) ? nextSlots[0]?.date ?? '' : current)
    }).catch((fetchError: unknown) => {
      if (fetchError instanceof DOMException && fetchError.name === 'AbortError') return
      setSlots([])
      setError(fetchError instanceof Error ? fetchError.message : 'Availability could not be loaded.')
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [month, slug])

  const [year, monthNumber] = month.split('-').map(Number)
  const firstDay = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  const availableDays = new Set(slots.map((slot) => slot.date))
  const selectedSlots = slots.filter((slot) => slot.date === selectedDate)
  const currentMonth = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7)
  const monthLabel = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00.000Z`))

  return <div className="mt-5 rounded-3xl border border-forest/10 bg-white p-5 sm:p-6">
    <div className="flex items-center justify-between"><button onClick={() => setMonth(shiftMonth(month, -1))} disabled={month <= currentMonth} className="grid size-10 place-items-center rounded-full border border-forest/10 text-forest disabled:opacity-30" aria-label="Previous month"><ChevronLeft size={18} /></button><h3 className="font-semibold text-forest">{monthLabel}</h3><button onClick={() => setMonth(shiftMonth(month, 1))} className="grid size-10 place-items-center rounded-full border border-forest/10 text-forest" aria-label="Next month"><ChevronRight size={18} /></button></div>
    <div className="mt-5 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-ink/45">{dayLabels.map((day) => <span key={day} className="py-2">{day}</span>)}
      {Array.from({ length: firstDay }, (_, index) => <span key={`blank-${index}`} />)}
      {Array.from({ length: daysInMonth }, (_, index) => {
        const date = `${month}-${String(index + 1).padStart(2, '0')}`
        const available = availableDays.has(date)
        return <button key={date} type="button" disabled={!available} onClick={() => setSelectedDate(date)} aria-pressed={selectedDate === date} aria-label={`${date}${available ? ', available' : ', unavailable'}`} className={`mx-auto grid size-9 place-items-center rounded-full text-sm ${selectedDate === date ? 'bg-forest font-bold text-white' : available ? 'bg-mist font-semibold text-forest hover:bg-leaf/25' : 'text-ink/25'}`}>{index + 1}</button>
      })}
    </div>
    {loading ? <p className="mt-5 animate-pulse text-sm text-ink/50">Checking live availability…</p> : error ? <p className="mt-5 text-sm text-red-700" role="alert">{error}</p> : selectedSlots.length ? <div className="mt-6 border-t border-forest/10 pt-5"><p className="text-sm font-semibold text-forest">Available times · {selectedDate}</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{selectedSlots.map((slot) => <div key={slot.id} className="flex items-center justify-between gap-3 rounded-xl border border-forest/10 p-3"><span><strong className="block text-sm text-forest">{slot.startTime}–{slot.endTime}</strong><small className="text-xs text-ink/50">{slot.remaining} places left</small></span>{canBook ? <Link href={`/book/${slug}?date=${slot.date}&slotId=${slot.id}`} className="rounded-full bg-forest px-4 py-2 text-xs font-semibold text-white hover:bg-leaf">Select</Link> : <span className="text-xs text-ink/50">Price not set</span>}</div>)}</div></div> : <p className="mt-5 border-t border-forest/10 pt-5 text-sm leading-6 text-ink/55">{selectedDate ? 'No time slots are open for this date.' : 'No future visit slots are available this month. Please check another month.'}</p>}
    {error === '' && !loading && selectedSlots.length === 0 && slots.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{Array.from(availableDays).map((date) => <button key={date} onClick={() => setSelectedDate(date)} className="rounded-full border border-forest/15 px-3 py-1.5 text-xs text-forest hover:bg-mist">{date}</button>)}</div>}
  </div>
}

function shiftMonth(value: string, delta: number) {
  const [year, month] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1 + delta, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}
