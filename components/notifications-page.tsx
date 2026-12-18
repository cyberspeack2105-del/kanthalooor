'use client'

import { useEffect, useState } from 'react'
import { Bell, CheckCheck, CircleCheck, Info, TriangleAlert } from 'lucide-react'
import { readApiJson } from '@/lib/client-api'

type NotificationItem = {
  id: string
  title: string
  description: string
  type: 'info' | 'success' | 'warning'
  createdAt: string
  read: boolean
}

export function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/owners/notifications', { cache: 'no-store' })
      const result = await readApiJson<{ notifications?: NotificationItem[]; error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Notifications could not be loaded.')
      setItems(result.notifications ?? [])
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Notifications could not be loaded.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function markRead(id: string) {
    const response = await fetch(`/api/owners/notifications/${id}/read`, { method: 'PATCH' })
    if (response.ok) setItems((current) => current.map((item) => item.id === id ? { ...item, read: true } : item))
  }

  async function markAllRead() {
    const response = await fetch('/api/owners/notifications/read-all', { method: 'PATCH' })
    if (response.ok) setItems((current) => current.map((item) => ({ ...item, read: true })))
  }

  const unread = items.filter((item) => !item.read).length

  return <main>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#3f8054]">Inbox</p><h1 className="mt-2 font-editorial text-3xl text-[#24352a] sm:text-4xl">Notifications</h1><p className="mt-2 text-sm text-[#748176]">{unread ? `${unread} unread notification${unread === 1 ? '' : 's'}` : 'You are all caught up'}</p></div>
      <button type="button" disabled={unread === 0} onClick={() => void markAllRead()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#e5eae3] bg-white px-4 text-xs font-semibold text-[#245c3a] disabled:opacity-50"><CheckCheck size={15} /> Mark all as read</button>
    </div>
    {error && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
    {loading ? <div className="mt-6 grid min-h-48 place-items-center rounded-xl border border-[#e5eae3] bg-white text-sm text-[#748176]">Loading notifications…</div> : items.length === 0 ? <section className="mt-6 rounded-xl border border-[#e5eae3] bg-white p-10 text-center"><span className="mx-auto grid size-12 place-items-center rounded-lg bg-[#e8f2e8] text-[#245c3a]"><Bell size={21} /></span><h2 className="mt-4 text-base font-bold text-[#24352a]">No notifications yet</h2><p className="mt-2 text-sm text-[#748176]">Live notification generation is not connected by this module yet. This page will show account and farm activity when the notification integration is configured.</p></section> : <div className="mt-6 space-y-3">{items.map((item) => <NotificationRow key={item.id} item={item} onRead={() => void markRead(item.id)} />)}</div>}
  </main>
}

function NotificationRow({ item, onRead }: { item: NotificationItem; onRead: () => void }) {
  const Icon = item.type === 'success' ? CircleCheck : item.type === 'warning' ? TriangleAlert : Info
  const date = new Date(item.createdAt)
  return <article className={`flex items-start gap-4 rounded-xl border p-4 ${item.read ? 'border-[#e5eae3] bg-white' : 'border-[#3f8054]/25 bg-[#f7faf5]'}`}><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#e8f2e8] text-[#245c3a]"><Icon size={18} /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="text-sm font-bold text-[#24352a]">{item.title}</h2><p className="mt-1 text-sm leading-6 text-[#748176]">{item.description}</p></div>{!item.read && <button type="button" onClick={onRead} className="text-xs font-bold text-[#245c3a]">Mark as read</button>}</div><p className="mt-2 text-[11px] text-[#748176]">{Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString('en-IN')}</p></div></article>
}
