'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, Copy, LoaderCircle, UserPlus, UserX } from 'lucide-react'
import { readApiJson } from '@/lib/client-api'

type Manager = {
  id: string
  name: string
  email: string
  permissions: string[]
  status: 'invited' | 'active' | 'revoked'
  createdAt: string
}

const permissionOptions = [
  ['farm-profile', 'Farm profile'],
  ['website-content', 'Website content'],
  ['gallery', 'Gallery'],
  ['activities', 'Activities'],
  ['seasons', 'Seasons'],
  ['facilities', 'Facilities'],
] as const

export function ManagerSettings() {
  const [managers, setManagers] = useState<Manager[]>([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [permissions, setPermissions] = useState<string[]>(['website-content'])
  const [invitationUrl, setInvitationUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function load(signal?: AbortSignal) {
    const response = await fetch('/api/owners/managers', { signal, cache: 'no-store' })
    const result = await readApiJson<{ managers?: Manager[]; error?: string }>(response)
    if (!response.ok) throw new Error(result.error || 'Manager list could not be loaded.')
    setManagers(result.managers ?? [])
  }

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal).catch((loadError: unknown) => {
      if (loadError instanceof DOMException && loadError.name === 'AbortError') return
      setError(loadError instanceof Error ? loadError.message : 'Manager list could not be loaded.')
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [])

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    setInvitationUrl('')
    try {
      const response = await fetch('/api/owners/managers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, permissions }),
      })
      const result = await readApiJson<{ invitationUrl?: string; error?: string }>(response)
      if (!response.ok || !result.invitationUrl) throw new Error(result.error || 'Manager invitation could not be created.')
      setInvitationUrl(result.invitationUrl)
      setName('')
      setEmail('')
      setPermissions(['website-content'])
      setMessage('Invitation created. Copy the one-time link and share it with the manager; it expires in 48 hours.')
      await load()
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : 'Manager invitation could not be created.')
    } finally {
      setBusy(false)
    }
  }

  async function revoke(manager: Manager) {
    if (!window.confirm(`Revoke access for ${manager.name}?`)) return
    setError('')
    setMessage('')
    try {
      const response = await fetch(`/api/owners/managers/${manager.id}`, { method: 'DELETE' })
      const result = await readApiJson<{ error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Manager access could not be revoked.')
      setManagers((current) => current.map((item) => item.id === manager.id ? { ...item, status: 'revoked' } : item))
      setMessage(`Access for ${manager.name} was revoked.`)
    } catch (revokeError) {
      setError(revokeError instanceof Error ? revokeError.message : 'Manager access could not be revoked.')
    }
  }

  async function copyInvitation() {
    try {
      await navigator.clipboard.writeText(invitationUrl)
      setMessage('Invitation link copied.')
    } catch {
      setError('Could not access the clipboard. Select and copy the invitation link manually.')
    }
  }

  function togglePermission(permission: string) {
    setPermissions((current) => current.includes(permission)
      ? current.filter((value) => value !== permission)
      : [...current, permission])
  }

  return <section className="space-y-7">
    <form onSubmit={invite} className="rounded-3xl border border-forest/10 bg-white p-5 shadow-sm sm:p-7">
      <div className="mb-5 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-mist text-forest"><UserPlus size={18} /></span><div><h2 className="font-editorial text-2xl text-forest">Invite a manager</h2><p className="mt-1 text-sm text-ink/55">A one-time link is generated for you to share; no invitation email is sent.</p></div></div>
      <div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-2 text-sm font-medium text-forest">Manager name<input required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className="min-h-11 rounded-xl border border-forest/15 px-3 font-normal" /></label><label className="grid gap-2 text-sm font-medium text-forest">Manager email<input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="min-h-11 rounded-xl border border-forest/15 px-3 font-normal" /></label></div>
      <fieldset className="mt-5"><legend className="text-sm font-semibold text-forest">Permitted sections</legend><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{permissionOptions.map(([value, label]) => <label key={value} className="flex items-center gap-2 rounded-xl border border-forest/10 p-3 text-sm text-ink/70"><input type="checkbox" checked={permissions.includes(value)} onChange={() => togglePermission(value)} />{label}</label>)}</div></fieldset>
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {message && <p role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-mist p-3 text-sm text-forest"><CheckCircle2 size={16} />{message}</p>}
      {invitationUrl && <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]"><input readOnly value={invitationUrl} aria-label="Manager invitation link" className="min-h-11 rounded-xl border border-forest/15 bg-[#f7f8f3] px-3 text-sm" /><button type="button" onClick={() => void copyInvitation()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-forest/15 px-4 text-sm font-semibold text-forest"><Copy size={15} />Copy link</button></div>}
      <button disabled={busy || permissions.length === 0} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <UserPlus size={16} />}{busy ? 'Creating invitation…' : 'Create invitation'}</button>
    </form>

    <section className="rounded-3xl border border-forest/10 bg-white p-5 shadow-sm sm:p-7">
      <h2 className="font-editorial text-2xl text-forest">Manager access</h2>
      {loading ? <p className="mt-4 flex items-center gap-2 text-sm text-ink/55"><LoaderCircle size={15} className="animate-spin" />Loading managers…</p> : managers.length ? <div className="mt-4 divide-y divide-forest/10">{managers.map((manager) => <div key={manager.id} className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"><div><p className="font-semibold text-forest">{manager.name} <span className="ml-2 rounded-full bg-mist px-2 py-1 text-[10px] capitalize">{manager.status}</span></p><p className="mt-1 text-sm text-ink/55">{manager.email}</p><p className="mt-1 text-xs text-ink/45">Access: {manager.permissions.map((permission) => permission.replace('-', ' ')).join(', ') || 'None'}</p></div>{manager.status !== 'revoked' && <button type="button" onClick={() => void revoke(manager)} className="inline-flex min-h-10 items-center gap-2 self-start rounded-full border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50"><UserX size={15} />Revoke access</button>}</div>)}</div> : <p className="mt-4 text-sm text-ink/55">No managers have been invited.</p>}
    </section>
  </section>
}
