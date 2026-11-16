'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, Leaf, LockKeyhole } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Brand } from '@/components/site-header'

export function OwnerLogin() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/owners/session', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json() as { authenticated?: boolean }
        if (response.ok && result.authenticated) router.replace('/farmer/dashboard')
      })
      .catch(() => undefined)
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false)
      })
    return () => controller.abort()
  }, [router])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const values = new FormData(event.currentTarget)
    try {
      const response = await fetch('/api/owners/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: values.get('email'), password: values.get('password') }),
      })
      const result = await response.json() as { error?: string; authenticated?: boolean }
      if (!response.ok || result.authenticated !== true) {
        setError(result.error || 'Sign-in failed. Please try again.')
        return
      }
      router.replace('/farmer/dashboard')
      router.refresh()
    } catch {
      setError('Could not reach the sign-in service. Check the API connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="min-h-screen bg-cream">
      <header className="border-b border-forest/10 bg-white">
        <div className="mx-auto flex h-[76px] max-w-[1180px] items-center justify-between px-5 sm:px-8">
          <Brand />
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-forest hover:text-moss"><ArrowLeft size={16} /> Back to home</Link>
        </div>
      </header>
      <section className="mx-auto grid min-h-[calc(100vh-77px)] max-w-[1180px] items-center gap-8 px-5 py-10 sm:px-8 lg:grid-cols-[1fr_390px] lg:gap-16">
        <div className="hidden max-w-xl lg:block">
          <span className="grid size-14 place-items-center rounded-2xl bg-sage text-moss"><Leaf size={27} /></span>
          <p className="mt-8 text-[10px] font-bold uppercase tracking-[.2em] text-moss">ROOTQ farmer workspace</p>
          <h1 className="mt-4 font-editorial text-6xl leading-[1.05] tracking-[-.04em] text-forest">Your farm.<br />Your story.<br /><span className="text-moss">Your dashboard.</span></h1>
          <p className="mt-6 max-w-md text-base leading-7 text-ink/60">Approved farm owners can sign in to view their ROOTQ profile and manage their farm details.</p>
        </div>
        <form onSubmit={submit} className="rounded-[28px] border border-black/[.06] bg-white p-6 shadow-soft sm:p-9">
          <span className="grid size-12 place-items-center rounded-2xl bg-sage text-moss"><LockKeyhole size={22} /></span>
          <p className="mt-6 text-[10px] font-bold uppercase tracking-[.2em] text-moss">Approved farm owners</p>
          <h2 className="mt-2 font-editorial text-4xl text-forest">Welcome back.</h2>
          <p className="mt-3 text-sm leading-6 text-ink/55">Sign in after ROOTQ Admin approves your farm application.</p>
          <label className="mt-7 block"><span className="mb-2 block text-xs font-semibold text-ink/75">Email address</span><input name="email" type="email" autoComplete="username" required maxLength={254} className="min-h-12 w-full rounded-xl border border-forest/15 px-4 text-sm outline-none focus:border-moss" placeholder="you@example.com" /></label>
          <label className="mt-5 block"><span className="mb-2 block text-xs font-semibold text-ink/75">Password</span><input name="password" type="password" autoComplete="current-password" required maxLength={128} className="min-h-12 w-full rounded-xl border border-forest/15 px-4 text-sm outline-none focus:border-moss" placeholder="Your password" /></label>
          {error && <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-5 text-red-800" role="alert">{error}</p>}
          <button type="submit" disabled={busy || checking} className="mt-6 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white transition hover:bg-moss disabled:cursor-wait disabled:opacity-70">{checking ? 'Checking session…' : busy ? 'Signing in…' : 'Sign in to dashboard'} <ArrowRight size={16} /></button>
          <p className="mt-6 text-center text-sm text-ink/55">Haven’t registered your farm? <Link href="/register" className="font-semibold text-forest hover:text-moss">Apply to join</Link></p>
        </form>
      </section>
    </main>
  )
}
