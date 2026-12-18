import Link from 'next/link'
import { ArrowRight, Clock3, MapPin, Sprout } from 'lucide-react'
import { FarmContactForm } from '@/components/farm-contact-form'
import { FarmGallery } from '@/components/farm-gallery'
import { EmptyContent, FarmSiteFrame, PageIntro, SectionHeading, VisitLink } from '@/components/farm-site'
import type { getPublicFarmWebsite } from '@/lib/public-farm-website'

type WebsiteData = NonNullable<Awaited<ReturnType<typeof getPublicFarmWebsite>>>

export function FarmHomepage({ data }: { data: WebsiteData }) {
  const { farm, content } = data
  const heroImage = content.gallery.find((item) => item.kind === 'image')
  const mapUrl = content.contact.mapUrl || farm.location.mapUrl || ''

  return <FarmSiteFrame data={data}>
    <main>
      <section className="relative isolate min-h-[620px] overflow-hidden bg-forest text-white">
        {heroImage && <img src={heroImage.url} alt={heroImage.altText} className="absolute inset-0 -z-20 size-full object-cover" />}
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#08271b]/90 via-[#08271b]/60 to-[#08271b]/10" />
        <div className="mx-auto flex min-h-[620px] max-w-7xl items-end px-5 pb-16 pt-28 sm:px-8 sm:pb-24">
          <div className="max-w-3xl">
            <p className="text-sm font-bold uppercase tracking-[.22em] text-lime-100">Farm · {farm.location.village || farm.location.address}</p>
            <h1 className="mt-5 font-editorial text-5xl leading-[1.05] sm:text-7xl">{content.homepage.heroTitle || farm.name}</h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-white/85">{content.homepage.heroSubtitle || 'Discover seasonal produce and guided farm visits in Kanthalloor.'}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <VisitLink slug={farm.slug} />
              <Link href="/contact" className="rounded-full border border-white/60 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10">Contact the farm</Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 md:grid-cols-[.8fr_1.2fr] md:py-24">
        <div><p className="text-xs font-bold uppercase tracking-[.2em] text-moss">Welcome</p><h2 className="mt-3 font-editorial text-4xl text-forest sm:text-5xl">A closer look at the farm</h2></div>
        <p className="text-lg leading-8 text-ink/70">{content.homepage.introduction || farm.description}</p>
      </section>

      <section className="bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <SectionHeading title="About the farm" />
          <div className="grid gap-8 md:grid-cols-2">
            <p className="leading-7 text-ink/70">{farm.description}</p>
            {content.about.history ? <p className="leading-7 text-ink/70">{content.about.history}</p> : <Link href="/about" className="inline-flex items-center gap-2 text-sm font-semibold text-forest">Discover the farm <ArrowRight size={16} /></Link>}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
        <SectionHeading title="Farm products" subtitle="Browse products currently listed by the farm." />
        {data.products.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.products.map((product) => <Link key={product.id} href={`/shop/products/${product.id}`} className="group overflow-hidden rounded-3xl border border-forest/10 bg-white">
            {product.imageUrl && <img src={product.imageUrl} alt={product.name} loading="lazy" className="aspect-[4/3] w-full object-cover transition duration-500 group-hover:scale-[1.02]" />}
            <div className="p-5"><p className="text-xs font-semibold uppercase tracking-widest text-moss">{product.category}</p><h3 className="mt-2 font-editorial text-2xl text-forest">{product.name}</h3><p className="mt-2 line-clamp-2 text-sm text-ink/60">{product.description}</p><p className="mt-4 font-semibold text-forest">₹{product.price.toLocaleString('en-IN')} / {product.unit}</p></div>
          </Link>)}
        </div> : <EmptyContent message="There are no in-stock products published at the moment." />}
      </section>

      <section className="bg-surface-container-low py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <SectionHeading title="Farm visit experiences" subtitle="Activities shown here are configured by the farm." />
          {content.activities.length ? <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {content.activities.slice(0, 6).map((activity) => <article key={activity.id} className="rounded-3xl bg-white p-6">
              {activity.imageUrls[0] && <img src={activity.imageUrls[0]} alt="" loading="lazy" className="mb-5 aspect-[16/9] w-full rounded-2xl object-cover" />}
              <h3 className="font-editorial text-2xl text-forest">{activity.name}</h3><p className="mt-3 text-sm leading-6 text-ink/65">{activity.description}</p>
              <div className="mt-4 flex flex-wrap gap-4 text-xs text-ink/55">
                {activity.durationMinutes && <span className="inline-flex items-center gap-1"><Clock3 size={14} />{activity.durationMinutes} min</span>}
                {activity.availability && <span>{activity.availability}</span>}
                {activity.pricePaise !== undefined && <span>₹{(activity.pricePaise / 100).toLocaleString('en-IN')}</span>}
              </div>
            </article>)}
          </div> : <EmptyContent message="Farm experiences have not been published yet." />}
          <Link href="/experiences" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-forest">View all experiences <ArrowRight size={16} /></Link>
        </div>
      </section>

      {(content.homepage.seasonalHighlights.length > 0 || content.seasons.length > 0) && <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
        <SectionHeading title="Seasonal highlights" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {content.homepage.seasonalHighlights.map((item) => <p key={item} className="rounded-2xl border border-forest/10 bg-white p-5 text-sm leading-6 text-ink/70">{item}</p>)}
          {content.seasons.filter((season) => season.availability !== 'ended').slice(0, 3).map((season) => <article key={season.id} className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-moss">{season.availability}</p><h3 className="mt-2 font-editorial text-2xl text-forest">{season.name}</h3>
            {season.announcement && <p className="mt-2 text-sm leading-6 text-ink/65">{season.announcement}</p>}
          </article>)}
        </div>
        <Link href="/seasons" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-forest">See seasonal information <ArrowRight size={16} /></Link>
      </section>}

      {content.gallery.length > 0 && <section className="bg-white py-16 sm:py-20"><div className="mx-auto max-w-7xl px-5 sm:px-8"><SectionHeading title="Farm gallery" /><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{content.gallery.slice(0, 3).map((item) => item.kind === 'image' ? <img key={item.id} src={item.url} alt={item.altText} loading="lazy" className="aspect-[4/3] w-full rounded-3xl object-cover" /> : <a key={item.id} href={item.url} target="_blank" rel="noreferrer" className="grid aspect-[4/3] place-items-center rounded-3xl bg-forest p-5 text-center font-semibold text-white">{item.caption || item.altText}</a>)}</div><Link href="/gallery" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-forest">Explore the gallery <ArrowRight size={16} /></Link></div></section>}

      {content.homepage.whyVisit.length > 0 && <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8"><SectionHeading title="Why visit our farm" /><ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{content.homepage.whyVisit.map((reason) => <li key={reason} className="flex gap-3 rounded-2xl bg-white p-5 text-sm leading-6 text-ink/70"><Sprout size={18} className="mt-0.5 shrink-0 text-moss" />{reason}</li>)}</ul></section>}

      <section className="bg-surface-container-low py-16 sm:py-20"><div className="mx-auto grid max-w-7xl gap-8 px-5 sm:px-8 md:grid-cols-2 md:items-center"><div><SectionHeading title="Find the farm" /><p className="flex gap-2 text-sm leading-6 text-ink/65"><MapPin size={18} className="mt-0.5 shrink-0 text-moss" />{farm.location.address}</p>{farm.location.village && <p className="mt-2 text-sm text-ink/60">{[farm.location.village, farm.location.district, farm.location.state, farm.location.pinCode].filter(Boolean).join(', ')}</p>}{mapUrl && <a href={mapUrl} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-forest">Open in Maps <ArrowRight size={16} /></a>}</div><div className="rounded-3xl bg-white p-8"><p className="font-editorial text-2xl text-forest">Plan your visit</p><p className="mt-3 text-sm leading-6 text-ink/65">Check visit details and availability before travelling.</p><div className="mt-5"><VisitLink slug={farm.slug} /></div></div></div></section>

      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8"><div className="rounded-3xl border border-forest/10 bg-white p-6 sm:flex sm:items-center sm:justify-between sm:gap-8 sm:p-9"><div><SectionHeading title="Contact the farm" subtitle="Use the contact details configured by the farm for visit and product enquiries." />{content.contact.phone && <a href={`tel:${content.contact.phone}`} className="mr-5 text-sm font-semibold text-forest">{content.contact.phone}</a>}{content.contact.email && <a href={`mailto:${content.contact.email}`} className="text-sm font-semibold text-forest">{content.contact.email}</a>}</div><Link href="/contact" className="mt-5 inline-flex shrink-0 rounded-full bg-forest px-5 py-3 text-sm font-semibold text-white sm:mt-0">Send an enquiry</Link></div></section>

      {data.reviews.length > 0 && <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8"><SectionHeading title="Visitor testimonials" subtitle="Published reviews from verified visitors." /><div className="grid gap-4 md:grid-cols-3">{data.reviews.map((review) => <blockquote key={review.id} className="rounded-2xl bg-white p-6"><p className="text-sm leading-6 text-ink/70">“{review.text}”</p><footer className="mt-4 text-xs font-semibold text-forest">{review.customerName} · {review.rating}/5</footer></blockquote>)}</div></section>}

      <section className="bg-forest py-14 text-white"><div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-5 sm:px-8 md:flex-row md:items-center"><div><h2 className="font-editorial text-3xl sm:text-4xl">Get in touch with the farm</h2><p className="mt-2 text-sm text-white/70">Ask about visits, activities or current availability.</p></div><Link href="/contact" className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-forest">Contact the farm</Link></div></section>
    </main>
  </FarmSiteFrame>
}

export function FarmAboutPage({ data }: { data: WebsiteData }) {
  const { farm, content } = data
  return <FarmSiteFrame data={data}><main className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24">
    <PageIntro eyebrow="About the farm" title={farm.name} description={content.homepage.introduction || farm.description} />
    <div className="grid gap-12 md:grid-cols-[1.2fr_.8fr]">
      <div className="space-y-10">
        {content.about.history && <section><SectionHeading title="Our story" /><p className="whitespace-pre-line leading-8 text-ink/70">{content.about.history}</p></section>}
        {content.about.farmingPractices.length > 0 && <section><SectionHeading title="Farming practices" /><ul className="space-y-3">{content.about.farmingPractices.map((practice) => <li key={practice} className="rounded-xl bg-white p-4 text-sm leading-6 text-ink/70">{practice}</li>)}</ul></section>}
        {content.about.highlights.length > 0 && <section><SectionHeading title="Farm highlights" /><ul className="grid gap-3 sm:grid-cols-2">{content.about.highlights.map((highlight) => <li key={highlight} className="rounded-xl border border-forest/10 p-4 text-sm text-ink/70">{highlight}</li>)}</ul></section>}
      </div>
      <aside className="space-y-5">
        {farm.images[0] && <img src={farm.images[0].url} alt={farm.images[0].altText} className="aspect-[4/3] w-full rounded-3xl object-cover" />}
        {content.about.ownerApproved && content.about.ownerName && <section className="rounded-3xl bg-white p-6"><SectionHeading title={content.about.ownerName} /><p className="whitespace-pre-line text-sm leading-7 text-ink/65">{content.about.ownerInformation}</p></section>}
      </aside>
    </div>
    {content.about.history === '' && content.about.farmingPractices.length === 0 && content.about.highlights.length === 0 && <EmptyContent message="Farm history and additional information have not been published yet." />}
  </main></FarmSiteFrame>
}

export function FarmOverviewPage({ data }: { data: WebsiteData }) {
  const { farm, content } = data
  const hours = farm.visitingHours.map((slot) => `${slot.startTime}–${slot.endTime}`).join(', ')
  return <FarmSiteFrame data={data}><main className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24">
    <PageIntro eyebrow="Our farm" title={farm.name} description={farm.description} />
    <div className="grid gap-8 md:grid-cols-2">
      <section className="rounded-3xl bg-white p-7"><SectionHeading title="Farm overview" /><dl className="space-y-4 text-sm"><InfoRow label="Farm area" value={content.farmDetails.area || farm.area || ''} /><InfoRow label="Location" value={[farm.location.village, farm.location.district, farm.location.state, farm.location.pinCode].filter(Boolean).join(', ')} /><InfoRow label="Opening hours" value={hours} /></dl></section>
      <section className="rounded-3xl bg-white p-7"><SectionHeading title="Berry varieties" /><ListOrEmpty values={content.farmDetails.berryVarieties.length ? content.farmDetails.berryVarieties : farm.crops} message="Berry varieties have not been configured." /></section>
      {content.farmDetails.cultivationDetails && <section className="rounded-3xl bg-white p-7 md:col-span-2"><SectionHeading title="Cultivation details" /><p className="whitespace-pre-line text-sm leading-7 text-ink/65">{content.farmDetails.cultivationDetails}</p></section>}
      <section className="rounded-3xl bg-white p-7 md:col-span-2"><SectionHeading title="Farm facilities" /><ListOrEmpty values={content.facilities.map((facility) => facility.name)} message="No facilities have been listed." /><Link href="/facilities" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-forest">View facilities <ArrowRight size={16} /></Link></section>
    </div>
  </main></FarmSiteFrame>
}

export function FarmGalleryPage({ data }: { data: WebsiteData }) {
  return <FarmSiteFrame data={data}><main className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24"><PageIntro eyebrow="Farm gallery" title="A view of the farm" description="Browse published farm photographs and videos." /><FarmGallery items={data.content.gallery} /></main></FarmSiteFrame>
}

export function FarmExperiencesPage({ data }: { data: WebsiteData }) {
  const activities = data.content.activities
  return <FarmSiteFrame data={data}><main className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24"><PageIntro eyebrow="Farm activities" title="Experiences at the farm" description="Activities, availability and pricing are configured by the farm." />{activities.length ? <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{activities.map((activity) => <article key={activity.id} className="overflow-hidden rounded-3xl bg-white shadow-sm">{activity.imageUrls[0] && <img src={activity.imageUrls[0]} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" />}<div className="p-6"><h2 className="font-editorial text-2xl text-forest">{activity.name}</h2><p className="mt-3 whitespace-pre-line text-sm leading-6 text-ink/65">{activity.description}</p><div className="mt-4 space-y-2 text-xs text-ink/55">{activity.durationMinutes && <p>Duration: {activity.durationMinutes} minutes</p>}{activity.pricePaise !== undefined && <p>Price: ₹{(activity.pricePaise / 100).toLocaleString('en-IN')}</p>}{activity.availability && <p>Availability: {activity.availability}</p>}</div></div></article>)}</div> : <EmptyContent message="No farm experiences have been published." />}</main></FarmSiteFrame>
}

export function FarmSeasonsPage({ data }: { data: WebsiteData }) {
  const seasons = data.content.seasons
  return <FarmSiteFrame data={data}><main className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24"><PageIntro eyebrow="Seasonal management" title="What's in season" description="Season dates and availability are maintained by the farm." />{seasons.length ? <div className="grid gap-5 md:grid-cols-2">{seasons.map((season) => <article key={season.id} className="overflow-hidden rounded-3xl bg-white shadow-sm">{season.imageUrl && <img src={season.imageUrl} alt="" loading="lazy" className="aspect-[16/8] w-full object-cover" />}<div className="p-6"><span className="rounded-full bg-mist px-3 py-1 text-xs font-semibold capitalize text-forest">{season.availability}</span><h2 className="mt-3 font-editorial text-2xl text-forest">{season.name}</h2><p className="mt-2 text-sm text-ink/55">{season.startDate}{season.endDate ? ` – ${season.endDate}` : ''}</p>{season.productNames.length > 0 && <p className="mt-3 text-sm text-ink/65">Products: {season.productNames.join(', ')}</p>}{season.announcement && <p className="mt-3 leading-6 text-ink/70">{season.announcement}</p>}</div></article>)}</div> : <EmptyContent message="Seasonal information has not been published yet." />}</main></FarmSiteFrame>
}

export function FarmFacilitiesPage({ data }: { data: WebsiteData }) {
  return <FarmSiteFrame data={data}><main className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24"><PageIntro eyebrow="Farm facilities" title="Plan your visit" description="Facilities shown below are enabled by the farm." />{data.content.facilities.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.content.facilities.map((facility) => <article key={facility.id} className="rounded-3xl bg-white p-6"><Sprout className="text-moss" /><h2 className="mt-4 font-editorial text-2xl text-forest">{facility.name}</h2>{facility.description && <p className="mt-2 text-sm leading-6 text-ink/65">{facility.description}</p>}</article>)}</div> : <EmptyContent message="No farm facilities have been configured." />}</main></FarmSiteFrame>
}

export function FarmContactPage({ data }: { data: WebsiteData }) {
  const { farm, content } = data
  const contact = content.contact
  const mapUrl = contact.mapUrl || farm.location.mapUrl || ''
  const whatsapp = contact.whatsapp || farm.whatsappNumber
  return <FarmSiteFrame data={data}><main className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24"><PageIntro eyebrow="Contact" title="Talk to the farm" description="Send an enquiry or use the contact details configured by the farm." /><div className="grid gap-10 lg:grid-cols-[.8fr_1.2fr]"><section className="space-y-5 rounded-3xl bg-white p-6 sm:p-8"><SectionHeading title="Farm contact details" /><p className="text-sm leading-6 text-ink/65">{farm.location.address}</p>{contact.phone && <p><a className="text-sm font-semibold text-forest" href={`tel:${contact.phone}`}>{contact.phone}</a></p>}{contact.email && <p><a className="text-sm font-semibold text-forest" href={`mailto:${contact.email}`}>{contact.email}</a></p>}{whatsapp && <a href={`https://wa.me/${whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="inline-flex rounded-full bg-mist px-5 py-3 text-sm font-semibold text-forest">Chat on WhatsApp</a>}{contact.businessHours && <p className="whitespace-pre-line text-sm leading-6 text-ink/65">{contact.businessHours}</p>}{mapUrl && <a href={mapUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-forest">Open Google Maps <MapPin size={16} /></a>}</section><FarmContactForm /></div></main></FarmSiteFrame>
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return <div className="grid grid-cols-[130px_1fr] gap-3 border-b border-forest/10 pb-3"><dt className="font-semibold text-forest">{label}</dt><dd className="text-ink/65">{value || 'Not provided'}</dd></div>
}

function ListOrEmpty({ values, message }: { values: string[]; message: string }) {
  return values.length ? <ul className="flex flex-wrap gap-2">{values.map((value) => <li key={value} className="rounded-full bg-mist px-3 py-2 text-sm text-forest">{value}</li>)}</ul> : <p className="text-sm text-ink/55">{message}</p>
}
