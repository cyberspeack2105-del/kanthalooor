import Link from 'next/link'
import { ArrowUpRight, CalendarDays, MapPin, Sprout, Star } from 'lucide-react'
import type { Farm } from '@/lib/types'

export function FarmCard({ farm, compact = false }: { farm: Farm; compact?: boolean }) {
  const farmPath = `/farms/${farm.slug ?? farm.id}`

  return (
    <article id={`farm-${farm.id}`} className="group flex h-full flex-col overflow-hidden rounded-lg border border-[#c2c8c2]/70 bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-md">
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
          <span className="rounded bg-[#042217] px-2 py-1 text-[9px] font-bold text-white shadow-sm">ROOTQ approved</span>
          {farm.category && <span className="rounded bg-[#fbf9f4]/90 px-2 py-1 text-[9px] font-semibold text-[#042217] shadow-sm backdrop-blur">{farm.category}</span>}
        </div>
      </div>
      <div className="flex flex-1 flex-col justify-between gap-3 p-3">
        <div>
          <div className="mb-2 flex items-start justify-between gap-2">
            <h3 className="font-editorial text-lg font-semibold leading-tight text-[#042217]">{farm.name}</h3>
            {farm.ratingAvg && farm.ratingAvg > 0 ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#f0eee9] px-2 py-1 text-[9px] font-bold text-[#042217]"><Star size={12} className="fill-[#bc9533] text-[#bc9533]" />{farm.ratingAvg.toFixed(1)}</span>
            ) : null}
          </div>
          <p className="flex items-start gap-1 text-[9px] leading-4 text-[#424844]"><MapPin className="mt-0.5 shrink-0 text-[#486730]" size={12} /><span>{farm.address}</span></p>
          <p className="mt-2 line-clamp-3 text-[10px] leading-5 text-[#424844]">{farm.description}</p>
          {farm.crops.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {farm.crops.slice(0, 4).map((crop) => <span key={crop} className="rounded bg-[#f0eee9] px-2 py-1 text-[8px] font-semibold text-[#424844]">{crop}</span>)}
            </div>
          )}
          {farm.experiences.length > 0 && (
            <p className="mt-3 line-clamp-1 text-[8px] text-[#727974]">{farm.experiences.slice(0, 2).join(' · ')}</p>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-[#eae8e3] pt-3">
          <div>
            {farm.startingPrice === null ? (
              <span className="text-[9px] text-[#727974]">Price not listed</span>
            ) : (
              <><span className="text-lg font-bold text-[#042217]">₹{farm.startingPrice.toLocaleString('en-IN')}</span><span className="ml-1 text-[8px] text-[#727974]">/ person</span></>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            <Link href={farmPath} className="inline-flex min-h-8 items-center gap-1 rounded border border-[#c2c8c2] px-2 text-[8px] font-semibold text-[#042217] transition hover:bg-[#f5f3ee]">Details <ArrowUpRight size={11} /></Link>
            {farm.startingPrice !== null && <Link href={`/book/${farm.slug ?? farm.id}`} className="inline-flex min-h-8 items-center gap-1 rounded bg-[#042217] px-2 text-[8px] font-semibold text-white transition hover:bg-[#1b382b]"><CalendarDays size={11} /> Book</Link>}
          </div>
        </div>
      </div>
    </article>
  )
}

export function FarmEmptyState({ error, onRetry }: { error?: string; onRetry?: () => void }) {
  return (
    <div className="rounded-lg border border-[#c2c8c2]/70 bg-[#f0eee9] px-5 py-12 text-center sm:px-8">
      <span className="mx-auto grid size-12 place-items-center rounded bg-white text-[#486730]"><Sprout size={22} /></span>
      <h3 className="mt-4 font-editorial text-2xl text-[#042217]">{error ? 'We could not load the farm list.' : 'No farms are currently available in Kanthalloor.'}</h3>
      <p className="mx-auto mt-2 max-w-lg text-xs leading-5 text-[#424844]">{error || 'ROOTQ-approved farm listings will appear here when growers publish them.'}</p>
      {onRetry && <button className="mt-5 rounded bg-[#042217] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#1b382b]" onClick={onRetry}>Try again</button>}
    </div>
  )
}
