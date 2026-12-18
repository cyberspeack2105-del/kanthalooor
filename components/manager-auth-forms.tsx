'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { ArrowRight, LoaderCircle, LockKeyhole } from 'lucide-react'
import { AuthShell } from '@/components/auth-shell'
import { readApiJson } from '@/lib/client-api'

export function ManagerLoginForm() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const values = new FormData(event.currentTarget)
    try {
      const response = await fetch('/api/managers/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: values.get('email'), password: values.get('password') }),
      })
      const result = await readApiJson<{ authenticated?: boolean; error?: string }>(response)
      if (!response.ok || result.authenticated !== true) throw new Error(result.error || 'Sign-in failed.')
      router.replace('/owner/dashboard')
      router.refresh()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Manager sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  return <AuthShell mode="login" eyebrow="Farm manager" title="Manage your assigned farm areas." description="Sign in with the email address used for your farm invitation.">
    <form onSubmit={submit} className="space-y-4">
      <span className="grid size-10 place-items-center rounded-xl bg-mist text-forest"><LockKeyhole size={18} /></span>
      <label className="grid gap-2 text-sm font-semibold text-forest">Email<input required type="email" name="email" autoComplete="username" maxLength={254} className="min-h-11 rounded-xl border border-forest/15 px-3 font-normal" /></label>
      <label className="grid gap-2 text-sm font-semibold text-forest">Password<input required type="password" name="password" autoComplete="current-password" maxLength={128} className="min-h-11 rounded-xl border border-forest/15 px-3 font-normal" /></label>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <button disabled={busy} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin" /> : null}{busy ? 'Signing in…' : 'Manager sign in'} <ArrowRight size={15} /></button>
      <p className="text-center text-sm text-ink/55">Farm owner? <Link href="/login" className="font-semibold text-forest">Owner sign in</Link></p>
    </form>
  </AuthShell>
}

export function ManagerInviteForm({ token }: { token: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const form = event.currentTarget
    const values = new FormData(form)
    const password = String(values.get('password') ?? '')
    const confirmation = String(values.get('confirmation') ?? '')
    if (password !== confirmation) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const response = await fetch('/api/managers/invitations/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      })
      const result = await readApiJson<{ activated?: boolean; error?: string }>(response)
      if (!response.ok || result.activated !== true) throw new Error(result.error || 'Invitation could not be accepted.')
      router.replace('/manager-login?activated=1')
    } catch (activationError) {
      setError(activationError instanceof Error ? activationError.message : 'Invitation could not be accepted.')
    } finally {
      setBusy(false)
    }
  }

  return <AuthShell mode="register" eyebrow="Manager invitation" title="Set up your farm access." description="Choose a strong password to activate the invitation.">
    <form onSubmit={submit} className="space-y-4">
      <label className="grid gap-2 text-sm font-semibold text-forest">Password<input required type="password" name="password" minLength={12} maxLength={128} autoComplete="new-password" className="min-h-11 rounded-xl border border-forest/15 px-3 font-normal" /></label>
      <label className="grid gap-2 text-sm font-semibold text-forest">Confirm password<input required type="password" name="confirmation" minLength={12} maxLength={128} autoComplete="new-password" className="min-h-11 rounded-xl border border-forest/15 px-3 font-normal" /></label>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <button disabled={busy} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white disabled:opacity-50">{busy && <LoaderCircle size={16} className="animate-spin" />}{busy ? 'Activating…' : 'Activate manager account'}</button>
    </form>
  </AuthShell>
}
