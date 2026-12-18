import Link from 'next/link'
import { ArrowLeft, ArrowRight, BadgeCheck, Leaf, LockKeyhole, Sprout } from 'lucide-react'
import type { ReactNode } from 'react'
import { Brand } from '@/components/site-header'

export function AuthShell({
  mode,
  eyebrow,
  title,
  description,
  children,
}: {
  mode: 'login' | 'register'
  eyebrow: string
  title: string
  description: string
  children: ReactNode
}) {
  const isLogin = mode === 'login'

  return (
    <div className="min-h-screen bg-[#fbf9f4] text-[#1b1c19]">
      <header className="border-b border-[#1b382b]/10 bg-[#fbf9f4]/90">
        <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-7 lg:px-12">
          <Link href="/" className="inline-flex items-center gap-2 text-[10px] font-semibold text-[#424844] transition hover:text-[#042217]">
            <ArrowLeft size={14} /> <span className="hidden sm:inline">Back to home</span><span className="sm:hidden">Home</span>
          </Link>
          <Brand />
          <span className="inline-flex items-center gap-1.5 text-[8px] font-medium text-[#727974] sm:text-[9px]">
            <LockKeyhole size={12} className="text-[#486730]" /><span className="hidden sm:inline">Secure farmer portal</span><span className="sm:hidden">Secure</span>
          </span>
        </div>
      </header>

      <main className="mx-auto grid min-h-[calc(100vh-108px)] max-w-[1440px] items-start gap-5 px-4 py-5 sm:px-7 sm:py-8 lg:grid-cols-12 lg:gap-8 lg:px-12 lg:py-10">
        <aside className="lg:sticky lg:top-8 lg:col-span-5">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-md bg-[#c9eea9] text-[#314e1b]"><Leaf size={16} /></span>
            <span className="text-[8px] font-bold uppercase tracking-[.15em] text-[#486730]">ROOTQ · FarmVisit</span>
          </div>
          <p className="mt-4 text-[8px] font-bold uppercase tracking-[.16em] text-[#486730] sm:mt-6 sm:text-[9px]">{eyebrow}</p>
          <h1 className="mt-1 max-w-xl font-editorial text-3xl leading-tight tracking-tight text-[#042217] sm:text-4xl lg:text-5xl">{title}</h1>
          <p className="mt-2 max-w-xl text-[10px] leading-5 text-[#424844] sm:text-xs sm:leading-6">{description}</p>

          <div className="relative mt-4 h-[140px] overflow-hidden rounded-lg bg-gradient-to-br from-[#1b382b] via-[#304d3f] to-[#486730] sm:mt-6 sm:h-[210px] lg:h-[300px]">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_72%_15%,rgba(201,238,169,.32),transparent_38%)]" />
            <div className="absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-[#042217]/70 to-transparent" />
            <div className="absolute -bottom-16 left-[12%] h-[60%] w-[76%] rounded-[50%] bg-[#78915e]/50 blur-[1px]" />
            <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between sm:bottom-4 sm:left-4 sm:right-4">
              <div className="flex items-center gap-2 rounded-md bg-[#fbf9f4]/90 px-2 py-1.5 backdrop-blur">
                <Sprout size={15} className="text-[#486730]" />
                <span className="text-[8px] font-semibold text-[#042217] sm:text-[9px]">Local farms · real grower details</span>
              </div>
              <BadgeCheck size={18} className="text-[#c9eea9]" />
            </div>
            <div className="absolute right-4 top-4 hidden size-12 items-center justify-center rounded-full border border-[#c9eea9]/50 bg-[#fbf9f4]/10 text-[#c9eea9] sm:flex">
              <Leaf size={22} />
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {(isLogin
              ? [['01', 'Your farm'], ['02', 'Your profile'], ['03', 'Your dashboard']]
              : [['01', 'Submit details'], ['02', 'ROOTQ review'], ['03', 'Farm listing']]
            ).map(([number, label]) => (
              <div key={number} className="rounded-md bg-[#f0eee9] px-2 py-2">
                <span className="block text-[7px] font-bold tracking-wider text-[#486730]">{number}</span>
                <span className="mt-0.5 block text-[8px] font-semibold text-[#042217] sm:text-[9px]">{label}</span>
              </div>
            ))}
          </div>
        </aside>

        <section className="lg:col-span-7">
          <div className="relative overflow-hidden rounded-lg border border-[#c2c8c2]/70 bg-white shadow-[0_12px_42px_rgba(4,34,23,.06)]">
            <div className="h-1 bg-gradient-to-r from-[#042217] via-[#486730] to-[#c9eea9]" />
            <div className="p-4 sm:p-6 lg:p-8">
              {children}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-[8px] leading-4 text-[#727974]">
            <span>ROOTQ FarmVisit · Kanthalloor, Kerala</span>
            <span>{isLogin ? 'For registered farm owners' : 'Farm listings appear after approval'}</span>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#1b382b]/10 px-4 py-3 text-center text-[8px] uppercase tracking-wider text-[#727974] sm:px-7">
        © {new Date().getFullYear()} ROOTQ FarmVisit
        <Link href={isLogin ? '/register' : '/login'} className="ml-2 inline-flex items-center gap-1 font-bold text-[#486730] hover:text-[#042217]">
          {isLogin ? 'Apply to join' : 'Farmer login'} <ArrowRight size={10} />
        </Link>
      </footer>
    </div>
  )
}
