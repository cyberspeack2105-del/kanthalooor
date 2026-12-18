'use client'

import Link from 'next/link'
import { useMemo, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, LoaderCircle, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { useStoreCart } from '@/components/store-cart-provider'
import { readApiJson } from '@/lib/client-api'

function formatPrice(price: number) {
  return `₹${price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

export function FarmStoreCart() {
  const { items, ready, storageError, setQuantity, removeItem } = useStoreCart()
  const subtotal = items.reduce((total, item) => total + item.price * item.quantity, 0)
  const farmCount = new Set(items.map((item) => item.farmId)).size

  return (
    <>
      <SiteHeader active="shop" />
      <main className="min-h-screen bg-cream px-5 pb-16 pt-28 sm:px-8">
        <div className="mx-auto max-w-5xl">
          <Link href="/shop" className="inline-flex items-center gap-2 text-sm font-semibold text-forest hover:underline"><ArrowLeft size={16} /> Continue shopping</Link>
          <h1 className="mt-4 font-editorial text-4xl font-bold text-forest sm:text-5xl">Your farm shop cart</h1>
          {storageError && <p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{storageError}</p>}
          {!ready ? <p className="mt-6 animate-pulse text-sm text-ink/55">Loading saved cart…</p> : items.length ? <>
            <div className="mt-7 space-y-4">{items.map((item) => <article key={item.productId} className="grid gap-4 rounded-2xl border border-forest/10 bg-white p-4 sm:grid-cols-[112px_1fr_auto] sm:items-center">
              <div className="aspect-square overflow-hidden rounded-xl bg-mist">{item.imageUrl ? <img src={item.imageUrl} alt={item.imageAlt} className="size-full object-cover" /> : <div className="grid size-full place-items-center text-moss"><ShoppingBag size={24} /></div>}</div>
              <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wider text-moss">{item.farmName}</p><Link href={`/shop/products/${item.productId}`} className="mt-1 block truncate font-semibold text-forest hover:underline">{item.name}</Link><p className="mt-1 text-xs text-ink/55">{formatPrice(item.price)} / {item.unit} · {item.stock} available</p><p className="mt-1 text-sm font-semibold text-forest">Line total: {formatPrice(item.price * item.quantity)}</p></div>
              <div className="flex items-center justify-between gap-3 sm:justify-end"><div className="flex items-center gap-2 rounded-full border border-forest/15 p-1"><button type="button" onClick={() => item.quantity <= 1 ? removeItem(item.productId) : setQuantity(item.productId, item.quantity - 1)} aria-label={`Decrease ${item.name} quantity`} className="grid size-8 place-items-center rounded-full text-forest hover:bg-mist"><Minus size={14} /></button><span className="min-w-5 text-center text-sm font-semibold text-forest">{item.quantity}</span><button type="button" onClick={() => setQuantity(item.productId, item.quantity + 1)} disabled={item.quantity >= item.stock} aria-label={`Increase ${item.name} quantity`} className="grid size-8 place-items-center rounded-full text-forest hover:bg-mist disabled:opacity-40"><Plus size={14} /></button></div><button type="button" onClick={() => removeItem(item.productId)} aria-label={`Remove ${item.name} from cart`} className="grid size-10 place-items-center rounded-full text-red-700 hover:bg-red-50"><Trash2 size={16} /></button></div>
            </article>)}</div>
            <aside className="mt-6 rounded-2xl border border-forest/10 bg-white p-5 sm:p-7">
              <h2 className="font-editorial text-2xl font-bold text-forest">Order estimate</h2>
              <div className="mt-4 flex justify-between text-sm text-ink/65"><span>{items.length} line item{items.length === 1 ? '' : 's'} from {farmCount} farm{farmCount === 1 ? '' : 's'}</span><strong className="text-forest">{formatPrice(subtotal)}</strong></div>
              <p className="mt-3 text-xs leading-5 text-ink/50">Each farm receives a separate order and WhatsApp conversation. The farm confirms the final amount and pickup/delivery arrangement directly with you.</p>
              <Link href="/shop/checkout" className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest text-sm font-semibold text-white hover:bg-moss">Continue to order request <ArrowRight size={17} /></Link>
            </aside>
          </> : <div className="mt-7 rounded-3xl border border-dashed border-forest/20 bg-white px-6 py-14 text-center"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-mist text-forest"><ShoppingBag size={21} /></span><h2 className="mt-4 font-editorial text-2xl text-forest">Your cart is empty</h2><p className="mt-2 text-sm text-ink/55">Explore ROOTQ-approved products from Kanthalloor growers.</p><Link href="/shop" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-forest px-5 text-sm font-semibold text-white">Browse farm products <ArrowRight size={16} /></Link></div>}
        </div>
      </main>
    </>
  )
}

type CreatedOrder = {
  orderId: string
  farmName: string
  items: { name: string; quantity: number; unit: string; lineTotalPaise: number }[]
  subtotalPaise: number
  status: string
  paymentStatus: string
  whatsappUrl: string | null
}

type OrderResponse = { checkoutId?: string; orders?: CreatedOrder[]; error?: string }

export function FarmStoreCheckout() {
  const { items, ready, storageError, clearCart } = useStoreCart()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [checkout, setCheckout] = useState<OrderResponse | null>(null)
  const [idempotencyKey, setIdempotencyKey] = useState('')
  const subtotal = useMemo(() => items.reduce((total, item) => total + item.price * item.quantity, 0), [items])
  const groups = useMemo(() => [...new Set(items.map((item) => item.farmId))].map((farmId) => ({
    farmId,
    farmName: items.find((item) => item.farmId === farmId)?.farmName ?? 'Farm',
    items: items.filter((item) => item.farmId === farmId),
  })), [items])

  const placeOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!items.length || !agreed) return
    setBusy(true)
    setError('')
    const requestKey = idempotencyKey || crypto.randomUUID()
    setIdempotencyKey(requestKey)
    try {
      const response = await fetch('/api/store/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': requestKey },
        body: JSON.stringify({
          items: items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
          customer: { name, phone, notes },
        }),
      })
      const result = await readApiJson<OrderResponse>(response)
      if (!response.ok || !result.checkoutId || !result.orders?.length) throw new Error(result.error || 'Order request could not be created.')
      setCheckout(result)
      clearCart()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Order request could not be created.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SiteHeader active="shop" />
      <main className="min-h-screen bg-cream px-5 pb-16 pt-28 sm:px-8">
        <div className="mx-auto max-w-5xl">
          <Link href="/shop/cart" className="inline-flex items-center gap-2 text-sm font-semibold text-forest hover:underline"><ArrowLeft size={16} /> Back to cart</Link>
          <h1 className="mt-4 font-editorial text-4xl font-bold text-forest sm:text-5xl">Request your farm orders</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-ink/60">ROOTQ creates one order per farm. Each grower will confirm availability, UPI payment details, and collection or delivery arrangements with you directly on WhatsApp.</p>
          {storageError && <p role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{storageError}</p>}
          {!ready ? <p className="mt-6 animate-pulse text-sm text-ink/55">Loading cart…</p> : checkout ? <OrderSuccess checkout={checkout} /> : items.length ? <div className="mt-7 grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
            <form onSubmit={placeOrder} className="space-y-5 rounded-2xl border border-forest/10 bg-white p-5 sm:p-7">
              <div><h2 className="font-editorial text-2xl font-bold text-forest">Your contact details</h2><p className="mt-1 text-xs leading-5 text-ink/50">No account is needed. This contact information is shared only with the farm fulfilling each order.</p></div>
              <label className="block"><span className="mb-2 block text-xs font-semibold text-ink/70">Name</span><input required minLength={2} maxLength={100} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-4 text-sm outline-none focus:border-moss" /></label>
              <label className="block"><span className="mb-2 block text-xs font-semibold text-ink/70">Indian mobile number</span><input required type="tel" inputMode="tel" autoComplete="tel" pattern="(?:\+?91[\s-]?)?[6-9](?:[\s-]?[0-9]){9}" placeholder="+91 98765 43210" value={phone} onChange={(event) => setPhone(event.target.value)} className="min-h-12 w-full rounded-xl border border-forest/15 px-4 text-sm outline-none focus:border-moss" /></label>
              <label className="block"><span className="mb-2 block text-xs font-semibold text-ink/70">Note to the farms (optional)</span><textarea maxLength={1000} rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Preferred time to contact you" className="w-full rounded-xl border border-forest/15 px-4 py-3 text-sm outline-none focus:border-moss" /></label>
              <label className="flex items-start gap-3 rounded-xl bg-mist/70 p-4 text-xs leading-5 text-forest"><input type="checkbox" required checked={agreed} onChange={(event) => setAgreed(event.target.checked)} className="mt-1 size-4 accent-forest" /><span>I understand this is an order request, not an online payment. The farm will send its UPI/GPay/PhonePe QR or UPI ID on WhatsApp; I will pay the farm and send the payment screenshot in that chat. Collection or delivery is arranged directly with the farm.</span></label>
              {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
              <button disabled={busy || !agreed || !items.length} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-forest text-sm font-semibold text-white hover:bg-moss disabled:opacity-50">{busy ? <><LoaderCircle size={16} className="animate-spin" /> Creating order…</> : <>Create order request <ArrowRight size={16} /></>}</button>
            </form>
            <aside className="h-fit rounded-2xl border border-forest/10 bg-white p-5 sm:p-7">
              <h2 className="font-editorial text-2xl font-bold text-forest">Order summary</h2>
              <div className="mt-4 space-y-4">{groups.map((group) => <section key={group.farmId} className="border-t border-forest/10 pt-4"><h3 className="text-xs font-bold text-forest">{group.farmName} · separate order</h3>{group.items.map((item) => <div key={item.productId} className="mt-2 flex justify-between gap-3 text-xs text-ink/60"><span>{item.name} × {item.quantity} {item.unit}</span><span>{formatPrice(item.price * item.quantity)}</span></div>)}</section>)}</div>
              <div className="mt-5 flex justify-between border-t border-forest/10 pt-4 text-sm"><span>Product subtotal</span><strong className="text-forest">{formatPrice(subtotal)}</strong></div>
              <p className="mt-3 text-[11px] leading-5 text-ink/45">Final total may change if a farm updates availability or confirms different pickup/delivery charges through WhatsApp. No shipping fee is charged by ROOTQ.</p>
              <Link href="/shop/delivery-info" className="mt-4 inline-block text-xs font-semibold text-forest underline">Delivery and collection information</Link>
            </aside>
          </div> : <div className="mt-7 rounded-2xl bg-white p-6 text-center"><p className="text-sm text-ink/60">Your cart is empty.</p><Link href="/shop" className="mt-3 inline-flex font-semibold text-forest underline">Return to the Farm Shop</Link></div>}
        </div>
      </main>
    </>
  )
}

function OrderSuccess({ checkout }: { checkout: OrderResponse }) {
  return (
    <section className="mt-7 rounded-3xl border border-moss/20 bg-white p-6 shadow-soft sm:p-9">
      <span className="inline-flex rounded-full bg-mist px-3 py-1.5 text-xs font-bold text-forest">Order request created</span>
      <h2 className="mt-4 font-editorial text-3xl font-bold text-forest">Next, contact each farm</h2>
      <p className="mt-2 text-sm text-ink/60">Checkout reference <strong className="text-forest">{checkout.checkoutId}</strong>. No payment was collected by ROOTQ. Use each WhatsApp button to coordinate the UPI QR, payment screenshot, and collection/delivery details.</p>
      <div className="mt-6 space-y-4">{checkout.orders?.map((order) => <article key={order.orderId} className="rounded-2xl border border-forest/10 p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-wider text-moss">{order.farmName}</p><h3 className="mt-1 font-semibold text-forest">{order.orderId}</h3></div><p className="font-bold text-forest">{formatPrice(order.subtotalPaise / 100)}</p></div><ul className="mt-3 space-y-1 text-xs text-ink/60">{order.items.map((item) => <li key={`${order.orderId}-${item.name}`}>{item.name} × {item.quantity} {item.unit}</li>)}</ul>{order.whatsappUrl ? <a href={order.whatsappUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#168c54] px-5 text-sm font-semibold text-white hover:bg-[#117245]">Contact {order.farmName} on WhatsApp</a> : <p className="mt-3 text-xs text-amber-800">This farm has not added a valid WhatsApp number yet. Contact ROOTQ support with the order ID.</p>}<p className="mt-3 text-[11px] leading-5 text-ink/45">After paying in your UPI app, return to this WhatsApp chat and attach your payment screenshot manually. Do not send payment to ROOTQ.</p></article>)}</div>
      <Link href={`/shop/order-status?checkoutId=${checkout.checkoutId}`} className="mt-5 inline-flex text-sm font-semibold text-forest underline">Track order status</Link>
    </section>
  )
}
