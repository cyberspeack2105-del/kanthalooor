import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, MessageCircle, PackageCheck } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'

export const metadata: Metadata = {
  title: 'Collection and Delivery Information',
  description: 'Learn how to arrange order collection or delivery directly with ROOTQ farm owners.',
}

export default function DeliveryInfoPage() {
  return (
    <>
      <SiteHeader active="shop" />
      <main className="min-h-screen bg-cream px-5 pb-16 pt-28 sm:px-8">
        <article className="mx-auto max-w-3xl rounded-3xl border border-forest/10 bg-white p-6 shadow-soft sm:p-10">
          <Link href="/shop" className="inline-flex items-center gap-2 text-sm font-semibold text-forest hover:underline"><ArrowLeft size={16} /> Farm Shop</Link>
          <span className="mt-7 grid size-12 place-items-center rounded-2xl bg-mist text-forest"><PackageCheck size={23} /></span>
          <p className="mt-5 text-xs font-bold uppercase tracking-wider text-moss">Collection and delivery</p>
          <h1 className="mt-2 font-editorial text-4xl font-bold text-forest">Arranged directly with your farm.</h1>
          <p className="mt-4 text-sm leading-7 text-ink/65">ROOTQ records your product order request and connects you with each farm through WhatsApp. The farm confirms product availability, collection or local delivery options, timing, and any extra charge directly with you.</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <section className="rounded-2xl bg-mist/70 p-5"><h2 className="font-semibold text-forest">No courier booking yet</h2><p className="mt-2 text-xs leading-5 text-ink/60">This page is informational only. ROOTQ does not calculate shipping, promise delivery dates, book couriers, or provide shipment tracking.</p></section>
            <section className="rounded-2xl bg-cream p-5"><h2 className="font-semibold text-forest">Payment stays between you and the farm</h2><p className="mt-2 text-xs leading-5 text-ink/60">The owner shares their GPay, PhonePe, or other UPI QR/ID in WhatsApp. Send the payment screenshot to the same chat after you transfer funds.</p></section>
          </div>
          <Link href="/shop" className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-xl bg-forest px-5 text-sm font-semibold text-white hover:bg-moss"><MessageCircle size={16} /> Browse farm products</Link>
        </article>
      </main>
    </>
  )
}
