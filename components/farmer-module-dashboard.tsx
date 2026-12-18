'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  Bell,
  CalendarDays,
  IndianRupee,
  Package,
  Plus,
  TicketCheck,
  Users,
  WalletCards,
} from 'lucide-react'
import { readApiJson } from '@/lib/client-api'

type DashboardData = {
  summary: {
    totalVisitors: number
    todayVisitors: number
    totalBookings: number
    totalProducts: number
    totalRevenue: number
    cashRevenue: number
    upiRevenue: number
    unreadNotifications: number
  }
  bookings: { total: number; pending: number; confirmed: number; completed: number }
  daily: { date: string; bookings: number; visitors: number; revenue: number }[]
  recentBookings: {
    bookingId: string
    visitorName: string
    visitDate: string
    visitorCount: number
    amount: number
    status: string
  }[]
  recentVisitors: { name: string; phone: string; visitDate: string }[]
  products: { id: string; name: string; price: number; stock: number; status: string; imageId: string | null }[]
}

const rupee = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })

export function FarmerModuleDashboard() {
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/owners/dashboard/summary', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await readApiJson<DashboardData & { error?: string }>(response)
        if (!response.ok) throw new Error(result.error || 'Dashboard data could not be loaded.')
        setData(result)
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return
        setError(loadError instanceof Error ? loadError.message : 'Dashboard data could not be loaded.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  const todayLabel = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date())

  if (loading) {
    return <main className="grid min-h-[60vh] place-items-center"><div className="text-center"><span className="mx-auto block size-8 animate-spin rounded-full border-2 border-[#e5eae3] border-t-[#245c3a]" /><p className="mt-3 text-sm text-[#748176]">Loading live farm data…</p></div></main>
  }

  if (!data) {
    return <main><EmptyPanel title="Dashboard unavailable" description={error || 'Live dashboard data could not be loaded.'} /></main>
  }

  const stats = [
    { label: 'Total Visitors', value: data.summary.totalVisitors, icon: Users, tone: 'bg-[#e8f2e8] text-[#245c3a]' },
    { label: "Today's Visitors", value: data.summary.todayVisitors, icon: CalendarDays, tone: 'bg-[#edf4e6] text-[#3f8054]' },
    { label: 'Total Bookings', value: data.summary.totalBookings, icon: TicketCheck, tone: 'bg-[#f2eee3] text-[#6d5d31]' },
    { label: 'Total Products', value: data.summary.totalProducts, icon: Package, tone: 'bg-[#eaf0ef] text-[#315b55]' },
    { label: 'Total Revenue', value: rupee.format(data.summary.totalRevenue), icon: IndianRupee, tone: 'bg-[#e8f2e8] text-[#245c3a]' },
  ]

  return (
    <main>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-[#3f8054]">Live farm overview</p>
          <h1 className="mt-2 font-editorial text-3xl text-[#24352a] sm:text-4xl">Welcome back</h1>
          <p className="mt-2 text-sm text-[#748176]">{todayLabel}</p>
        </div>
        <Link href="/notifications" className="relative grid size-11 place-items-center rounded-lg border border-[#e5eae3] bg-white text-[#24352a]">
          <Bell size={18} />
          {data.summary.unreadNotifications > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-[#245c3a]" />}
          <span className="sr-only">Notifications</span>
        </Link>
      </div>

      {error && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}

      <section className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Farm statistics">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <article key={label} className="rounded-xl border border-[#e5eae3] bg-white p-4 shadow-[0_4px_18px_rgba(36,92,58,.04)]">
            <span className={`grid size-9 place-items-center rounded-lg ${tone}`}><Icon size={17} /></span>
            <p className="mt-4 text-xs font-medium text-[#748176]">{label}</p>
            <p className="mt-1 text-2xl font-bold text-[#24352a]">{value}</p>
          </article>
        ))}
      </section>

      <section className="mt-5 grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <article className="rounded-xl border border-[#e5eae3] bg-white p-5">
          <div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-[#748176]">Daily activity</p><h2 className="mt-1 text-lg font-bold text-[#24352a]">Visitor overview</h2></div><span className="text-xs text-[#748176]">Last 30 days</span></div>
          {data.daily.length ? <MiniLineChart values={data.daily.map((item) => item.visitors)} /> : <EmptyInline message="No visitor activity in the selected period." />}
        </article>
        <article className="rounded-xl border border-[#e5eae3] bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#748176]">Booking overview</p>
          <h2 className="mt-1 text-lg font-bold text-[#24352a]">Booking status</h2>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <StatusMetric label="Total" value={data.bookings.total} />
            <StatusMetric label="Pending" value={data.bookings.pending} />
            <StatusMetric label="Confirmed" value={data.bookings.confirmed} />
            <StatusMetric label="Completed" value={data.bookings.completed} />
          </div>
        </article>
      </section>

      <section className="mt-5 grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <article className="rounded-xl border border-[#e5eae3] bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#748176]">Revenue overview</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <StatusMetric label="Total revenue" value={rupee.format(data.summary.totalRevenue)} />
            <StatusMetric label="Cash" value={rupee.format(data.summary.cashRevenue)} />
            <StatusMetric label="Direct UPI" value={rupee.format(data.summary.upiRevenue)} />
          </div>
        </article>
        <article className="rounded-xl bg-[#245c3a] p-5 text-white">
          <p className="text-xs font-bold uppercase tracking-wider text-white/65">Quick actions</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <QuickAction href="/owner/farm-profile" icon={Plus} label="Add product" />
            <QuickAction href="/owner/dashboard" icon={TicketCheck} label="Create booking" />
            <QuickAction href="/owner/dashboard" icon={WalletCards} label="Add payment" />
            <QuickAction href="/owner/dashboard" icon={Users} label="View visitors" />
          </div>
        </article>
      </section>

      <section className="mt-5 grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <DataTable title="Recent bookings" headers={['Booking ID', 'Visitor', 'Visit date', 'Visitors', 'Amount', 'Status']} empty="No bookings have been recorded yet.">
          {data.recentBookings.map((booking) => (
            <tr key={booking.bookingId}>
              <td className="px-4 py-3 font-semibold text-[#245c3a]">{booking.bookingId}</td>
              <td className="px-4 py-3">{booking.visitorName}</td>
              <td className="px-4 py-3">{booking.visitDate}</td>
              <td className="px-4 py-3">{booking.visitorCount}</td>
              <td className="px-4 py-3">{rupee.format(booking.amount)}</td>
              <td className="px-4 py-3"><StatusPill status={booking.status} /></td>
            </tr>
          ))}
        </DataTable>
        <DataTable title="Recent visitors" headers={['Visitor', 'Contact', 'Visit date']} empty="No recent visitors are available.">
          {data.recentVisitors.map((visitor, index) => (
            <tr key={`${visitor.name}-${visitor.visitDate}-${index}`}>
              <td className="px-4 py-3 font-semibold">{visitor.name}</td>
              <td className="px-4 py-3">{visitor.phone || 'Not provided'}</td>
              <td className="px-4 py-3">{visitor.visitDate}</td>
            </tr>
          ))}
        </DataTable>
      </section>

      <section className="mt-5 rounded-xl border border-[#e5eae3] bg-white p-5">
        <div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-[#748176]">Product overview</p><h2 className="mt-1 text-lg font-bold text-[#24352a]">Recent products</h2></div><Link href="/owner/farm-profile" className="inline-flex items-center gap-1 text-xs font-bold text-[#245c3a]">Manage <ArrowUpRight size={13} /></Link></div>
        {data.products.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {data.products.map((product) => (
            <article key={product.id} className="flex items-center gap-3 rounded-lg border border-[#e5eae3] p-3">
              {product.imageId ? <img src={`/api/images/${product.imageId}`} alt="" className="size-14 rounded-lg object-cover" /> : <span className="grid size-14 place-items-center rounded-lg bg-[#e8f2e8] text-[#245c3a]"><Package size={18} /></span>}
              <div className="min-w-0"><p className="truncate text-sm font-bold text-[#24352a]">{product.name}</p><p className="mt-1 text-xs text-[#748176]">{rupee.format(product.price)} · Stock {product.stock}</p><p className="mt-1 text-[10px] font-bold uppercase text-[#3f8054]">{product.status.replaceAll('_', ' ')}</p></div>
            </article>
          ))}
        </div> : <EmptyInline message="No products are available in your live inventory." />}
      </section>
    </main>
  )
}

function MiniLineChart({ values }: { values: number[] }) {
  const width = 560
  const height = 180
  const max = Math.max(...values, 1)
  const points = values.map((value, index) => {
    const x = values.length === 1 ? width / 2 : (index / (values.length - 1)) * width
    const y = height - 18 - (value / max) * (height - 36)
    return `${x},${y}`
  }).join(' ')
  return <div className="mt-5 h-[180px] w-full overflow-hidden"><svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full" role="img" aria-label="Daily visitor line chart"><line x1="0" y1={height - 18} x2={width} y2={height - 18} stroke="#e5eae3" /><polyline points={points} fill="none" stroke="#245c3a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />{values.map((value, index) => { const x = values.length === 1 ? width / 2 : (index / (values.length - 1)) * width; const y = height - 18 - (value / max) * (height - 36); return <circle key={`${x}-${y}-${index}`} cx={x} cy={y} r="3" fill="#3f8054" /> })}</svg></div>
}

function StatusMetric({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-lg bg-[#f7f9f5] px-4 py-3"><p className="text-xs text-[#748176]">{label}</p><p className="mt-1 text-lg font-bold text-[#24352a]">{value}</p></div>
}

function QuickAction({ href, icon: Icon, label }: { href: string; icon: typeof Plus; label: string }) {
  return <Link href={href} className="flex min-h-12 items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/15"><Icon size={15} />{label}</Link>
}

function StatusPill({ status }: { status: string }) {
  const colors: Record<string, string> = { confirmed: 'bg-[#e8f2e8] text-[#245c3a]', checked_in: 'bg-[#edf4e6] text-[#3f8054]', cancelled: 'bg-red-50 text-red-700', pending_verification: 'bg-amber-50 text-amber-700' }
  return <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${colors[status] ?? 'bg-[#f7f9f5] text-[#748176]'}`}>{status.replaceAll('_', ' ')}</span>
}

function DataTable({ title, headers, empty, children }: { title: string; headers: string[]; empty: string; children: React.ReactNode }) {
  return <article className="min-w-0 rounded-xl border border-[#e5eae3] bg-white p-5"><h2 className="text-lg font-bold text-[#24352a]">{title}</h2><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-xs"><thead><tr className="border-b border-[#e5eae3] text-[#748176]">{headers.map((header) => <th key={header} className="px-4 py-3 font-semibold">{header}</th>)}</tr></thead><tbody className="divide-y divide-[#eef1ec] text-[#24352a]">{children}</tbody></table>{Array.isArray(children) && children.length === 0 && <p className="py-8 text-center text-sm text-[#748176]">{empty}</p>}</div></article>
}

function EmptyInline({ message }: { message: string }) {
  return <div className="mt-5 rounded-lg bg-[#f7f9f5] px-4 py-8 text-center text-sm text-[#748176]">{message}</div>
}

function EmptyPanel({ title, description }: { title: string; description: string }) {
  return <section className="mx-auto max-w-lg rounded-xl border border-[#e5eae3] bg-white p-8 text-center"><h1 className="font-editorial text-2xl text-[#24352a]">{title}</h1><p className="mt-3 text-sm leading-6 text-[#748176]">{description}</p><Link href="/login" className="mt-5 inline-flex rounded-lg bg-[#245c3a] px-5 py-3 text-sm font-semibold text-white">Return to login</Link></section>
}
