'use client'

import { useCallback, useEffect, useState } from 'react'
import { BarChart3, Check, CircleDollarSign, Database, LoaderCircle, Package, RefreshCw, ShieldCheck, Users, X } from 'lucide-react'
import { AdminSubscriptions } from '@/components/admin-subscriptions'

type AdminAnalytics = {
  owners: { total: number; pending: number; active: number; rejected: number }
  farms: { total: number; approved: number; pending: number; suspended: number }
  bookings: { total: number; confirmed: number; checkedIn: number; cancelled: number; visitors: number; bookedValue: number; paidValue: number; dueValue: number }
  orders: { total: number; new: number; accepted: number; preparing: number; ready: number; fulfilled: number; cancelled: number; awaitingPayment: number; verifiedRevenuePaise: number }
  daily: { date: string; bookings: number; visitors: number }[]
  products: { total: number; pending: number; approved: number; rejected: number; stock: number; lowStock: number }
  subscriptions: { configured: boolean; collection: string | null; total: number | null; active: number | null }
  storage: { name: string; documents: number; configured: boolean }[]
  generatedAt: string
}

type AdminProduct = {
  id: string
  name: string
  description: string
  category: string
  price: number
  unit: string
  stock: number
  status: 'pending_review' | 'approved' | 'rejected'
  farmName: string
  ownerName: string
  ownerEmail: string
  imageUrl: string | null
}

type ProfileReview = {
  id: string
  farmName: string
  category: string
  address: string
  mapUrl: string
  ownerName: string
  ownerEmail: string
  proposed: { farmName: string; category: string; address: string; mapUrl: string; submittedAt: string }
}

type AdminOrder = {
  orderId: string
  checkoutId: string
  farmName: string
  items: { name: string; quantity: number; unit: string }[]
  subtotalPaise: number
  status: string
  paymentStatus: string
  createdAt: string
}

export function AdminOpsBoard() {
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null)
  const [products, setProducts] = useState<AdminProduct[]>([])
  const [profileReviews, setProfileReviews] = useState<ProfileReview[]>([])
  const [orders, setOrders] = useState<AdminOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [reviewBusyId, setReviewBusyId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [productFilter, setProductFilter] = useState<'pending_review' | 'all'>('pending_review')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [analyticsResponse, productsResponse] = await Promise.all([
        fetch('/api/admin/analytics', { cache: 'no-store' }),
        fetch('/api/admin/products', { cache: 'no-store' }),
      ])
      const [profileResponse, ordersResponse] = await Promise.all([
        fetch('/api/admin/farms/profile-reviews', { cache: 'no-store' }),
        fetch('/api/admin/orders', { cache: 'no-store' }),
      ])
      const [analyticsResult, productsResult, profileResult, ordersResult] = await Promise.all([
        analyticsResponse.json() as Promise<{ error?: string } & Partial<AdminAnalytics>>,
        productsResponse.json() as Promise<{ error?: string; products?: AdminProduct[] }>,
        profileResponse.json() as Promise<{ error?: string; farms?: ProfileReview[] }>,
        ordersResponse.json() as Promise<{ error?: string; orders?: AdminOrder[] }>,
      ])
      if (!analyticsResponse.ok) throw new Error(analyticsResult.error || 'System analytics could not be loaded.')
      if (!productsResponse.ok) throw new Error(productsResult.error || 'Product moderation list could not be loaded.')
      if (!profileResponse.ok) throw new Error(profileResult.error || 'Farm profile review list could not be loaded.')
      if (!ordersResponse.ok) throw new Error(ordersResult.error || 'Farm order list could not be loaded.')
      setAnalytics(analyticsResult as AdminAnalytics)
      setProducts(productsResult.products ?? [])
      setProfileReviews(profileResult.farms ?? [])
      setOrders(ordersResult.orders ?? [])
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Admin operations could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const review = async (product: AdminProduct, status: 'approved' | 'rejected') => {
    setBusyId(product.id)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`/api/admin/products/${product.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Product review could not be completed.')
      setNotice(`${product.name} ${status}.`)
      await load()
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'Product review could not be completed.')
    } finally {
      setBusyId('')
    }
  }

  const reviewProfile = async (farm: ProfileReview, status: 'approved' | 'rejected') => {
    setReviewBusyId(farm.id)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`/api/admin/farms/${farm.id}/profile-review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Farm profile review could not be completed.')
      setNotice(`${farm.farmName}: proposed profile changes ${status}.`)
      await load()
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'Farm profile review could not be completed.')
    } finally {
      setReviewBusyId('')
    }
  }

  const visibleProducts = productFilter === 'all' ? products : products.filter((product) => product.status === 'pending_review')

  return (
    <div className="mt-7 space-y-7">
      <AdminSubscriptions />
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-moss">ROOTQ system operations</p><h2 className="mt-1 font-editorial text-3xl text-forest">Live analytics & product reviews</h2><p className="mt-2 text-sm leading-6 text-ink/60">Aggregated data from MongoDB. Customer contact details are not included in this admin overview.</p></div>
        <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-full border border-forest/15 bg-white px-4 text-xs font-semibold text-forest hover:bg-mist disabled:opacity-50"><RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Refresh system data</button>
      </div>
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      {notice && <p className="rounded-xl border border-moss/20 bg-mist px-4 py-3 text-sm text-forest" role="status">{notice}</p>}
      {loading && !analytics ? <p className="flex items-center gap-2 text-sm text-ink/55"><LoaderCircle size={16} className="animate-spin" /> Loading live system records…</p> : analytics && <>
        <section>
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-forest"><BarChart3 size={17} /> Platform overview</h3>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric icon={Users} label="Owners" value={analytics.owners.total} detail={`${analytics.owners.pending} pending · ${analytics.owners.active} active`} />
            <Metric icon={ShieldCheck} label="Approved farms" value={analytics.farms.approved} detail={`${analytics.farms.pending} pending · ${analytics.farms.suspended} suspended`} />
            <Metric icon={BarChart3} label="Bookings / visitors" value={`${analytics.bookings.total} / ${analytics.bookings.visitors}`} detail={`${analytics.bookings.checkedIn} checked in · ${analytics.bookings.cancelled} cancelled`} />
            <Metric icon={CircleDollarSign} label="Verified revenue" value={`₹${analytics.bookings.paidValue.toLocaleString('en-IN')}`} detail={`₹${analytics.bookings.dueValue.toLocaleString('en-IN')} due · ₹${analytics.bookings.bookedValue.toLocaleString('en-IN')} confirmed value`} />
            <Metric icon={Package} label="Farm orders" value={analytics.orders.total} detail={`${analytics.orders.new} new · ${analytics.orders.awaitingPayment} awaiting manual UPI verification`} />
            <Metric icon={Package} label="Products / stock" value={`${analytics.products.total} / ${analytics.products.stock}`} detail={`${analytics.products.pending} pending review · ${analytics.products.lowStock} low-stock products`} />
          </div>
          <div className="mt-4 rounded-2xl border border-forest/10 bg-white p-5"><h4 className="font-semibold text-forest">Bookings and visitors · last 30 days</h4>{analytics.daily.length ? <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">{analytics.daily.slice(-14).map((day) => <div key={day.date} className="rounded-xl bg-cream p-3"><p className="text-[10px] text-ink/50">{day.date.slice(5)}</p><p className="mt-2 text-lg font-bold text-forest">{day.bookings}</p><p className="text-[10px] text-ink/50">{day.visitors} visitors</p></div>)}</div> : <p className="mt-3 text-sm text-ink/50">No recent booking activity in this period.</p>}</div>
        </section>

        <section>
          <div className="flex items-end justify-between gap-3"><div><h3 className="text-sm font-bold text-forest">Farm profile changes awaiting review</h3><p className="mt-1 text-xs text-ink/55">Farm name, category, address and map changes stay unpublished until approved.</p></div><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">{profileReviews.length} pending</span></div>
          {profileReviews.length ? <div className="mt-4 grid gap-3 lg:grid-cols-2">{profileReviews.map((farm) => <article key={farm.id} className="rounded-2xl border border-forest/10 bg-white p-5">
            <p className="text-xs text-ink/50">{farm.ownerName} · {farm.ownerEmail}</p><h4 className="mt-1 font-editorial text-xl font-bold text-forest">{farm.farmName}</h4>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2"><ReviewValue label="Current category" value={farm.category} /><ReviewValue label="Proposed category" value={farm.proposed.category} /><ReviewValue label="Current address" value={farm.address} /><ReviewValue label="Proposed address" value={farm.proposed.address} /><ReviewValue label="Proposed farm name" value={farm.proposed.farmName} /><ReviewValue label="Proposed map" value={farm.proposed.mapUrl} /></dl>
            <div className="mt-4 flex gap-2"><button type="button" disabled={Boolean(reviewBusyId)} onClick={() => void reviewProfile(farm, 'approved')} className="inline-flex min-h-9 items-center gap-2 rounded-full bg-forest px-4 text-xs font-semibold text-white disabled:opacity-50">{reviewBusyId === farm.id ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />}Approve changes</button><button type="button" disabled={Boolean(reviewBusyId)} onClick={() => void reviewProfile(farm, 'rejected')} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-red-200 px-4 text-xs font-semibold text-red-700 disabled:opacity-50"><X size={14} />Reject</button></div>
          </article>)}</div> : <p className="mt-4 rounded-2xl border border-forest/10 bg-white p-5 text-sm text-ink/50">No farm profile changes are waiting for review.</p>}
        </section>

        <section>
          <div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="flex items-center gap-2 text-sm font-bold text-forest"><Package size={17} /> Farm product moderation</h3><p className="mt-1 text-xs text-ink/55">Only ROOTQ-approved products from approved farms appear in the public shop.</p></div><div className="flex gap-2">{(['pending_review', 'all'] as const).map((filter) => <button key={filter} onClick={() => setProductFilter(filter)} className={`rounded-full px-3 py-2 text-xs font-semibold ${productFilter === filter ? 'bg-forest text-white' : 'border border-forest/10 bg-white text-forest'}`}>{filter === 'pending_review' ? `Pending (${products.filter((product) => product.status === 'pending_review').length})` : 'All products'}</button>)}</div></div>
          {visibleProducts.length ? <div className="mt-4 grid gap-3 lg:grid-cols-2">{visibleProducts.map((product) => <article key={product.id} className="rounded-2xl border border-forest/10 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-800">{product.status.replaceAll('_', ' ')}</span><h4 className="mt-3 font-semibold text-forest">{product.name}</h4><p className="mt-1 text-xs text-ink/55">{product.category} · ₹{product.price.toLocaleString('en-IN')} / {product.unit} · {product.stock} in stock</p></div><p className="text-right text-xs text-ink/55">{product.farmName}<br />{product.ownerName}</p></div>
            {product.imageUrl && <img src={product.imageUrl} alt={`${product.name} product`} className="mt-4 h-40 w-full rounded-xl object-cover" />}
            <p className="mt-3 text-sm leading-6 text-ink/65">{product.description}</p><p className="mt-2 text-xs text-ink/45">{product.ownerEmail}</p>
            {product.status === 'pending_review' && <div className="mt-4 flex gap-2 border-t border-forest/10 pt-4"><button type="button" disabled={Boolean(busyId)} onClick={() => void review(product, 'approved')} className="inline-flex min-h-9 items-center gap-2 rounded-full bg-forest px-4 text-xs font-semibold text-white disabled:opacity-50">{busyId === product.id ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />}Approve</button><button type="button" disabled={Boolean(busyId)} onClick={() => void review(product, 'rejected')} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-red-200 px-4 text-xs font-semibold text-red-700 disabled:opacity-50"><X size={14} />Reject</button></div>}
          </article>)}</div> : <div className="mt-4 rounded-2xl border border-forest/10 bg-white px-5 py-8 text-center text-sm text-ink/55">No products in this review filter.</div>}
        </section>

        <section>
          <h3 className="text-sm font-bold text-forest">Recent product orders</h3>
          <p className="mt-1 text-xs text-ink/55">Order and manual payment statuses only; customer phone numbers are not shown here.</p>
          {orders.length ? <div className="mt-4 overflow-x-auto rounded-2xl border border-forest/10 bg-white"><table className="w-full min-w-[720px] text-left text-xs"><thead className="bg-mist/70 text-forest"><tr><th className="px-4 py-3">Order</th><th className="px-4 py-3">Farm</th><th className="px-4 py-3">Items</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Payment</th></tr></thead><tbody>{orders.map((order) => <tr key={order.orderId} className="border-t border-forest/10"><td className="px-4 py-3 font-semibold text-forest">{order.orderId}</td><td className="px-4 py-3">{order.farmName}</td><td className="px-4 py-3">{order.items.map((item) => `${item.name} × ${item.quantity} ${item.unit}`).join(', ')}</td><td className="px-4 py-3">₹{(order.subtotalPaise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td><td className="px-4 py-3">{order.status}</td><td className="px-4 py-3">{order.paymentStatus}</td></tr>)}</tbody></table></div> : <p className="mt-4 rounded-2xl border border-forest/10 bg-white p-5 text-sm text-ink/50">No product orders have been placed yet.</p>}
        </section>

        <section className="rounded-2xl border border-forest/10 bg-white p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-forest"><Database size={17} /> Data storage health</h3>
          <p className="mt-1 text-xs text-ink/50">Estimated document counts only; no customer records or secrets are exposed.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{analytics.storage.map((collection) => <div key={collection.name} className="flex items-center justify-between gap-2 rounded-xl bg-cream px-3 py-3"><span className="break-all text-xs text-ink/65">{collection.name}</span><strong className="shrink-0 text-sm text-forest">{collection.configured ? collection.documents.toLocaleString('en-IN') : '—'}</strong></div>)}</div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-forest/10 pt-4 text-xs"><span className="font-semibold text-forest">Owner subscriptions</span><span className="text-ink/55">{analytics.subscriptions.configured ? `${analytics.subscriptions.active} active / ${analytics.subscriptions.total} records (${analytics.subscriptions.collection})` : 'Not configured: no subscription collection exists yet.'}</span></div>
          <p className="mt-3 text-[10px] text-ink/40">Last updated: {new Date(analytics.generatedAt).toLocaleString('en-IN')}</p>
        </section>
      </>}
    </div>
  )
}

function ReviewValue({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><dt className="text-[9px] font-bold uppercase tracking-wide text-ink/45">{label}</dt><dd className="mt-1 break-words text-xs leading-5 text-ink/75">{value || 'Not set'}</dd></div>
}

function Metric({ icon: Icon, label, value, detail }: { icon: typeof Users; label: string; value: string | number; detail: string }) {
  return <article className="rounded-2xl border border-forest/10 bg-white p-4"><span className="grid size-9 place-items-center rounded-xl bg-mist text-forest"><Icon size={17} /></span><p className="mt-4 text-[10px] font-bold uppercase tracking-wide text-ink/50">{label}</p><p className="mt-1 text-2xl font-bold text-forest">{value}</p><p className="mt-2 text-xs leading-5 text-ink/55">{detail}</p></article>
}
