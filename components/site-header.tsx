'use client'

import Link from 'next/link'
import Image from 'next/image'
import { CalendarDays, Compass, Info, Menu, ShoppingBag, TicketCheck, X } from 'lucide-react'
import { useState } from 'react'
import { useStoreCart } from '@/components/store-cart-provider'

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 sm:gap-3" aria-label="Kanthalloor Berries FarmVisit home">
      <span className="grid h-12 w-[72px] shrink-0 place-items-center overflow-hidden rounded-lg bg-white sm:h-14 sm:w-[84px]">
        <Image src="/kanthalloor-berries-logo.png" alt="Kanthalloor Berries" width={1152} height={768} className="h-full w-full object-contain" />
      </span>
      <span className="leading-none">
        <span className="block font-editorial text-lg font-bold tracking-tight text-forest sm:text-xl">FarmVisit</span>
        <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[.12em] text-moss">Western Ghats</span>
      </span>
    </Link>
  )
}

export function SiteHeader({ active = 'home' }: { active?: 'home' | 'farms' | 'register' | 'shop' }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { items } = useStoreCart()
  const cartCount = items.reduce((total, item) => total + item.quantity, 0)
  const closeMenu = () => setMenuOpen(false)

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-forest/10 bg-white/90 shadow-sm backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-12">
        <Brand />
        <button className="grid size-10 place-items-center rounded-xl border border-forest/10 text-forest md:hidden" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen}>
          {menuOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
        <nav className="hidden items-center gap-2 md:flex" aria-label="Main navigation">
          <Link className="inline-flex items-center gap-2 rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-moss" href="/farms#farms-grid" aria-current={active === 'farms' ? 'page' : undefined}><Compass size={17} /> Explore farms</Link>
          <Link className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-ink/70 transition-colors hover:bg-mist hover:text-forest" href="/farms"><CalendarDays size={17} /> Visit planning</Link>
          <Link className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-ink/70 transition-colors hover:bg-mist hover:text-forest" href="/shop" aria-current={active === 'shop' ? 'page' : undefined}><ShoppingBag size={17} /> Farm shop</Link>
          <Link className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-ink/70 transition-colors hover:bg-mist hover:text-forest" href="/shop/cart" aria-label={`Shopping cart, ${cartCount} items`}><ShoppingBag size={17} /> Cart{cartCount > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-moss px-1.5 py-0.5 text-[10px] font-bold text-white">{cartCount}</span>}</Link>
          <a className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-ink/70 transition-colors hover:bg-mist hover:text-forest" href="/#how-it-works"><Info size={17} /> How it works</a>
          <Link className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium text-ink/70 transition-colors hover:bg-mist hover:text-forest" href="/my-booking"><TicketCheck size={17} /> My bookings</Link>
          <Link className="rounded-lg px-3.5 py-2 text-sm font-medium text-ink/70 transition-colors hover:bg-mist hover:text-forest" href="/login">Farmer login</Link>
        </nav>
        <Link href="/register" className="hidden items-center gap-2 rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-white transition hover:bg-moss md:inline-flex">
          Register farm <span aria-hidden="true">↗</span>
        </Link>
      </div>
      {menuOpen && (
        <nav className="absolute inset-x-0 top-full flex flex-col gap-1 border-t border-forest/10 bg-white px-5 py-4 shadow-soft md:hidden" aria-label="Mobile navigation">
          <Link onClick={closeMenu} className="rounded-xl px-4 py-3 text-sm font-medium text-forest" href="/farms#farms-grid">Explore farms</Link>
          <Link onClick={closeMenu} className="rounded-xl px-4 py-3 text-sm font-medium text-forest" href="/farms">Visit planning</Link>
          <Link onClick={closeMenu} className="rounded-xl px-4 py-3 text-sm font-medium text-forest" href="/shop">Farm shop</Link>
          <Link onClick={closeMenu} className="flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium text-forest" href="/shop/cart"><span>Cart</span>{cartCount > 0 && <span className="rounded-full bg-mist px-2 py-1 text-xs">{cartCount}</span>}</Link>
          <Link onClick={closeMenu} className="rounded-xl px-4 py-3 text-sm font-medium text-forest" href="/#how-it-works">How it works</Link>
          <Link onClick={closeMenu} className="rounded-xl px-4 py-3 text-sm font-medium text-forest" href="/my-booking">My bookings</Link>
          <Link onClick={closeMenu} className="rounded-xl px-4 py-3 text-sm font-medium text-forest" href="/login">Farmer login</Link>
          <Link onClick={closeMenu} className="rounded-xl bg-forest px-4 py-3 text-sm font-semibold text-white" href="/register">Register your farm</Link>
        </nav>
      )}
    </header>
  )
}
