import Link from 'next/link'
import { ArrowUpRight, CalendarDays, MapPin, Sprout, Star } from 'lucide-react'
import type { Farm } from '@/lib/types'

export function FarmCard({ farm, compact = false }: { farm: Farm; compact?: boolean }) {
  const farmPath = `/farms/${farm.slug ?? farm.id}`

  return (
    <article id={`farm-${farm.id}`} className="group flex h-full flex-col overflow-hidden rounded-3xl border border-forest/10 bg-white shadow-md transition duration-300 hover:-translate-y-1 hover:shadow-soft">
      <div className={`farm-image relative overflow-hidden ${compact ? 'h-[220px]' : 'h-64'}`}>
        {farm.photos[0] ? (
          <img className="h-full w-full object-cover" src={farm.photos[0]} alt={`${farm.name} farm`} width={640} height={420} loading="lazy" decoding="async" />
        ) : (
          <div className="grid h-full place-items-center text-forest/55">
            <div className="text-center">
              <Sprout className="mx-auto mb-2" size={32} strokeWidth={1.3} />
              <span className="text-xs font-medium">No farm photo provided</span>
            </div>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/25 to-transparent" />
        <div className="absolute left-4 top-4 flex flex-wrap gap-2">
          <span className="rounded-full bg-forest px-3 py-1.5 text-xs font-bold text-white shadow-sm">ROOTQ approved</span>
          {farm.category && <span className="rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-forest shadow-sm backdrop-blur">{farm.category}</span>}
        </div>
      </div>
      <div className="flex flex-1 flex-col justify-between gap-5 p-5 sm:p-6">
        <div>
          <div className="mb-2 flex items-start justify-between gap-3">
            <h3 className="font-editorial text-xl font-bold leading-tight text-forest">{farm.name}</h3>
            {farm.ratingAvg && farm.ratingAvg > 0 ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sage/70 px-2.5 py-1 text-sm font-bold text-moss"><Star size={14} className="fill-sunrise text-sunrise" />{farm.ratingAvg.toFixed(1)}</span>
            ) : null}
          </div>
          <p className="flex items-start gap-1 text-xs text-ink/65"><MapPin className="mt-0.5 shrink-0 text-moss" size={14} /><span>{farm.address}</span></p>
          <p className="mt-4 line-clamp-3 text-sm leading-6 text-ink/70">{farm.description}</p>
          {farm.crops.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {farm.crops.slice(0, 4).map((crop) => <span key={crop} className="rounded-full bg-mist px-3 py-1.5 text-xs font-semibold text-forest">{crop}</span>)}
            </div>
          )}
          {farm.experiences.length > 0 && (
            <p className="mt-4 line-clamp-1 text-xs text-ink/65">{farm.experiences.slice(0, 2).join(' · ')}</p>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-forest/10 pt-4">
          <div>
            {farm.startingPrice === null ? (
              <span className="text-xs text-ink/60">Price not listed</span>
            ) : (
              <><span className="text-2xl font-bold text-forest">₹{farm.startingPrice.toLocaleString('en-IN')}</span><span className="ml-1 text-xs text-ink/60">/ person</span></>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            <Link href={farmPath} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-forest/15 px-3 text-xs font-semibold text-forest transition hover:bg-mist">Details <ArrowUpRight size={14} /></Link>
            {farm.startingPrice !== null && <Link href={`/book/${farm.slug ?? farm.id}`} className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-forest px-3 text-xs font-semibold text-white transition hover:bg-moss"><CalendarDays size={14} /> Book</Link>}
          </div>
        </div>
      </div>
    </article>
  )
}

export function FarmEmptyState({ error, onRetry }: { error?: string; onRetry?: () => void }) {
  return (
    <div className="rounded-[28px] border border-forest/10 bg-sage/55 px-6 py-14 text-center sm:px-12">
      <span className="mx-auto grid size-14 place-items-center rounded-full bg-white text-moss"><Sprout size={24} /></span>
      <h3 className="mt-5 font-editorial text-3xl text-forest">{error ? 'We could not load the farm list.' : 'No farms are currently available in Kanthalloor. Check back soon!'}</h3>
      <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-ink/60">{error || 'ROOTQ-approved farm listings will appear here when they are available.'}</p>
      {onRetry && <button className="mt-6 rounded-full bg-forest px-5 py-3 text-sm font-semibold text-white transition hover:bg-moss" onClick={onRetry}>Try again</button>}
    </div>
  )
}
