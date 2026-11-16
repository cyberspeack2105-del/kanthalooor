import Link from 'next/link'

export default function NotFound() {
  return <main className="grid min-h-screen place-items-center bg-cream px-5"><div className="max-w-md text-center"><p className="text-xs font-bold uppercase tracking-[.2em] text-leaf">404 · Trail not found</p><h1 className="mt-3 font-editorial text-5xl text-forest">That page has wandered off.</h1><p className="mt-4 text-sm leading-6 text-ink/60">The link may be incorrect, or this farm is no longer available.</p><Link href="/farms" className="mt-7 inline-flex min-h-12 items-center rounded-full bg-forest px-6 text-sm font-semibold text-white">Explore farms</Link></div></main>
}
