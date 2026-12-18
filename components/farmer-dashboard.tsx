'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, CheckCircle2, Leaf, LogOut, MapPin, ShoppingBasket, Sprout, TicketCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Brand } from '@/components/site-header'
import { FarmEntryScanner } from '@/components/farm-entry-scanner'
import { FarmerAnalytics } from '@/components/farmer-analytics'
import { FarmerProfileEditor } from '@/components/farmer-profile-editor'
import { FarmProductsManager } from '@/components/farm-products-manager'
import { FarmerOrdersManager } from '@/components/farmer-orders-manager'
import { BookingPaymentReview } from '@/components/booking-payment-review'
import { FarmerSubscription, type SubscriptionAccess } from '@/components/farmer-subscription'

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
  const [subscriptionAccess, setSubscriptionAccess] = useState<SubscriptionAccess | null>(null)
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
    if (!session || !subscriptionAccess?.allowed || !subscriptionAccess.features.bookingManagement) return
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
  }, [session, subscriptionAccess])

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
    return <main className="farmer-dashboard grid min-h-screen place-items-center px-5"><div className="rounded-lg border border-[#c2c8c2]/70 bg-white px-8 py-7 text-center shadow-sm"><span className="mx-auto grid size-10 place-items-center rounded-md bg-[#f0eee9] text-[#486730]"><Leaf size={18} /></span><p className="mt-4 text-xs text-[#424844]">{error || 'Verifying your approved farm account…'}</p>{error && <Link className="mt-4 inline-block text-xs font-semibold text-[#486730]" href="/login">Return to farmer sign in</Link>}</div></main>
  }

  const { owner } = session
  const farm = owner.farm
  const hasFeature = (feature: keyof SubscriptionAccess['features']) =>
    subscriptionAccess?.allowed === true && subscriptionAccess.features[feature] === true

  return (
    <main className="farmer-dashboard min-h-screen">
      <header className="sticky top-0 z-40 border-b border-[#1b382b]/10 bg-[#fbf9f4]/95 shadow-[0_1px_8px_rgba(27,56,43,.05)] backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-7 lg:px-12">
          <Brand />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Farmer dashboard navigation">
            <a href="#workspace" className="rounded-md bg-[#1b382b] px-3 py-2 text-[9px] font-semibold text-white">Workspace</a>
            <a href="#farm-profile" className="rounded-md px-3 py-2 text-[9px] font-medium text-[#424844] transition hover:bg-[#eae8e3]">Farm profile</a>
            <a href="#booking-setup" className="rounded-md px-3 py-2 text-[9px] font-medium text-[#424844] transition hover:bg-[#eae8e3]">Booking setup</a>
            <a href="#products" className="rounded-md px-3 py-2 text-[9px] font-medium text-[#424844] transition hover:bg-[#eae8e3]">Products</a>
            <a href="#orders" className="rounded-md px-3 py-2 text-[9px] font-medium text-[#424844] transition hover:bg-[#eae8e3]">Orders</a>
            <Link href="/farms" className="rounded-md px-3 py-2 text-[9px] font-medium text-[#424844] transition hover:bg-[#eae8e3]">Public farms</Link>
            <Link href="/shop" className="rounded-md px-3 py-2 text-[9px] font-medium text-[#424844] transition hover:bg-[#eae8e3]">Farm shop</Link>
          </nav>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3"><span className="hidden text-right sm:block"><strong className="block text-[10px] text-[#042217]">{owner.name}</strong><small className="text-[8px] text-[#727974]">Approved farm owner</small></span><button onClick={() => void logout()} disabled={busy} className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-[#c2c8c2] px-2.5 text-[9px] font-semibold text-[#042217] transition hover:bg-[#eae8e3] disabled:opacity-60 sm:px-3"><LogOut size={12} />{busy ? 'Signing out…' : 'Sign out'}</button></div>
        </div>
        <nav className="flex items-center gap-1 overflow-x-auto border-t border-[#c2c8c2]/50 px-4 py-1.5 md:hidden" aria-label="Farmer dashboard navigation">
          <a href="#workspace" className="shrink-0 rounded-md bg-[#1b382b] px-2.5 py-1.5 text-[8px] font-semibold text-white">Workspace</a>
          <a href="#farm-profile" className="shrink-0 rounded-md px-2.5 py-1.5 text-[8px] font-medium text-[#424844]">Farm profile</a>
          <a href="#booking-setup" className="shrink-0 rounded-md px-2.5 py-1.5 text-[8px] font-medium text-[#424844]">Booking setup</a>
          <a href="#products" className="shrink-0 rounded-md px-2.5 py-1.5 text-[8px] font-medium text-[#424844]">Products</a>
          <a href="#orders" className="shrink-0 rounded-md px-2.5 py-1.5 text-[8px] font-medium text-[#424844]">Orders</a>
          <Link href="/farms" className="shrink-0 rounded-md px-2.5 py-1.5 text-[8px] font-medium text-[#424844]">Public farms</Link>
          <Link href="/shop" className="shrink-0 rounded-md px-2.5 py-1.5 text-[8px] font-medium text-[#424844]">Farm shop</Link>
        </nav>
      </header>
      <section id="workspace" className="mx-auto max-w-[1600px] px-4 py-5 sm:px-7 sm:py-7 lg:px-12 lg:py-9">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md bg-[#f0eee9] px-3 py-2">
          <div className="flex min-w-0 items-center gap-2"><span className="size-1.5 shrink-0 rounded-full bg-[#486730]" /><span className="truncate text-[8px] font-bold uppercase tracking-[.14em] text-[#042217]">ROOTQ-approved farm workspace</span><span className="hidden text-[8px] text-[#727974] sm:inline">/ Manage your farm, bookings and products</span></div>
          <span className="shrink-0 text-[8px] font-semibold text-[#486730]">{farm.name}</span>
        </div>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><p className="flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-[.16em] text-[#486730]"><CheckCircle2 size={12} /> ROOTQ approved farm</p><h1 className="mt-1.5 font-editorial text-3xl leading-tight text-[#042217] sm:text-4xl lg:text-5xl">Welcome, {owner.name}.</h1><p className="mt-1.5 text-[10px] text-[#424844] sm:text-xs">Manage your approved farm profile, bookings, visitor entry and shop listings.</p></div>
          <div className="flex flex-wrap gap-2">
            <Link href="/my-booking" className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-[#c2c8c2] bg-white px-2.5 text-[8px] font-semibold text-[#042217] transition hover:bg-[#f0eee9]"><TicketCheck size={12} /> Visitor bookings</Link>
            <Link href="/shop" className="inline-flex min-h-8 items-center gap-1.5 rounded-md bg-[#042217] px-2.5 text-[8px] font-semibold text-white transition hover:bg-[#1b382b]"><ShoppingBasket size={12} /> Farm shop</Link>
          </div>
        </div>

        {error && <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800" role="alert">{error}</p>}

        <div className="mt-5">
          <FarmerSubscription onAccessChange={setSubscriptionAccess} />
        </div>

        <div className="mt-5">
          <FarmerProfileEditor onImageRemoved={() => setSettings((current) => ({ ...current, imageCount: Math.max(0, (current.imageCount ?? 0) - 1) }))} />
        </div>

        <div className="mt-5 grid items-start gap-3 lg:grid-cols-12">
          <section id="farm-profile" className="overflow-hidden rounded-lg border border-[#c2c8c2]/70 bg-white shadow-sm lg:col-span-8">
            {farm.photos[0] ? <img src={farm.photos[0]} alt={farm.name} className="h-[180px] w-full object-cover sm:h-[240px]" /> : <div className="grid h-[150px] place-items-center bg-[#eae8e3] text-[#486730] sm:h-[190px]"><div className="text-center"><Sprout size={30} /><p className="mt-2 text-[9px] text-[#424844]">Add farm photos to your public profile</p></div></div>}
            <div className="p-6 sm:p-8">
              <span className="rounded bg-[#c9eea9] px-2 py-1 text-[8px] font-bold uppercase tracking-[.12em] text-[#314e1b]">{farm.category}</span>
              <h2 className="mt-3 font-editorial text-2xl text-[#042217] sm:text-3xl">{farm.name}</h2>
              <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-5 text-[#424844]"><MapPin className="mt-0.5 shrink-0 text-[#486730]" size={13} />{farm.address}</p>
              <p className="mt-3 text-[10px] leading-5 text-[#424844] sm:text-xs sm:leading-6">{farm.description}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a className="inline-flex min-h-8 items-center gap-1.5 rounded-md bg-[#042217] px-3 text-[8px] font-semibold text-white transition hover:bg-[#1b382b]" href={farm.mapUrl} target="_blank" rel="noreferrer">Open farm location <ArrowUpRight size={12} /></a>
                <Link className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-[#c2c8c2] px-3 text-[8px] font-semibold text-[#042217] transition hover:bg-[#f0eee9]" href="/farms">View public farms <ArrowUpRight size={12} /></Link>
              </div>
            </div>
            <section id="booking-setup" className="m-3 mt-0 rounded-lg border border-[#c2c8c2]/70 bg-white p-4 shadow-sm sm:m-4 sm:mt-0 sm:p-6">
              <p className="text-[10px] font-bold uppercase tracking-[.18em] text-moss">Customer booking setup</p>
              <h2 className="mt-2 font-editorial text-3xl text-forest">Set your prices & visiting hours</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-ink/60">Approved farms appear publicly, but visitors can book only after ticket prices and a visitor schedule are configured. Add your UPI ID to offer direct UPI payments; visitors send screenshots to the WhatsApp contact in your farm profile. Verify each transfer manually before confirming a booking.</p>
              {!subscriptionAccess ? <FeatureGateNotice title="Checking booking access" message="Loading subscription entitlements…" />
                : !hasFeature('bookingManagement') ? <FeatureGateNotice title="Booking management is not included" message="Select a plan that includes booking management to configure prices and visiting hours." />
                  : settingsLoading ? <p className="mt-5 animate-pulse text-sm text-ink/55">Loading booking settings…</p> : <form onSubmit={saveBookingSettings} className="mt-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <SetupField label="Adult ticket price (₹)"><input required type="number" min="0" max="1000000" step="1" value={settings.adultPrice} onChange={(event) => setSettings({ ...settings, adultPrice: event.target.value })} /></SetupField>
                  <SetupField label="Child ticket price (₹, optional)"><input type="number" min="0" max="1000000" step="1" value={settings.childPrice} onChange={(event) => setSettings({ ...settings, childPrice: event.target.value })} /></SetupField>
                  <SetupField label="UPI ID for GPay / PhonePe / Paytm (optional)"><input value={settings.upiId} maxLength={120} placeholder="farm@upi" onChange={(event) => setSettings({ ...settings, upiId: event.target.value })} /></SetupField>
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

          <aside className="space-y-3 lg:col-span-4">
            {hasFeature('qrCheckIn') ? <FarmEntryScanner /> : <FeatureGateNotice title="QR check-in is not included" message="Choose a subscription plan that includes QR visitor check-in." />}
            <section className="rounded-lg bg-[#042217] p-4 text-white sm:p-5">
              <span className="grid size-8 place-items-center rounded bg-white/10 text-[#c9eea9]"><Leaf size={16} /></span>
              <p className="mt-3 text-[8px] font-bold uppercase tracking-[.15em] text-white/65">Farm owner account</p>
              <p className="mt-1 break-all text-[10px] font-medium">{owner.email}</p>
              <div className="mt-3 flex items-center gap-1.5 border-t border-white/15 pt-3 text-[9px] text-[#c9eea9]"><CheckCircle2 size={12} /> Approved by ROOTQ Admin</div>
            </section>
            <section className="rounded-lg border border-[#c2c8c2]/70 bg-white p-4 shadow-sm sm:p-5">
              <h3 className="font-editorial text-xl text-[#042217]">Farm details</h3>
              <Detail label="Starting ticket price" value={farm.startingPrice === null ? 'Not set' : `₹${farm.startingPrice.toLocaleString('en-IN')}`} />
              <Detail label="Crops" value={farm.crops.length ? farm.crops.join(', ') : 'Not added'} />
              <Detail label="Experiences" value={farm.experiences.length ? farm.experiences.join(', ') : 'Not added'} />
            </section>
          </aside>
        </div>
        <div className="mt-5 space-y-5">
          {hasFeature('bookingManagement') ? <BookingPaymentReview /> : <FeatureGateNotice title="Booking payment review is not included" message="This plan does not include booking management." />}
          {hasFeature('farmShop') ? <><FarmProductsManager /><FarmerOrdersManager /></> : <FeatureGateNotice title="Farm shop is not included" message="Select a plan that includes product listings and order management." />}
          {hasFeature('analytics') ? <FarmerAnalytics /> : <FeatureGateNotice title="Farm analytics is not included" message="Choose a plan that includes analytics to view booking and revenue summaries." />}
        </div>
      </section>
    </main>
  )
}

function FeatureGateNotice({ title, message }: { title: string; message: string }) {
  return <section className="rounded-lg border border-[#c2c8c2]/70 bg-[#f0eee9] p-4">
    <p className="text-xs font-semibold text-[#042217]">{title}</p>
    <p className="mt-1 text-[10px] leading-5 text-[#424844]">{message}</p>
    <a href="#subscription" className="mt-2 inline-flex text-[10px] font-semibold text-[#486730] hover:underline">Review subscription plans</a>
  </section>
}

function SetupField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-2 block text-xs font-semibold text-ink/75">{label}</span><span className="block [&_input]:min-h-12 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-forest/15 [&_input]:bg-white [&_input]:px-4 [&_input]:text-sm [&_input]:text-ink [&_input]:outline-none [&_input]:focus:border-moss [&_select]:min-h-12 [&_select]:w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-forest/15 [&_select]:bg-white [&_select]:px-4 [&_select]:text-sm [&_select]:outline-none">{children}</span></label>
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="mt-4 border-t border-black/[.06] pt-4"><p className="text-[10px] font-bold uppercase tracking-[.12em] text-ink/40">{label}</p><p className="mt-1.5 text-sm leading-6 text-ink/70">{value}</p></div>
}
