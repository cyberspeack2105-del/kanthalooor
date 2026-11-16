'use client'

import { Camera, CheckCircle2, LoaderCircle, QrCode, ScanLine, UserRound, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Html5Qrcode } from 'html5-qrcode'

type CheckInBooking = {
  bookingId: string
  farmName: string
  customerName: string
  customerPhone: string
  customerEmail: string
  customerNotes: string
  date: string
  startTime: string
  endTime: string
  adults: number
  children: number
  addOns: { name: string; quantity: number; unitPrice: number }[]
  priceBreakdown: {
    adultTotal: number
    childTotal: number
    addOnsTotal: number
  }
  total: number
  paymentMethod: 'upi' | 'cash'
  paymentStatus: string
  checkedInAt: string
}

const scannerElementId = 'rootq-farm-entry-qr-reader'

export function FarmEntryScanner() {
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const processingRef = useRef(false)
  const [scanning, setScanning] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [booking, setBooking] = useState<CheckInBooking | null>(null)

  useEffect(() => () => {
    const scanner = scannerRef.current
    if (scanner?.isScanning) {
      void scanner.stop().catch((stopError: unknown) => {
        console.error('Farm entry QR camera cleanup failed:', stopError instanceof Error ? stopError.name : 'Unknown error')
      })
    }
  }, [])

  const stopCamera = async () => {
    const scanner = scannerRef.current
    if (scanner?.isScanning) await scanner.stop()
    scannerRef.current = null
    setScanning(false)
  }

  const verifyTicket = async (qrToken: string) => {
    if (processingRef.current) return
    processingRef.current = true
    setBusy(true)
    setError('')
    setBooking(null)

    try {
      await stopCamera()
      const response = await fetch('/api/owners/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrToken }),
      })
      const result = await response.json() as { booking?: CheckInBooking; error?: string }
      if (!response.ok || !result.booking) throw new Error(result.error || 'Ticket check-in could not be completed.')
      setBooking(result.booking)
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : 'Ticket check-in could not be completed.')
    } finally {
      processingRef.current = false
      setBusy(false)
    }
  }

  const startCamera = async () => {
    setError('')
    setBooking(null)
    try {
      const { Html5Qrcode } = await import('html5-qrcode')
      const scanner = new Html5Qrcode(scannerElementId, { verbose: false })
      scannerRef.current = scanner
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => { void verifyTicket(decodedText) },
        () => {},
      )
      setScanning(true)
    } catch (cameraError) {
      scannerRef.current = null
      setError(cameraError instanceof Error
        ? `Camera could not start: ${cameraError.message}`
        : 'Camera could not start. Allow camera access and use HTTPS or localhost.')
    }
  }

  return (
    <section className="rounded-[26px] border border-forest/10 bg-white p-6 shadow-[0_12px_42px_rgba(27,55,37,.04)] sm:p-7">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-mist text-forest"><QrCode size={22} /></span>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-moss">Farm entry</p>
          <h2 className="mt-1 font-editorial text-2xl text-forest">Scan visitor ticket</h2>
          <p className="mt-2 text-sm leading-6 text-ink/60">Scan a guest’s booking QR to verify the booking and record a one-time check-in for today.</p>
        </div>
      </div>

      <div className="mt-5 overflow-hidden rounded-2xl border border-forest/10 bg-[#f8faf8]">
        <div id={scannerElementId} className="min-h-4 w-full" />
        {!scanning && !busy && !booking && <div className="flex min-h-32 flex-col items-center justify-center gap-2 p-5 text-center text-ink/50"><Camera size={28} className="text-moss" /><p className="text-xs">Camera preview appears here when scanning starts.</p></div>}
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        {!scanning ? (
          <button type="button" onClick={() => void startCamera()} disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white transition hover:bg-moss disabled:opacity-60">
            {busy ? <LoaderCircle size={16} className="animate-spin" /> : <ScanLine size={16} />}
            {busy ? 'Verifying ticket…' : booking ? 'Scan another ticket' : 'Start QR scanner'}
          </button>
        ) : (
          <button type="button" onClick={() => void stopCamera().catch((stopError: unknown) => setError(stopError instanceof Error ? stopError.message : 'Camera could not be stopped.'))} className="min-h-11 rounded-full border border-forest/15 px-5 text-sm font-semibold text-forest hover:bg-mist">Stop camera</button>
        )}
      </div>

      {error && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}

      {booking && (
        <div className="mt-5 rounded-2xl border border-moss/20 bg-mist/60 p-5" role="status">
          <div className="flex items-center gap-2 text-sm font-bold text-forest"><CheckCircle2 size={18} className="text-moss" /> Entry recorded</div>
          <p className="mt-3 break-all text-xs font-semibold text-ink/60">Booking {booking.bookingId}</p>
          <p className="mt-2 text-sm font-semibold text-forest">{booking.farmName}</p>
          <p className="mt-4 flex items-center gap-2 text-base font-semibold text-forest"><UserRound size={17} />{booking.customerName}</p>
          <p className="mt-1 text-sm text-ink/65">Phone: {booking.customerPhone}</p>
          {booking.customerEmail && <p className="mt-1 text-sm text-ink/65">Email: {booking.customerEmail}</p>}
          {booking.customerNotes && <p className="mt-3 rounded-xl bg-white/80 p-3 text-sm leading-6 text-ink/70">Customer note: {booking.customerNotes}</p>}
          <p className="mt-3 flex items-center gap-2 text-sm text-ink/70"><Users size={16} className="text-moss" />{booking.adults} adult{booking.adults === 1 ? '' : 's'} · {booking.children} child{booking.children === 1 ? '' : 'ren'}</p>
          <p className="mt-2 text-sm text-ink/70">{booking.date} · {booking.startTime}–{booking.endTime}</p>
          {booking.addOns.length > 0 && <div className="mt-4 border-t border-forest/10 pt-3"><p className="text-xs font-bold uppercase tracking-wide text-ink/50">Experiences</p><ul className="mt-2 space-y-1">{booking.addOns.map((addOn) => <li key={addOn.name} className="flex justify-between gap-3 text-sm text-ink/70"><span>{addOn.name} × {addOn.quantity}</span><span>₹{(addOn.unitPrice * addOn.quantity).toLocaleString('en-IN')}</span></li>)}</ul></div>}
          <div className="mt-4 space-y-1 border-t border-forest/10 pt-3 text-sm text-ink/70">
            <p className="flex justify-between gap-3"><span>Adults</span><span>₹{booking.priceBreakdown.adultTotal.toLocaleString('en-IN')}</span></p>
            <p className="flex justify-between gap-3"><span>Children</span><span>₹{booking.priceBreakdown.childTotal.toLocaleString('en-IN')}</span></p>
            <p className="flex justify-between gap-3"><span>Experiences</span><span>₹{booking.priceBreakdown.addOnsTotal.toLocaleString('en-IN')}</span></p>
            <p className="flex justify-between gap-3 border-t border-forest/10 pt-2 font-bold text-forest"><span>Total</span><span>₹{booking.total.toLocaleString('en-IN')}</span></p>
          </div>
          <div className="mt-4 border-t border-forest/10 pt-3 text-xs text-ink/60">
            Payment: {booking.paymentMethod === 'upi' ? 'UPI' : 'Pay at farm'} · {booking.paymentStatus.replaceAll('_', ' ')}
          </div>
        </div>
      )}
      <p className="mt-4 text-xs leading-5 text-ink/50">Only this farm’s confirmed tickets for today can be checked in. Scanning the same ticket again is rejected.</p>
    </section>
  )
}
