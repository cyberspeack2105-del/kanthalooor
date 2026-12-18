'use client'

import { useState, type FormEvent } from 'react'
import { LoaderCircle, Send } from 'lucide-react'
import { readApiJson } from '@/lib/client-api'

export function FarmContactForm() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setSuccess(false)
    const form = event.currentTarget
    const payload = Object.fromEntries(new FormData(form).entries())
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await readApiJson<{ error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Your enquiry could not be sent.')
      form.reset()
      setSuccess(true)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Your enquiry could not be sent.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 rounded-3xl border border-forest/10 bg-white p-6 shadow-sm sm:p-8">
      <label className="grid gap-2 text-sm font-medium text-forest">Name<input required name="name" minLength={2} maxLength={100} autoComplete="name" className="min-h-12 rounded-xl border border-forest/15 px-4 font-normal" /></label>
      <label className="grid gap-2 text-sm font-medium text-forest">Email<input required type="email" name="email" maxLength={254} autoComplete="email" className="min-h-12 rounded-xl border border-forest/15 px-4 font-normal" /></label>
      <label className="grid gap-2 text-sm font-medium text-forest">Phone (optional)<input name="phone" type="tel" maxLength={20} autoComplete="tel" className="min-h-12 rounded-xl border border-forest/15 px-4 font-normal" /></label>
      <label className="grid gap-2 text-sm font-medium text-forest">Message<textarea required name="message" minLength={10} maxLength={2000} rows={5} className="rounded-xl border border-forest/15 px-4 py-3 font-normal" /></label>
      <label className="hidden" aria-hidden="true">Company<input name="company" tabIndex={-1} autoComplete="off" /></label>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      {success && <p role="status" className="rounded-xl bg-mist px-4 py-3 text-sm text-forest">Your enquiry has been received.</p>}
      <button disabled={busy} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-forest px-6 text-sm font-semibold text-white hover:bg-moss disabled:opacity-60">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={16} />}{busy ? 'Sending…' : 'Send enquiry'}</button>
    </form>
  )
}
