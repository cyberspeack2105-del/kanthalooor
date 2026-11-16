'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, BarChart3, Check, CheckCircle2, ClipboardList, Leaf, LogOut, ShieldCheck, X } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Brand } from '@/components/site-header'
import { AdminOpsBoard } from '@/components/admin-ops-board'

type AdminOwner = {
  id: string
  name: string
  email: string
  phone: string
  farmName: string
  category: string
  address: string
  status: 'pending_review' | 'active' | 'rejected'
  registeredAt: string
}

export function AdminReview() {
  const router = useRouter()
  const [authenticated, setAuthenticated] = useState(false)
  const [checking, setChecking] = useState(true)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [owners, setOwners] = useState<AdminOwner[]>([])
  const [filter, setFilter] = useState<'all' | 'pending_review' | 'active' | 'rejected'>('pending_review')
  const [adminView, setAdminView] = useState<'applications' | 'operations'>('applications')

  const loadOwners = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch('/api/admin/owners', { signal, cache: 'no-store' })
    const result = await response.json() as { owners?: AdminOwner[]; error?: string }
    if (response.status === 401) {
      setAuthenticated(false)
      return
    }
    if (!response.ok) throw new Error(result.error || 'Could not load farm applications.')
    setOwners(result.owners ?? [])
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/admin/session', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json() as { authenticated?: boolean; username?: string }
        if (response.ok && result.authenticated) {
          setAuthenticated(true)
          setUsername(result.username ?? '')
          await loadOwners(controller.signal)
        }
      })
      .catch((sessionError: unknown) => {
        if (sessionError instanceof DOMException && sessionError.name === 'AbortError') return
        setError('Could not reach the ROOTQ admin service.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false)
      })
    return () => controller.abort()
  }, [loadOwners])

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const values = new FormData(event.currentTarget)
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: values.get('username'), password: values.get('password') }),
      })
      const result = await response.json() as { authenticated?: boolean; username?: string; error?: string }
      if (!response.ok || !result.authenticated) {
        setError(result.error || 'Administrator sign-in failed.')
        return
      }
      setAuthenticated(true)
      setUsername(result.username ?? String(values.get('username')))
      setPassword('')
      await loadOwners()
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Administrator sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  const review = async (owner: AdminOwner, status: 'active' | 'rejected') => {
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/admin/owners/${owner.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Review action failed.')
      await loadOwners()
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'Review action failed.')
    } finally {
      setBusy(false)
    }
  }

  const signOut = async () => {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/admin/logout', { method: 'POST' })
      if (!response.ok) throw new Error('Could not sign out. Please try again.')
      setAuthenticated(false)
      setOwners([])
      setPassword('')
      setAdminView('applications')
      router.refresh()
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : 'Could not sign out.')
    } finally {
      setBusy(false)
    }
  }

  const visibleOwners = filter === 'all' ? owners : owners.filter((owner) => owner.status === filter)

  return (
    <main className="min-h-screen bg-cream">
      <header className="border-b border-forest/10 bg-white">
        <div className="mx-auto flex h-[76px] max-w-[1320px] items-center justify-between px-5 sm:px-8 lg:px-12">
          <Brand />
          <div className="flex items-center gap-3">
            {authenticated && <span className="hidden text-xs text-ink/50 sm:inline">Signed in as <strong className="text-forest">{username}</strong></span>}
            {authenticated && <button onClick={() => void signOut()} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-forest/15 px-4 text-xs font-semibold text-forest hover:bg-sage"><LogOut size={14} />Sign out</button>}
            <Link href="/" className="hidden items-center gap-2 text-sm text-forest hover:text-moss sm:inline-flex"><ArrowLeft size={15} /> Website</Link>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-[1320px] px-5 py-10 sm:px-8 sm:py-14 lg:px-12">
        {!authenticated ? (
          <div className="mx-auto max-w-[440px] rounded-[28px] border border-black/[.06] bg-white p-6 shadow-soft sm:p-9">
            <span className="grid size-12 place-items-center rounded-2xl bg-sage text-moss"><ShieldCheck size={23} /></span>
            <p className="mt-6 text-[10px] font-bold uppercase tracking-[.2em] text-moss">Protected ROOTQ area</p>
            <h1 className="mt-2 font-editorial text-4xl text-forest">Farm applications.</h1>
            <p className="mt-3 text-sm leading-6 text-ink/55">Sign in as ROOTQ Admin to review and approve farm owners.</p>
            <form onSubmit={signIn} className="mt-7 space-y-5">
              <label className="block"><span className="mb-2 block text-xs font-semibold text-ink/75">Username</span><input name="username" required maxLength={100} autoComplete="username" className="min-h-12 w-full rounded-xl border border-forest/15 px-4 text-sm outline-none focus:border-moss" value={username} onChange={(event) => setUsername(event.target.value)} /></label>
              <label className="block"><span className="mb-2 block text-xs font-semibold text-ink/75">Password</span><input name="password" type="password" required maxLength={128} autoComplete="current-password" className="min-h-12 w-full rounded-xl border border-forest/15 px-4 text-sm outline-none focus:border-moss" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
              {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
              <button disabled={busy || checking} className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-forest text-sm font-semibold text-white hover:bg-moss disabled:opacity-60">{checking ? 'Checking session…' : busy ? 'Signing in…' : 'Sign in to review farms'} <CheckCircle2 size={16} /></button>
            </form>
          </div>
        ) : (
          <>
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div><p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-moss"><ShieldCheck size={14} /> ROOTQ administrator</p><h1 className="mt-3 font-editorial text-4xl text-forest sm:text-5xl">Farm approvals</h1><p className="mt-3 text-sm text-ink/55">Review real owner applications. Approving a farm enables that owner’s dashboard login and public listing.</p></div>
              <button onClick={() => void loadOwners().catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : 'Could not load farms.'))} className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-full border border-forest/15 bg-white px-4 text-xs font-semibold text-forest hover:bg-sage sm:self-auto"><Leaf size={14} /> Refresh applications</button>
            </div>
            {error && <p className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
            <div className="mt-8 flex flex-wrap gap-2 border-b border-forest/10 pb-3">
              <button onClick={() => setAdminView('applications')} className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-xs font-semibold ${adminView === 'applications' ? 'bg-forest text-white' : 'border border-forest/10 bg-white text-forest'}`}><ClipboardList size={14} /> Farms & approvals</button>
              <button onClick={() => setAdminView('operations')} className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-xs font-semibold ${adminView === 'operations' ? 'bg-forest text-white' : 'border border-forest/10 bg-white text-forest'}`}><BarChart3 size={14} /> Analytics & products</button>
            </div>
            {adminView === 'applications' ? <>
            <div className="mt-5 flex flex-wrap gap-2">
              {(['pending_review', 'active', 'rejected', 'all'] as const).map((value) => <button key={value} onClick={() => setFilter(value)} className={`rounded-full px-4 py-2.5 text-xs font-semibold transition ${filter === value ? 'bg-forest text-white' : 'border border-forest/10 bg-white text-forest hover:bg-sage'}`}>{value === 'all' ? 'All applications' : value === 'pending_review' ? `Pending review (${owners.filter((owner) => owner.status === 'pending_review').length})` : value === 'active' ? 'Approved' : 'Rejected'}</button>)}
            </div>
            {visibleOwners.length ? (
              <div className="mt-5 grid gap-4 lg:grid-cols-2">
                {visibleOwners.map((owner) => <article key={owner.id} className="rounded-[24px] border border-black/[.06] bg-white p-5 shadow-[0_12px_42px_rgba(27,55,37,.045)] sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div><span className={`rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.1em] ${owner.status === 'active' ? 'bg-green-50 text-green-800' : owner.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>{owner.status === 'pending_review' ? 'Pending review' : owner.status === 'active' ? 'Approved' : 'Rejected'}</span><h2 className="mt-4 font-editorial text-2xl text-forest">{owner.farmName}</h2><p className="mt-1 text-sm text-ink/55">{owner.category}</p></div>
                    <span className="text-right text-[11px] leading-5 text-ink/40">{new Date(owner.registeredAt).toLocaleDateString('en-IN')}</span>
                  </div>
                  <dl className="mt-5 grid gap-3 border-t border-black/[.06] pt-4 sm:grid-cols-2">
                    <Info label="Farm owner" value={owner.name} /><Info label="Email" value={owner.email} /><Info label="Phone" value={owner.phone} /><Info label="Address" value={owner.address} />
                  </dl>
                  {owner.status === 'pending_review' && <div className="mt-5 flex flex-wrap gap-2 border-t border-black/[.06] pt-4">
                    <button disabled={busy} onClick={() => void review(owner, 'active')} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-forest px-4 text-xs font-semibold text-white hover:bg-moss disabled:opacity-50"><Check size={15} /> Approve farm</button>
                    <button disabled={busy} onClick={() => void review(owner, 'rejected')} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-red-200 px-4 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"><X size={15} /> Reject</button>
                  </div>}
                </article>)}
              </div>
            ) : (
              <div className="mt-5 rounded-[26px] border border-forest/10 bg-white px-6 py-14 text-center">
                <span className="mx-auto grid size-12 place-items-center rounded-full bg-sage text-moss"><Leaf size={21} /></span>
                <h2 className="mt-4 font-editorial text-2xl text-forest">{filter === 'pending_review' ? 'No farms waiting for review.' : 'No applications in this view.'}</h2>
                <p className="mt-2 text-sm text-ink/50">New registrations will appear here after they are submitted.</p>
              </div>
            )}
            </> : <AdminOpsBoard />}
          </>
        )}
      </section>
    </main>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><dt className="text-[10px] font-bold uppercase tracking-[.12em] text-ink/40">{label}</dt><dd className="mt-1 break-words text-sm leading-5 text-ink/75">{value}</dd></div>
}
