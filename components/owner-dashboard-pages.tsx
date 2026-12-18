'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowUpRight, CalendarDays, Image, IndianRupee, Leaf, LoaderCircle, Package, ShoppingBag, Sprout, TicketCheck, Users } from 'lucide-react'
import { readApiJson } from '@/lib/client-api'
import { FarmerProfileEditor } from '@/components/farmer-profile-editor'
import { FarmWebsiteManager } from '@/components/farm-website-manager'
import { ManagerSettings } from '@/components/manager-settings'
import { FarmProductsManager } from '@/components/farm-products-manager'

type Counts = { gallery: number; activities: number; seasons: number; facilities: number }

export function OwnerOverview() {
  const [counts, setCounts] = useState<Counts | null>(null)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState<{
    summary: { totalVisitors: number; todayVisitors: number; totalBookings: number; totalProducts: number; totalRevenue: number; cashRevenue: number; upiRevenue: number; unreadNotifications: number }
    bookings: { total: number; pending: number; confirmed: number; completed: number }
  } | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      fetch('/api/owners/website-content', { signal: controller.signal, cache: 'no-store' }),
      fetch('/api/owners/dashboard/summary', { signal: controller.signal, cache: 'no-store' }),
    ])
      .then(async ([websiteResponse, summaryResponse]) => {
        const website = await readApiJson<{ content?: { gallery: unknown[]; activities: unknown[]; seasons: unknown[]; facilities: unknown[] }; error?: string }>(websiteResponse)
        const liveSummary = await readApiJson<typeof summary & { error?: string }>(summaryResponse)
        if (!websiteResponse.ok || !website.content) throw new Error(website.error || 'Website content could not be loaded.')
        if (!summaryResponse.ok || !liveSummary) throw new Error(liveSummary.error || 'Dashboard data could not be loaded.')
        setCounts({ gallery: website.content.gallery.length, activities: website.content.activities.length, seasons: website.content.seasons.length, facilities: website.content.facilities.length })
        setSummary(liveSummary)
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return
        setError(loadError instanceof Error ? loadError.message : 'Website content could not be loaded.')
      })
    return () => controller.abort()
  }, [])
  const rupee = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
  const cards = [
    { label: 'Total products', value: summary?.summary.totalProducts, icon: Package },
    { label: 'Total orders', value: summary?.bookings.total, icon: ShoppingBag },
    { label: 'Pending bookings', value: summary?.bookings.pending, icon: CalendarDays },
    { label: 'Total visitors', value: summary?.summary.totalVisitors, icon: Users },
  ]
  const sales = [
    { label: 'Total sales', value: rupee.format(summary?.summary.totalRevenue ?? 0) },
    { label: 'Cash payments', value: rupee.format(summary?.summary.cashRevenue ?? 0) },
    { label: 'UPI payments', value: rupee.format(summary?.summary.upiRevenue ?? 0) },
  ]
  return <main>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-[11px] font-bold uppercase tracking-[.18em] text-[#e3202f]">Live farm overview</p><h1 className="mt-2 text-3xl font-bold text-[#7a0f1b] sm:text-4xl">Welcome back</h1><p className="mt-2 text-sm text-[#6c4c50]">Manage products, bookings and farm information.</p></div>
      <div className="flex gap-2"><Link href="/owner/farm-profile" className="owner-admin-btn">Manage farm</Link><Link href="/owner/dashboard" className="owner-admin-btn owner-admin-btn-primary">Add product</Link></div>
    </div>
    {error && <p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(({ label, value, icon: Icon }) => <article key={label} className="owner-admin-card p-4"><span className="grid size-9 place-items-center rounded-xl bg-[#ffe9ea] text-[#e3202f]"><Icon size={17} /></span><p className="mt-4 text-xs font-semibold text-[#6d4e52]">{label}</p><p className="mt-1 text-2xl font-bold text-[#7a0f1b]">{value === undefined ? <LoaderCircle size={18} className="animate-spin" /> : value}</p></article>)}</div>
    <section className="mt-5 grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
      <article className="owner-admin-panel p-5"><h2 className="text-lg font-bold">Sales overview</h2><div className="mt-4 grid gap-3 sm:grid-cols-3">{sales.map((item) => <div key={item.label} className="rounded-2xl bg-[#fff9f9] px-4 py-4"><p className="text-xs text-[#6d4e52]">{item.label}</p><p className="mt-2 text-lg font-bold text-[#7a0f1b]">{item.value}</p></div>)}</div></article>
      <article className="owner-admin-panel p-5"><h2 className="text-lg font-bold">Booking status</h2><div className="mt-4 grid grid-cols-2 gap-3"><StatusMetric label="Pending" value={summary?.bookings.pending ?? 0} /><StatusMetric label="Confirmed" value={summary?.bookings.confirmed ?? 0} /><StatusMetric label="Completed" value={summary?.bookings.completed ?? 0} /><StatusMetric label="Total" value={summary?.bookings.total ?? 0} /></div></article>
    </section>
    <section className="mt-5 grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
      <article className="owner-admin-panel p-5"><h2 className="text-lg font-bold">Website content</h2><div className="mt-4 grid gap-3 sm:grid-cols-2"><OwnerContentLink label="Gallery" value={counts?.gallery} href="/owner/gallery" /><OwnerContentLink label="Activities" value={counts?.activities} href="/owner/activities" /><OwnerContentLink label="Seasons" value={counts?.seasons} href="/owner/seasons" /><OwnerContentLink label="Facilities" value={counts?.facilities} href="/owner/facilities" /></div></article>
      <article className="rounded-[26px] rounded-br-[56px] bg-[#7a0f1b] p-5 text-white"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-white/70">Quick actions</p><div className="mt-4 grid grid-cols-2 gap-2"><Link href="/owner/dashboard" className="owner-admin-quick">Add product</Link><Link href="/owner/farm-profile" className="owner-admin-quick">Manage website</Link><Link href="/notifications" className="owner-admin-quick">Notifications</Link><Link href="/owner/settings" className="owner-admin-quick">Settings</Link></div></article>
    </section>
  </main>
}

function StatusMetric({ label, value }: { label: string; value: number }) {
  return <div className="rounded-2xl bg-[#fff9f9] px-4 py-3"><p className="text-xs text-[#6d4e52]">{label}</p><p className="mt-1 text-lg font-bold text-[#7a0f1b]">{value}</p></div>
}

function OwnerContentLink({ label, value, href }: { label: string; value: number | undefined; href: string }) {
  return <Link href={href} className="flex items-center justify-between rounded-2xl border border-[#f3d6d9] px-4 py-3 text-sm font-semibold text-[#7a0f1b] transition hover:bg-[#fff9f9]"><span>{label}</span><span className="grid size-7 place-items-center rounded-full bg-[#ffe9ea] text-xs text-[#e3202f]">{value === undefined ? '…' : value}</span></Link>
}

export function OwnerProductManagement() {
  return <main><PageTitle title="Product Management" description="Add farm products, update stock and prices, and manage product categories for the public Farm Shop."><FarmProductsManager /></PageTitle></main>
}

export function OwnerFarmProfile() {
  return <PageTitle title="Farm Profile" description="Keep the public farm identity, location, berry varieties and cultivation details accurate." ><div className="space-y-6"><FarmerProfileEditor /><FarmWebsiteManager section="farm-profile" /></div></PageTitle>
}

export function OwnerContentPage({ section }: { section: 'website' | 'gallery' | 'activities' | 'seasons' | 'facilities' }) {
  const title = {
    website: 'Website Content',
    gallery: 'Farm Gallery',
    activities: 'Farm Activities',
    seasons: 'Seasonal Information',
    facilities: 'Farm Facilities',
  }[section]
  const description = {
    website: 'Edit the homepage, farm story, cultivation information and visitor contact details.',
    gallery: 'Organize farm images and videos, choose categories and publish only approved items.',
    activities: 'Configure the activities actually offered by your farm.',
    seasons: 'Maintain berry-season dates, product availability and announcements.',
    facilities: 'List the amenities available to visitors. Enable only facilities provided on site.',
  }[section]
  return <PageTitle title={title} description={description}><FarmWebsiteManager section={section} /></PageTitle>
}

export function OwnerSettingsPage() {
  return <PageTitle title="Settings" description="Invite farm managers and choose which areas they can manage. Only the Owner can change these permissions."><ManagerSettings /></PageTitle>
}

function PageTitle({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <main><p className="text-xs font-bold uppercase tracking-[.2em] text-moss">Farm management</p><h1 className="mt-2 font-editorial text-4xl text-forest">{title}</h1><p className="mb-7 mt-3 max-w-2xl text-sm leading-6 text-ink/60">{description}</p>{children}</main>
}
