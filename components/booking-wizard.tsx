'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, ArrowRight, Check, Clock3, Leaf, LoaderCircle, MapPin, ShieldCheck, Users, Wallet } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Brand } from '@/components/site-header'
import { calculateBookingPrice } from '@/lib/booking-logic'
import type { PublicFarmDetail } from '@/lib/farm-data'
import { bookingRequestSchema, type BookingRequest } from '@/lib/validation/booking'

type AvailableSlot = { id: string; date: string; startTime: string; endTime: string; remaining: number }
const steps = ['Date & time', 'Visitors', 'Your details', 'Payment']
const continueLabels = ['Continue to visitors', 'Continue to your details', 'Continue to payment']
const placeholderIdempotencyKey = '00000000-0000-4000-8000-000000000000'

export function BookingWizard({ farm, initialDate, initialSlotId }: { farm: PublicFarmDetail; initialDate: string; initialSlotId: string }) {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [slots, setSlots] = useState<AvailableSlot[]>([])
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [slotsError, setSlotsError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const idempotencyKeyRef = useRef<string | null>(null)
  const websiteInputRef = useRef<HTMLInputElement | null>(null)
  const {
    register,
    control,
    trigger,
    getValues,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<BookingRequest>({
    resolver: zodResolver(bookingRequestSchema),
    mode: 'onTouched',
    defaultValues: {
      farmSlug: farm.slug,
      slotId: initialSlotId,
      date: initialDate,
      visitors: { adults: 1, children: 0 },
      addOns: [],
      customer: { name: '', phone: '', email: '', notes: '' },
      payment: { method: farm.upiId ? 'upi' : 'cash' },
      idempotencyKey: placeholderIdempotencyKey,
      website: '',
    },
  })

  const date = useWatch({ control, name: 'date' })
  const visitors = useWatch({ control, name: 'visitors' })
  const chosenAddOns = useWatch({ control, name: 'addOns' })
  const paymentMethod = useWatch({ control, name: 'payment.method' })
  const totalVisitors = (visitors?.adults ?? 0) + (visitors?.children ?? 0)
  const addOns = useMemo(() => {
    const seen = new Set<string>()
    return farm.pricing.flatMap((rule) => rule.addOns).filter((addOn) => {
      if (seen.has(addOn.code)) return false
      seen.add(addOn.code)
      return true
    })
  }, [farm.pricing])
  const price = useMemo(() => {
    if (!date) return null
    try {
      return calculateBookingPrice(date, visitors ?? { adults: 1, children: 0 }, (chosenAddOns ?? []).filter((item) => item.quantity > 0), farm.pricing)
    } catch (priceError) {
      return priceError instanceof Error ? priceError.message : 'Price preview is unavailable.'
    }
  }, [chosenAddOns, date, farm.pricing, visitors])

  useEffect(() => {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setSlots([])
      return
    }
    const controller = new AbortController()
    setSlotsLoading(true)
    setSlotsError('')
    fetch(`/api/farms/${encodeURIComponent(farm.slug)}/availability?month=${date.slice(0, 7)}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json() as { slots?: AvailableSlot[]; error?: string }
        if (!response.ok) throw new Error(result.error || 'Time slots could not be loaded.')
        const dateSlots = (result.slots ?? []).filter((slot) => slot.date === date)
        setSlots(dateSlots)
        if (!dateSlots.some((slot) => slot.id === getValues('slotId'))) setValue('slotId', '')
      })
      .catch((fetchError: unknown) => {
        if (fetchError instanceof DOMException && fetchError.name === 'AbortError') return
        setSlots([])
        setSlotsError(fetchError instanceof Error ? fetchError.message : 'Time slots could not be loaded.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setSlotsLoading(false)
      })
    return () => controller.abort()
  }, [date, farm.slug, getValues, setValue])

  const continueStep = async () => {
    const fields = step === 0 ? ['date', 'slotId'] : step === 1 ? ['visitors.adults', 'visitors.children', 'addOns'] : ['customer.name', 'customer.phone', 'customer.email', 'customer.notes']
    if (await trigger(fields as Parameters<typeof trigger>[0])) {
      setError('')
      setStep((current) => Math.min(current + 1, steps.length - 1))
    }
  }

  const submitBooking = handleSubmit(async (values) => {
    const selectedSlot = slots.find((slot) => slot.id === values.slotId && slot.date === values.date)
    if (slotsLoading || !selectedSlot) {
      setStep(0)
      setError(slotsLoading
        ? 'Availability is still loading. Please wait and try again.'
        : slotsError || 'That time slot is no longer available. Choose another date or slot.')
      return
    }

    setBusy(true)
    setError('')
    try {
      idempotencyKeyRef.current ??= crypto.randomUUID()
      const payload = {
        ...values,
        idempotencyKey: idempotencyKeyRef.current,
        addOns: values.addOns.filter((item) => item.quantity > 0),
        payment: values.payment,
        website: websiteInputRef.current?.value ?? '',
      }
      const response = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await response.json() as { bookingId?: string; error?: string }
      if (!response.ok || !result.bookingId) throw new Error(result.error || 'Booking could not be completed.')
      router.push(`/booking/${result.bookingId}`)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Booking could not be completed. Please try again.')
    } finally {
      setBusy(false)
    }
  }, (validationErrors) => {
    const invalidStep = validationErrors.date || validationErrors.slotId ? 0
      : validationErrors.visitors || validationErrors.addOns ? 1
        : validationErrors.customer ? 2
          : validationErrors.payment ? 3
            : 0
    setStep(invalidStep)
    const invalidField = Object.keys(validationErrors)[0]
    const message = invalidStep === 0 && slotsError
      ? slotsError
      : invalidField === 'farmSlug' || invalidField === 'idempotencyKey'
        ? 'This booking page is out of date. Refresh it and choose an available farm and time slot.'
        : `Please review the required details in the ${steps[invalidStep].toLowerCase()} step.`
    setError(message)
  })

  const slotRegister = register('slotId')
  return (
    <main className="min-h-screen bg-cream">
      <header className="border-b border-forest/10 bg-white"><div className="mx-auto flex h-[72px] max-w-[1180px] items-center justify-between px-5 sm:px-8"><Brand /><Link href={`/farms/${farm.slug}`} className="inline-flex items-center gap-2 text-sm font-semibold text-forest hover:text-leaf"><ArrowLeft size={16} /> Farm details</Link></div></header>
      <div className="mx-auto grid max-w-[1180px] gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:grid-cols-[1fr_340px]">
        <section>
          <div className="flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-mist text-forest"><Leaf size={22} /></span><div><p className="text-xs font-bold uppercase tracking-[.15em] text-leaf">Guest booking</p><h1 className="mt-1 font-editorial text-4xl text-forest sm:text-5xl">Visit {farm.name}</h1><p className="mt-2 flex items-center gap-1.5 text-sm text-ink/60"><MapPin size={14} />{farm.location.address}</p></div></div>
          <div className="mt-8 grid grid-cols-4 gap-2" aria-label="Booking steps">
            {steps.map((label, index) => <div key={label} aria-current={index === step ? 'step' : undefined} className="min-w-0"><span className={`grid size-9 place-items-center rounded-full text-sm font-bold ${index <= step ? 'bg-forest text-white' : 'bg-white text-ink/40'}`}>{index < step ? <Check size={16} /> : index + 1}</span><span className={`mt-2 block truncate text-[11px] font-semibold ${index === step ? 'text-forest' : 'text-ink/45'}`}>{label}</span></div>)}
          </div>

          <form onSubmit={submitBooking} noValidate className="mt-7 rounded-3xl border border-forest/10 bg-white p-5 shadow-[0_12px_42px_rgba(27,55,37,.055)] sm:p-8">
            <input type="hidden" {...register('farmSlug')} />
            <input type="hidden" {...register('idempotencyKey')} />
            <label className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden" aria-hidden="true">Website<input ref={websiteInputRef} autoComplete="new-password" tabIndex={-1} /></label>
            {step === 0 && <section>
              <h2 className="font-editorial text-3xl text-forest">Choose date & time</h2>
              <p className="mt-2 text-sm text-ink/60">Select one of the farm’s currently available slots.</p>
              <label className="mt-6 block"><span className="mb-2 block text-sm font-semibold text-ink">Visit date</span><input type="date" min={new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })} {...register('date')} className="min-h-12 w-full rounded-xl border border-forest/15 px-4 text-sm text-forest outline-none focus:border-leaf focus:ring-2 focus:ring-leaf/15 sm:max-w-xs" /></label>
              {errors.date && <FieldError message={errors.date.message} />}
              <div className="mt-6"><p className="text-sm font-semibold text-ink">Available time slots</p>{slotsLoading ? <p className="mt-3 flex items-center gap-2 text-sm text-ink/55"><LoaderCircle className="animate-spin" size={16} /> Checking available slots…</p> : slotsError ? <p className="mt-3 text-sm text-red-700">{slotsError}</p> : slots.length ? <div className="mt-3 grid gap-3 sm:grid-cols-2">{slots.map((slot) => <label key={slot.id} className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-4 transition ${getValues('slotId') === slot.id ? 'border-forest bg-mist' : 'border-forest/15 hover:border-leaf'}`}><span><strong className="block text-sm text-forest">{slot.startTime}–{slot.endTime}</strong><small className="mt-1 block text-xs text-ink/55">{slot.remaining} places left</small></span><input type="radio" value={slot.id} {...slotRegister} className="size-4 accent-forest" /></label>)}</div> : <p className="mt-3 rounded-xl bg-mist px-4 py-3 text-sm leading-6 text-ink/60">{date ? 'No open time slots remain on this date. Choose another date.' : 'Choose a date to view live availability.'}</p>}</div>
              {errors.slotId && <FieldError message={errors.slotId.message} />}
            </section>}

            {step === 1 && <section>
              <h2 className="font-editorial text-3xl text-forest">Who is coming?</h2>
              <p className="mt-2 text-sm text-ink/60">Choose the number of adults and children in your group.</p>
              <div className="mt-6 space-y-3">
                <VisitorCounter label="Adults" description="Ages 13 and above" name="visitors.adults" value={visitors?.adults ?? 0} onChange={(value) => setValue('visitors.adults', value, { shouldValidate: true })} />
                <VisitorCounter label="Children" description="Ages 3–12" name="visitors.children" value={visitors?.children ?? 0} onChange={(value) => setValue('visitors.children', value, { shouldValidate: true })} />
              </div>
              {errors.visitors && <FieldError message={errors.visitors.message || errors.visitors.adults?.message || errors.visitors.children?.message} />}
              {addOns.length > 0 && <div className="mt-7"><h3 className="text-sm font-semibold text-forest">Optional farm experiences</h3><div className="mt-3 space-y-2">{addOns.map((addOn) => {
                const current = chosenAddOns?.find((item) => item.code === addOn.code)?.quantity ?? 0
                return <div key={addOn.code} className="flex items-center justify-between gap-4 rounded-xl border border-forest/10 p-4"><div><p className="text-sm font-semibold text-forest">{addOn.name}</p><p className="mt-1 text-xs text-ink/55">{addOn.description} · ₹{addOn.price.toLocaleString('en-IN')} each</p></div><div className="flex items-center gap-3"><button type="button" onClick={() => updateAddOn(addOn.code, current - 1, chosenAddOns ?? [], setValue)} className="grid size-8 place-items-center rounded-full border border-forest/15 text-forest" aria-label={`Remove one ${addOn.name}`}>−</button><span className="min-w-4 text-center text-sm font-semibold">{current}</span><button type="button" onClick={() => updateAddOn(addOn.code, Math.min(totalVisitors, current + 1), chosenAddOns ?? [], setValue)} className="grid size-8 place-items-center rounded-full border border-forest/15 text-forest" aria-label={`Add one ${addOn.name}`} disabled={current >= totalVisitors}>+</button></div></div>
              })}</div></div>}
              <PriceSummary price={price} />
            </section>}

            {step === 2 && <section>
              <h2 className="font-editorial text-3xl text-forest">Your contact details</h2>
              <p className="mt-2 text-sm text-ink/60">No account is needed. We’ll use your phone number to look up this booking.</p>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <Field label="Full name" error={errors.customer?.name?.message}><input autoComplete="name" maxLength={100} {...register('customer.name')} /></Field>
                <Field label="Indian mobile number" error={errors.customer?.phone?.message}><input type="tel" autoComplete="tel" placeholder="+91 98765 43210" maxLength={16} {...register('customer.phone')} /></Field>
                <Field label="Email (optional)" error={errors.customer?.email?.message}><input type="email" autoComplete="email" maxLength={254} {...register('customer.email')} /></Field>
                <Field label="Note for the farm (optional)" error={errors.customer?.notes?.message}><input maxLength={1000} placeholder="Accessibility or visit notes" {...register('customer.notes')} /></Field>
              </div>
            </section>}

            {step === 3 && <section>
              <h2 className="font-editorial text-3xl text-forest">Choose how to pay</h2>
              <p className="mt-2 text-sm leading-6 text-ink/60">Pay directly to the farm owner. ROOTQ does not collect or verify UPI payments.</p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {farm.upiId && price && typeof price !== 'string' && price.total > 0 && <label className={`cursor-pointer rounded-2xl border p-5 transition ${paymentMethod === 'upi' ? 'border-forest bg-mist ring-2 ring-forest/10' : 'border-forest/15 hover:border-leaf'}`}>
                  <span className="flex items-start gap-3"><input type="radio" value="upi" {...register('payment.method')} className="mt-1 size-4 accent-forest" /><span><strong className="flex items-center gap-2 text-sm text-forest"><Wallet size={16} />Pay by UPI now</strong><small className="mt-2 block text-xs leading-5 text-ink/60">Scan a farm-specific GPay/PhonePe/Paytm-compatible QR after booking. Share your payment screenshot with the owner on WhatsApp.</small></span></span>
                </label>}
                <label className={`cursor-pointer rounded-2xl border p-5 transition ${paymentMethod === 'cash' ? 'border-forest bg-mist ring-2 ring-forest/10' : 'border-forest/15 hover:border-leaf'}`}>
                  <span className="flex items-start gap-3"><input type="radio" value="cash" {...register('payment.method')} className="mt-1 size-4 accent-forest" /><span><strong className="block text-sm text-forest">Pay at the farm</strong><small className="mt-2 block text-xs leading-5 text-ink/60">Confirm your visit now and pay the farm when you arrive.</small></span></span>
                </label>
              </div>
              {!farm.upiId && <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900">This farm has not set up a UPI ID yet. You can pay at the farm and contact the owner through WhatsApp.</p>}
              {paymentMethod === 'upi' && <p className="mt-4 rounded-xl border border-forest/10 bg-mist/60 px-4 py-3 text-xs leading-5 text-forest">After you confirm, scan the UPI payment QR or open it in a UPI app. Then message the owner and attach your payment screenshot. Your booking stays pending until the owner verifies payment.</p>}
              <p className="mt-4 text-xs leading-5 text-ink/55">A separate booking QR ticket is created for farm entry. It can only be checked in after payment verification.</p>
              <PriceSummary price={price} />
              <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-ink/50"><ShieldCheck className="mt-0.5 shrink-0 text-leaf" size={15} />Your contact details are shared only with this farm to manage the reservation.</p>
            </section>}

            {error && <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800" role="alert">{error}</p>}
            <div className="mt-8 flex items-center justify-between gap-3 border-t border-forest/10 pt-5">
              {step > 0 ? <button type="button" onClick={() => { setError(''); setStep((current) => current - 1) }} className="min-h-12 rounded-full border border-forest/15 px-5 text-sm font-semibold text-forest hover:bg-mist">Back</button> : <span className="text-xs text-ink/45">Step {step + 1} of {steps.length}</span>}
              {step < steps.length - 1 ? <button type="button" onClick={() => void continueStep()} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-forest px-6 text-sm font-semibold text-white hover:bg-leaf">{continueLabels[step]} <ArrowRight size={16} /></button> : <button disabled={busy || (typeof price === 'string')} type="submit" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-forest px-6 text-sm font-semibold text-white hover:bg-leaf disabled:cursor-not-allowed disabled:opacity-50">{busy ? <><LoaderCircle size={16} className="animate-spin" /> Confirming…</> : <>Confirm booking & get QR <ArrowRight size={16} /></>}</button>}
            </div>
          </form>
        </section>

        <aside className="h-fit rounded-3xl border border-forest/10 bg-white p-5 shadow-[0_12px_42px_rgba(27,55,37,.04)] lg:sticky lg:top-6">
          <p className="text-xs font-bold uppercase tracking-[.14em] text-leaf">Your visit</p>
          <h2 className="mt-3 font-editorial text-2xl text-forest">{farm.name}</h2>
          <p className="mt-2 flex items-start gap-2 text-xs leading-5 text-ink/55"><MapPin className="mt-0.5 shrink-0" size={14} />{farm.location.address}</p>
          <div className="mt-5 border-t border-forest/10 pt-4"><p className="flex items-center gap-2 text-sm text-ink/65"><Clock3 size={15} />{date || 'Select a visit date'}</p><p className="mt-2 flex items-center gap-2 text-sm text-ink/65"><Users size={15} />{totalVisitors} {totalVisitors === 1 ? 'visitor' : 'visitors'}</p></div>
          <PriceSummary price={price} />
        </aside>
      </div>
    </main>
  )
}

function updateAddOn(
  code: string,
  quantity: number,
  current: BookingRequest['addOns'],
  setValue: ReturnType<typeof useForm<BookingRequest>>['setValue'],
) {
  const next = current.filter((item) => item.code !== code)
  if (quantity > 0) next.push({ code, quantity })
  setValue('addOns', next, { shouldValidate: true, shouldDirty: true })
}

function VisitorCounter({ label, description, name, value, onChange }: { label: string; description: string; name: string; value: number; onChange: (value: number) => void }) {
  return <div className="flex items-center justify-between rounded-xl border border-forest/10 p-4"><div><p className="text-sm font-semibold text-forest">{label}</p><p className="mt-1 text-xs text-ink/55">{description}</p></div><div className="flex items-center gap-3"><button type="button" onClick={() => onChange(Math.max(0, value - 1))} className="grid size-9 place-items-center rounded-full border border-forest/15 text-forest" aria-label={`Remove one ${label.toLowerCase()}`}>−</button><input aria-label={label} type="number" min="0" max="100" value={value} onChange={(event) => onChange(Math.max(0, Math.min(100, Number(event.target.value))))} name={name} className="w-12 bg-transparent text-center text-sm font-semibold text-forest outline-none" /><button type="button" onClick={() => onChange(Math.min(100, value + 1))} className="grid size-9 place-items-center rounded-full border border-forest/15 text-forest" aria-label={`Add one ${label.toLowerCase()}`}>+</button></div></div>
}

function PriceSummary({ price }: { price: ReturnType<typeof calculateBookingPrice> | string | null }) {
  if (typeof price === 'string') return <p className="mt-6 rounded-xl bg-mist px-4 py-3 text-sm leading-6 text-ink/65">{price}</p>
  if (!price) return null
  return <div className="mt-6 space-y-2 border-t border-forest/10 pt-4 text-sm"><p className="font-semibold text-forest">Price breakdown</p><div className="flex justify-between text-ink/65"><span>Adults</span><span>₹{price.adultTotal.toLocaleString('en-IN')}</span></div><div className="flex justify-between text-ink/65"><span>Children</span><span>₹{price.childTotal.toLocaleString('en-IN')}</span></div>{price.addOnsTotal > 0 && <div className="flex justify-between text-ink/65"><span>Experiences</span><span>₹{price.addOnsTotal.toLocaleString('en-IN')}</span></div>}<div className="flex justify-between border-t border-forest/10 pt-3 text-base font-bold text-forest"><span>Total</span><span>₹{price.total.toLocaleString('en-IN')}</span></div></div>
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-2 block text-xs font-semibold text-ink/75">{label}</span><span className="block [&_input]:min-h-12 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-forest/15 [&_input]:px-4 [&_input]:text-sm [&_input]:outline-none [&_input]:focus:border-leaf">{children}</span>{error && <FieldError message={error} />}</label>
}

function FieldError({ message }: { message?: string }) {
  return message ? <span className="mt-1 block text-xs text-red-700" role="alert">{message}</span> : null
}
