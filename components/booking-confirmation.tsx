'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowLeft, CalendarPlus, CheckCircle2, Copy, Download, FileText, Leaf, LoaderCircle, MapPin, MessageCircle, Printer, Share2, TicketCheck, Wallet } from 'lucide-react'
import { Brand } from '@/components/site-header'

type Ticket = {
  bookingId: string
  farmName: string
  address: string
  date: string
  startTime: string
  endTime: string
  visitors: { adults: number; children: number }
  total: number
  status: string
  paymentMethod: 'upi' | 'cash'
  paymentStatus: 'pending_verification' | 'pay_at_farm' | 'verified' | 'rejected'
  upiId: string | null
  upiIntentUrl: string | null
  paymentQrDataUrl: string | null
  whatsappUrl: string | null
  ticketUrl: string
  pdfUrl: string
  qrDataUrl: string
}

export function BookingConfirmation({ bookingId }: { bookingId: string }) {
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [ticketImage, setTicketImage] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    fetch(`/api/bookings/${encodeURIComponent(bookingId)}/ticket`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json() as { ticket?: Ticket; error?: string }
        if (!response.ok || !result.ticket) throw new Error(result.error || 'Ticket could not be loaded.')
        setTicket(result.ticket)
      })
      .catch((fetchError: unknown) => {
        if (fetchError instanceof DOMException && fetchError.name === 'AbortError') return
        setError(fetchError instanceof Error ? fetchError.message : 'Ticket could not be loaded.')
      })
    return () => controller.abort()
  }, [bookingId, retry])

  useEffect(() => {
    let cancelled = false
    setTicketImage(null)
    if (!ticket) return
    void createTicketImage(ticket)
      .then((image) => {
        if (!cancelled) setTicketImage(image)
      })
      .catch((imageError: unknown) => {
        if (!cancelled) setError(imageError instanceof Error ? imageError.message : 'Ticket image could not be prepared.')
      })
    return () => { cancelled = true }
  }, [ticket])

  const copyBookingId = async () => {
    try {
      await navigator.clipboard.writeText(bookingId)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Could not copy the booking ID. Please select and copy it.')
    }
  }

  const downloadCalendar = () => {
    if (!ticket) return
    const stamp = (date: string, time: string) => `${date.replaceAll('-', '')}T${time.replace(':', '')}00`
    const content = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//ROOTQ FarmVisit//Booking//EN',
      'BEGIN:VEVENT',
      `UID:${ticket.bookingId}@rootq.farmvisit`,
      `DTSTART;TZID=Asia/Kolkata:${stamp(ticket.date, ticket.startTime)}`,
      `DTEND;TZID=Asia/Kolkata:${stamp(ticket.date, ticket.endTime)}`,
      `SUMMARY:${escapeCalendarText(`Farm visit at ${ticket.farmName}`)}`,
      `LOCATION:${escapeCalendarText(ticket.address)}`,
      `DESCRIPTION:${escapeCalendarText(`ROOTQ booking ${ticket.bookingId}`)}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${ticket.bookingId}.ics`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const downloadTicketImage = async () => {
    if (!ticket || !ticketImage) return
    try {
      if (typeof navigator.share === 'function'
        && typeof navigator.canShare === 'function'
        && navigator.canShare({ files: [ticketImage] })) {
        await navigator.share({ files: [ticketImage], title: `ROOTQ ticket ${ticket.bookingId}` })
        return
      }
      const url = URL.createObjectURL(ticketImage)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = ticketImage.name
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (downloadError) {
      if (downloadError instanceof DOMException && downloadError.name === 'AbortError') return
      setError(downloadError instanceof Error ? downloadError.message : 'Ticket image could not be downloaded.')
    }
  }

  return <main className="min-h-screen bg-cream">
    <header className="border-b border-forest/10 bg-white"><div className="mx-auto flex h-[72px] max-w-[1080px] items-center justify-between px-5 sm:px-8"><Brand /><Link href="/my-booking" className="text-sm font-semibold text-forest hover:text-leaf">Find a booking</Link></div></header>
    <section className="mx-auto max-w-[1080px] px-5 py-10 sm:px-8 sm:py-14">
      {error && !ticket ? <div className="rounded-3xl border border-red-200 bg-white p-8 text-center"><h1 className="font-editorial text-3xl text-forest">Ticket not available</h1><p className="mt-3 text-sm text-red-700">{error}</p><button onClick={() => setRetry((value) => value + 1)} className="mt-5 rounded-full bg-forest px-5 py-3 text-sm font-semibold text-white">Try again</button><div><Link href="/my-booking" className="mt-4 inline-block text-sm font-semibold text-forest">Find my booking</Link></div></div> : !ticket ? <div className="rounded-3xl bg-white p-8 text-center"><LoaderCircle className="mx-auto animate-spin text-leaf" /><p className="mt-3 text-sm text-ink/60">Preparing your ticket…</p></div> : <>
        <div className="text-center"><span className="mx-auto grid size-16 place-items-center rounded-full bg-mist text-forest"><CheckCircle2 size={30} /></span><p className="mt-5 text-xs font-bold uppercase tracking-[.18em] text-leaf">Booking request received</p><h1 className="mt-2 font-editorial text-4xl text-forest sm:text-5xl">{ticket.paymentStatus === 'pending_verification' ? 'Complete your farm payment' : ticket.paymentStatus === 'rejected' ? 'Payment needs attention' : ticket.status === 'pending_verification' ? 'Payment verification pending' : 'Your farm visit is booked'}</h1><p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-ink/60">{ticket.paymentMethod === 'upi' ? ticket.paymentStatus === 'verified' ? 'The farm owner verified your UPI payment. Keep your entry ticket ready for your visit.' : 'Pay directly to the farm using its UPI QR, then send your payment screenshot to the farm owner on WhatsApp.' : 'Your reservation is confirmed. Please pay at the farm when you arrive.'}</p></div>
        {ticket.paymentMethod === 'upi' && ticket.paymentStatus === 'pending_verification' && ticket.paymentQrDataUrl && <section className="mx-auto mt-8 grid max-w-3xl gap-6 rounded-3xl border border-moss/20 bg-white p-5 shadow-soft sm:grid-cols-[220px_1fr] sm:items-center sm:p-7">
          <div className="mx-auto text-center"><img src={ticket.paymentQrDataUrl} alt={`UPI payment QR for booking ${ticket.bookingId}, amount ₹${ticket.total}`} width={210} height={210} className="rounded-2xl border border-forest/10 bg-white p-2" /><p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-ink/45">Farm payment QR · ₹{ticket.total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p></div>
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900"><Wallet size={14} /> Pay directly to the farm</span>
            <h2 className="mt-3 font-editorial text-2xl text-forest">Scan with GPay, PhonePe or Paytm</h2>
            <p className="mt-2 text-sm leading-6 text-ink/60">This QR is for the farm owner’s UPI ID and your booking amount. Check the recipient name and amount in your UPI app before authorizing payment.</p>
            {ticket.upiId && <p className="mt-3 break-all rounded-lg bg-mist px-3 py-2 font-mono text-xs text-forest">UPI ID: {ticket.upiId}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {ticket.upiIntentUrl && <a href={ticket.upiIntentUrl} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-forest px-4 text-sm font-semibold text-white hover:bg-leaf"><Wallet size={15} />Open UPI app</a>}
              {ticket.whatsappUrl && <a href={ticket.whatsappUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-forest/15 px-4 text-sm font-semibold text-forest hover:bg-mist"><MessageCircle size={15} />WhatsApp this farm</a>}
            </div>
            <p className="mt-3 text-xs leading-5 text-ink/50">After paying, open WhatsApp and attach the payment screenshot yourself. Your visit remains unconfirmed until the farm checks the payment; ROOTQ does not process UPI payments.</p>
          </div>
        </section>}
        <div id="print-ticket" className="mx-auto mt-9 grid max-w-3xl overflow-hidden rounded-3xl border border-forest/10 bg-white shadow-soft md:grid-cols-[1fr_260px]">
          <div className="p-6 sm:p-8"><span className="inline-flex items-center gap-2 rounded-full bg-mist px-3 py-1.5 text-xs font-bold text-forest"><TicketCheck size={14} /> {ticket.status === 'pending_verification' ? 'Pending verification' : ticket.status.replaceAll('_', ' ')}</span><h2 className="mt-5 font-editorial text-3xl text-forest">{ticket.farmName}</h2><p className="mt-2 flex items-start gap-2 text-sm leading-6 text-ink/60"><MapPin className="mt-0.5 shrink-0" size={15} />{ticket.address}</p><div className="mt-6 grid grid-cols-2 gap-4 border-y border-forest/10 py-5"><Detail label="Visit date" value={ticket.date} /><Detail label="Time" value={`${ticket.startTime}–${ticket.endTime}`} /><Detail label="Visitors" value={`${ticket.visitors.adults} adult${ticket.visitors.adults === 1 ? '' : 's'} · ${ticket.visitors.children} child${ticket.visitors.children === 1 ? '' : 'ren'}`} /><Detail label="Total" value={`₹${ticket.total.toLocaleString('en-IN')}`} /></div><p className="mt-5 text-xs font-semibold uppercase tracking-wide text-ink/45">Booking ID</p><div className="mt-2 flex items-center gap-2"><code className="text-lg font-bold tracking-wider text-forest">{ticket.bookingId}</code><button onClick={() => void copyBookingId()} className="grid size-9 place-items-center rounded-full border border-forest/15 text-forest" aria-label="Copy booking ID"><Copy size={15} /></button><span className="text-xs text-leaf">{copied ? 'Copied' : ''}</span></div></div>
          <div className="flex flex-col items-center justify-center border-t border-forest/10 bg-mist p-6 text-center md:border-l md:border-t-0"><img src={ticket.qrDataUrl} alt={`QR ticket for booking ${ticket.bookingId}`} width={220} height={220} className="rounded-2xl bg-white p-2" /><p className="mt-3 text-xs leading-5 text-ink/55">Show this QR ticket when you arrive. It contains no personal details.</p></div>
        </div>
        <div className="mx-auto mt-6 flex max-w-3xl flex-wrap justify-center gap-3">
          <a href={ticket.pdfUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-forest/15 bg-white px-5 text-sm font-semibold text-forest hover:bg-mist"><FileText size={15} /> Open PDF ticket</a>
          <button onClick={() => void downloadTicketImage()} disabled={!ticketImage} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white hover:bg-leaf disabled:cursor-wait disabled:opacity-60"><Download size={15} /> {ticketImage ? 'Save ticket to phone' : 'Preparing ticket…'}</button>
          <button onClick={() => window.print()} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-forest/15 bg-white px-5 text-sm font-semibold text-forest hover:bg-mist"><Printer size={15} /> Print / Save PDF</button>
          <button onClick={downloadCalendar} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-forest/15 bg-white px-5 text-sm font-semibold text-forest hover:bg-mist"><CalendarPlus size={15} /> Add to calendar</button>
          {ticket.whatsappUrl ? <a href={ticket.whatsappUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-forest/15 bg-white px-5 text-sm font-semibold text-forest hover:bg-mist"><MessageCircle size={15} /> Message farm owner</a> : <a href={`https://wa.me/?text=${encodeURIComponent(`My ROOTQ FarmVisit booking ${ticket.bookingId} at ${ticket.farmName} on ${ticket.date}. Ticket: ${ticket.ticketUrl}`)}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-forest/15 bg-white px-5 text-sm font-semibold text-forest hover:bg-mist"><Share2 size={15} /> Share booking</a>}
        </div>
        {error && <p className="mx-auto mt-4 max-w-3xl text-center text-sm text-red-700" role="alert">{error}</p>}
        <p className="mt-8 text-center text-xs text-ink/50"><Leaf className="mr-1 inline text-leaf" size={14} />Keep your booking ID and QR ticket for check-in.</p>
        <p className="mt-5 text-center"><Link href="/farms" className="inline-flex items-center gap-2 text-sm font-semibold text-forest hover:text-leaf"><ArrowLeft size={15} /> Explore more farms</Link></p>
      </>}
    </section>
    <style jsx global>{`@media print { header, .print-hide { display: none !important; } body { background: white; } #print-ticket { max-width: 100%; box-shadow: none; break-inside: avoid; } }`}</style>
  </main>
}

async function createTicketImage(ticket: Ticket) {
  const qr = new Image()
  qr.src = ticket.qrDataUrl
  await qr.decode()
  const canvas = document.createElement('canvas')
  canvas.width = 1000
  canvas.height = 600
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Ticket image could not be created in this browser.')
  context.fillStyle = '#FFFFFF'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = '#1B4D3E'
  context.font = 'bold 24px sans-serif'
  context.fillText('ROOTQ FARMVISIT', 48, 62)
  context.font = 'bold 40px Georgia, serif'
  context.fillText(ticket.farmName.slice(0, 30), 48, 130)
  context.fillStyle = '#1B4D3E'
  context.font = '24px sans-serif'
  context.fillText(`Visit date: ${ticket.date}`, 48, 205)
  context.fillText(`Time: ${ticket.startTime}–${ticket.endTime}`, 48, 250)
  context.fillText(`Visitors: ${ticket.visitors.adults} adult(s), ${ticket.visitors.children} child(ren)`, 48, 295)
  context.fillText(`Booking ID: ${ticket.bookingId}`, 48, 365)
  context.font = 'bold 20px sans-serif'
  context.fillText(ticket.status.replaceAll('_', ' ').toUpperCase(), 48, 415)
  context.drawImage(qr, 680, 150, 260, 260)
  context.fillStyle = '#4B5563'
  context.font = '17px sans-serif'
  context.fillText(ticket.address.slice(0, 55), 48, 520)
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result)
      else reject(new Error('Ticket image could not be created.'))
    }, 'image/png')
  })
  return new File([blob], `${ticket.bookingId}-ticket.png`, { type: 'image/png' })
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><p className="text-[10px] font-bold uppercase tracking-wide text-ink/45">{label}</p><p className="mt-1 text-sm font-semibold text-forest">{value}</p></div>
}

function escapeCalendarText(value: string) {
  return value.replace(/[\\,;]/g, '\\$&').replace(/\r?\n/g, '\\n')
}
