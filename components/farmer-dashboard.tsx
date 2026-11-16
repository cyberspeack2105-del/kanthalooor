'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, CalendarDays, CheckCircle2, Leaf, LogOut, MapPin, Sprout } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Brand } from '@/components/site-header'
import { FarmEntryScanner } from '@/components/farm-entry-scanner'
import { FarmerAnalytics } from '@/components/farmer-analytics'
import { FarmerProfileEditor } from '@/components/farmer-profile-editor'
import { FarmProductsManager } from '@/components/farm-products-manager'

type OwnerSession = {
  authenticated: true
  owner: {
    name: string
    email: string
    farm: {
      name: string
      category: string
      description: string
      address: string
      mapUrl: string
      startingPrice: number | null
      photos: string[]
      crops: string[]
      experiences: string[]
    }
  }
}

type BookingSettings = {
  adultPrice: number | string
  childPrice: number | string
  upiId: string
  openDays: number[]
  openTime: string
  closeTime: string
  slotDurationMinutes: number
  slotCapacity: number
  farmId?: string
  imageCount?: number
}

const weekDays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const initialBookingSettings: BookingSettings = {
  adultPrice: '',
  childPrice: '',
  upiId: '',
  openDays: [],
  openTime: '',
  closeTime: '',
  slotDurationMinutes: 60,
  slotCapacity: 20,
}

export function FarmerDashboard() {
  const router = useRouter()
  const [session, setSession] = useState<OwnerSession | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [settings, setSettings] = useState(initialBookingSettings)
  const [settingsLoading, setSettingsLoading] = useState(false)
  const [settingsBusy, setSettingsBusy] = useState(false)
  const [settingsError, setSettingsError] = useState('')
  const [settingsSaved, setSettingsSaved] = useState(false)
  const [farmImage, setFarmImage] = useState<File | null>(null)
  const [farmImageAlt, setFarmImageAlt] = useState('')
  const [imageBusy, setImageBusy] = useState(false)
  const [imageMessage, setImageMessage] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/owners/session', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json() as OwnerSession | { error?: string }
        if (response.status === 401) {
          router.replace('/login')
          return
        }
        if (!response.ok || !('authenticated' in result) || result.authenticated !== true) {
          throw new Error('error' in result ? result.error : 'Could not verify your approved farmer account.')
        }
        setSession(result)
      })
      .catch((sessionError: unknown) => {
        if (sessionError instanceof DOMException && sessionError.name === 'AbortError') return
        setError(sessionError instanceof Error ? sessionError.message : 'Could not load your farmer dashboard.')
      })
    return () => controller.abort()
  }, [router])

  useEffect(() => {
    if (!session) return
    const controller = new AbortController()
    setSettingsLoading(true)
    fetch('/api/owners/booking-setup', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json() as { settings?: BookingSettings; error?: string }
        if (!response.ok || !result.settings) throw new Error(result.error || 'Booking setup could not be loaded.')
        setSettings({ ...initialBookingSettings, ...result.settings })
      })
      .catch((settingsLoadError: unknown) => {
        if (settingsLoadError instanceof DOMException && settingsLoadError.name === 'AbortError') return
        setSettingsError(settingsLoadError instanceof Error ? settingsLoadError.message : 'Booking setup could not be loaded.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setSettingsLoading(false)
      })
    return () => controller.abort()
  }, [session])

  const logout = async () => {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/owners/logout', { method: 'POST' })
      if (!response.ok) throw new Error('Could not sign out. Please try again.')
      router.replace('/login')
      router.refresh()
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : 'Could not sign out.')
    } finally {
      setBusy(false)
    }
  }

  const saveBookingSettings = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSettingsBusy(true)
    setSettingsError('')
    setSettingsSaved(false)
    try {
      const response = await fetch('/api/owners/booking-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Booking settings could not be saved.')
      setSettingsSaved(true)
    } catch (saveError) {
      setSettingsError(saveError instanceof Error ? saveError.message : 'Booking settings could not be saved.')
    } finally {
      setSettingsBusy(false)
    }
  }

  const toggleOpenDay = (day: number) => {
    setSettings((current) => ({
      ...current,
      openDays: current.openDays.includes(day)
        ? current.openDays.filter((value) => value !== day)
        : [...current.openDays, day],
    }))
  }

  const uploadFarmImage = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!farmImage || !settings.farmId) {
      setImageMessage('Choose an image to upload.')
      return
    }
    if (farmImage.size > 5 * 1024 * 1024) {
      setImageMessage('Farm photos must be 5 MB or smaller.')
      return
    }
    setImageBusy(true)
    setImageMessage('')
    try {
      const response = await fetch(`/api/farms/${settings.farmId}/images`, {
        method: 'POST',
        headers: {
          'Content-Type': farmImage.type,
          'X-Image-Alt': farmImageAlt,
        },
        body: farmImage,
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Farm photo could not be uploaded.')
      setSettings((current) => ({ ...current, imageCount: (current.imageCount ?? 0) + 1 }))
      setFarmImage(null)
      setFarmImageAlt('')
      setImageMessage('Photo saved securely to the ROOTQ image database.')
    } catch (uploadError) {
      setImageMessage(uploadError instanceof Error ? uploadError.message : 'Farm photo could not be uploaded.')
    } finally {
      setImageBusy(false)
    }
  }

  if (!session) {
    return <main className="grid min-h-screen place-items-center bg-cream px-5"><div className="rounded-2xl bg-white px-8 py-7 text-center shadow-soft"><span className="mx-auto grid size-11 place-items-center rounded-full bg-sage text-moss"><Leaf size={20} /></span><p className="mt-4 text-sm text-ink/60">{error || 'Verifying your approved farm account…'}</p>{error && <Link className="mt-4 inline-block text-sm font-semibold text-forest" href="/login">Return to farmer sign in</Link>}</div></main>
  }

  const { owner } = session
  const farm = owner.farm

  return (
    <main className="min-h-screen bg-cream">
      <header className="border-b border-forest/10 bg-white">
        <div className="mx-auto flex h-[76px] max-w-[1320px] items-center justify-between px-5 sm:px-8 lg:px-12">
          <Brand />
          <div className="flex items-center gap-3"><span className="hidden text-right sm:block"><strong className="block text-xs text-forest">{owner.name}</strong><small className="text-[11px] text-ink/45">Approved farm owner</small></span><button onClick={() => void logout()} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-forest/15 px-4 text-xs font-semibold text-forest hover:bg-sage disabled:opacity-60"><LogOut size={14} />{busy ? 'Signing out…' : 'Sign out'}</button></div>
        </div>
      </header>
      <section className="mx-auto max-w-[1320px] px-5 py-9 sm:px-8 sm:py-12 lg:px-12">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div><p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-moss"><CheckCircle2 size={14} /> ROOTQ approved farm</p><h1 className="mt-3 font-editorial text-4xl leading-tight text-forest sm:text-5xl">Welcome, {owner.name}.</h1><p className="mt-3 text-sm text-ink/55">Your farmer dashboard is ready. Here is your approved farm profile.</p></div>
          <span className="inline-flex items-center gap-2 self-start rounded-full border border-forest/10 bg-white px-4 py-2 text-xs font-medium text-forest sm:self-auto"><CalendarDays size={14} /> Owner workspace</span>
        </div>

        {error && <p className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}

        <div className="mt-8">
          <FarmerProfileEditor onImageRemoved={() => setSettings((current) => ({ ...current, imageCount: Math.max(0, (current.imageCount ?? 0) - 1) }))} />
        </div>

        <div className="mt-9 grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
          <section className="overflow-hidden rounded-[26px] border border-black/[.06] bg-white shadow-[0_12px_42px_rgba(27,55,37,.055)]">
            {farm.photos[0] ? <img src={farm.photos[0]} alt={farm.name} className="h-[260px] w-full object-cover" /> : <div className="grid h-[200px] place-items-center bg-sage text-moss"><Sprout size={38} /></div>}
            <div className="p-6 sm:p-8">
              <span className="rounded-full bg-sage px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.12em] text-forest">{farm.category}</span>
              <h2 className="mt-4 font-editorial text-3xl text-forest">{farm.name}</h2>
              <p className="mt-3 flex items-start gap-2 text-sm leading-6 text-ink/55"><MapPin className="mt-1 shrink-0 text-moss" size={15} />{farm.address}</p>
              <p className="mt-5 text-sm leading-7 text-ink/65">{farm.description}</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <a className="inline-flex items-center gap-2 rounded-full bg-forest px-5 py-3 text-xs font-semibold text-white hover:bg-moss" href={farm.mapUrl} target="_blank" rel="noreferrer">Open farm location <ArrowUpRight size={15} /></a>
                <Link className="inline-flex items-center gap-2 rounded-full border border-forest/15 px-5 py-3 text-xs font-semibold text-forest hover:bg-sage" href="/farms">View public farms <ArrowUpRight size={15} /></Link>
              </div>
            </div>
            <section className="mt-8 rounded-[26px] border border-forest/10 bg-white p-6 shadow-[0_12px_42px_rgba(27,55,37,.04)] sm:p-8">
              <p className="text-[10px] font-bold uppercase tracking-[.18em] text-moss">Customer booking setup</p>
              <h2 className="mt-2 font-editorial text-3xl text-forest">Set your prices & visiting hours</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-ink/60">Approved farms appear publicly, but visitors can book only after ticket prices and a visitor schedule are configured. Open days create reservable slots using the capacity below.</p>
              {settingsLoading ? <p className="mt-5 animate-pulse text-sm text-ink/55">Loading booking settings…</p> : <form onSubmit={saveBookingSettings} className="mt-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <SetupField label="Adult ticket price (₹)"><input required type="number" min="0" max="1000000" step="1" value={settings.adultPrice} onChange={(event) => setSettings({ ...settings, adultPrice: event.target.value })} /></SetupField>
                  <SetupField label="Child ticket price (₹, optional)"><input type="number" min="0" max="1000000" step="1" value={settings.childPrice} onChange={(event) => setSettings({ ...settings, childPrice: event.target.value })} /></SetupField>
                  <SetupField label="UPI ID (optional)"><input value={settings.upiId} maxLength={120} placeholder="farm@upi" onChange={(event) => setSettings({ ...settings, upiId: event.target.value })} /></SetupField>
                  <SetupField label="Opens at"><input required type="time" value={settings.openTime} onChange={(event) => setSettings({ ...settings, openTime: event.target.value })} /></SetupField>
                  <SetupField label="Closes at"><input required type="time" value={settings.closeTime} onChange={(event) => setSettings({ ...settings, closeTime: event.target.value })} /></SetupField>
                  <SetupField label="Slot duration"><select value={settings.slotDurationMinutes} onChange={(event) => setSettings({ ...settings, slotDurationMinutes: Number(event.target.value) })}><option value={15}>15 minutes</option><option value={30}>30 minutes</option><option value={60}>1 hour</option><option value={120}>2 hours</option></select></SetupField>
                  <SetupField label="Visitors per time slot"><input required type="number" min="1" max="1000" step="1" value={settings.slotCapacity} onChange={(event) => setSettings({ ...settings, slotCapacity: Number(event.target.value) })} /></SetupField>
                  <fieldset className="sm:col-span-2 lg:col-span-3"><legend className="mb-2 text-xs font-semibold text-ink/75">Days open for visits</legend><div className="flex flex-wrap gap-2">{weekDays.map((day, index) => <label key={day} className={`cursor-pointer rounded-full border px-3 py-2 text-xs font-medium ${settings.openDays.includes(index) ? 'border-forest bg-mist text-forest' : 'border-forest/15 text-ink/60'}`}><input className="sr-only" type="checkbox" checked={settings.openDays.includes(index)} onChange={() => toggleOpenDay(index)} />{day}</label>)}</div></fieldset>
                </div>
                {settingsError && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{settingsError}</p>}
                {settingsSaved && <p className="mt-4 rounded-xl border border-leaf/25 bg-mist px-4 py-3 text-sm text-forest" role="status">Booking setup saved. New availability is ready for visitors.</p>}
                <button disabled={settingsBusy} className="mt-5 min-h-12 rounded-full bg-forest px-6 text-sm font-semibold text-white hover:bg-moss disabled:opacity-60">{settingsBusy ? 'Saving…' : 'Save booking setup'}</button>
              </form>}
              <div className="mt-8 border-t border-forest/10 pt-6">
                <h3 className="font-editorial text-2xl text-forest">Farm photographs</h3>
                <p className="mt-2 text-sm leading-6 text-ink/60">{settings.imageCount ?? 0} of 20 photos · JPEG, PNG or WebP, up to 5 MB each. Photos are resized and stored in ROOTQ’s MongoDB image bucket.</p>
                <form onSubmit={uploadFarmImage} className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                  <SetupField label="Choose a farm photo"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setFarmImage(event.target.files?.[0] ?? null)} /></SetupField>
                  <SetupField label="Describe the photo"><input required minLength={3} maxLength={240} value={farmImageAlt} onChange={(event) => setFarmImageAlt(event.target.value)} placeholder="Strawberry rows beside the greenhouse" /></SetupField>
                  <button disabled={imageBusy || !farmImage} className="min-h-12 rounded-full border border-forest/15 px-5 text-sm font-semibold text-forest hover:bg-mist disabled:opacity-50">{imageBusy ? 'Uploading…' : 'Upload photo'}</button>
                </form>
                {imageMessage && <p className="mt-3 text-sm text-forest" role="status">{imageMessage}</p>}
              </div>
            </section>
          </section>

          <aside className="space-y-5">
            <FarmEntryScanner />
            <section className="rounded-[26px] bg-forest p-6 text-white sm:p-7">
              <span className="grid size-11 place-items-center rounded-xl bg-white/10 text-[#d3e2ca]"><Leaf size={20} /></span>
              <p className="mt-5 text-[10px] font-bold uppercase tracking-[.18em] text-white/55">Farm owner account</p>
              <p className="mt-2 break-all text-sm font-medium">{owner.email}</p>
              <div className="mt-5 flex items-center gap-2 border-t border-white/15 pt-4 text-xs text-[#d3e2ca]"><CheckCircle2 size={15} /> Approved by ROOTQ Admin</div>
            </section>
            <section className="rounded-[26px] border border-black/[.06] bg-white p-6 shadow-[0_12px_42px_rgba(27,55,37,.04)]">
              <h3 className="font-editorial text-2xl text-forest">Farm details</h3>
              <Detail label="Starting ticket price" value={farm.startingPrice === null ? 'Not set' : `₹${farm.startingPrice.toLocaleString('en-IN')}`} />
              <Detail label="Crops" value={farm.crops.length ? farm.crops.join(', ') : 'Not added'} />
              <Detail label="Experiences" value={farm.experiences.length ? farm.experiences.join(', ') : 'Not added'} />
            </section>
          </aside>
        </div>
        <div className="mt-7 space-y-7">
          <FarmProductsManager />
          <FarmerAnalytics />
        </div>
      </section>
    </main>
  )
}

function SetupField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-2 block text-xs font-semibold text-ink/75">{label}</span><span className="block [&_input]:min-h-12 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-forest/15 [&_input]:bg-white [&_input]:px-4 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none [&_input]:focus:border-moss [&_select]:min-h-12 [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-forest/15 [&_select]:bg-white [&_select]:px-4 [&_select]:text-sm [&_select]:outline-none">{children}</span></label>
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="mt-4 border-t border-black/[.06] pt-4"><p className="text-[10px] font-bold uppercase tracking-[.12em] text-ink/40">{label}</p><p className="mt-1.5 text-sm leading-6 text-ink/70">{value}</p></div>
}
