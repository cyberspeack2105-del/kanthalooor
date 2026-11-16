'use client'

import { useEffect } from 'react'

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('Page rendering failed:', error.name)
  }, [error])

  return <main className="grid min-h-screen place-items-center bg-cream px-5"><div className="max-w-md rounded-3xl border border-forest/10 bg-white p-8 text-center"><h1 className="font-editorial text-3xl text-forest">Something went wrong</h1><p className="mt-3 text-sm leading-6 text-ink/60">We could not load this page. Please retry, or return to the farm directory.</p><div className="mt-6 flex justify-center gap-3"><button onClick={() => reset()} className="rounded-full bg-forest px-5 py-3 text-sm font-semibold text-white">Try again</button><a href="/farms" className="rounded-full border border-forest/15 px-5 py-3 text-sm font-semibold text-forest">Explore farms</a></div></div></main>
}
