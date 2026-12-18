'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeft, Bell, LayoutDashboard, Leaf, LoaderCircle, LogOut, Package, Settings, TicketCheck, Tractor, Users, WalletCards } from 'lucide-react'

type Session = {
  authenticated: true
  role: 'owner' | 'manager'
  user: { name: string; email: string; farmName?: string }
  permissions: string[]
}

const navigation = [
  { href: '/dashboard', label: 'Dashboard', permission: null, icon: LayoutDashboard },
  { href: '/owner/farm-profile', label: 'Farm Management', permission: 'farm-profile', icon: Tractor },
  { href: '/owner/dashboard', label: 'Product Management', permission: null, icon: Package },
  { href: '/owner/dashboard', label: 'Visitor Management', permission: null, icon: Users },
  { href: '/owner/dashboard', label: 'Booking Management', permission: null, icon: TicketCheck },
  { href: '/owner/dashboard', label: 'Payment Management', permission: null, icon: WalletCards },
  { href: '/notifications', label: 'Notifications', permission: null, icon: Bell },
  { href: '/owner/settings', label: 'Settings', permission: 'settings', icon: Settings },
] as const

export function OwnerDashboardShell({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [session, setSession] = useState<Session | null>(null)
  const [error, setError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/owners/website-session', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json() as Session | { authenticated?: false; error?: string }
        if (response.status === 401) {
          router.replace('/login')
          return
        }
        if (!response.ok || !('authenticated' in result) || result.authenticated !== true) {
          throw new Error('error' in result ? result.error : 'Your dashboard session could not be verified.')
        }
        setSession(result)
      })
      .catch((sessionError: unknown) => {
        if (sessionError instanceof DOMException && sessionError.name === 'AbortError') return
        setError(sessionError instanceof Error ? sessionError.message : 'Your dashboard session could not be verified.')
      })
    return () => controller.abort()
  }, [router])

  async function logout() {
    setSigningOut(true)
    setError('')
    try {
      const endpoint = session?.role === 'manager' ? '/api/managers/logout' : '/api/owners/logout'
      const response = await fetch(endpoint, { method: 'POST' })
      if (!response.ok) throw new Error('Sign out could not be completed.')
      router.replace(session?.role === 'manager' ? '/manager-login' : '/login')
      router.refresh()
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : 'Sign out could not be completed.')
      setSigningOut(false)
    }
  }

  if (!session) return <main className="grid min-h-screen place-items-center bg-[#fbfaf6] px-5"><div className="max-w-md rounded-3xl border border-forest/10 bg-white p-8 text-center"><LoaderCircle className="mx-auto animate-spin text-moss" /><p className="mt-4 text-sm text-ink/60">{error || 'Checking your farm access…'}</p>{error && <Link href="/login" className="mt-4 inline-block text-sm font-semibold text-forest">Return to sign in</Link>}</div></main>

  const visibleNavigation = navigation.filter((item) => item.permission === null || session.permissions.includes(item.permission))

  return <div className="owner-admin-shell min-h-screen lg:grid lg:grid-cols-[268px_minmax(0,1fr)]">
    {menuOpen && <button type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-40 bg-[#2b1a1c]/35 lg:hidden" />}
    <aside className={`owner-admin-sidebar ${menuOpen ? 'owner-admin-sidebar-open' : ''}`}>
      <Link href="/" className="owner-admin-brand" onClick={() => setMenuOpen(false)}><span className="owner-admin-brand-mark"><Leaf size={18} /></span><span className="min-w-0"><span className="block truncate">{session.user.farmName || 'Kanthalloor Berries'}</span><small>{session.role} workspace</small></span></Link>
      <nav className="owner-admin-nav" aria-label="Farm management navigation">
        {visibleNavigation.map((item) => {
          const Icon = item.icon
          return <Link key={`${item.href}-${item.label}`} href={item.href} onClick={() => setMenuOpen(false)} aria-current={pathname === item.href ? 'page' : undefined} className={pathname === item.href ? 'owner-admin-nav-active' : ''}><Icon size={16} />{item.label}</Link>
        })}
      </nav>
      <div className="owner-admin-plan">
        <small>Farm owner plan</small>
        <b>ROOTQ Approved</b>
        <div className="flex items-center justify-between gap-3 border-t border-white/15 pt-3">
          <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{session.user.name}</p><p className="truncate text-[11px] text-white/70">{session.user.email}</p></div>
          <button type="button" onClick={() => void logout()} disabled={signingOut} aria-label="Sign out" className="grid size-9 shrink-0 place-items-center rounded-full border border-white/25 text-white disabled:opacity-50">{signingOut ? <LoaderCircle size={15} className="animate-spin" /> : <LogOut size={15} />}</button>
        </div>
      </div>
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-800">{error}</p>}
    </aside>
    <div className="min-w-0">
      <header className="owner-admin-mobilebar">
        <button type="button" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><span /><span /><span /></button>
        <span>{session.user.farmName || 'Kanthalloor Berries'}</span>
        <Link href="/notifications" aria-label="Notifications"><Bell size={18} /></Link>
      </header>
      <div className="owner-admin-main">{children}</div>
    </div>
  </div>
}
