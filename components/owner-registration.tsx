'use client'

import Link from 'next/link'
import { ArrowLeft, ArrowRight, CheckCircle2, Leaf, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Brand } from '@/components/site-header'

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
    <main className="min-h-screen bg-cream">
      <header className="border-b border-forest/10 bg-white">
        <div className="mx-auto flex h-[76px] max-w-[1180px] items-center justify-between px-5 sm:px-8">
          <Brand />
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-forest hover:text-moss"><ArrowLeft size={16} /> Back to home</Link>
        </div>
      </header>
      <section className="mx-auto grid max-w-[1180px] gap-8 px-5 py-10 sm:px-8 sm:py-14 lg:grid-cols-[1fr_300px] lg:gap-12">
        {registeredFarm ? (
          <div className="rounded-[28px] border border-forest/10 bg-white p-8 text-center shadow-soft sm:p-12">
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-sage text-moss"><CheckCircle2 size={26} /></span>
            <p className="mt-6 text-[10px] font-bold uppercase tracking-[.2em] text-moss">Application submitted</p>
            <h1 className="mt-3 font-editorial text-4xl text-forest">{registeredFarm} is on its way.</h1>
            <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-ink/60">Your farm details have been saved for ROOTQ review. The farm will only appear publicly after it is approved.</p>
            <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-ink/60">After ROOTQ Admin approves your application, sign in with the email and password you registered to open your farmer dashboard.</p>
            <Link href="/login" className="mt-7 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-forest px-6 text-sm font-semibold text-white hover:bg-moss">Go to farmer login <ArrowRight size={16} /></Link>
            <div><button onClick={() => setRegisteredFarm('')} className="mt-4 rounded-full border border-forest/15 px-5 py-3 text-sm font-semibold text-forest hover:bg-sage">Register another farm</button></div>
          </div>
        ) : (
          <form onSubmit={submit} className="rounded-[28px] border border-black/[.06] bg-white p-5 shadow-soft sm:p-8">
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-moss">For Kanthalloor growers</p>
            <h1 className="mt-3 font-editorial text-4xl leading-tight text-forest sm:text-5xl">Share your farm story.</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-ink/55">Send your details to ROOTQ for review. Only approved farms are shown to visitors.</p>

            <div className="mt-8 grid gap-5 sm:grid-cols-2">
              <Field label="Full name"><input name="ownerName" autoComplete="name" minLength={2} maxLength={80} required placeholder="Your full name" /></Field>
              <Field label="Phone number"><input name="phone" type="tel" autoComplete="tel" minLength={8} maxLength={20} required placeholder="+91 98765 43210" /></Field>
              <Field label="Email address"><input name="email" type="email" autoComplete="email" maxLength={254} required placeholder="you@example.com" /></Field>
              <Field label="Farm contact number"><input name="contactPhone" type="tel" minLength={8} maxLength={20} required placeholder="+91 98765 43210" /></Field>
              <Field label="Password"><input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} required placeholder="At least 10 characters" /></Field>
              <Field label="Confirm password"><input name="confirmPassword" type="password" autoComplete="new-password" minLength={10} maxLength={128} required placeholder="Enter your password again" /></Field>
            </div>

            <div className="my-8 border-t border-black/[.07]" />
            <h2 className="font-editorial text-2xl text-forest">About your farm</h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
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
              <div className="flex items-start gap-3 sm:col-span-2">
                <input name="acceptTerms" type="checkbox" required className="mt-1 size-4 accent-moss" />
                <span className="text-xs leading-5 text-ink/55">I confirm these details are accurate and authorize ROOTQ to review this farm application.</span>
              </div>
            </div>
            {error && <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
            <button disabled={busy} className="mt-6 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-forest px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-moss disabled:cursor-wait disabled:opacity-70 sm:w-auto">
              {busy ? 'Submitting securely…' : 'Submit farm for review'} <ArrowRight size={16} />
            </button>
            <p className="mt-4 flex items-start gap-2 text-[11px] leading-5 text-ink/45"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-moss" /> Your password is hashed before it is stored. New accounts remain pending until reviewed.</p>
          </form>
        )}

        <aside className="h-fit rounded-[26px] bg-forest p-6 text-white sm:p-7">
          <span className="grid size-12 place-items-center rounded-2xl bg-white/10 text-[#d3e2ca]"><Leaf size={23} /></span>
          <p className="mt-6 text-[10px] font-bold uppercase tracking-[.2em] text-[#c5d6b8]">A growing community</p>
          <h2 className="mt-3 font-editorial text-3xl leading-tight">Let visitors discover the real you.</h2>
          <p className="mt-4 text-sm leading-6 text-white/65">Share the crops you grow, the experiences you offer and the place you call home.</p>
          <div className="mt-7 border-t border-white/15 pt-5 text-xs leading-5 text-white/55">Listings are reviewed before they are visible. ROOTQ does not display farms that are still pending approval.</div>
        </aside>
      </section>
    </main>
  )
}

function Field({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`block ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="mb-2 block text-xs font-semibold text-ink/75">{label}</span>
      <span className="block [&_input]:min-h-12 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-forest/15 [&_input]:bg-white [&_input]:px-4 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none [&_input]:transition [&_input]:focus:border-moss [&_input]:focus:ring-2 [&_input]:focus:ring-moss/10 [&_input]:placeholder:text-ink/35 [&_select]:min-h-12 [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-forest/15 [&_select]:bg-white [&_select]:px-4 [&_select]:text-sm [&_select]:text-ink [&_select]:outline-none [&_select]:focus:border-moss [&_textarea]:min-h-24 [&_textarea]:w-full [&_textarea]:resize-y [&_textarea]:rounded-xl [&_textarea]:border [&_textarea]:border-forest/15 [&_textarea]:bg-white [&_textarea]:px-4 [&_textarea]:py-3 [&_textarea]:text-sm [&_textarea]:text-ink [&_textarea]:outline-none [&_textarea]:focus:border-moss [&_textarea]:placeholder:text-ink/35">
        {children}
      </span>
    </label>
  )
}
