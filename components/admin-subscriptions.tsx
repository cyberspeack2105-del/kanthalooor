'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Banknote,
  CheckCircle2,
  Copy,
  Database,
  Eye,
  FileClock,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Upload,
  X,
} from 'lucide-react'
import { readApiJson } from '@/lib/client-api'

type ReceiptOcr = {
  text: string
  amountsPaise: number[]
  references: string[]
  upiIds: string[]
  dates: string[]
  appearsSuccessful: boolean
  confidence: number
  processedAt: string
}

type AdminSubscriptionPlan = {
  id: string
  name: string
  description: string
  pricePaise: number
  durationDays: number
  active: boolean
  entitlements: SubscriptionEntitlements
}

type SubscriptionEntitlements = {
  features: {
    bookingManagement: boolean
    qrCheckIn: boolean
    farmShop: boolean
    analytics: boolean
  }
  limits: { maxProducts: number | null }
}

type ReviewEvent = {
  status: string
  actor: string
  note: string
  createdAt: string
}

type SubscriptionPayment = {
  id: string
  status: 'awaiting_payment' | 'pending_review' | 'needs_more_info' | 'approved' | 'rejected' | 'superseded'
  paymentReference: string
  planName: string
  pricePaise: number
  durationDays: number
  createdAt: string
  submittedAt: string | null
  reviewedAt: string | null
  reviewedBy: string | null
  reviewNote: string
  reviewHistory: ReviewEvent[]
  ocr: ReceiptOcr | null
  owner: { name: string; email: string; phone: string }
  ownerId: string
  tenantId: string
  farmName: string
  subscription: {
    status: string
    planName: string
    startsAt: string
    expiresAt: string
  } | null
  proofUrl: string | null
}

type AdminSubscriptionData = {
  upiId: string
  summary: {
    activeSubscriptionCount: number
  }
  plans: AdminSubscriptionPlan[]
  payments: SubscriptionPayment[]
}

type PaymentFilter = 'pending_review' | 'all'
type ReviewAction = 'approved' | 'rejected' | 'needs_more_info'

function formatAmount(paise: number) {
  return `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

function formatDate(value: string | null | undefined) {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleString('en-IN')
}

function entitlementsFromForm(values: FormData): SubscriptionEntitlements {
  const maxProducts = String(values.get('maxProducts') ?? '').trim()
  return {
    features: {
      bookingManagement: values.get('bookingManagement') === 'on',
      qrCheckIn: values.get('qrCheckIn') === 'on',
      farmShop: values.get('farmShop') === 'on',
      analytics: values.get('analytics') === 'on',
    },
    limits: { maxProducts: maxProducts ? Number(maxProducts) : null },
  }
}

function statusStyle(status: string) {
  if (status === 'approved' || status === 'active') return 'bg-[#e4f2dc] text-[#314e1b]'
  if (status === 'rejected' || status === 'expired') return 'bg-red-50 text-red-700'
  if (status === 'needs_more_info') return 'bg-blue-50 text-blue-800'
  if (status === 'pending_review') return 'bg-amber-50 text-amber-900'
  return 'bg-gray-100 text-gray-700'
}

export function AdminSubscriptions() {
  const [data, setData] = useState<AdminSubscriptionData | null>(null)
  const [upiId, setUpiId] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [filter, setFilter] = useState<PaymentFilter>('pending_review')
  const [note, setNote] = useState('')
  const [verifiedCredit, setVerifiedCredit] = useState(false)
  const [verifiedTenant, setVerifiedTenant] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async (preserveSelection = true) => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/admin/subscriptions', { cache: 'no-store' })
      const result = await readApiJson<AdminSubscriptionData & { error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Subscription administration could not be loaded.')
      setData(result)
      setUpiId(result.upiId)
      setSelectedId((current) => preserveSelection && result.payments.some((payment) => payment.id === current)
        ? current
        : result.payments.find((payment) => payment.status === 'pending_review')?.id ?? result.payments[0]?.id ?? '')
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Subscription administration could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load(false) }, [load])

  const visiblePayments = (data?.payments ?? []).filter((payment) => filter === 'all' || payment.status === 'pending_review')
  const selectedPayment = visiblePayments.find((payment) => payment.id === selectedId) ?? visiblePayments[0] ?? null
  const pendingCount = data?.payments.filter((payment) => payment.status === 'pending_review').length ?? 0
  const activeCount = data?.summary.activeSubscriptionCount ?? 0

  const selectPayment = (payment: SubscriptionPayment) => {
    setSelectedId(payment.id)
    setNote(payment.reviewNote)
    setVerifiedCredit(false)
    setVerifiedTenant(false)
  }

  const saveUpiId = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusyId('settings')
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/admin/subscriptions/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ upiId }),
      })
      const result = await readApiJson<{ error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'ROOTQ UPI settings could not be saved.')
      setNotice(upiId.trim() ? 'ROOTQ subscription UPI ID saved.' : 'ROOTQ subscription payments are disabled until a valid UPI ID is set.')
      await load()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'ROOTQ UPI settings could not be saved.')
    } finally {
      setBusyId('')
    }
  }

  const createPlan = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setBusyId('plan-create')
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/admin/subscription-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: values.get('name'),
          description: values.get('description'),
          price: Number(values.get('price')),
          durationDays: Number(values.get('durationDays')),
          entitlements: entitlementsFromForm(values),
        }),
      })
      const result = await readApiJson<{ error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Subscription plan could not be created.')
      form.reset()
      setNotice('Subscription plan published.')
      await load()
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Subscription plan could not be created.')
    } finally {
      setBusyId('')
    }
  }

  const savePlanEntitlements = async (event: React.FormEvent<HTMLFormElement>, plan: AdminSubscriptionPlan) => {
    event.preventDefault()
    const form = event.currentTarget
    setBusyId(`entitlements-${plan.id}`)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`/api/admin/subscription-plans/${plan.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entitlements: entitlementsFromForm(new FormData(form)) }),
      })
      const result = await readApiJson<{ error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Plan entitlements could not be saved.')
      setNotice(`${plan.name} entitlements saved and applied to current subscribers on this plan.`)
      await load()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Plan entitlements could not be saved.')
    } finally {
      setBusyId('')
    }
  }

  const togglePlan = async (plan: AdminSubscriptionPlan) => {
    setBusyId(plan.id)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`/api/admin/subscription-plans/${plan.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !plan.active }),
      })
      const result = await readApiJson<{ error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Subscription plan could not be updated.')
      setNotice(`${plan.name} ${plan.active ? 'paused' : 'made available to farmers'}.`)
      await load()
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : 'Subscription plan could not be updated.')
    } finally {
      setBusyId('')
    }
  }

  const runOcr = async (payment: SubscriptionPayment) => {
    setBusyId(`ocr-${payment.id}`)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`/api/admin/subscriptions/payments/${payment.id}/ocr`, { method: 'POST' })
      const result = await readApiJson<{ ocr?: ReceiptOcr; error?: string }>(response)
      if (!response.ok || !result.ocr) throw new Error(result.error || 'Receipt OCR could not be completed.')
      setData((current) => current ? {
        ...current,
        payments: current.payments.map((item) => item.id === payment.id ? { ...item, ocr: result.ocr ?? null } : item),
      } : current)
    } catch (ocrError) {
      setError(ocrError instanceof Error ? ocrError.message : 'Receipt OCR could not be completed.')
    } finally {
      setBusyId('')
    }
  }

  const review = async (payment: SubscriptionPayment, status: ReviewAction) => {
    if (status === 'approved' && (!verifiedCredit || !verifiedTenant)) {
      setError('Confirm both the ROOTQ bank credit and the correct farmer account before activation.')
      return
    }
    if (status !== 'approved' && note.trim().length < 5) {
      setError(status === 'needs_more_info'
        ? 'Explain what additional proof the farmer needs to provide.'
        : 'Enter a clear reason for rejecting this payment.')
      return
    }
    if (status === 'rejected' && !window.confirm(`Reject ${payment.paymentReference}? This will not activate a subscription.`)) return

    setBusyId(`review-${payment.id}`)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`/api/admin/subscriptions/payments/${payment.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          verifiedInRootqAccount: status === 'approved' && verifiedCredit,
          tenantBindingConfirmed: status === 'approved' && verifiedTenant,
          note: note.trim(),
        }),
      })
      const result = await readApiJson<{ error?: string; subscription?: { planName: string; expiresAt: string } }>(response)
      if (!response.ok) throw new Error(result.error || 'Subscription payment review could not be saved.')
      setNotice(status === 'approved' && result.subscription
        ? `${payment.farmName || payment.owner.name} activated on ${result.subscription.planName} through ${new Date(result.subscription.expiresAt).toLocaleDateString('en-IN')}.`
        : status === 'needs_more_info'
          ? `Additional proof requested for ${payment.paymentReference}. The farmer can re-upload it from their dashboard.`
          : `${payment.paymentReference} rejected. This farmer was not activated.`)
      setVerifiedCredit(false)
      setVerifiedTenant(false)
      setNote('')
      await load(false)
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'Subscription payment review could not be saved.')
    } finally {
      setBusyId('')
    }
  }

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setNotice('Copied to clipboard.')
    } catch {
      setError('Clipboard access is unavailable in this browser.')
    }
  }

  return (
    <section className="saas-theme rounded-lg border border-[#c2c8c2]/70 bg-white p-4 shadow-sm sm:p-5">
      <header className="flex flex-col justify-between gap-4 border-b border-forest/10 pb-5 sm:flex-row sm:items-end">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-mist px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.13em] text-forest"><span className="size-1.5 animate-pulse rounded-full bg-moss" /> ROOTQ admin · manual account verification</span>
          <h2 className="mt-3 font-editorial text-3xl text-forest sm:text-4xl">Subscription activation desk</h2>
          <p className="mt-2 text-sm leading-6 text-ink/60">Review the farmer’s live subscription request, read the uploaded receipt with local OCR, then verify the actual ROOTQ bank/GPay credit before activation.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading || Boolean(busyId)} className="inline-flex min-h-10 items-center gap-2 self-start rounded-full border border-forest/15 px-4 text-xs font-semibold text-forest hover:bg-mist disabled:opacity-50 sm:self-auto"><RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Refresh live data</button>
      </header>

      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl border border-moss/20 bg-mist px-4 py-3 text-sm text-forest">{notice}</p>}

      {loading && !data ? <p className="mt-6 flex items-center gap-2 text-sm text-ink/55"><LoaderCircle size={16} className="animate-spin" /> Loading live ROOTQ subscription records…</p> : data && <>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <LiveMetric label="Payment submissions loaded" value={data.payments.length} detail="Latest 100 MongoDB records" icon={Database} />
          <LiveMetric label="Awaiting review" value={pendingCount} detail="In the latest 100 records" icon={FileClock} />
          <LiveMetric label="Active subscriptions" value={activeCount} detail="Unexpired subscription records" icon={ShieldCheck} />
        </div>

        <div className="mt-5 grid gap-5 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-7">
            {selectedPayment ? <>
              <article className="rounded-2xl border border-forest/10 bg-cream/70 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-forest/10 pb-4">
                  <div><p className="text-[10px] font-bold uppercase tracking-wider text-moss">Live farmer / tenant record</p><h3 className="mt-1 font-editorial text-2xl text-forest">{selectedPayment.farmName || 'Farm name not available'}</h3><p className="mt-1 text-sm text-ink/65">{selectedPayment.owner.name || 'Owner record unavailable'} · {selectedPayment.owner.email || 'No email recorded'}</p><p className="mt-1 text-xs text-ink/50">{selectedPayment.owner.phone || 'No phone recorded'}</p></div>
                  <span className={`rounded-full px-3 py-1.5 text-[10px] font-bold uppercase ${statusStyle(selectedPayment.status)}`}>{selectedPayment.status.replaceAll('_', ' ')}</span>
                </div>
                <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                  <LiveValue label="Payment reference" value={selectedPayment.paymentReference} copy={() => void copyText(selectedPayment.paymentReference)} />
                  <LiveValue label="Plan requested" value={`${selectedPayment.planName} · ${selectedPayment.durationDays} days`} />
                  <LiveValue label="Expected amount" value={formatAmount(selectedPayment.pricePaise)} />
                  <LiveValue label="Owner / tenant ID" value={selectedPayment.ownerId} copy={() => void copyText(selectedPayment.ownerId)} mono />
                  <LiveValue label="Payment request created" value={formatDate(selectedPayment.createdAt)} />
                  <LiveValue label="Screenshot submitted" value={formatDate(selectedPayment.submittedAt)} />
                </dl>
                <div className="mt-4 rounded-xl border border-forest/10 bg-white p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-ink/45">Current tenant subscription</p>
                  {selectedPayment.subscription ? <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-forest">{selectedPayment.subscription.planName} · {selectedPayment.subscription.status}</p><p className="text-xs text-ink/55">{selectedPayment.subscription.status === 'active' ? `Expires ${formatDate(selectedPayment.subscription.expiresAt)}` : `Last validity ended ${formatDate(selectedPayment.subscription.expiresAt)}`}</p></div> : <p className="mt-2 text-sm text-ink/55">No subscription record for this farmer.</p>}
                </div>
              </article>

              <article className="rounded-2xl border border-forest/10 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h3 className="flex items-center gap-2 font-semibold text-forest"><Sparkles size={17} />Receipt screenshot & local OCR</h3><p className="mt-1 text-xs text-ink/55">OCR reads text only; it cannot tell whether ROOTQ received the money.</p></div>
                  {selectedPayment.proofUrl && <a href={selectedPayment.proofUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-2 rounded-full border border-forest/15 px-3 text-xs font-semibold text-forest hover:bg-mist"><Eye size={14} />Open original</a>}
                </div>
                {selectedPayment.proofUrl ? <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                  <a href={selectedPayment.proofUrl} target="_blank" rel="noreferrer" className="flex min-h-48 items-center justify-center overflow-hidden rounded-xl bg-cream p-2"><img src={selectedPayment.proofUrl} alt={`Payment proof for ${selectedPayment.paymentReference}`} className="max-h-[360px] max-w-full rounded-lg object-contain" /></a>
                  <div className="space-y-3">
                    <div className="rounded-xl bg-mist/60 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-ink/45">OCR amount candidates</p>
                      <p className="mt-1 text-sm font-semibold text-forest">{selectedPayment.ocr?.amountsPaise.length ? selectedPayment.ocr.amountsPaise.map(formatAmount).join(', ') : 'Not extracted yet'}</p>
                      {selectedPayment.ocr && <p className={`mt-1 text-xs ${selectedPayment.ocr.amountsPaise.includes(selectedPayment.pricePaise) ? 'text-green-800' : 'text-amber-800'}`}>{selectedPayment.ocr.amountsPaise.includes(selectedPayment.pricePaise) ? 'Plan amount appears in the receipt text; confirm the bank credit separately.' : 'Expected plan amount not detected in OCR.'}</p>}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <OcrValue label="Detected reference / UTR" value={selectedPayment.ocr?.references.join(', ') || 'Not detected'} />
                      <OcrValue label="UPI IDs in screenshot" value={selectedPayment.ocr?.upiIds.join(', ') || 'Not detected'} />
                      <OcrValue label="Receipt date" value={selectedPayment.ocr?.dates.join(', ') || 'Not detected'} />
                      <OcrValue label="OCR confidence" value={selectedPayment.ocr ? `${selectedPayment.ocr.confidence}% · reading quality only` : 'Not run'} />
                    </div>
                    {selectedPayment.ocr && <details className="rounded-xl border border-forest/10 p-3"><summary className="cursor-pointer text-xs font-semibold text-forest">Full text extracted from receipt</summary><pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-cream p-3 text-xs leading-5 text-ink/70">{selectedPayment.ocr.text || 'No text detected.'}</pre></details>}
                    <button type="button" disabled={Boolean(busyId) || !selectedPayment.proofUrl} onClick={() => void runOcr(selectedPayment)} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-forest/15 px-4 text-xs font-semibold text-forest hover:bg-mist disabled:opacity-50">{busyId === `ocr-${selectedPayment.id}` ? <LoaderCircle size={14} className="animate-spin" /> : <Sparkles size={14} />} {selectedPayment.ocr ? 'Run OCR again' : 'Run local OCR assistant'}</button>
                  </div>
                </div> : <p className="mt-4 rounded-xl bg-cream p-5 text-sm text-ink/55">No payment screenshot is attached to this record.</p>}
                {selectedPayment.reviewHistory.length > 0 && <div className="mt-4 border-t border-forest/10 pt-4"><h4 className="flex items-center gap-2 text-xs font-bold text-forest"><FileClock size={14} />Review history</h4><ol className="mt-2 space-y-2">{selectedPayment.reviewHistory.map((event, index) => <li key={`${event.createdAt}-${index}`} className="flex flex-wrap justify-between gap-2 rounded-lg bg-cream px-3 py-2 text-xs"><span><strong className="text-forest">{event.status.replaceAll('_', ' ')}</strong> · {event.actor}{event.note ? ` — ${event.note}` : ''}</span><time className="text-ink/45">{formatDate(event.createdAt)}</time></li>)}</ol></div>}
              </article>

              {selectedPayment.status === 'pending_review' && <article className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 sm:p-5">
                <div className="flex items-start gap-3"><Banknote size={20} className="mt-0.5 shrink-0 text-amber-800" /><div><h3 className="font-semibold text-amber-950">Manual ROOTQ account reconciliation</h3><p className="mt-1 text-xs leading-5 text-amber-950/75">This application has no connected bank-statement or GPay Business API. It does not show a live bank feed or claim a settlement. Check your real ROOTQ account outside this dashboard.</p></div></div>
                <div className="mt-4 space-y-3 border-t border-amber-900/10 pt-4">
                  <label className="flex cursor-pointer items-start gap-2 text-xs leading-5 text-forest"><input type="checkbox" checked={verifiedCredit} onChange={(event) => setVerifiedCredit(event.target.checked)} className="mt-0.5 size-4 accent-forest" /><span><strong>I verified the incoming credit</strong> in ROOTQ’s bank/GPay account and matched the actual amount/reference to this request.</span></label>
                  <label className="flex cursor-pointer items-start gap-2 text-xs leading-5 text-forest"><input type="checkbox" checked={verifiedTenant} onChange={(event) => setVerifiedTenant(event.target.checked)} className="mt-0.5 size-4 accent-forest" /><span><strong>I verified the tenant binding</strong>: owner ID {selectedPayment.ownerId} belongs to {selectedPayment.owner.name} / {selectedPayment.farmName}.</span></label>
                </div>
                <label className="mt-4 block text-xs font-semibold text-ink/75">Review note / reason<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={2} placeholder="Record the amount/reference you matched, or explain what proof is missing." className="mt-1.5 w-full resize-y rounded-xl border border-forest/15 bg-white px-3 py-2 text-sm outline-none focus:border-moss" /></label>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" disabled={Boolean(busyId) || !verifiedCredit || !verifiedTenant} onClick={() => void review(selectedPayment, 'approved')} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-forest px-4 text-xs font-semibold text-white hover:bg-moss disabled:opacity-45">{busyId === `review-${selectedPayment.id}` ? <LoaderCircle size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}Approve & activate</button>
                  <button type="button" disabled={Boolean(busyId)} onClick={() => void review(selectedPayment, 'needs_more_info')} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-blue-200 bg-white px-4 text-xs font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50"><Upload size={14} />Request more proof</button>
                  <button type="button" disabled={Boolean(busyId)} onClick={() => void review(selectedPayment, 'rejected')} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-red-200 bg-white px-4 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"><X size={14} />Reject payment</button>
                </div>
              </article>}
            </> : <div className="rounded-2xl border border-forest/10 bg-cream px-5 py-10 text-center"><FileClock size={28} className="mx-auto text-moss" /><p className="mt-3 font-semibold text-forest">{filter === 'pending_review' ? 'No subscription payments awaiting review' : 'No subscription payment records yet'}</p><p className="mt-1 text-sm text-ink/55">Farmer submissions will appear here from MongoDB.</p></div>}
          </div>

          <aside className="space-y-4 xl:col-span-5">
            <section className="rounded-2xl border border-forest/10 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold text-forest">Live payment queue & audit</h3><p className="mt-1 text-xs text-ink/55">Showing up to the latest 100 farmer submissions from MongoDB.</p></div><div className="flex gap-1 rounded-full bg-cream p-1">{(['pending_review', 'all'] as const).map((value) => <button key={value} type="button" onClick={() => { setFilter(value); setSelectedId('') }} className={`rounded-full px-3 py-1.5 text-[10px] font-semibold ${filter === value ? 'bg-forest text-white' : 'text-ink/60'}`}>{value === 'pending_review' ? `Pending ${pendingCount}` : 'All records'}</button>)}</div></div>
              <div className="mt-4 space-y-2">
                {visiblePayments.length ? visiblePayments.map((payment) => <button key={payment.id} type="button" onClick={() => selectPayment(payment)} className={`w-full rounded-xl border p-3 text-left transition ${selectedPayment?.id === payment.id ? 'border-forest bg-mist/60' : 'border-forest/10 hover:border-moss/40 hover:bg-cream/60'}`}>
                  <span className="flex items-start justify-between gap-2"><span className="min-w-0"><strong className="block truncate text-sm text-forest">{payment.farmName || payment.owner.name || 'Farm record unavailable'}</strong><span className="mt-1 block truncate text-[11px] text-ink/55">{payment.owner.name} · {payment.paymentReference}</span></span><span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold uppercase ${statusStyle(payment.status)}`}>{payment.status.replaceAll('_', ' ')}</span></span>
                  <span className="mt-2 flex items-center justify-between gap-2 text-[11px] text-ink/55"><span>{payment.planName} · {payment.durationDays} days</span><strong className="text-forest">{formatAmount(payment.pricePaise)}</strong></span>
                </button>) : <p className="rounded-xl bg-cream px-4 py-6 text-center text-xs text-ink/55">No records in this view.</p>}
              </div>
            </section>

            <section className="rounded-2xl border border-forest/10 bg-cream p-4">
              <h3 className="font-semibold text-forest">ROOTQ receiving account</h3>
              <p className="mt-1 text-xs leading-5 text-ink/55">This is the configured UPI payee used to generate farmer payment QR codes. It is not a bank connection or proof of settlement.</p>
              <form onSubmit={saveUpiId} className="mt-3 space-y-2">
                <label className="block text-xs font-semibold text-ink/70">ROOTQ UPI ID<input value={upiId} maxLength={120} onChange={(event) => setUpiId(event.target.value)} placeholder="rootq@bank" className="mt-1.5 min-h-10 w-full rounded-xl border border-forest/15 bg-white px-3 text-sm outline-none focus:border-moss" /></label>
                <button disabled={Boolean(busyId)} className="min-h-9 rounded-full bg-forest px-4 text-xs font-semibold text-white hover:bg-moss disabled:opacity-50">{busyId === 'settings' ? 'Saving…' : 'Save ROOTQ UPI ID'}</button>
              </form>
            </section>
          </aside>
        </div>

        <section className="mt-6 border-t border-forest/10 pt-5">
          <h3 className="font-semibold text-forest">Subscription plans</h3>
          <p className="mt-1 text-xs text-ink/55">These actual published plans and prices are shown to approved farmers.</p>
          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)]">
            <form onSubmit={createPlan} className="space-y-3 rounded-2xl bg-cream p-4">
              <h4 className="text-sm font-semibold text-forest">Create plan</h4>
              <label className="block text-xs font-semibold text-ink/70">Plan name<input required minLength={3} maxLength={60} name="name" className="mt-1.5 min-h-10 w-full rounded-xl border border-forest/15 bg-white px-3 text-sm outline-none focus:border-moss" /></label>
              <label className="block text-xs font-semibold text-ink/70">Description<input maxLength={300} name="description" className="mt-1.5 min-h-10 w-full rounded-xl border border-forest/15 bg-white px-3 text-sm outline-none focus:border-moss" /></label>
              <div className="grid grid-cols-2 gap-3"><label className="block text-xs font-semibold text-ink/70">Price (₹)<input required type="number" min="1" max="1000000" step="0.01" name="price" className="mt-1.5 min-h-10 w-full rounded-xl border border-forest/15 bg-white px-3 text-sm outline-none focus:border-moss" /></label><label className="block text-xs font-semibold text-ink/70">Duration (days)<input required type="number" min="1" max="3650" step="1" name="durationDays" defaultValue={30} className="mt-1.5 min-h-10 w-full rounded-xl border border-forest/15 bg-white px-3 text-sm outline-none focus:border-moss" /></label></div>
              <EntitlementFields />
              <button disabled={Boolean(busyId)} className="min-h-9 rounded-full bg-forest px-4 text-xs font-semibold text-white hover:bg-moss disabled:opacity-50">{busyId === 'plan-create' ? 'Publishing…' : 'Publish plan'}</button>
            </form>
            <div className="space-y-2">
              {data.plans.length ? data.plans.map((plan) => <article key={plan.id} className="rounded-xl border border-forest/10 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><p className="text-sm font-semibold text-forest">{plan.name} <span className="font-normal text-ink/50">· {plan.durationDays} days</span></p><p className="mt-1 text-xs text-ink/55">{formatAmount(plan.pricePaise)}{plan.description ? ` · ${plan.description}` : ''}</p></div>
                  <button type="button" disabled={Boolean(busyId)} onClick={() => void togglePlan(plan)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${plan.active ? 'bg-[#e4f2dc] text-[#314e1b]' : 'bg-[#eae8e3] text-[#424844]'}`}>{plan.active ? <ToggleRight size={16} /> : <ToggleLeft size={16} />}{busyId === plan.id ? 'Saving…' : plan.active ? 'Active' : 'Paused'}</button>
                </div>
                <form onSubmit={(event) => void savePlanEntitlements(event, plan)} className="mt-3 border-t border-forest/10 pt-3">
                  <EntitlementFields entitlements={plan.entitlements} />
                  <button disabled={Boolean(busyId)} className="mt-3 min-h-9 rounded-full border border-forest/15 px-3 text-xs font-semibold text-forest hover:bg-mist disabled:opacity-50">{busyId === `entitlements-${plan.id}` ? 'Saving…' : 'Save entitlements'}</button>
                  <p className="mt-2 text-[10px] leading-4 text-ink/50">Changes also apply to current subscriptions on this plan. Legacy plans currently default to all features and unlimited products.</p>
                </form>
              </article>) : <p className="rounded-xl border border-forest/10 bg-white p-5 text-sm text-ink/55">No subscription plans are stored yet.</p>}
            </div>
          </div>
        </section>
      </>}

      <p className="mt-5 flex items-start gap-2 border-t border-forest/10 pt-4 text-[11px] leading-5 text-ink/45"><ShieldCheck size={14} className="mt-0.5 shrink-0" />No sample farmer, fabricated bank balance, bank connection indicator, or OCR tamper score is displayed. Activation requires recorded Admin confirmation of ROOTQ account credit and tenant binding; OCR alone never approves or activates a subscription.</p>
    </section>
  )
}

function EntitlementFields({ entitlements }: { entitlements?: SubscriptionEntitlements }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-xs font-semibold text-forest">Plan entitlements</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        <EntitlementCheckbox name="bookingManagement" checked={entitlements?.features.bookingManagement ?? true} label="Booking setup & payment review" />
        <EntitlementCheckbox name="qrCheckIn" checked={entitlements?.features.qrCheckIn ?? true} label="QR visitor check-in" />
        <EntitlementCheckbox name="farmShop" checked={entitlements?.features.farmShop ?? true} label="Farm shop & orders" />
        <EntitlementCheckbox name="analytics" checked={entitlements?.features.analytics ?? true} label="Farm analytics" />
      </div>
      <label className="block text-xs font-medium text-ink/70">Maximum products <span className="font-normal text-ink/50">(blank = unlimited)</span>
        <input type="number" name="maxProducts" min="0" max="100000" step="1" defaultValue={entitlements?.limits.maxProducts ?? ''} className="mt-1.5 min-h-9 w-full rounded-xl border border-forest/15 bg-white px-3 text-sm outline-none focus:border-moss" />
      </label>
    </fieldset>
  )
}

function EntitlementCheckbox({ name, checked, label }: { name: string; checked: boolean; label: string }) {
  return (
    <label className="flex items-center gap-2 rounded-lg bg-cream px-2.5 py-2 text-xs text-ink/70">
      <input type="checkbox" name={name} defaultChecked={checked} className="size-4 accent-forest" />
      {label}
    </label>
  )
}

function LiveMetric({ label, value, detail, icon: Icon }: { label: string; value: number; detail: string; icon: typeof Database }) {
  return <article className="rounded-2xl border border-forest/10 bg-white p-4"><span className="grid size-9 place-items-center rounded-xl bg-mist text-forest"><Icon size={17} /></span><p className="mt-3 text-[10px] font-bold uppercase tracking-wide text-ink/50">{label}</p><p className="mt-1 text-2xl font-bold text-forest">{value.toLocaleString('en-IN')}</p><p className="mt-1 text-xs text-ink/55">{detail}</p></article>
}

function LiveValue({ label, value, copy, mono = false }: { label: string; value: string; copy?: () => void; mono?: boolean }) {
  return <div className="min-w-0"><dt className="text-[9px] font-bold uppercase tracking-wide text-ink/45">{label}</dt><dd className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-ink/75"><span className={`${mono ? 'break-all font-mono' : 'break-words'}`}>{value}</span>{copy && <button type="button" onClick={copy} className="shrink-0 rounded p-1 text-ink/45 hover:bg-mist hover:text-forest" aria-label={`Copy ${label}`}><Copy size={12} /></button>}</dd></div>
}

function OcrValue({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-lg bg-cream p-2.5"><p className="text-[9px] font-bold uppercase tracking-wide text-ink/45">{label}</p><p className="mt-1 break-words text-xs text-forest">{value}</p></div>
}
