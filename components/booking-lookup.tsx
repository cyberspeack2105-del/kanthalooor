'use client'

import Link from 'next/link'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, LoaderCircle, Search, TicketCheck } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Brand } from '@/components/site-header'
import { lookupSchema } from '@/lib/validation/booking'
import type { z } from 'zod'

type LookupValues = z.infer<typeof lookupSchema>
type LookupBooking = {
  bookingId: string
  farmName: string
  address: string
  date: string
  startTime: string
  endTime: string
  visitors: { adults: number; children: number }
  total: number
  status: string
  paymentMethod: string
}

export function BookingLookup() {
  const [booking, setBooking] = useState<LookupBooking | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { register, handleSubmit, formState: { errors } } = useForm<LookupValues>({
    resolver: zodResolver(lookupSchema),
    defaultValues: { bookingId: '', phone: '', website: '' },
  })

  const lookup = handleSubmit(async (values) => {
    setBusy(true)
    setError('')
    setBooking(null)
    try {
      const response = await fetch('/api/bookings/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      })
      const result = await response.json() as { booking?: LookupBooking; error?: string }
      if (!response.ok || !result.booking) throw new Error(result.error || 'Booking could not be found.')
      setBooking(result.booking)
    } catch (lookupError) {
      setError(lookupError instanceof Error ? lookupError.message : 'Booking lookup is temporarily unavailable.')
    } finally {
      setBusy(false)
    }
  })

  return <main className="min-h-screen bg-cream">
    <header className="border-b border-forest/10 bg-white"><div className="mx-auto flex h-[72px] max-w-[1000px] items-center justify-between px-5 sm:px-8"><Brand /><Link href="/farms" className="text-sm font-semibold text-forest">Explore farms</Link></div></header>
    <section className="mx-auto max-w-[1000px] px-5 py-10 sm:px-8 sm:py-14">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-forest"><ArrowLeft size={15} /> Home</Link>
      <div className="mx-auto mt-8 max-w-xl rounded-3xl border border-forest/10 bg-white p-6 shadow-soft sm:p-9">
        <span className="grid size-12 place-items-center rounded-2xl bg-mist text-forest"><TicketCheck size={24} /></span>
        <h1 className="mt-5 font-editorial text-4xl text-forest">Find your booking</h1>
        <p className="mt-2 text-sm leading-6 text-ink/60">Enter the booking ID and the phone number used when you reserved.</p>
        <form onSubmit={lookup} noValidate className="mt-6 space-y-4">
          <label className="block"><span className="mb-2 block text-sm font-semibold text-ink">Booking ID</span><input autoComplete="off" placeholder="RQ-XXXXXXXXXX" maxLength={13} {...register('bookingId')} className="min-h-12 w-full rounded-xl border border-forest/15 px-4 text-sm uppercase tracking-wide text-forest outline-none focus:border-leaf" />{errors.bookingId && <span className="mt-1 block text-xs text-red-700">{errors.bookingId.message}</span>}</label>
          <label className="block"><span className="mb-2 block text-sm font-semibold text-ink">Mobile phone</span><input type="tel" autoComplete="tel" placeholder="+91 98765 43210" maxLength={16} {...register('phone')} className="min-h-12 w-full rounded-xl border border-forest/15 px-4 text-sm text-forest outline-none focus:border-leaf" />{errors.phone && <span className="mt-1 block text-xs text-red-700">{errors.phone.message}</span>}</label>
          <label className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">Website<input autoComplete="off" tabIndex={-1} {...register('website')} /></label>
          {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
          <button disabled={busy} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white hover:bg-leaf disabled:opacity-60">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Search size={16} />} Find booking</button>
        </form>
        {booking && <div className="mt-7 rounded-2xl border border-forest/10 bg-mist p-5"><p className="text-xs font-bold uppercase tracking-wide text-leaf">Booking found</p><h2 className="mt-2 font-editorial text-2xl text-forest">{booking.farmName}</h2><p className="mt-2 text-sm text-ink/65">{booking.date} · {booking.startTime}–{booking.endTime}</p><p className="mt-1 text-sm text-ink/65">{booking.visitors.adults + booking.visitors.children} visitors · {booking.status.replaceAll('_', ' ')}</p><p className="mt-2 text-sm font-semibold text-forest">Booking ID: {booking.bookingId}</p><Link href={`/booking/${booking.bookingId}`} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white">View QR ticket</Link></div>}
      </div>
    </section>
  </main>
}
