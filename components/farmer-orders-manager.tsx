'use client'

import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, LoaderCircle, MessageCircle, PackageCheck, RefreshCw, XCircle } from 'lucide-react'
import { readApiJson } from '@/lib/client-api'

type FarmerOrder = {
  orderId: string
  checkoutId: string
  items: { name: string; quantity: number; unit: string; lineTotalPaise: number }[]
  subtotalPaise: number
  customer: { name: string; phone: string; notes: string }
  status: 'new' | 'accepted' | 'preparing' | 'ready' | 'fulfilled' | 'cancelled'
  paymentStatus: 'awaiting_transfer' | 'verified' | 'rejected'
  createdAt: string
}

const nextStatus: Partial<Record<FarmerOrder['status'], { label: string; status: FarmerOrder['status'] }>> = {
  new: { label: 'Accept order', status: 'accepted' },
  accepted: { label: 'Start preparing', status: 'preparing' },
  preparing: { label: 'Mark ready', status: 'ready' },
  ready: { label: 'Mark completed', status: 'fulfilled' },
}

export function FarmerOrdersManager() {
  const [orders, setOrders] = useState<FarmerOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch('/api/owners/orders', { signal, cache: 'no-store' })
    const result = await readApiJson<{ orders?: FarmerOrder[]; error?: string }>(response)
    if (!response.ok) throw new Error(result.error || 'Farm orders could not be loaded.')
    setOrders(result.orders ?? [])
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
      .catch((loadError: unknown) => {
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return
        setError(loadError instanceof Error ? loadError.message : 'Farm orders could not be loaded.')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [load])

  const update = async (order: FarmerOrder, changes: { status?: FarmerOrder['status']; paymentStatus?: FarmerOrder['paymentStatus'] }) => {
    const actionId = `${order.orderId}-${changes.status ?? changes.paymentStatus}`
    setBusyId(actionId)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`/api/owners/orders/${order.orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes),
      })
      const result = await readApiJson<{ error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Order could not be updated.')
      setNotice(`${order.orderId} updated.`)
      await load()
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Order could not be updated.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <section id="orders" className="scroll-mt-24 rounded-[26px] border border-forest/10 bg-white p-6 shadow-[0_12px_42px_rgba(27,55,37,.04)] sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-moss">Product sales</p><h2 className="mt-1 font-editorial text-3xl text-forest">Farm orders</h2><p className="mt-2 text-sm leading-6 text-ink/60">Contact the customer on WhatsApp, send your UPI QR/ID, and verify their screenshot manually. ROOTQ does not collect product payments.</p></div>
        <button type="button" onClick={() => void load().catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : 'Farm orders could not be loaded.'))} disabled={loading} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-forest/15 px-4 text-xs font-semibold text-forest hover:bg-mist disabled:opacity-50"><RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Refresh</button>
      </div>
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl border border-moss/20 bg-mist px-4 py-3 text-sm text-forest">{notice}</p>}
      {loading ? <p className="mt-6 flex items-center gap-2 text-sm text-ink/55"><LoaderCircle size={16} className="animate-spin" /> Loading farm orders…</p> : orders.length ? <div className="mt-6 space-y-4">{orders.map((order) => {
        const next = nextStatus[order.status]
        const waPhone = order.customer.phone.replace(/\D/g, '')
        const waNumber = waPhone.length === 10 ? `91${waPhone}` : waPhone
        const whatsapp = `https://wa.me/${waNumber}?text=${encodeURIComponent(`Hello ${order.customer.name}, regarding your ROOTQ FarmVisit order ${order.orderId}.`)}`
        return <article key={order.orderId} className="rounded-2xl border border-forest/10 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="text-[10px] font-bold uppercase tracking-wider text-moss">{new Date(order.createdAt).toLocaleString('en-IN')}</p><h3 className="mt-1 font-semibold text-forest">{order.orderId}</h3><p className="mt-1 text-xs text-ink/55">Checkout {order.checkoutId}</p></div>
            <div className="text-right"><p className="font-bold text-forest">₹{(order.subtotalPaise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p><p className="mt-1 text-[10px] text-ink/50">{order.status.replaceAll('_', ' ')}</p></div>
          </div>
          <div className="mt-4 grid gap-4 border-t border-forest/10 pt-4 md:grid-cols-[1fr_auto]">
            <div><p className="text-sm font-semibold text-forest">{order.customer.name}</p><a href={`tel:${order.customer.phone}`} className="mt-1 inline-block text-xs text-ink/60 underline">{order.customer.phone}</a>{order.customer.notes && <p className="mt-2 text-xs leading-5 text-ink/55">Customer note: {order.customer.notes}</p>}<ul className="mt-3 space-y-1 text-xs text-ink/60">{order.items.map((item) => <li key={`${order.orderId}-${item.name}`}>{item.name} × {item.quantity} {item.unit} · ₹{(item.lineTotalPaise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</li>)}</ul></div>
            <div className="flex flex-col items-start gap-2 md:items-end">
              <span className={`rounded-full px-3 py-1 text-[10px] font-bold ${order.paymentStatus === 'verified' ? 'bg-green-50 text-green-800' : order.paymentStatus === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>Payment: {order.paymentStatus.replaceAll('_', ' ')}</span>
              <a href={whatsapp} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-2 rounded-full border border-forest/15 px-3 text-xs font-semibold text-forest hover:bg-mist"><MessageCircle size={14} /> WhatsApp customer</a>
            </div>
          </div>
          {order.status !== 'cancelled' && order.status !== 'fulfilled' && <div className="mt-4 flex flex-wrap gap-2 border-t border-forest/10 pt-4">
            {order.paymentStatus !== 'verified' && <><button type="button" disabled={Boolean(busyId)} onClick={() => void update(order, { paymentStatus: 'verified' })} className="inline-flex min-h-9 items-center gap-2 rounded-full bg-forest px-4 text-xs font-semibold text-white disabled:opacity-50"><CheckCircle2 size={14} />Payment received</button><button type="button" disabled={Boolean(busyId)} onClick={() => void update(order, { paymentStatus: 'rejected' })} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-amber-200 px-4 text-xs font-semibold text-amber-900 disabled:opacity-50"><XCircle size={14} />Payment not verified</button></>}
            {next && <button type="button" disabled={Boolean(busyId)} onClick={() => void update(order, { status: next.status })} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-forest/15 px-4 text-xs font-semibold text-forest hover:bg-mist disabled:opacity-50"><PackageCheck size={14} />{busyId.startsWith(order.orderId) ? 'Saving…' : next.label}</button>}
            <button type="button" disabled={Boolean(busyId)} onClick={() => { if (window.confirm(`Cancel ${order.orderId} and return its reserved stock? Any UPI refund must be arranged directly with the customer.`)) void update(order, { status: 'cancelled' }) }} className="inline-flex min-h-9 items-center rounded-full px-4 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Cancel order</button>
          </div>}
        </article>
      })}</div> : <div className="mt-6 rounded-2xl bg-mist/60 px-5 py-8 text-center"><p className="font-semibold text-forest">No product orders yet</p><p className="mt-2 text-sm text-ink/55">Customer requests from the Farm Shop will appear here.</p></div>}
    </section>
  )
}
