'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { AuthShell } from '@/components/auth-shell'

export function OwnerLogin() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(true)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/owners/session', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json() as { authenticated?: boolean }
        if (response.ok && result.authenticated) router.replace('/dashboard')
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
        body: JSON.stringify({
          email: values.get('email'),
          password: values.get('password'),
          rememberMe: values.get('rememberMe') === 'on',
        }),
      })
      const result = await response.json() as { error?: string; authenticated?: boolean }
      if (!response.ok || result.authenticated !== true) {
        setError(result.error || 'Sign-in failed. Please try again.')
        return
      }
      router.replace('/dashboard')
      router.refresh()
    } catch {
      setError('Could not reach the sign-in service. Check the API connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      mode="login"
      eyebrow="Farmer workspace"
      title="Your farm, in one place."
      description="Sign in to manage your ROOTQ-approved farm profile, bookings, products and visitor activity."
    >
      <form onSubmit={submit}>
        <div className="flex items-center justify-between gap-3">
          <span className="grid size-10 place-items-center rounded-md bg-[#f0eee9] text-[#486730]"><LockKeyhole size={18} /></span>
          <span className="rounded bg-[#f0eee9] px-2 py-1 text-[8px] font-semibold uppercase tracking-wider text-[#486730]">Owner sign in</span>
        </div>
        <p className="mt-4 text-[8px] font-bold uppercase tracking-[.15em] text-[#486730]">Registered farm owners</p>
        <h2 className="mt-1 font-editorial text-3xl leading-tight text-[#042217] sm:text-4xl">Welcome back.</h2>
        <p className="mt-2 text-[10px] leading-5 text-[#424844] sm:text-xs sm:leading-6">Sign in after ROOTQ Admin approves your farm application.</p>

        <label className="mt-5 block sm:mt-7">
          <span className="mb-1.5 block text-[9px] font-semibold text-[#042217] sm:text-[10px]">Email address</span>
          <input name="email" type="email" autoComplete="username" required maxLength={254} className="min-h-11 w-full rounded-md border border-[#c2c8c2]/80 bg-[#f5f3ee]/60 px-3 text-xs text-[#042217] outline-none transition focus:border-[#486730] focus:bg-white focus:ring-2 focus:ring-[#486730]/10" placeholder="you@example.com" />
        </label>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-[9px] font-semibold text-[#042217] sm:text-[10px]">Password</span>
          <span className="relative block">
            <input name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required maxLength={128} className="min-h-11 w-full rounded-md border border-[#c2c8c2]/80 bg-[#f5f3ee]/60 px-3 pr-11 text-xs text-[#042217] outline-none transition focus:border-[#486730] focus:bg-white focus:ring-2 focus:ring-[#486730]/10" placeholder="Your password" />
            <button type="button" onClick={() => setShowPassword((current) => !current)} className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-[#727974] hover:bg-[#f0eee9]" aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </span>
        </label>
        <div className="mt-3 flex items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-[9px] text-[#424844]"><input name="rememberMe" type="checkbox" className="size-3.5 accent-[#245c3a]" /> Remember me</label>
          <Link href="/forgot-password" className="text-[9px] font-bold text-[#486730] hover:text-[#245c3a]">Forgot password?</Link>
        </div>
        {error && <p className="mt-4 rounded-md border border-[#ba1a1a]/20 bg-[#ffdad6]/40 px-3 py-2.5 text-[10px] leading-5 text-[#93000a]" role="alert">{error}</p>}
        <button type="submit" disabled={busy || checking} className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[#042217] px-4 text-[10px] font-semibold text-white transition hover:bg-[#1b382b] disabled:cursor-wait disabled:opacity-60 sm:mt-6 sm:min-h-12 sm:text-xs">
          {checking ? 'Checking session…' : busy ? 'Signing in…' : 'Sign in to dashboard'} <ArrowRight size={14} />
        </button>
        <p className="mt-4 text-center text-[9px] leading-5 text-[#727974]">Haven’t registered your farm? <Link href="/register" className="font-bold text-[#486730] hover:text-[#042217]">Apply to join</Link></p>
        <p className="mt-2 text-center text-[9px] text-[#727974]">Manager? <Link href="/manager-login" className="font-bold text-[#486730] hover:text-[#042217]">Manager sign in</Link></p>
      </form>
    </AuthShell>
  )
}
