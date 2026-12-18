'use client'

import { useCallback, useEffect, useState } from 'react'
import { CalendarClock, CheckCircle2, Clock3, CreditCard, LoaderCircle, RefreshCw, Upload, Wallet } from 'lucide-react'
import { readApiJson } from '@/lib/client-api'

type SubscriptionPlan = {
  id: string
  name: string
  description: string
  pricePaise: number
  durationDays: number
  entitlements: SubscriptionEntitlements
}

export type SubscriptionEntitlements = {
  features: {
    bookingManagement: boolean
    qrCheckIn: boolean
    farmShop: boolean
    analytics: boolean
  }
  limits: { maxProducts: number | null }
}

export type SubscriptionAccess = {
  allowed: boolean
  status?: 'active' | 'expired'
  planName?: string
  expiresAt?: string | null
  features: Partial<SubscriptionEntitlements['features']>
  limits: Partial<SubscriptionEntitlements['limits']>
}

type PaymentIntent = {
  paymentId: string
  paymentReference: string
  upiId: string
  amountPaise: number
  upiIntentUrl: string
  qrDataUrl: string
}

type SubscriptionDetails = {
  farmName: string
  upiConfigured: boolean
  access: SubscriptionAccess
  plans: SubscriptionPlan[]
  subscription: {
    planName: string
    status: 'active' | 'expired'
    startsAt: string
    expiresAt: string
  } | null
  payment: {
    id: string
    status: 'awaiting_payment' | 'pending_review' | 'needs_more_info' | 'rejected'
    planName: string
    paymentReference: string
    createdAt: string
    reviewNote: string
  } | null
  intent: PaymentIntent | null
}

export function FarmerSubscription({ onAccessChange }: { onAccessChange?: (access: SubscriptionAccess) => void }) {
  const [details, setDetails] = useState<SubscriptionDetails | null>(null)
  const [selectedPlanId, setSelectedPlanId] = useState('')
  const [proof, setProof] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch('/api/owners/subscription', { signal, cache: 'no-store' })
    const result = await readApiJson<SubscriptionDetails & { error?: string }>(response)
    if (!response.ok) throw new Error(result.error || 'Subscription information could not be loaded.')
    setDetails(result)
    onAccessChange?.(result.access)
    setSelectedPlanId((current) => current || result.plans[0]?.id || '')
  }, [onAccessChange])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
      .catch((loadError: unknown) => {
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return
        setError(loadError instanceof Error ? loadError.message : 'Subscription information could not be loaded.')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [load])

  const createIntent = async () => {
    if (!selectedPlanId) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/owners/subscription/payment-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: selectedPlanId }),
      })
      const result = await readApiJson<PaymentIntent & { error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'ROOTQ payment QR could not be created.')
      setDetails((current) => current ? { ...current, intent: result, payment: {
        id: result.paymentId,
        status: 'awaiting_payment',
        planName: current.plans.find((plan) => plan.id === selectedPlanId)?.name ?? '',
        paymentReference: result.paymentReference,
        createdAt: new Date().toISOString(),
        reviewNote: '',
      } } : current)
    } catch (intentError) {
      setError(intentError instanceof Error ? intentError.message : 'ROOTQ payment QR could not be created.')
    } finally {
      setBusy(false)
    }
  }

  const submitProof = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!proof || !details?.payment || !['awaiting_payment', 'needs_more_info'].includes(details.payment.status)) {
      setError('Choose the screenshot for this ROOTQ payment first.')
      return
    }
    if (proof.size > 5 * 1024 * 1024) {
      setError('Payment screenshots must be 5 MB or smaller.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    const form = event.currentTarget
    try {
      const response = await fetch(`/api/owners/subscription/payments/${details.payment.id}/proof`, {
        method: 'POST',
        headers: { 'Content-Type': proof.type },
        body: proof,
      })
      const result = await readApiJson<{ submitted?: boolean; paymentReference?: string; error?: string }>(response)
      if (!response.ok || !result.submitted) throw new Error(result.error || 'Payment screenshot could not be submitted.')
      setProof(null)
      form.reset()
      setNotice(`Payment ${result.paymentReference} submitted. ROOTQ Admin must verify receipt before your subscription becomes active.`)
      await load()
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Payment screenshot could not be submitted.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="subscription" className="saas-theme rounded-lg border border-[#c2c8c2]/70 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-moss">ROOTQ SaaS</p>
          <h2 className="mt-1 font-editorial text-3xl text-forest">Farm subscription</h2>
          <p className="mt-2 text-sm leading-6 text-ink/60">Pay ROOTQ directly by UPI. Your subscription activates only after ROOTQ Admin confirms the payment in its account.</p>
        </div>
        <button type="button" onClick={() => void load().catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : 'Subscription could not be refreshed.'))} disabled={loading || busy} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-forest/15 px-4 text-xs font-semibold text-forest hover:bg-mist disabled:opacity-50"><RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Refresh</button>
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl border border-moss/20 bg-mist px-4 py-3 text-sm text-forest">{notice}</p>}
      {loading && !details ? <p className="mt-6 flex items-center gap-2 text-sm text-ink/55"><LoaderCircle size={16} className="animate-spin" /> Loading plans and subscription status…</p> : details && <>
        {details.access.allowed && <div className="mt-4 rounded-xl border border-[#c2c8c2]/70 bg-[#f0eee9] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-forest">{details.access.planName} · {details.access.status === 'expired' ? 'expired — access remains available under ROOTQ policy' : 'plan access active'}</p>
            <span className="text-[10px] text-ink/55">Product limit: {details.access.limits.maxProducts === null ? 'unlimited' : details.access.limits.maxProducts ?? 'not set'}</span>
          </div>
          <p className="mt-2 text-[10px] leading-5 text-ink/65">
            Enabled: {[
              details.access.features.bookingManagement && 'Booking management',
              details.access.features.qrCheckIn && 'QR check-in',
              details.access.features.farmShop && 'Farm shop',
              details.access.features.analytics && 'Analytics',
            ].filter(Boolean).join(' · ') || 'No paid features'}
          </p>
        </div>}
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-mist/70 p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink/45">Current subscription</p>
            {details.subscription?.status === 'active' ? <p className="mt-2 flex items-center gap-2 font-semibold text-forest"><CheckCircle2 size={17} />{details.subscription.planName} · active</p> : <p className="mt-2 flex items-center gap-2 font-semibold text-amber-800"><Clock3 size={17} />{details.subscription?.status === 'expired' ? 'Subscription expired' : 'No active subscription'}</p>}
            {details.subscription && <p className="mt-2 text-xs text-ink/55">Valid through {new Date(details.subscription.expiresAt).toLocaleDateString('en-IN')}</p>}
          </div>
          <div className="rounded-2xl bg-cream p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink/45">Payment status</p>
            {details.payment?.status === 'pending_review' ? <p className="mt-2 flex items-center gap-2 font-semibold text-amber-800"><Clock3 size={17} />Payment awaiting ROOTQ review</p>
              : details.payment?.status === 'needs_more_info' ? <p className="mt-2 flex items-center gap-2 font-semibold text-blue-800"><Upload size={17} />ROOTQ requested additional proof</p>
              : details.payment?.status === 'awaiting_payment' ? <p className="mt-2 flex items-center gap-2 font-semibold text-forest"><Wallet size={17} />Complete UPI payment and upload proof</p>
                : details.payment?.status === 'rejected' ? <p className="mt-2 font-semibold text-red-700">Last payment was rejected</p>
                  : <p className="mt-2 text-sm text-ink/55">Choose a plan to begin.</p>}
            {details.payment?.reviewNote && <p className="mt-2 text-xs text-ink/55">Admin note: {details.payment.reviewNote}</p>}
          </div>
        </div>

        {details.payment?.status === 'pending_review' ? <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/60 p-4 text-sm leading-6 text-amber-950">
          Payment reference <strong>{details.payment.paymentReference}</strong> is under review. Do not pay again while this request is pending.
        </div> : details.payment?.status === 'needs_more_info' ? <div className="mt-5 rounded-2xl border border-blue-200 bg-blue-50/60 p-4 text-sm leading-6 text-blue-950">
          <p>ROOTQ needs an updated payment screenshot for reference <strong>{details.payment.paymentReference}</strong>. Do not make another payment.</p>
          {details.payment.reviewNote && <p className="mt-2">Admin note: {details.payment.reviewNote}</p>}
          <form onSubmit={submitProof} className="mt-4 border-t border-blue-900/10 pt-4">
            <label className="block text-xs font-semibold">Upload the requested screenshot (JPEG, PNG or WebP; up to 5 MB)
              <input required type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setProof(event.target.files?.[0] ?? null)} className="mt-2 block w-full text-xs file:mr-3 file:min-h-9 file:rounded-full file:border-0 file:bg-white file:px-4 file:text-xs file:font-semibold file:text-forest" />
            </label>
            <button disabled={busy || !proof} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-forest px-4 text-xs font-semibold text-white hover:bg-moss disabled:opacity-50">{busy ? <LoaderCircle size={14} className="animate-spin" /> : <Upload size={14} />}Resubmit payment proof</button>
          </form>
        </div> : details.intent ? <div className="mt-5 grid gap-5 rounded-2xl border border-forest/10 p-4 sm:grid-cols-[200px_1fr] sm:items-center sm:p-5">
          <div className="text-center"><img src={details.intent.qrDataUrl} alt={`ROOTQ subscription payment QR for ${details.intent.paymentReference}`} width={190} height={190} className="mx-auto rounded-xl border border-forest/10 p-2" /><p className="mt-2 text-xs font-semibold text-forest">₹{(details.intent.amountPaise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p></div>
          <div>
            <p className="flex items-center gap-2 text-sm font-bold text-forest"><Wallet size={16} />Pay ROOTQ using GPay, PhonePe or Paytm</p>
            <p className="mt-2 text-sm leading-6 text-ink/60">UPI ID: <strong className="text-forest">{details.intent.upiId}</strong><br />Reference: <strong className="text-forest">{details.intent.paymentReference}</strong></p>
            <a href={details.intent.upiIntentUrl} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full bg-forest px-4 text-xs font-semibold text-white hover:bg-moss"><CreditCard size={14} />Open a UPI app</a>
            <form onSubmit={submitProof} className="mt-4 border-t border-forest/10 pt-4">
              <label className="block text-xs font-semibold text-ink/75">After paying, upload the payment screenshot (JPEG, PNG or WebP; up to 5 MB)
                <input required type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setProof(event.target.files?.[0] ?? null)} className="mt-2 block w-full text-xs text-ink/65 file:mr-3 file:min-h-9 file:rounded-full file:border-0 file:bg-mist file:px-4 file:text-xs file:font-semibold file:text-forest" />
              </label>
              <button disabled={busy || !proof} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-forest px-4 text-xs font-semibold text-white hover:bg-moss disabled:opacity-50">{busy ? <LoaderCircle size={14} className="animate-spin" /> : <Upload size={14} />}Submit screenshot for review</button>
            </form>
          </div>
        </div> : details.plans.length ? <div className="mt-6">
          {!details.upiConfigured && <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">ROOTQ payment is not set up yet. Contact ROOTQ Admin; payment options will appear after the ROOTQ UPI ID is configured.</p>}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{details.plans.map((plan) => <label key={plan.id} className={`cursor-pointer rounded-2xl border p-4 transition ${selectedPlanId === plan.id ? 'border-forest bg-mist/60' : 'border-forest/10 hover:border-moss/40'}`}>
            <span className="flex items-start justify-between gap-2"><strong className="text-sm text-forest">{plan.name}</strong><input type="radio" name="subscription-plan" checked={selectedPlanId === plan.id} onChange={() => { setSelectedPlanId(plan.id); setProof(null) }} className="mt-0.5 size-4 accent-forest" /></span>
            {plan.description && <span className="mt-2 block text-xs leading-5 text-ink/55">{plan.description}</span>}
            <span className="mt-3 flex items-center gap-2 text-lg font-bold text-forest">₹{(plan.pricePaise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}<small className="text-xs font-medium text-ink/50">/ {plan.durationDays} days</small></span>
            <span className="mt-3 block text-[10px] leading-5 text-ink/60">
              {[
                plan.entitlements.features.bookingManagement && 'Bookings',
                plan.entitlements.features.qrCheckIn && 'QR check-in',
                plan.entitlements.features.farmShop && 'Farm shop',
                plan.entitlements.features.analytics && 'Analytics',
              ].filter(Boolean).join(' · ') || 'No paid features'}
              {' · '}
              {plan.entitlements.limits.maxProducts === null ? 'Unlimited products' : `${plan.entitlements.limits.maxProducts} products`}
            </span>
          </label>)}</div>
          <button type="button" disabled={busy || !selectedPlanId || !details.upiConfigured} onClick={() => void createIntent()} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white hover:bg-moss disabled:cursor-not-allowed disabled:opacity-50">{busy ? <LoaderCircle size={15} className="animate-spin" /> : <CalendarClock size={15} />}Continue to ROOTQ payment</button>
        </div> : <div className="mt-6 rounded-2xl bg-mist/60 px-5 py-7 text-center"><p className="font-semibold text-forest">No subscription plans are available</p><p className="mt-2 text-sm text-ink/55">ROOTQ Admin needs to publish a plan before payment can begin.</p></div>}

        <p className="mt-5 text-xs leading-5 text-ink/45">A screenshot is not proof of settlement by itself. ROOTQ Admin checks the transfer in the ROOTQ UPI/bank account before activating your farm subscription. The OCR helper only reads screenshot text and never approves payment automatically.</p>
      </>}
    </section>
  )
}
