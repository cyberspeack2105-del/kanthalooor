'use client'

import { useState } from 'react'
import type { WebsiteGalleryCategory } from '@/lib/models/FarmWebsiteContent'

type GalleryItem = {
  id: string
  kind: 'image' | 'video'
  category: WebsiteGalleryCategory
  url: string
  altText: string
  caption: string
}

const categories: WebsiteGalleryCategory[] = ['Farm', 'Strawberry', 'Other Berries', 'Farm Activities', 'Visitors', 'Landscape']

export function FarmGallery({ items }: { items: GalleryItem[] }) {
  const [category, setCategory] = useState<WebsiteGalleryCategory | 'All'>('All')
  const [selected, setSelected] = useState<GalleryItem | null>(null)
  const filtered = category === 'All' ? items : items.filter((item) => item.category === category)

  return (
    <>
      <div className="mb-7 flex flex-wrap gap-2" aria-label="Filter gallery">
        {(['All', ...categories] as const).map((value) => (
          <button key={value} type="button" onClick={() => setCategory(value)} aria-pressed={category === value} className={`rounded-full px-4 py-2 text-sm transition ${category === value ? 'bg-forest text-white' : 'bg-white text-forest ring-1 ring-forest/10 hover:bg-mist'}`}>{value}</button>
        ))}
      </div>
      {!filtered.length ? <p className="rounded-2xl border border-dashed border-forest/20 bg-white px-5 py-12 text-center text-sm text-ink/55">No published gallery items in this category yet.</p> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => item.kind === 'image' ? (
            <button type="button" key={item.id} onClick={() => setSelected(item)} className="group overflow-hidden rounded-2xl bg-white text-left shadow-sm">
              <img src={item.url} alt={item.altText} loading="lazy" className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
              {item.caption && <span className="block p-4 text-sm text-ink/70">{item.caption}</span>}
            </button>
          ) : (
            <a key={item.id} href={item.url} target="_blank" rel="noreferrer" className="flex aspect-[4/3] flex-col justify-end rounded-2xl bg-forest p-6 text-white">
              <span className="text-xs uppercase tracking-widest text-white/60">Video</span>
              <span className="mt-2 text-lg font-semibold">{item.caption || item.altText}</span>
            </a>
          ))}
        </div>
      )}
      {selected && <div role="dialog" aria-modal="true" aria-label={selected.altText} className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" onClick={() => setSelected(null)} onKeyDown={(event) => { if (event.key === 'Escape') setSelected(null) }}>
        <button type="button" autoFocus onClick={() => setSelected(null)} className="absolute right-5 top-5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-forest">Close</button>
        <img src={selected.url} alt={selected.altText} className="max-h-[85vh] max-w-full rounded-xl object-contain" />
      </div>}
    </>
  )
}
