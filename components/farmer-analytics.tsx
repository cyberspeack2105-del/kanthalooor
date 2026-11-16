'use client'

import { useEffect, useState } from 'react'
import { BarChart3, CircleDollarSign, ClipboardList, LoaderCircle, Package, Users } from 'lucide-react'

type Analytics = {
  bookings: {
    total: number
    confirmed: number
    checkedIn: number
    cancelled: number
    visitors: number
    bookedValue: number
    paidValue: number
    dueValue: number
  }
  daily: { date: string; bookings: number; visitors: number }[]
  recent: { bookingId: string; date: string; adults: number; children: number; total: number; status: string; paymentStatus: string }[]
  products: { total: number; pending: number; approved: number; rejected: number; stock: number; lowStock: number }
}

const initial: Analytics = {
  bookings: { total: 0, confirmed: 0, checkedIn: 0, cancelled: 0, visitors: 0, bookedValue: 0, paidValue: 0, dueValue: 0 },
  daily: [],
  recent: [],
  products: { total: 0, pending: 0, approved: 0, rejected: 0, stock: 0, lowStock: 0 },
}

export function FarmerAnalytics() {
  const [data, setData] = useState(initial)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/owners/dashboard/analytics', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json() as { error?: string } & Partial<Analytics>
        if (!response.ok) throw new Error(result.error || 'Farm analytics could not be loaded.')
        setData({
          bookings: { ...initial.bookings, ...result.bookings },
          daily: result.daily ?? [],
          recent: result.recent ?? [],
          products: { ...initial.products, ...result.products },
        })
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return
        setError(loadError instanceof Error ? loadError.message : 'Farm analytics could not be loaded.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  const peakBookings = Math.max(1, ...data.daily.map((day) => day.bookings))
  const metrics = [
    { label: 'All bookings', value: data.bookings.total.toLocaleString('en-IN'), detail: `${data.bookings.confirmed} confirmed · ${data.bookings.cancelled} cancelled`, icon: ClipboardList },
    { label: 'Visitors', value: data.bookings.visitors.toLocaleString('en-IN'), detail: `${data.bookings.checkedIn} completed check-ins`, icon: Users },
    { label: 'Confirmed booking value', value: `₹${data.bookings.bookedValue.toLocaleString('en-IN')}`, detail: `₹${data.bookings.paidValue.toLocaleString('en-IN')} verified · ₹${data.bookings.dueValue.toLocaleString('en-IN')} due`, icon: CircleDollarSign },
    { label: 'Product catalogue', value: data.products.total.toLocaleString('en-IN'), detail: `${data.products.approved} approved · ${data.products.pending} awaiting review`, icon: Package },
  ]

  return (
    <section className="rounded-[26px] border border-forest/10 bg-white p-6 shadow-[0_12px_42px_rgba(27,55,37,.04)] sm:p-8">
      <div className="flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-mist text-forest"><BarChart3 size={21} /></span><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-moss">Live farm data</p><h2 className="mt-1 font-editorial text-3xl text-forest">Farm analytics</h2><p className="mt-2 text-sm text-ink/60">Booking, visitor, payment and stock summaries from your farm records.</p></div></div>
      {loading ? <p className="mt-6 flex items-center gap-2 text-sm text-ink/55"><LoaderCircle size={16} className="animate-spin" /> Loading analytics…</p> : error ? <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p> : <>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map(({ label, value, detail, icon: Icon }) => <article key={label} className="rounded-2xl border border-forest/10 bg-cream/60 p-4"><span className="grid size-9 place-items-center rounded-xl bg-mist text-forest"><Icon size={17} /></span><p className="mt-4 text-[10px] font-bold uppercase tracking-wide text-ink/50">{label}</p><p className="mt-1 text-2xl font-bold text-forest">{value}</p><p className="mt-2 text-xs leading-5 text-ink/55">{detail}</p></article>)}
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-forest/10 p-5"><h3 className="font-semibold text-forest">Booking trend · last 14 days</h3>{data.daily.length ? <div className="mt-5 space-y-3">{data.daily.map((day) => <div key={day.date} className="grid grid-cols-[78px_1fr_34px] items-center gap-3 text-xs"><span className="text-ink/55">{day.date.slice(5)}</span><span className="h-2 overflow-hidden rounded-full bg-mist"><span className="block h-full rounded-full bg-moss" style={{ width: `${Math.max(4, day.bookings / peakBookings * 100)}%` }} /></span><span className="text-right font-semibold text-forest">{day.bookings}</span></div>)}</div> : <p className="mt-4 text-sm text-ink/50">No booking records in this period.</p>}</section>
          <section className="rounded-2xl border border-forest/10 p-5"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold text-forest">Recent bookings</h3><span className="text-xs text-ink/45">Latest 10</span></div>{data.recent.length ? <div className="mt-4 divide-y divide-forest/10">{data.recent.map((booking) => <div key={booking.bookingId} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-xs font-bold text-forest">{booking.bookingId}</p><p className="mt-1 text-[11px] text-ink/50">{booking.date} · {booking.adults} adult · {booking.children} child</p></div><div className="shrink-0 text-right"><p className="text-xs font-semibold text-forest">₹{booking.total.toLocaleString('en-IN')}</p><p className="mt-1 text-[10px] text-ink/50">{booking.status.replaceAll('_', ' ')}</p></div></div>)}</div> : <p className="mt-4 text-sm text-ink/50">No bookings recorded for this farm.</p>}</section>
        </div>
        <p className="mt-4 text-xs leading-5 text-ink/45">“Paid” counts only payment records marked verified. “Due” includes pay-at-farm and pending verification; booking value excludes cancelled visits. Stock is catalogue quantity, not paid product sales.</p>
      </>}
    </section>
  )
}
