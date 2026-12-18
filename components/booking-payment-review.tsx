'use client'

import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, LoaderCircle, MessageCircle, RefreshCw, XCircle } from 'lucide-react'
import { readApiJson } from '@/lib/client-api'

type PendingPayment = {
  bookingId: string
  date: string
  startTime: string
  endTime: string
  visitors: { adults: number; children: number }
  total: number
  customer: { name: string; phone: string }
  createdAt: string
}

function whatsappUrl(booking: PendingPayment) {
  const digits = booking.customer.phone.replace(/\D/g, '')
  const number = digits.length === 10 ? `91${digits}` : digits.startsWith('91') ? digits : ''
  if (!number) return null
  const text = `Hello ${booking.customer.name}, I am following up about the UPI payment for ROOTQ booking ${booking.bookingId}. Please send the payment screenshot here if you have not already.`
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`
}

export function BookingPaymentReview() {
  const [bookings, setBookings] = useState<PendingPayment[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch('/api/owners/bookings/payment-review', { signal, cache: 'no-store' })
    const result = await readApiJson<{ bookings?: PendingPayment[]; error?: string }>(response)
    if (!response.ok) throw new Error(result.error || 'Booking payment reviews could not be loaded.')
    setBookings(result.bookings ?? [])
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
      .catch((loadError: unknown) => {
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return
        setError(loadError instanceof Error ? loadError.message : 'Booking payment reviews could not be loaded.')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [load])

  const review = async (booking: PendingPayment, status: 'verified' | 'rejected') => {
    if (status === 'rejected' && !window.confirm(`Reject the payment for ${booking.bookingId}? The booking will be cancelled and its visitor slots released.`)) return
    setBusyId(booking.bookingId)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`/api/owners/bookings/${booking.bookingId}/payment`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const result = await readApiJson<{ error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Booking payment review could not be saved.')
      setNotice(status === 'verified'
        ? `${booking.bookingId} payment verified. The visitor ticket is now valid for check-in.`
        : `${booking.bookingId} cancelled and its visitor capacity released.`)
      await load()
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'Booking payment review could not be saved.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <section className="rounded-[26px] border border-forest/10 bg-white p-6 shadow-[0_12px_42px_rgba(27,55,37,.04)] sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-moss">Guest bookings</p><h2 className="mt-1 font-editorial text-3xl text-forest">UPI payment verification</h2><p className="mt-2 text-sm leading-6 text-ink/60">Check the customer’s payment screenshot in WhatsApp and verify that the amount reached your own account before confirming.</p></div>
        <button type="button" onClick={() => void load().catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : 'Could not refresh bookings.'))} disabled={loading} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-forest/15 px-4 text-xs font-semibold text-forest hover:bg-mist disabled:opacity-50"><RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Refresh</button>
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl border border-moss/20 bg-mist px-4 py-3 text-sm text-forest">{notice}</p>}
      {loading ? <p className="mt-6 flex items-center gap-2 text-sm text-ink/55"><LoaderCircle size={16} className="animate-spin" /> Checking pending UPI bookings…</p> : bookings.length ? <div className="mt-6 space-y-4">{bookings.map((booking) => {
        const contactUrl = whatsappUrl(booking)
        return <article key={booking.bookingId} className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Payment pending</p><h3 className="mt-1 font-semibold text-forest">{booking.bookingId}</h3><p className="mt-1 text-xs text-ink/55">Requested {new Date(booking.createdAt).toLocaleString('en-IN')}</p></div><p className="text-lg font-bold text-forest">₹{booking.total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p></div>
          <div className="mt-4 grid gap-2 border-t border-forest/10 pt-4 text-xs text-ink/65 sm:grid-cols-2"><p><strong className="text-forest">Visitor:</strong> {booking.customer.name}</p><p><strong className="text-forest">Phone:</strong> {booking.customer.phone}</p><p><strong className="text-forest">Visit:</strong> {booking.date} · {booking.startTime}–{booking.endTime}</p><p><strong className="text-forest">Group:</strong> {booking.visitors.adults} adult(s), {booking.visitors.children} child(ren)</p></div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-forest/10 pt-4">
            {contactUrl && <a href={contactUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-full border border-forest/15 px-4 text-xs font-semibold text-forest hover:bg-mist"><MessageCircle size={14} />Open customer WhatsApp</a>}
            <button type="button" disabled={Boolean(busyId)} onClick={() => void review(booking, 'verified')} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-forest px-4 text-xs font-semibold text-white hover:bg-moss disabled:opacity-50">{busyId === booking.bookingId ? <LoaderCircle size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}Payment received</button>
            <button type="button" disabled={Boolean(busyId)} onClick={() => void review(booking, 'rejected')} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-red-200 px-4 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"><XCircle size={14} />Reject & release slots</button>
          </div>
        </article>
      })}</div> : <div className="mt-6 rounded-2xl bg-mist/60 px-5 py-8 text-center"><p className="font-semibold text-forest">No UPI payments need review</p><p className="mt-2 text-sm text-ink/55">New guest UPI bookings appear here immediately. Check WhatsApp for the customer’s payment screenshot.</p></div>}
      <p className="mt-4 text-xs leading-5 text-ink/45">ROOTQ cannot see WhatsApp screenshots or bank transfers. Only mark payment received after checking your UPI app/bank statement and matching the exact amount and booking reference.</p>
    </section>
  )
}
