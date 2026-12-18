'use client'

import Link from 'next/link'
import { ArrowLeft, LoaderCircle, Mail } from 'lucide-react'
import { useState } from 'react'
import { AuthShell } from '@/components/auth-shell'

export function ForgotPasswordForm() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  return (
    <AuthShell mode="login" eyebrow="Account recovery" title="Reset your access." description="Enter the registered email for your approved farm account.">
      <form onSubmit={async (event) => {
        event.preventDefault()
        setBusy(true)
        setError('')
        setMessage('')
        const email = String(new FormData(event.currentTarget).get('email') ?? '').trim()
        try {
          const response = await fetch('/api/owners/forgot-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email }),
          })
          const result = await response.json() as { error?: string; message?: string }
          if (!response.ok) throw new Error(result.error || 'Password reset could not be requested.')
          setMessage(result.message || 'Password reset request received.')
        } catch (requestError) {
          setError(requestError instanceof Error ? requestError.message : 'Password reset could not be requested.')
        } finally {
          setBusy(false)
        }
      }}>
        <Link href="/login" className="inline-flex items-center gap-2 text-xs font-semibold text-[#486730]"><ArrowLeft size={14} /> Back to login</Link>
        <div className="mt-6 grid size-11 place-items-center rounded-xl bg-[#e8f2e8] text-[#245c3a]"><Mail size={20} /></div>
        <h2 className="mt-4 font-editorial text-3xl text-[#24352a]">Forgot password?</h2>
        <p className="mt-2 text-sm leading-6 text-[#748176]">We’ll verify the integration status of password reset for this account.</p>
        <label className="mt-6 block">
          <span className="mb-2 block text-sm font-semibold text-[#24352a]">Email address</span>
          <input name="email" type="email" autoComplete="email" required maxLength={254} className="min-h-12 w-full rounded-lg border border-[#e5eae3] bg-[#f7f9f5] px-4 text-sm outline-none focus:border-[#3f8054] focus:ring-2 focus:ring-[#3f8054]/10" placeholder="you@example.com" />
        </label>
        {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
        {message && <p role="status" className="mt-4 rounded-lg border border-[#3f8054]/20 bg-[#e8f2e8] px-4 py-3 text-sm text-[#245c3a]">{message}</p>}
        <button type="submit" disabled={busy} className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#245c3a] px-5 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? <><LoaderCircle size={16} className="animate-spin" /> Checking…</> : 'Send reset link'}
        </button>
      </form>
    </AuthShell>
  )
}
