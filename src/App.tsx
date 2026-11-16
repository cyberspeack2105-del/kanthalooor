import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  CreditCard,
  Download,
  Filter,
  Image,
  LayoutDashboard,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  MoreHorizontal,
  Plus,
  QrCode,
  Search,
  Settings,
  ShieldCheck,
  Sprout,
  Star,
  Ticket,
  Upload,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import './App.css'

type Role = 'customer' | 'owner' | 'admin'
type Booking = {
  id: string
  visitor: string
  initials: string
  farm: string
  date: string
  guests: string
  amount: string
  status: 'Confirmed' | 'Payment review' | 'Pending'
}

type Farm = {
  id: string
  name: string
  category: string
  description: string
  address: string
  mapUrl: string
  contactPhone: string
  photos: string[]
  crops: string[]
  experiences: string[]
}

const farmCategories = [
  'Strawberry Farm', 'Apple Farm', 'Orange Farm', 'Plum Farm', 'Peach Farm',
  'Gooseberry Farm', 'Vegetable Farm', 'Organic Farm', 'Mixed Crop Farm',
  'Other Agricultural Experience',
]

const bookings: Booking[] = []

const navByRole: Record<Role, { name: string; icon: LucideIcon }[]> = {
  customer: [
    { name: 'Discover farms', icon: Search },
    { name: 'My bookings', icon: Ticket },
    { name: 'Saved farms', icon: Star },
    { name: 'Register your farm', icon: Sprout },
  ],
  owner: [
    { name: 'Overview', icon: LayoutDashboard },
    { name: 'Bookings', icon: CalendarDays },
    { name: 'Farm profile', icon: Sprout },
    { name: 'Experiences & pricing', icon: Wallet },
    { name: 'Availability', icon: Clock3 },
    { name: 'Visitor check-in', icon: QrCode },
    { name: 'Reports', icon: BarChart3 },
  ],
  admin: [
    { name: 'Overview', icon: LayoutDashboard },
    { name: 'Farms', icon: Sprout },
    { name: 'Owners', icon: Users },
    { name: 'Subscriptions', icon: CreditCard },
    { name: 'Customers', icon: Users },
    { name: 'Transactions', icon: Wallet },
    { name: 'Reports', icon: BarChart3 },
  ],
}

function App() {
  const [role, setRole] = useState<Role>('customer')
  const [page, setPage] = useState('Discover farms')
  const [search, setSearch] = useState('')
  const [experience, setExperience] = useState('All experiences')
  const [farms, setFarms] = useState<Farm[]>([])
  const [farmsLoading, setFarmsLoading] = useState(true)
  const [farmsError, setFarmsError] = useState('')
  const [farmRefresh, setFarmRefresh] = useState(0)
  const [reviewBooking, setReviewBooking] = useState<Booking | null>(null)
  const [toast, setToast] = useState('')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [adminAuthenticated, setAdminAuthenticated] = useState(false)
  const [adminChecking, setAdminChecking] = useState(false)
  const [adminError, setAdminError] = useState('')

  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2800)
  }

  const changeRole = (next: Role) => {
    setRole(next)
    setPage(next === 'customer' ? 'Discover farms' : 'Overview')
    setMobileMenu(false)
  }

  useEffect(() => {
    const controller = new AbortController()
    const loadFarms = async () => {
      setFarmsLoading(true)
      setFarmsError('')
      const params = new URLSearchParams()
      if (search.trim()) params.set('search', search.trim())
      if (experience !== 'All experiences') params.set('category', experience)
      try {
        const response = await fetch(`/api/public/farms?${params.toString()}`, { signal: controller.signal })
        const result = await response.json() as { farms?: Farm[]; error?: string }
        if (!response.ok) throw new Error(result.error ?? 'Farm listings are temporarily unavailable.')
        setFarms(result.farms ?? [])
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setFarms([])
        setFarmsError(error instanceof Error ? error.message : 'Farm listings are temporarily unavailable.')
      } finally {
        if (!controller.signal.aborted) setFarmsLoading(false)
      }
    }

    void loadFarms()
    return () => controller.abort()
  }, [experience, farmRefresh, search])

  useEffect(() => {
    if (role !== 'admin') return
    const controller = new AbortController()
    setAdminChecking(true)
    setAdminError('')
    fetch('/api/admin/session', { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as { authenticated?: boolean }
        setAdminAuthenticated(response.ok && result.authenticated === true)
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setAdminAuthenticated(false)
        setAdminError('Could not verify the admin session. Check that the API is running, then try again.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setAdminChecking(false)
      })
    return () => controller.abort()
  }, [role])

  return (
    <div className="app-shell">
      {mobileMenu && <button className="scrim" onClick={() => setMobileMenu(false)} aria-label="Close navigation" />}
      <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
        <a className="brand" href="#" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark"><Leaf size={21} /></span>
          <span className="brand-name">rootq<span>.</span><small>FARMVISIT</small></span>
        </a>
        <p className="side-caption">WORKSPACE</p>
        <label className="role-select">
          <span className="role-icon"><Sprout size={16} /></span>
          <span><small>VIEWING AS</small><strong>{role === 'customer' ? 'Traveller' : role === 'owner' ? 'Farm owner · sign in required' : 'Admin · sign in required'}</strong></span>
          <ChevronDown size={15} />
          <select aria-label="Switch account type" value={role} onChange={(event) => changeRole(event.target.value as Role)}>
            <option value="customer">Traveller</option>
            <option value="owner">Farm owner</option>
            <option value="admin">ROOTQ Admin</option>
          </select>
        </label>
        <p className="side-caption nav-caption">{role === 'customer' ? 'YOUR SPACE' : role === 'owner' ? 'FARM MANAGEMENT' : 'PLATFORM'}</p>
        <nav className="side-nav">
          {navByRole[role].map(({ name, icon: Icon }) => (
            <button key={name} className={`nav-link ${page === name ? 'nav-active' : ''}`} onClick={() => { setPage(name); setMobileMenu(false) }}>
              <Icon size={17} strokeWidth={1.8} /><span>{name}</span>
            </button>
          ))}
        </nav>
        <div className="side-bottom">
          <button className="nav-link utility-link" onClick={() => notify('Support contact will be published by ROOTQ Admin.')}><CircleHelp size={17} /><span>Help & support</span></button>
          <button className="nav-link utility-link" onClick={() => notify('Settings coming soon')}><Settings size={17} /><span>Settings</span></button>
          <div className="profile-row"><span className="profile-avatar">{role === 'customer' ? 'G' : role === 'owner' ? 'O' : 'A'}</span><span className="profile-name"><strong>{role === 'customer' ? 'Guest visitor' : role === 'owner' ? 'Owner session' : adminAuthenticated ? 'ROOTQ Admin' : 'Admin session'}</strong><small>{role === 'customer' ? 'Guest access' : role === 'owner' ? 'Not signed in' : adminAuthenticated ? 'Signed in' : 'Not signed in'}</small></span></div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <button className="mobile-menu icon-btn" aria-label="Open menu" onClick={() => setMobileMenu(true)}><Menu size={20} /></button>
          <div className="breadcrumbs"><span>{role === 'customer' ? 'Traveller space' : role === 'owner' ? 'Farm workspace' : 'ROOTQ platform'}</span><ChevronRight size={14} /><strong>{page}</strong></div>
          <div className="topbar-right"><span className="today-date"><CalendarDays size={14} />{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date())}</span><button className="icon-btn notification-btn" aria-label="Notifications" onClick={() => notify('Notifications will be available after account sign-in.')}><Bell size={18} /></button><span className="top-avatar">{role === 'customer' ? 'G' : role === 'owner' ? 'O' : 'A'}</span></div>
        </header>

        {role === 'customer' && page === 'Discover farms' ? (
          <CustomerPage search={search} setSearch={setSearch} experience={experience} setExperience={setExperience} filteredFarms={farms} farmsLoading={farmsLoading} farmsError={farmsError} onRetry={() => setFarmRefresh((value) => value + 1)} notify={notify} goTo={setPage} />
        ) : role === 'owner' ? (
          <SignInRequired role={role} />
        ) : role === 'admin' && adminChecking ? (
          <div className="content"><section className="panel access-required"><span className="loading-spinner" /><p>Checking administrator session…</p></section></div>
        ) : role === 'admin' && adminAuthenticated ? (
          <AdminWorkspace page={page} onLogout={() => { setAdminAuthenticated(false); setPage('Overview') }} />
        ) : role === 'admin' ? (
          <AdminLogin error={adminError} onAuthenticated={() => { setAdminError(''); setAdminAuthenticated(true) }} />
        ) : page === 'My bookings' || page === 'Saved farms' ? (
          <CustomerEmptyState page={page} />
        ) : (
          <ModulePage role={role} page={page} notify={notify} openReview={setReviewBooking} />
        )}
      </main>
      {reviewBooking && <PaymentReviewDialog booking={reviewBooking} onClose={() => setReviewBooking(null)} onDecision={(decision) => { setReviewBooking(null); notify(`Payment ${decision} for ${reviewBooking.id}`) }} />}
      {toast && <div className="toast"><CheckCircle2 size={17} />{toast}</div>}
    </div>
  )
}

function CustomerPage({ search, setSearch, experience, setExperience, filteredFarms, farmsLoading, farmsError, onRetry, notify, goTo }: {
  search: string
  setSearch: (value: string) => void
  experience: string
  setExperience: (value: string) => void
  filteredFarms: Farm[]
  farmsLoading: boolean
  farmsError: string
  onRetry: () => void
  notify: (message: string) => void
  goTo: (page: string) => void
}) {
  return (
    <div className="content">
      <section className="welcome customer-welcome">
        <div><p className="eyebrow"><i /> A LITTLE CLOSER TO NATURE</p><h1>Your next escape<br className="mobile-only" /> starts <em>here.</em></h1><p className="subtext">Find a slower pace, fresh air, and the kind of moments that stay with you.</p></div>
        <div className="location-pill"><MapPin size={15} /><span>Kanthalloor, Idukki<small>Kerala, India</small></span></div>
      </section>
      <section className="search-box">
        <label className="search-field"><MapPin size={18} /><span><small>WHERE TO?</small><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Farm, town, or experience" /></span></label>
        <i className="search-separator" />
        <label className="search-field"><CalendarDays size={18} /><span><small>WHEN?</small><input type="date" /></span></label>
        <i className="search-separator" />
        <label className="search-field guests-field"><Users size={18} /><span><small>WHO'S COMING?</small><select defaultValue="2 guests"><option>1 guest</option><option>2 guests</option><option>3 guests</option><option>4 guests</option><option>5+ guests</option></select></span><ChevronDown size={14} /></label>
        <button className="search-button" aria-label="Search farms"><Search size={19} /></button>
      </section>
      <section className="discover-section">
        <div className="section-title"><div><p className="eyebrow">MADE FOR YOUR KIND OF DAY</p><h2>Find your kind of farm</h2></div><button className="text-button" onClick={() => setExperience('All experiences')}>Explore all <ArrowRight size={15} /></button></div>
        <div className="categories"><button onClick={() => setExperience('All experiences')} className={`category ${experience === 'All experiences' ? 'category-selected' : ''}`}><Filter size={14} />All experiences</button>{farmCategories.map((category) => <button key={category} onClick={() => setExperience(category)} className={`category ${experience === category ? 'category-selected' : ''}`}><Sprout size={15} />{category}</button>)}</div>
        {farmsError ? <div className="empty-state"><CircleHelp size={22} /><strong>Farm listings are unavailable right now.</strong><span>{farmsError}</span><button className="outline-button" onClick={onRetry}>Try again</button></div> : farmsLoading ? <div className="empty-state"><span className="loading-spinner" /><strong>Finding verified farms…</strong></div> : filteredFarms.length ? <div className="farm-grid">{filteredFarms.map((farm) => <article className="farm-card" key={farm.id}>
          <div className="farm-image">{farm.photos[0] ? <img src={farm.photos[0]} alt={`${farm.name} submitted farm photo`} loading="lazy" /> : <div className="farm-no-photo"><Sprout size={34} /><span>Farm photo not provided</span></div>}<span className="farm-tag">ROOTQ approved</span></div>
          <div className="farm-info"><div className="farm-name-row"><h3>{farm.name}</h3></div><p className="farm-place"><MapPin size={13} />{farm.address}</p><p className="farm-description">{farm.description}</p><div className="farm-tags">{farm.crops.slice(0, 3).map((crop) => <span key={crop}>{crop}</span>)}</div><div className="farm-footer"><p>{farm.category}</p><button className="outline-button" onClick={() => notify('Online booking will be available in a later release.')}>Booking soon</button></div></div>
        </article>)}</div> : <div className="empty-state"><Sprout size={24} /><strong>No farms are currently available in Kanthalloor. Check back soon!</strong><span>Farm listings appear after registration and ROOTQ Admin approval.</span></div>}
      </section>
      <section className="nudge"><span className="nudge-icon"><Ticket size={17} /></span><div><strong>A little countryside is calling.</strong><p>Online booking is coming soon. Farm owner registration is open.</p></div><button className="text-button" onClick={() => goTo('My bookings')}>My bookings <ArrowRight size={14} /></button><button className="text-button partner-link" onClick={() => goTo('Register your farm')}>List your farm <ArrowRight size={14} /></button></section>
      <Footer />
    </div>
  )
}

function CustomerEmptyState({ page }: { page: string }) {
  const saved = page === 'Saved farms'
  return <div className="content"><section className="panel records-empty"><span><Ticket size={25} /></span><p className="eyebrow">{saved ? 'YOUR FARM WISHLIST' : 'YOUR VISIT HISTORY'}</p><h1>{saved ? 'Save a farm for later.' : 'Your bookings will appear here.'}</h1><p>{saved ? 'Saved farms will show here once your favourites can be securely linked to your browser.' : 'Guest booking lookup is being prepared. No sample bookings are displayed.'}</p><Footer /></section></div>
}

function SignInRequired({ role }: { role: Exclude<Role, 'customer'> }) {
  const owner = role === 'owner'
  return <div className="content"><section className="panel access-required"><span><ShieldCheck size={26} /></span><p className="eyebrow">{owner ? 'FARM OWNER WORKSPACE' : 'PROTECTED ADMIN AREA'}</p><h1>{owner ? 'Owner sign-in required.' : 'Administrator access required.'}</h1><p>{owner ? 'Registration is open, but owner login and approved-farm sessions are not available yet. Dashboard data stays hidden until secure sign-in is implemented.' : 'Admin access requires a protected setup and authenticated session. Platform data is not exposed in this preview.'}</p><p className="access-status"><i /> {owner ? 'Only approved farms will receive dashboard access.' : 'No public admin account creation is available.'}</p></section></div>
}

function AdminLogin({ error: initialError, onAuthenticated }: { error: string; onAuthenticated: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialError)

  useEffect(() => setError(initialError), [initialError])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const values = new FormData(event.currentTarget)
    try {
      const response = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: values.get('username'), password: values.get('password') }),
      })
      const result = await response.json() as { error?: string; authenticated?: boolean }
      if (!response.ok || result.authenticated !== true) {
        setError(result.error ?? 'Admin sign-in failed. Please try again.')
        return
      }
      onAuthenticated()
    } catch {
      setError('Could not reach the sign-in service. Check that the API is running and try again.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="content admin-login-content"><form className="panel form-panel admin-login" onSubmit={submit}>
    <span className="admin-login-icon"><ShieldCheck size={25} /></span>
    <p className="eyebrow">PROTECTED ADMIN AREA</p>
    <h1>ROOTQ administrator sign in</h1>
    <p className="admin-login-copy">Sign in with the administrator credentials configured for this installation.</p>
    <label className="form-label">Username<input name="username" autoComplete="username" maxLength={100} required /></label>
    <label className="form-label">Password<input name="password" type="password" autoComplete="current-password" maxLength={128} required /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary-button admin-login-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in securely'} <ArrowRight size={15} /></button>
  </form></div>
}

function AdminWorkspace({ page, onLogout }: { page: string; onLogout: () => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const logout = async () => {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/admin/logout', { method: 'POST' })
      if (!response.ok) throw new Error('Sign out failed. Please retry.')
      onLogout()
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : 'Sign out failed. Please retry.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="content admin-login-content"><section className="panel admin-session-panel">
    <span className="admin-login-icon"><ShieldCheck size={25} /></span>
    <p className="eyebrow">ADMIN SESSION VERIFIED</p>
    <h1>{page}</h1>
    <p>Sign-in is working. Admin farm, account, subscription, and report data are not connected to the database yet, so this area will not show placeholder records.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="outline-button" onClick={() => void logout()} disabled={busy}><LogOut size={15} />{busy ? 'Signing out…' : 'Sign out'}</button>
  </section></div>
}

function ModulePage({ role, page, notify, openReview }: { role: Role; page: string; notify: (message: string) => void; openReview: (booking: Booking) => void }) {
  const owner = role === 'owner'
  const admin = role === 'admin'
  const [filter, setFilter] = useState('All bookings')
  const [query, setQuery] = useState('')
  const descriptions: Record<string, string> = {
    'My bookings': 'Keep track of your upcoming farm visits and past memories.',
    'Saved farms': 'The places you have saved for your next countryside escape.',
    'Register your farm': 'Join ROOTQ and welcome more travellers to your farm.',
    Bookings: 'Manage reservations, verify payments, and welcome your guests.',
    'Farm profile': 'Make your farm stand out to travellers looking for something real.',
    'Experiences & pricing': 'Set ticket prices and create memorable experiences.',
    Availability: 'Manage daily visitor capacity and time slots.',
    'Visitor check-in': 'Welcome visitors and verify booking tickets at the gate.',
    Farms: 'Review farm listings and keep the marketplace thriving.',
    Owners: 'Manage farm partners and their access to ROOTQ.',
    Subscriptions: 'Plans, renewals, and subscription health at a glance.',
    Customers: 'Get to know the travellers exploring local farms.',
    Transactions: 'Review booking payments and owner settlements.',
    Reports: 'A clear picture of visits, revenue, and platform growth.',
  }
  const actionPages = ['Farm profile', 'Experiences & pricing', 'Availability', 'Farms', 'Owners']
  const actionLabel: Record<string, string> = { 'Farm profile': 'Save changes', 'Experiences & pricing': 'Add experience', Availability: 'Add time slot', Farms: 'Add farm', Owners: 'Add owner' }
  const tableRows: Record<string, string[][]> = { Farms: [], Owners: [], Subscriptions: [], Customers: [], Transactions: [] }
  const visibleRows = (tableRows[page] ?? []).filter((row) => row.join(' ').toLowerCase().includes(query.toLowerCase()))
  const headers: Record<string, string[]> = {
    Farms: ['FARM', 'OWNER', 'REGION', 'STATUS', 'JOINED'],
    Owners: ['OWNER', 'FARM', 'EMAIL', 'STATUS', 'JOINED'],
    Subscriptions: ['FARM / OWNER', 'PLAN', 'BILLING', 'RENEWAL', 'STATUS'],
    Customers: ['CUSTOMER', 'EMAIL', 'BOOKINGS', 'JOINED', 'STATUS'],
    Transactions: ['REFERENCE', 'FARM', 'DATE', 'AMOUNT', 'STATUS'],
  }

  return (
    <div className="content dashboard-content module-content">
      <PageHeading eyebrow={admin ? 'ROOTQ PLATFORM' : owner ? 'OWNER WORKSPACE' : 'YOUR ROOTQ JOURNEY'} title={page === 'My bookings' ? 'Your bookings' : page} subtitle={descriptions[page] ?? 'Everything you need to keep your farm experience running smoothly.'} action={actionPages.includes(page) ? <button className="primary-button" onClick={() => notify(actionLabel[page] === 'Add experience' ? 'Experience added' : actionLabel[page] === 'Add time slot' ? 'Time slot added' : 'Changes saved')}><Plus size={15} />{actionLabel[page]}</button> : null} />
      {(page === 'Bookings' || page === 'My bookings') && <BookingsModule owner={owner} filter={filter} setFilter={setFilter} notify={notify} openReview={openReview} />}
      {page === 'Farm profile' && <FarmProfile notify={notify} />}
      {page === 'Experiences & pricing' && <PricingPage notify={notify} />}
      {page === 'Availability' && <AvailabilityPage notify={notify} />}
      {page === 'Visitor check-in' && <CheckInPage notify={notify} />}
      {page === 'Reports' && <ReportsPage />}
      {page === 'Register your farm' && <OwnerRegistration notify={notify} />}
      {admin && headers[page] && <section className="panel list-panel"><div className="list-toolbar"><label className="table-search"><Search size={16} /><input placeholder={`Search ${page.toLowerCase()}...`} value={query} onChange={(event) => setQuery(event.target.value)} /></label><div><button className="outline-button" onClick={() => notify('Filters opened')}><Filter size={14} /> Filter</button> <button className="outline-button" onClick={() => notify(`Exporting ${page.toLowerCase()}...`)}><Download size={14} /> Export</button></div></div><SimpleTable headers={headers[page]} rows={visibleRows} /><div className="pagination"><span>Showing <strong>{visibleRows.length}</strong> of <strong>{visibleRows.length}</strong> {page.toLowerCase()}</span></div></section>}
      <Footer />
    </div>
  )
}

function BookingsModule({ owner, filter, setFilter, notify, openReview }: { owner: boolean; filter: string; setFilter: (filter: string) => void; notify: (message: string) => void; openReview: (booking: Booking) => void }) {
  const tabs = ['All bookings', 'Confirmed', owner ? 'Payment review' : 'Upcoming']
  const visible = bookings.filter((booking) => filter === 'All bookings' || filter === 'Upcoming' || booking.status === filter)
  return <section className="panel list-panel"><div className="list-toolbar"><div className="filter-tabs">{tabs.map((tab) => <button className={filter === tab ? 'tab-active' : ''} key={tab} onClick={() => setFilter(tab)}>{tab}</button>)}</div><div className="toolbar-actions"><button className="outline-button" onClick={() => notify('More filters coming soon')}><Filter size={14} /> Filter</button><button className="outline-button" onClick={() => notify('Report exported')}><Download size={14} /> Export</button></div></div><BookingTable bookings={visible} notify={notify} customer={!owner} onReview={owner ? openReview : undefined} /></section>
}

function BookingTable({ bookings: rows = bookings, compact = false, customer = false, notify, onReview }: { bookings?: Booking[]; compact?: boolean; customer?: boolean; notify: (message: string) => void; onReview?: (booking: Booking) => void }) {
  return <div className="table-scroll"><table className="data-table"><thead><tr>{customer ? <><th>FARM</th><th>VISIT DATE</th><th>GUESTS</th><th>AMOUNT</th><th>STATUS</th><th /></> : <><th>GUEST</th><th>FARM</th><th>VISIT DATE</th><th>GUESTS</th><th>PAYMENT</th><th /></>}</tr></thead><tbody>{rows.slice(0, compact ? 3 : undefined).map((booking) => <tr key={booking.id}><td>{customer ? <strong>{booking.farm}</strong> : <span className="visitor-cell"><i>{booking.initials}</i><strong>{booking.visitor}</strong></span>}</td>{!customer && <td>{booking.farm}</td>}<td>{booking.date}</td><td>{booking.guests}</td><td>{customer ? booking.amount : <Status status={booking.status} />}</td><td><button className={customer ? 'ticket-button' : 'row-menu'} aria-label={booking.status === 'Payment review' && onReview ? `Review payment ${booking.id}` : customer ? `View ticket ${booking.id}` : `View booking ${booking.id}`} onClick={() => booking.status === 'Payment review' && onReview ? onReview(booking) : notify(customer ? `Ticket ${booking.id} opened` : `Booking ${booking.id} opened`)}>{customer ? <><QrCode size={14} /> Ticket</> : <MoreHorizontal size={17} />}</button></td></tr>)}</tbody></table>{!rows.length && <p className="no-rows">No bookings match this filter.</p>}</div>
}

function OwnerRegistration({ notify }: { notify: (message: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [registeredFarm, setRegisteredFarm] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    const form = event.currentTarget
    const values = new FormData(form)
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
          farmAddress: values.get('farmAddress'),
          farmCategory: values.get('farmCategory'),
          farmDescription: values.get('farmDescription'),
          mapUrl: values.get('mapUrl'),
          latitude: values.get('latitude'),
          longitude: values.get('longitude'),
          contactPhone: values.get('contactPhone'),
          photoUrls: String(values.get('photoUrls') ?? '').split(/\r?\n/).map((photo) => photo.trim()).filter(Boolean),
          availableCrops: String(values.get('availableCrops') ?? '').split(',').map((crop) => crop.trim()).filter(Boolean),
          experiences: String(values.get('experiences') ?? '').split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
          acceptTerms: values.get('acceptTerms') === 'on',
        }),
      })
      const result = await response.json() as { message?: string; error?: string; owner?: { farmName: string } }
      if (!response.ok) {
        setError(result.error ?? 'Registration could not be completed. Please try again.')
        return
      }
      setRegisteredFarm(result.owner?.farmName ?? String(values.get('farmName')))
      form.reset()
      notify('Farm registration submitted for review.')
    } catch {
      setError('Could not reach the registration service. Check the API connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  if (registeredFarm) {
    return <section className="panel registration-success"><span><CheckCircle2 size={26} /></span><p className="eyebrow">APPLICATION SUBMITTED</p><h2>{registeredFarm} is on its way.</h2><p>Your farm details have been saved securely. The ROOTQ team will review your application before activating an owner account.</p><button className="outline-button" onClick={() => setRegisteredFarm('')}>Register another farm</button></section>
  }

  return <div className="registration-layout"><form className="panel form-panel registration-form" onSubmit={submit}>
    <div className="panel-heading"><div><h2>Your details</h2><p>We’ll use these details to set up your farm owner account.</p></div><span className="step-pill">01 / 02</span></div>
    <div className="form-row"><label className="form-label">Full name<input name="ownerName" autoComplete="name" minLength={2} maxLength={80} placeholder="Your full name" required /></label><label className="form-label">Phone number<input name="phone" type="tel" autoComplete="tel" minLength={8} maxLength={20} placeholder="+91 98765 43210" required /></label></div>
    <label className="form-label">Email address<input name="email" type="email" autoComplete="email" maxLength={254} placeholder="you@example.com" required /></label>
    <div className="form-row"><label className="form-label">Password<input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} placeholder="At least 10 characters" required /></label><label className="form-label">Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" minLength={10} maxLength={128} placeholder="Re-enter password" required /></label></div>
    <div className="registration-divider"><span>YOUR FARM</span></div>
    <label className="form-label">Farm name<input name="farmName" minLength={2} maxLength={100} placeholder="Your farm’s registered name" required /></label>
    <label className="form-label">Farm category<select name="farmCategory" defaultValue="" required><option value="" disabled>Choose a category</option>{farmCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
    <label className="form-label">Farm description<textarea name="farmDescription" minLength={20} maxLength={2000} placeholder="Tell visitors about your crops, farming practices and what they can experience." required /></label>
    <label className="form-label">Actual farm address<textarea name="farmAddress" minLength={8} maxLength={500} placeholder="House / farm name, road, village, Kanthalloor, Idukki, Kerala, PIN" required /></label>
    <label className="form-label">Google Maps location<input name="mapUrl" type="url" maxLength={2048} placeholder="https://maps.google.com/…" required /></label>
    <div className="form-row"><label className="form-label">Latitude (optional)<input name="latitude" type="number" min="8" max="13" step="any" placeholder="e.g. 10.22" /></label><label className="form-label">Longitude (optional)<input name="longitude" type="number" min="74" max="78" step="any" placeholder="e.g. 77.14" /></label></div>
    <div className="form-row"><label className="form-label">Farm contact number<input name="contactPhone" type="tel" minLength={8} maxLength={20} placeholder="+91 98765 43210" required /></label><label className="form-label">Available crops<input name="availableCrops" placeholder="Strawberry, orange, vegetables" /></label></div>
    <label className="form-label">Farm experiences<textarea name="experiences" placeholder={'One experience per line, e.g.\nGuided farm tour\nSeasonal fruit picking'} /></label>
    <label className="form-label">Farm photo URLs<textarea name="photoUrls" placeholder={'Paste secure https image URLs, one per line.\nPrivate photo uploads need storage configuration.'} /></label>
    <label className="terms-check"><input name="acceptTerms" type="checkbox" required /><span>I confirm these details are correct and agree to ROOTQ reviewing my farm application.</span></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <button className="primary-button registration-submit" type="submit" disabled={busy}>{busy ? 'Submitting securely…' : 'Submit farm registration'} <ArrowRight size={15} /></button>
    <p className="registration-privacy"><ShieldCheck size={14} /> Your password is securely hashed before it is stored. Accounts remain pending until reviewed.</p>
  </form>
  <aside className="panel registration-aside"><div className="registration-aside-art"><Sprout size={38} /><Leaf size={22} /></div><p className="eyebrow">GROW WITH ROOTQ</p><h2>Bring your farm story to more people.</h2><p>Meet visitors who are excited to discover the people, produce, and places behind local farming.</p><ul><li><CheckCircle2 size={15} /> Share your farm and experiences</li><li><CheckCircle2 size={15} /> Manage bookings and visitor slots</li><li><CheckCircle2 size={15} /> Keep your farm in control</li></ul></aside></div>
}

function FarmProfile({ notify }: { notify: (message: string) => void }) {
  return <div className="form-layout"><section className="panel form-panel"><div className="panel-heading"><div><h2>About your farm</h2><p>Share what makes your place special.</p></div><span className="step-pill">01 / 03</span></div><label className="form-label">Farm name<input defaultValue="Mistwood Spice Garden" /></label><div className="form-row"><label className="form-label">Location<input defaultValue="Kanthalloor, Kerala" /></label><label className="form-label">Farm type<select defaultValue="Spice garden"><option>Spice garden</option><option>Fruit farm</option><option>Organic farm</option></select></label></div><label className="form-label">A little about your farm<textarea defaultValue="A family-run spice garden tucked into the misty hills of Kanthalloor. Come wander through our cardamom groves, meet our growers, and stay for a cup of something warm." /></label><label className="form-label">Farm photos<button className="upload-area" onClick={() => notify('Choose photos to upload')}><Upload size={19} /><strong>Upload farm photos</strong><small>JPG or PNG · up to 10 MB per image</small></button></label><div className="form-actions"><span>Last saved 2 hours ago</span><button className="primary-button" onClick={() => notify('Farm profile saved')}><Check size={15} /> Save changes</button></div></section><aside className="panel profile-aside"><div className="preview-image" /><h3>Your profile is looking good.</h3><p>A complete profile helps travellers fall in love with your farm before they arrive.</p><div className="completion-label"><span>Profile completion</span><strong>78%</strong></div><div className="progress-track"><i /></div><p className="check-line"><CheckCircle2 size={14} /> Farm details added</p><p className="check-line"><CheckCircle2 size={14} /> Location confirmed</p><p className="check-line pending"><Clock3 size={14} /> Add 2 more photos</p></aside></div>
}

function PricingPage({ notify }: { notify: (message: string) => void }) {
  const prices = [['🧑','Adult ticket','Ages 13 and above','450','₹'],['🧒','Child ticket','Ages 5–12 · under 5 visit free','250','₹'],['👨‍👩‍👧‍👦','Group discount','For groups of 10 or more','10','%'],['💳','Advance payment','Percentage due at booking','30','%']]
  return <div className="pricing-layout"><section className="panel form-panel"><div className="panel-heading"><div><h2>Ticket pricing</h2><p>Set prices that work for your farm and your visitors.</p></div><span className="step-pill">INR · ₹</span></div>{prices.map(([emoji,title,description,value,symbol]) => <div className="price-row" key={title}><span className="price-emoji">{emoji}</span><span className="price-title"><strong>{title}</strong><small>{description}</small></span><label className="price-input"><span>{symbol === '₹' ? symbol : ''}</span><input type="number" defaultValue={value} /><span>{symbol === '%' ? symbol : ''}</span></label></div>)}<p className="info-note"><CircleHelp size={15} /> Visitors pay the remaining balance at your farm. Update prices anytime.</p><button className="primary-button" onClick={() => notify('Pricing changes saved')}><Check size={15} /> Save pricing</button></section><section className="panel form-panel"><div className="panel-heading"><div><h2>Experiences</h2><p>Little moments worth the journey.</p></div><button className="icon-btn" onClick={() => notify('New experience form opened')} aria-label="Add experience"><Plus size={17} /></button></div>{[['🌿','Guided spice walk','45 min · included'],['🍵','Tea tasting session','30 min · ₹150 / person'],['🌱','Plant a sapling','20 min · ₹100 / person']].map(([emoji,title,detail]) => <div className="experience-row" key={title}><span>{emoji}</span><div><strong>{title}</strong><small>{detail}</small></div><button className="icon-btn" onClick={() => notify(`Edit ${title}`)} aria-label={`Edit ${title}`}><MoreHorizontal size={17} /></button></div>)}</section></div>
}

function AvailabilityPage({ notify }: { notify: (message: string) => void }) {
  return <div className="availability-layout"><section className="panel calendar-panel"><div className="calendar-toolbar"><button className="icon-btn" aria-label="Previous month">‹</button><div><strong>November 2026</strong><small>Capacity settings</small></div><button className="icon-btn" aria-label="Next month">›</button><button className="outline-button" onClick={() => notify('Showing today')}>Today</button></div><div className="calendar-grid weekdays">{['MON','TUE','WED','THU','FRI','SAT','SUN'].map((day) => <span key={day}>{day}</span>)}</div><div className="calendar-grid dates">{Array.from({ length: 35 }, (_, i) => { const day = i - 5; const actual = day > 0 && day <= 30; return <button key={i} className={`${actual ? '' : 'muted-day'} ${day === 11 ? 'today-day' : ''} ${[7,8,14,15,21,22,28,29].includes(day) ? 'busy-day' : ''}`} onClick={() => actual && notify(`Availability selected for November ${day}`)}>{actual ? day : day <= 0 ? day + 31 : day - 30}{actual && <i />}</button> })}</div><div className="calendar-legend"><span>● Available</span><span>● Almost full</span><span>● Selected</span></div></section><section className="panel form-panel"><div className="panel-heading"><div><h2>Wednesday, 11 Nov</h2><p>Daily capacity · 75 visitors</p></div><button className="icon-btn" aria-label="More options"><MoreHorizontal size={17} /></button></div><Slot time="10:00 AM" amount="19 of 25 visitors" width="76%" /><Slot time="12:30 PM" amount="11 of 25 visitors" width="42%" /><Slot time="03:00 PM" amount="22 of 25 visitors" width="88%" /><button className="full-outline" onClick={() => notify('New time slot added')}><Plus size={14} /> Add a time slot</button><div className="capacity-row"><span><Users size={16} /><span><strong>Daily visitor limit</strong><small>Maximum guests per day</small></span></span><strong>75 <button className="icon-btn" onClick={() => notify('Capacity setting updated')} aria-label="Edit daily visitor limit"><Settings size={14} /></button></strong></div></section></div>
}

function CheckInPage({ notify }: { notify: (message: string) => void }) {
  const [code, setCode] = useState('')
  return <div className="checkin-layout"><section className="panel scanner-panel"><div className="scan-preview"><QrCode size={72} /><strong>Camera preview</strong><small>Point the camera at a visitor’s ticket</small><i /><b /></div><p className="scanner-status">● CHECK-IN READY <span>·</span> 18 visitors expected today</p></section><section className="panel form-panel"><div className="panel-heading"><div><h2>Enter booking code</h2><p>Check in a guest without scanning.</p></div></div><label className="form-label">Booking reference<input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="e.g. RQ-2486" /></label><button className="primary-button full-width" onClick={() => notify(code ? `Booking ${code} checked in` : 'Enter a booking reference')}>Find booking <ArrowRight size={14} /></button><div className="offline-ready"><span>●</span><div><strong>Offline mode is ready</strong><small>Bookings last synced at 9:42 AM</small></div><CheckCircle2 size={16} /></div><div className="checkin-totals"><span><strong>Today’s check-ins</strong><small>Wednesday, 11 November</small></span><b>12 <small>/ 18</small></b></div><button className="full-outline" onClick={() => notify('Visitor list opened')}>View visitor list <ArrowRight size={14} /></button></section></div>
}

function ReportsPage() {
  return <div className="reports-layout"><section className="panel form-panel"><div className="panel-heading"><div><h2>Your farm is growing</h2><p>Booking activity over the last six months</p></div><select className="small-select"><option>Last 6 months</option><option>Last 30 days</option></select></div><ActivityChart /></section><section className="panel form-panel"><h2>Monthly summary</h2><p className="subtext">A good month for growing connections.</p>{[['Total bookings','248'],['Visitors welcomed','684'],['Gross revenue','₹1,42,650'],['Average rating','4.9 / 5']].map(([name,value]) => <div className="summary-row" key={name}><span>{name}</span><strong>{value}</strong></div>)}</section><section className="panel report-note"><ArrowUpRight size={19} /><div><strong>You're on a lovely upward trend.</strong><p>Bookings are up 14% compared to last month. Keep sharing the story of your farm.</p></div></section></div>
}

function PaymentReviewDialog({ booking, onClose, onDecision }: { booking: Booking; onClose: () => void; onDecision: (decision: 'approved' | 'rejected') => void }) {
  return <div className="modal-backdrop" onMouseDown={onClose}><section className="booking-modal review-modal" role="dialog" aria-modal="true" aria-labelledby="review-title" onMouseDown={(event) => event.stopPropagation()}><div className="modal-heading"><div><p className="eyebrow">PAYMENT VERIFICATION · {booking.id}</p><h2 id="review-title">Review payment</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close payment review"><X size={19} /></button></div><div className="review-visitor"><span className="visitor-initials">{booking.initials}</span><div><strong>{booking.visitor}</strong><small>{booking.farm} · {booking.date}</small></div><Status status="Payment review" /></div><div className="proof-preview"><div className="proof-heading"><span><Image size={14} /> PAYMENT SCREENSHOT</span></div><div className="proof-receipt"><span className="receipt-mark"><Check size={18} /></span><small>UPI PAYMENT</small><strong>{booking.amount}</strong><span>Paid to Mistwood Spice Garden</span><i>UPI Ref: 4286 1109 7542</i><b>SUCCESSFUL</b></div></div><div className="review-details"><span>Booking reference<strong>{booking.id}</strong></span><span>Visit date<strong>{booking.date}</strong></span><span>Visitors<strong>{booking.guests}</strong></span><span>Amount received<strong>{booking.amount}</strong></span></div><p className="review-note"><ShieldCheck size={14} /> Confirm the payment in your UPI app before approving this booking.</p><div className="review-actions"><button className="reject-button" onClick={() => onDecision('rejected')}>Reject payment</button><button className="primary-button" onClick={() => onDecision('approved')}><Check size={15} /> Approve & confirm</button></div></section></div>
}

function PageHeading({ eyebrow, title, subtitle, action }: { eyebrow: string; title: string; subtitle: string; action?: ReactNode }) {
  return <div className="page-heading"><div><p className="eyebrow"><i />{eyebrow}</p><h1>{title}<span>.</span></h1><p className="subtext">{subtitle}</p></div>{action}</div>
}

function Status({ status }: { status: Booking['status'] | 'Active' | 'Pending' | 'Under review' }) {
  const positive = status === 'Confirmed' || status === 'Active'
  return <span className={`status ${positive ? 'status-positive' : 'status-waiting'}`}><i />{status}</span>
}

function SimpleTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return <div className="table-scroll"><table className="data-table"><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}<th /></tr></thead><tbody>{rows.map((row) => <tr key={row[0]}>{row.map((cell, index) => <td key={`${cell}-${index}`}>{cell === 'Active' || cell === 'Pending' || cell === 'Under review' || cell === 'Confirmed' || cell === 'Payment review' ? <Status status={cell as Booking['status'] | 'Active' | 'Pending' | 'Under review'} /> : cell}</td>)}<td><button className="row-menu" aria-label={`View ${row[0]}`}><MoreHorizontal size={16} /></button></td></tr>)}</tbody></table></div>
}

function Slot({ time, amount, width }: { time: string; amount: string; width: string }) {
  return <div className="slot-row"><span>{time}</span><div className="slot-bar"><i style={{ width }} /></div><small>{amount}</small></div>
}

function ActivityChart() {
  return <div className="chart-area"><div className="chart-labels"><span>500</span><span>400</span><span>300</span><span>200</span><span>100</span></div><div className="chart-plot"><div className="chart-lines"><i /><i /><i /><i /><i /></div><div className="chart-bars">{[['Jun','42%'],['Jul','56%'],['Aug','49%'],['Sep','68%'],['Oct','77%'],['Nov','94%']].map(([month,height],index) => <div key={month}><i className={index === 5 ? 'chart-bar bar-latest' : 'chart-bar'} style={{ height }} /><small>{month}</small></div>)}</div></div></div>
}

function Footer() {
  return <footer className="page-footer"><span>© 2026 ROOTQ FarmVisit</span><span>Made for moments that matter <Leaf size={12} /></span></footer>
}

export default App
