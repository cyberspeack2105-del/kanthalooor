'use client'

import Link from 'next/link'
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { AuthShell } from '@/components/auth-shell'

const categories = [
  'Strawberry Farm', 'Apple Farm', 'Orange Farm', 'Plum Farm', 'Peach Farm',
  'Gooseberry Farm', 'Vegetable Farm', 'Organic Farm', 'Mixed Crop Farm',
  'Other Agricultural Experience',
]

export function OwnerRegistration() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [registeredFarm, setRegisteredFarm] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setError('')
    if (values.get('password') !== values.get('confirmPassword')) {
      setError('The passwords do not match.')
      return
    }

    setBusy(true)
    try {
      const response = await fetch('/api/owners/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerName: values.get('ownerName'),
          email: values.get('email'),
          phone: values.get('phone'),
          password: values.get('password'),
          farmName: values.get('farmName'),
          farmCategory: values.get('farmCategory'),
          farmDescription: values.get('farmDescription'),
          farmAddress: values.get('farmAddress'),
          mapUrl: values.get('mapUrl'),
          latitude: values.get('latitude'),
          longitude: values.get('longitude'),
          contactPhone: values.get('contactPhone'),
          startingPrice: values.get('startingPrice'),
          photoUrls: String(values.get('photoUrls') ?? '').split(/\r?\n/).map((photo) => photo.trim()).filter(Boolean),
          availableCrops: String(values.get('availableCrops') ?? '').split(',').map((crop) => crop.trim()).filter(Boolean),
          experiences: String(values.get('experiences') ?? '').split(/\r?\n/).map((experience) => experience.trim()).filter(Boolean),
          acceptTerms: values.get('acceptTerms') === 'on',
        }),
      })
      const result = await response.json() as { error?: string; owner?: { farmName?: string } }
      if (!response.ok) {
        setError(result.error || 'Registration could not be completed. Please try again.')
        return
      }

      setRegisteredFarm(result.owner?.farmName || String(values.get('farmName')))
      form.reset()
    } catch {
      setError('Could not reach the registration service. Check that the API is running, then try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      mode="register"
      eyebrow="For Kanthalloor growers"
      title="Put your farm on the map."
      description="Create an owner account and submit your farm details for ROOTQ review. Approved listings can be discovered by visitors."
    >
      {registeredFarm ? (
        <div className="py-3 text-center sm:py-7">
          <span className="mx-auto grid size-12 place-items-center rounded-md bg-[#c9eea9] text-[#314e1b]"><CheckCircle2 size={22} /></span>
          <p className="mt-4 text-[8px] font-bold uppercase tracking-[.15em] text-[#486730]">Application submitted</p>
          <h2 className="mt-2 font-editorial text-2xl leading-tight text-[#042217] sm:text-3xl">{registeredFarm} is on its way.</h2>
          <p className="mx-auto mt-3 max-w-md text-[10px] leading-5 text-[#424844] sm:text-xs sm:leading-6">Your farm details have been saved for ROOTQ review. The farm will only appear publicly after it is approved.</p>
          <p className="mx-auto mt-2 max-w-md text-[10px] leading-5 text-[#424844] sm:text-xs sm:leading-6">After approval, sign in with the email and password you registered to open the farmer dashboard.</p>
          <Link href="/login" className="mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-[#042217] px-5 text-[10px] font-semibold text-white transition hover:bg-[#1b382b] sm:mt-6 sm:min-h-11 sm:text-xs">Go to farmer login <ArrowRight size={14} /></Link>
          <div><button type="button" onClick={() => setRegisteredFarm('')} className="mt-3 rounded-md border border-[#c2c8c2] px-4 py-2 text-[9px] font-semibold text-[#042217] transition hover:bg-[#f5f3ee]">Register another farm</button></div>
        </div>
      ) : (
        <form onSubmit={submit}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[8px] font-semibold uppercase tracking-[.14em] text-[#424844]">Farm owner application</span>
            <span className="inline-flex items-center gap-1 rounded bg-[#f0eee9] px-2 py-1 text-[8px] font-semibold text-[#486730]"><ShieldCheck size={11} /> Reviewed before listing</span>
          </div>
          <h2 className="mt-2 font-editorial text-2xl leading-tight text-[#042217] sm:text-3xl">Create your farm account</h2>
          <p className="mt-1 text-[9px] leading-5 text-[#424844] sm:text-[10px]">Share accurate owner and farm details. Fields marked required must be completed.</p>

          <div className="mt-5 flex items-center gap-2 border-b border-[#eae8e3] pb-2">
            <span className="grid size-6 place-items-center rounded-full bg-[#042217] text-[8px] font-bold text-white">01</span>
            <h3 className="text-[10px] font-bold text-[#042217] sm:text-xs">Owner account</h3>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:gap-4">
            <Field label="Full name"><input name="ownerName" autoComplete="name" minLength={2} maxLength={80} required placeholder="Your full name" /></Field>
            <Field label="Phone number"><input name="phone" type="tel" autoComplete="tel" minLength={8} maxLength={20} required placeholder="+91 98765 43210" /></Field>
            <Field label="Email address"><input name="email" type="email" autoComplete="email" maxLength={254} required placeholder="you@example.com" /></Field>
            <Field label="Farm contact number"><input name="contactPhone" type="tel" minLength={8} maxLength={20} required placeholder="+91 98765 43210" /></Field>
            <Field label="Password"><input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} required placeholder="At least 10 characters" /></Field>
            <Field label="Confirm password"><input name="confirmPassword" type="password" autoComplete="new-password" minLength={10} maxLength={128} required placeholder="Enter your password again" /></Field>
          </div>

          <div className="mt-5 flex items-center gap-2 border-b border-[#eae8e3] pb-2">
            <span className="grid size-6 place-items-center rounded-full bg-[#042217] text-[8px] font-bold text-white">02</span>
            <h3 className="text-[10px] font-bold text-[#042217] sm:text-xs">Farm profile</h3>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:gap-4">
            <Field label="Farm name"><input name="farmName" minLength={2} maxLength={100} required placeholder="Farm's registered name" /></Field>
            <Field label="Farm category">
              <select name="farmCategory" defaultValue="" required><option value="" disabled>Choose a category</option>{categories.map((category) => <option key={category}>{category}</option>)}</select>
            </Field>
            <Field label="Farm address" wide><textarea name="farmAddress" minLength={8} maxLength={500} required placeholder="Farm / road / village, Kanthalloor, Idukki, Kerala" /></Field>
            <Field label="Google Maps link" wide><input name="mapUrl" type="url" maxLength={2048} required placeholder="https://maps.google.com/…" /></Field>
            <Field label="Farm description" wide><textarea name="farmDescription" minLength={20} maxLength={2000} required placeholder="Tell visitors about your farm, crops and what makes it special." /></Field>
            <Field label="Available crops"><input name="availableCrops" placeholder="Strawberry, apple, vegetables" /></Field>
            <Field label="Starting ticket price (optional)"><input name="startingPrice" type="number" min="0" max="1000000" step="1" placeholder="Leave blank if not set" /></Field>
            <Field label="Experiences (one per line)" wide><textarea name="experiences" placeholder={'Guided farm tour\nSeasonal fruit picking'} /></Field>
            <Field label="Farm photo URLs (HTTPS, one per line)" wide><textarea name="photoUrls" placeholder="Use photos you own or are authorized to share." /></Field>
            <label className="flex items-start gap-2.5 rounded-md bg-[#f5f3ee] p-3 sm:col-span-2">
              <input name="acceptTerms" type="checkbox" required className="mt-0.5 size-3.5 shrink-0 accent-[#042217]" />
              <span className="text-[9px] leading-4 text-[#424844]">I confirm these details are accurate and authorize ROOTQ to review this farm application.</span>
            </label>
          </div>
          {error && <p className="mt-4 rounded-md border border-[#ba1a1a]/20 bg-[#ffdad6]/40 px-3 py-2.5 text-[10px] leading-5 text-[#93000a]" role="alert">{error}</p>}
          <button type="submit" disabled={busy} className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[#042217] px-5 text-[10px] font-semibold text-white transition hover:bg-[#1b382b] disabled:cursor-wait disabled:opacity-60 sm:mt-5 sm:min-h-12 sm:text-xs">
            {busy ? 'Submitting application…' : 'Submit farm for review'} <ArrowRight size={14} />
          </button>
          <p className="mt-3 flex items-start gap-1.5 text-[8px] leading-4 text-[#727974]"><ShieldCheck size={11} className="mt-0.5 shrink-0 text-[#486730]" /> New accounts remain pending until reviewed by ROOTQ Admin.</p>
        </form>
      )}
    </AuthShell>
  )
}

function Field({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`block ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="mb-1.5 block text-[9px] font-semibold text-[#042217] sm:text-[10px]">{label}</span>
      <span className="block [&_input]:min-h-10 [&_input]:w-full [&_input]:rounded-md [&_input]:border [&_input]:border-[#c2c8c2]/80 [&_input]:bg-[#f5f3ee]/60 [&_input]:px-3 [&_input]:text-[10px] [&_input]:text-[#042217] [&_input]:outline-none [&_input]:transition [&_input]:focus:border-[#486730] [&_input]:focus:bg-white [&_input]:focus:ring-2 [&_input]:focus:ring-[#486730]/10 [&_input]:placeholder:text-[#727974] [&_select]:min-h-10 [&_select]:w-full [&_select]:rounded-md [&_select]:border [&_select]:border-[#c2c8c2]/80 [&_select]:bg-[#f5f3ee]/60 [&_select]:px-3 [&_select]:text-[10px] [&_select]:text-[#042217] [&_select]:outline-none [&_select]:focus:border-[#486730] [&_textarea]:min-h-20 [&_textarea]:w-full [&_textarea]:resize-y [&_textarea]:rounded-md [&_textarea]:border [&_textarea]:border-[#c2c8c2]/80 [&_textarea]:bg-[#f5f3ee]/60 [&_textarea]:px-3 [&_textarea]:py-2.5 [&_textarea]:text-[10px] [&_textarea]:text-[#042217] [&_textarea]:outline-none [&_textarea]:focus:border-[#486730] [&_textarea]:placeholder:text-[#727974] sm:[&_input]:min-h-11 sm:[&_select]:min-h-11 sm:[&_textarea]:text-xs sm:[&_input]:text-xs sm:[&_select]:text-xs">
        {children}
      </span>
    </label>
  )
}
