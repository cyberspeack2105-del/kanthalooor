'use client'

import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, LoaderCircle, Search } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { readApiJson } from '@/lib/client-api'

type OrderSummary = {
  orderId: string
  farmName: string
  items: { name: string; quantity: number; unit: string; lineTotalPaise: number }[]
  subtotalPaise: number
  status: string
  paymentStatus: string
  createdAt: string
  whatsappUrl: string | null
}
type LookupResponse = { checkoutId?: string; orders?: OrderSummary[]; error?: string }

const orderStatuses: Record<string, string> = {
  new: 'Waiting for farm response',
  accepted: 'Accepted by farm',
  preparing: 'Preparing',
  ready: 'Ready for collection',
  fulfilled: 'Completed',
  cancelled: 'Cancelled',
}
const paymentStatuses: Record<string, string> = {
  awaiting_transfer: 'Waiting for UPI transfer confirmation',
  verified: 'Farm verified payment',
  rejected: 'Farm could not verify payment',
}

export function FarmStoreOrderLookup() {
  const [checkoutId, setCheckoutId] = useState('')
  const [phone, setPhone] = useState('')
  const [orders, setOrders] = useState<OrderSummary[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const savedCheckoutId = new URLSearchParams(window.location.search).get('checkoutId')
    if (savedCheckoutId) setCheckoutId(savedCheckoutId)
  }, [])

  const lookup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setOrders([])
    try {
      const response = await fetch('/api/store/orders/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checkoutId, phone }),
      })
      const result = await readApiJson<LookupResponse>(response)
      if (!response.ok || !result.orders) throw new Error(result.error || 'Order was not found.')
      setOrders(result.orders)
    } catch (lookupError) {
      setError(lookupError instanceof Error ? lookupError.message : 'Order status could not be loaded.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SiteHeader active="shop" />
      <main className="min-h-screen bg-cream px-5 pb-16 pt-28 sm:px-8">
        <div className="mx-auto max-w-3xl">
          <Link href="/shop" className="inline-flex items-center gap-2 text-sm font-semibold text-forest hover:underline"><ArrowLeft size={16} /> Farm Shop</Link>
          <h1 className="mt-4 font-editorial text-4xl font-bold text-forest sm:text-5xl">Track your farm orders</h1>
          <p className="mt-3 text-sm leading-6 text-ink/60">Enter the checkout reference and the mobile number used at checkout. Each farm order has its own status.</p>
          <form onSubmit={lookup} className="mt-7 space-y-4 rounded-2xl border border-forest/10 bg-white p-5 sm:p-7">
            <label className="block"><span className="mb-2 block text-xs font-semibold text-ink/70">Checkout reference</span><input required pattern="RQO-[A-Za-z0-9]{10}" value={checkoutId} onChange={(event) => setCheckoutId(event.target.value.toUpperCase())} placeholder="RQO-0123456789" className="min-h-12 w-full rounded-xl border border-forest/15 px-4 font-mono text-sm uppercase outline-none focus:border-moss" /></label>
            <label className="block"><span className="mb-2 block text-xs font-semibold text-ink/70">Mobile number</span><input required type="tel" inputMode="tel" pattern="(?:\+?91[\s-]?)?[6-9](?:[\s-]?[0-9]){9}" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+91 98765 43210" className="min-h-12 w-full rounded-xl border border-forest/15 px-4 text-sm outline-none focus:border-moss" /></label>
            {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
            <button disabled={busy} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest text-sm font-semibold text-white hover:bg-moss disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Search size={16} />}{busy ? 'Looking up…' : 'Find my orders'}</button>
          </form>

          {orders.length > 0 && <section className="mt-7 space-y-4" aria-label="Order status results">{orders.map((order) => <article key={order.orderId} className="rounded-2xl border border-forest/10 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-wider text-moss">{order.farmName}</p><h2 className="mt-1 font-semibold text-forest">{order.orderId}</h2></div><p className="font-bold text-forest">₹{(order.subtotalPaise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</p></div>
            <p className="mt-4 rounded-xl bg-mist/70 p-3 text-xs font-semibold text-forest">{orderStatuses[order.status] ?? order.status}</p>
            <p className="mt-2 text-xs text-ink/55">Payment: {paymentStatuses[order.paymentStatus] ?? order.paymentStatus}</p>
            <ul className="mt-3 space-y-1 text-xs text-ink/60">{order.items.map((item) => <li key={`${order.orderId}-${item.name}`}>{item.name} × {item.quantity} {item.unit}</li>)}</ul>
            {order.whatsappUrl && <a href={order.whatsappUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex min-h-10 items-center rounded-xl border border-forest/15 px-4 text-xs font-semibold text-forest hover:bg-mist">Message {order.farmName}</a>}
          </article>)}</section>}
          <p className="mt-8 text-xs leading-5 text-ink/45">ROOTQ does not process product payments. If the farm has not verified your UPI payment, contact the farm on WhatsApp and share the screenshot in that chat.</p>
        </div>
      </main>
    </>
  )
}
