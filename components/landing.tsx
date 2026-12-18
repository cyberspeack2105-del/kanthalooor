'use client'

import { type FormEvent, type SVGProps, useEffect, useId, useRef, useState } from 'react'
import BounceCards from '@/components/BounceCards'

type Particle = {
  x: number
  y: number
  depth: number
  shape: number
  angle: number
  rotation: number
  speed: number
  velocityX: number
  velocityY: number
}

const whatsappNumber = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? '').replace(/\D/g, '')
const instagramUrl = process.env.NEXT_PUBLIC_INSTAGRAM_URL ?? ''
const contactEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? ''

const products = [
  { name: 'Fresh Strawberries', description: 'Picked fresh from the hills of Kanthalloor.', image: 'https://images.unsplash.com/photo-1724152312974-d4d48b8b36fd?w=960&h=720&fit=crop' },
  { name: 'Strawberry Products', description: 'Made from our own strawberries.', image: 'https://images.unsplash.com/photo-1762846818262-33c197852fa8?w=960&h=720&fit=crop' },
  { name: 'Honey', description: 'Local honey from the region.', image: 'https://images.unsplash.com/photo-1721407964262-f9864b562453?w=960&h=720&fit=crop' },
  { name: 'Passion Fruit', description: 'Fresh passion fruit from the area.', image: 'https://images.unsplash.com/photo-1776394254711-4a0d7345269a?w=960&h=720&fit=crop' },
  { name: 'Marayoor Jaggery', description: 'Traditional jaggery from Marayoor.', image: 'https://images.unsplash.com/photo-1763440519433-5467759054fc?w=960&h=720&fit=crop' },
  { name: 'Idukki Spices', description: 'Spices from the Idukki hills.', image: 'https://picsum.photos/seed/e/800/1000' },
] as const

const gallery = [
  'Strawberry Farm',
  'Fresh Harvest',
  'Farm Activities',
  'Our Products',
  'Farm Visitors',
  'Kanthalloor Nature',
] as const

const farmStages = [
  ['01', 'Grown in Kanthalloor', 'Where every berry begins.'],
  ['02', 'In the Field', 'Row by row, the plants fill with green.'],
  ['03', 'Carefully Harvested', 'From plant to basket.'],
  ['04', 'Quality Checked', 'Chosen with care.'],
  ['05', 'Packed with Care', 'Ready for the journey.'],
  ['06', 'Delivered to You', 'Fresh to your door. Experience the taste of Kanthalloor.'],
] as const

const farmImages = [
  'https://picsum.photos/seed/a/1200/900',
  'https://picsum.photos/seed/b/1200/900',
  'https://picsum.photos/seed/c/1200/900',
  'https://picsum.photos/seed/d/1200/900',
  'https://picsum.photos/seed/e/1200/900',
  'https://images.unsplash.com/photo-1724152312974-d4d48b8b36fd?w=1200&h=900&fit=crop',
] as const

function BerryMark({ className, dataSp, ...props }: SVGProps<SVGSVGElement> & { dataSp?: string }) {
  const gradientId = useId().replace(/:/g, '')

  return (
    <svg {...props} className={className} data-sp={dataSp} viewBox="0 0 100 120" aria-hidden="true">
      <radialGradient id={gradientId} cx=".35" cy=".3" r=".9">
        <stop offset="0" stopColor="#ff7a80" />
        <stop offset=".45" stopColor="#E3202F" />
        <stop offset="1" stopColor="#9c1220" />
      </radialGradient>
      <path d="M50 112C22 98 6 66 12 40c4-16 20-22 38-18 18-4 34 2 38 18 6 26-10 58-38 72z" fill={`url(#${gradientId})`} />
      <ellipse cx="34" cy="38" rx="10" ry="5" fill="#fff" opacity=".35" transform="rotate(-25 34 38)" />
      <g fill="#f6d56f">
        {[['34','48'],['50','44'],['66','48'],['26','64'],['42','62'],['58','62'],['74','64'],['34','80'],['50','78'],['66','80'],['42','95'],['58','95']].map(([cx, cy]) => (
          <ellipse key={`${cx}-${cy}`} cx={cx} cy={cy} rx="2.2" ry="3.4" />
        ))}
      </g>
      <path d="M50 26L34 10 46 20 50 4 54 20 66 10z M50 26L24 20 40 30z M50 26L76 20 60 30z" fill="#4C7A3A" />
    </svg>
  )
}

export function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [farmStage, setFarmStage] = useState(0)
  const [productIndex, setProductIndex] = useState(0)
  const [bounceLayout, setBounceLayout] = useState({ cardSize: 190, spread: 72, height: 360 })
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [formMessage, setFormMessage] = useState('')
  const pageRef = useRef<HTMLDivElement>(null)
  const backgroundRef = useRef<HTMLDivElement>(null)
  const softOrbRef = useRef<HTMLDivElement>(null)
  const coralOrbRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const scrollProgressRef = useRef<HTMLDivElement>(null)
  const marqueeRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const media = window.matchMedia('(max-width: 560px)')
    const updateLayout = () => {
      setBounceLayout(media.matches
        ? { cardSize: 130, spread: 34, height: 300 }
        : { cardSize: 190, spread: 72, height: 360 })
    }
    updateLayout()
    media.addEventListener('change', updateLayout)
    return () => media.removeEventListener('change', updateLayout)
  }, [])

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const sections = Array.from(pageRef.current?.querySelectorAll<HTMLElement>('[data-c]') ?? [])
    const mobile = window.innerWidth <= 900
    if (coralOrbRef.current) {
      coralOrbRef.current.style.left = `${mobile ? 50 : 62}%`
      coralOrbRef.current.style.top = '-8%'
      coralOrbRef.current.style.transform = `translate(-50%, -50%) scale(${mobile ? 0.7 : 1})`
    }
    if (softOrbRef.current) {
      softOrbRef.current.style.left = `${mobile ? 30 : 14}%`
      softOrbRef.current.style.top = '72%'
      softOrbRef.current.style.transform = `translate(-50%, -50%) scale(${mobile ? 0.6 : 0.8})`
    }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const coordinates = (entry.target as HTMLElement).dataset.c
        if (!coordinates) continue
        const [x, y, scale] = coordinates.split(',').map(Number)
        const isMobile = window.innerWidth <= 900
        if (coralOrbRef.current) {
          coralOrbRef.current.style.left = `${isMobile ? 50 : x}%`
          coralOrbRef.current.style.top = `${y}%`
          coralOrbRef.current.style.transform = `translate(-50%, -50%) scale(${scale * (isMobile ? 0.7 : 1)})`
        }
        if (softOrbRef.current) {
          softOrbRef.current.style.left = `${isMobile ? 30 : x > 50 ? x - 48 : x + 48}%`
          softOrbRef.current.style.top = `${y > 40 ? y - 38 : y + 42}%`
          softOrbRef.current.style.transform = `translate(-50%, -50%) scale(${scale * (isMobile ? 0.6 : 0.8)})`
        }
      }
    }, { rootMargin: '-48% 0px -48% 0px' })
    sections.forEach((section) => observer.observe(section))
    if (reducedMotion) {
      return () => observer.disconnect()
    }

    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    const background = backgroundRef.current
    if (!canvas || !context || !background) {
      observer.disconnect()
      return
    }

    let width = 0
    let height = 0
    let frame = 0
    let previousScroll = window.scrollY
    let scrollVelocity = 0
    let pointerX = -999
    let pointerY = -999
    let targetX = 0
    let targetY = 0
    let offsetX = 0
    let offsetY = 0
    let lightX = 72
    let lightY = 24
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    const particles: Particle[] = []

    const resize = () => {
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = width * pixelRatio
      canvas.height = height * pixelRatio
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
      const count = width < 900 ? 24 : 64
      while (particles.length < count) {
        const index = particles.length
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          depth: Math.random() * 0.85 + 0.4,
          shape: index % 10 === 0 ? 3 : index % 7 === 0 ? 4 : index % 3,
          angle: Math.random() * 6,
          rotation: Math.random() * 6,
          speed: Math.random() * 0.5 + 0.25,
          velocityX: 0,
          velocityY: 0,
        })
      }
      particles.length = count
    }

    const movePointer = (event: PointerEvent) => {
      pointerX = event.clientX
      pointerY = event.clientY
      targetX = (event.clientX / width - 0.5) * -24
      targetY = (event.clientY / height - 0.5) * -24
      lightX = event.clientX / width * 100
      lightY = event.clientY / height * 100
    }

    const drawShape = (shape: number, depth: number) => {
      context.beginPath()
      if (shape === 0) {
        context.ellipse(0, 0, 2.4 * depth, 4 * depth, 0, 0, Math.PI * 2)
      } else if (shape === 1) {
        const size = 9 * depth
        context.moveTo(0, -size)
        context.bezierCurveTo(size * 0.8, -size * 0.4, size * 0.6, size * 0.7, 0, size)
        context.bezierCurveTo(-size * 0.6, size * 0.7, -size * 0.8, -size * 0.4, 0, -size)
      } else if (shape === 2) {
        const size = 11 * depth
        context.moveTo(-size, 0)
        context.quadraticCurveTo(0, -size * 0.55, size, 0)
        context.quadraticCurveTo(0, size * 0.55, -size, 0)
      } else if (shape === 4) {
        context.arc(0, 0, 5.5 * depth, 0, Math.PI * 2)
      } else {
        const size = 8.5 * depth
        context.moveTo(0, size)
        context.bezierCurveTo(-size * 1.1, size * 0.2, -size * 0.8, -size * 0.8, 0, -size * 0.7)
        context.bezierCurveTo(size * 0.8, -size * 0.8, size * 1.1, size * 0.2, 0, size)
      }
      context.fill()
      if (shape === 3) {
        context.fillStyle = '#4C7A3A'
        context.beginPath()
        context.ellipse(0, -6 * depth, 4 * depth, 1.8 * depth, 0, 0, Math.PI * 2)
        context.fill()
      }
    }

    const colors = ['#f2c14e', '#ffb3b8', '#4C7A3A', '#E3202F', '#ffffff']
    const animate = (time: number) => {
      context.clearRect(0, 0, width, height)
      scrollVelocity += (Math.max(-40, Math.min(40, window.scrollY - previousScroll)) - scrollVelocity) * 0.08
      previousScroll = window.scrollY
      offsetX += (targetX - offsetX) * 0.04
      offsetY += (targetY - offsetY) * 0.04
      background.style.setProperty('--kb-pointer-x', `${offsetX}px`)
      background.style.setProperty('--kb-pointer-y', `${offsetY}px`)
      background.style.setProperty('--kb-light-x', `${lightX.toFixed(1)}%`)
      background.style.setProperty('--kb-light-y', `${lightY.toFixed(1)}%`)
      const gust = Math.sin(time * 0.0004) * 0.25

      for (const particle of particles) {
        particle.angle += 0.012 * particle.speed
        particle.rotation += 0.01 * particle.speed + Math.abs(scrollVelocity) * 0.002
        const dx = particle.x - pointerX
        const dy = particle.y - pointerY
        const distance = Math.hypot(dx, dy)
        if (distance > 0 && distance < 120) {
          const force = (120 - distance) / 120 * 0.65
          particle.velocityX += dx / distance * force
          particle.velocityY += dy / distance * force
        }
        particle.velocityX *= 0.95
        particle.velocityY *= 0.95
        particle.y += particle.speed * particle.depth * 0.55 - scrollVelocity * particle.depth * 0.3 + particle.velocityY
        particle.x += Math.sin(particle.angle) * 0.45 * particle.depth + (gust + scrollVelocity * 0.04) * particle.depth * 2 + particle.velocityX
        if (particle.y > height + 24) particle.y = -24
        if (particle.y < -24) particle.y = height + 24
        if (particle.x > width + 24) particle.x = -24
        if (particle.x < -24) particle.x = width + 24
        context.save()
        context.translate(particle.x, particle.y)
        context.rotate(particle.rotation)
        context.globalAlpha = (particle.shape === 4 ? 0.18 : 0.28) + particle.depth * 0.38
        context.fillStyle = colors[particle.shape]
        drawShape(particle.shape, particle.depth)
        context.restore()
      }
      frame = window.requestAnimationFrame(animate)
    }

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', movePointer, { passive: true })
    frame = window.requestAnimationFrame(animate)
    return () => {
      observer.disconnect()
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', movePointer)
    }
  }, [])

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        }
      })
    }, { threshold: 0.15 })
    pageRef.current?.querySelectorAll('.kb-reveal').forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let frame = 0
    const handleScroll = () => {
      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(() => {
        const scrollable = document.documentElement.scrollHeight - window.innerHeight
        if (scrollProgressRef.current) {
          scrollProgressRef.current.style.transform = `scaleX(${scrollable > 0 ? window.scrollY / scrollable : 0})`
        }
        setScrolled(window.scrollY > 40)

        const wordmark = pageRef.current?.querySelector<HTMLElement>('.kb-wordmark')
        if (wordmark) wordmark.style.transform = `translate3d(${-window.scrollY * 0.12}px, 0, 0)`
        const documentProgress = scrollable > 0 ? window.scrollY / scrollable : 0
        pageRef.current?.querySelectorAll<HTMLElement>('.kb-floating-berry[data-sp]').forEach((berry) => {
          berry.style.setProperty('--kb-parallax-y', `${documentProgress * Number(berry.dataset.sp)}px`)
        })
        const home = pageRef.current?.querySelector<HTMLElement>('#home')
        const heroCopy = home?.querySelector<HTMLElement>('.kb-hero-copy')
        if (home && heroCopy) {
          if (window.innerWidth <= 560) {
            heroCopy.style.removeProperty('transform')
            heroCopy.style.removeProperty('opacity')
          } else {
            const homeProgress = Math.min(Math.max((window.innerHeight - home.getBoundingClientRect().bottom) / window.innerHeight, 0), 1)
            heroCopy.style.transform = `translate3d(0, ${homeProgress * -90}px, 0)`
            heroCopy.style.opacity = `${1 - homeProgress * 0.85}`
          }
        }
        const badge = pageRef.current?.querySelector<HTMLElement>('.kb-round-badge')
        if (badge) {
          const homeHeight = home?.offsetHeight ?? window.innerHeight
          const heroProgress = Math.min(Math.max(window.scrollY / homeHeight, 0), 1)
          badge.style.setProperty('--kb-scroll-y', `${heroProgress * -160}px`)
        }
        const marquee = marqueeRef.current
        if (marquee) {
          const bounds = marquee.getBoundingClientRect()
          const progress = Math.min(Math.max((window.innerHeight - bounds.top) / (window.innerHeight + bounds.height), 0), 1)
          marquee.style.transform = `translate3d(${10 - progress * 50}%, 0, 0)`
        }

      })
    }
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    window.addEventListener('resize', handleScroll)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', handleScroll)
      window.removeEventListener('resize', handleScroll)
    }
  }, [])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => event.key === 'Escape' && setLightbox(null)
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('n') || '')
    const email = String(data.get('e') || '')
    const phone = String(data.get('p') || '')
    const subject = String(data.get('s') || 'Enquiry')
    const message = String(data.get('m') || '')
    const body = `Name: ${name}\nEmail: ${email}\nPhone: ${phone}\n\n${message}`
    if (whatsappNumber) {
      window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(body)}`, '_blank', 'noopener,noreferrer')
      setFormMessage('Your message has been prepared in WhatsApp.')
    } else if (contactEmail) {
      window.location.href = `mailto:${contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
      setFormMessage('Your email app has been opened with the enquiry details.')
    } else {
      setFormMessage('Form is ready. Add a WhatsApp number or email in the landing page configuration to send messages.')
    }
  }

  return (
    <div className="kanthalloor-redesign" ref={pageRef}>
      <div className="kb-background" ref={backgroundRef} aria-hidden="true">
        <div className="kb-soft-orb" ref={softOrbRef} />
        <div className="kb-coral-orb" ref={coralOrbRef} />
        <div className="kb-orbit" />
        <svg className="kb-wave" viewBox="0 0 2400 160" preserveAspectRatio="none">
          <path d="M0 60Q150 0 300 60T600 60T900 60T1200 60T1500 60T1800 60T2100 60T2400 60V160H0Z" />
        </svg>
        <svg className="kb-wave kb-wave-secondary" viewBox="0 0 2400 160" preserveAspectRatio="none">
          <path d="M0 60Q150 0 300 60T600 60T900 60T1200 60T1500 60T1800 60T2100 60T2400 60V160H0Z" />
        </svg>
        <i className="kb-bokeh kb-bokeh-one" />
        <i className="kb-bokeh kb-bokeh-two" />
        <i className="kb-bokeh kb-bokeh-three" />
        <BerryMark className="kb-floating-berry kb-floating-berry-one" dataSp="-120" />
        <BerryMark className="kb-floating-berry kb-floating-berry-two" dataSp="-260" />
        <BerryMark className="kb-floating-berry kb-floating-berry-three" dataSp="-180" />
        {Array.from({ length: 14 }, (_, index) => (
          <i
            className="kb-bubble"
            key={index}
            style={{
              left: `${(index * 37 + 13) % 100}%`,
              width: `${12 + (index * 17) % 46}px`,
              height: `${12 + (index * 17) % 46}px`,
              animationDuration: `${12 + (index * 7) % 14}s`,
              animationDelay: `${-((index * 11) % 20)}s`,
            }}
          />
        ))}
      </div>
      <canvas className="kb-particle-canvas" ref={canvasRef} aria-hidden="true" />
      <div className="kb-scroll-progress" ref={scrollProgressRef} aria-hidden="true" />

      <nav className={`kb-nav${scrolled ? ' scrolled' : ''}`} aria-label="Main navigation">
        <a className="kb-logo" href="#home" onClick={() => setMenuOpen(false)}>
          <BerryMark />
          <span>KANTHALLOOR BERRIES</span>
        </a>
        <div className={`kb-links${menuOpen ? ' open' : ''}`}>
          {[
            ['Home', 'home'],
            ['About', 'about'],
            ['Our Farm', 'farm'],
            ['Products', 'products'],
            ['Gallery', 'gallery'],
            ['Contact', 'contact'],
          ].map(([label, id]) => (
            <a key={id} href={`#${id}`} onClick={() => setMenuOpen(false)}>{label}</a>
          ))}
        </div>
        <a className="kb-button kb-primary kb-nav-book" href="#contact">Book a Visit</a>
        <button className="kb-menu-button" type="button" aria-label="Toggle menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
          <span /><span /><span />
        </button>
      </nav>

      <main className="kb-main">
        <section id="home" data-c="62,-8,1" className="kb-section kb-hero">
          <div className="kb-wordmark" aria-hidden="true">BERRIES</div>
          <div className="kb-round-badge" aria-hidden="true">
            <svg viewBox="0 0 200 200">
              <defs>
                <path id="kb-badge-circle" d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" />
              </defs>
              <text fontSize="17" fontWeight="800" fill="#7A0F1B">
                <textPath href="#kb-badge-circle" textLength="485" lengthAdjust="spacing">
                  FRESH · KANTHALLOOR · BERRIES ·
                </textPath>
              </text>
              <circle cx="100" cy="100" r="46" fill="#E3202F" />
              <BerryMark x="76" y="72" width="48" height="56" />
            </svg>
          </div>
          <div className="kb-hero-copy">
            <h1>Discover the Sweetness of Kanthalloor</h1>
            <p><strong>Fresh Strawberries. Beautiful Nature. Unforgettable Experiences.</strong></p>
            <p>Welcome to KANTHALLOOR BERRIES, where you can discover fresh farm products, experience strawberry farming and explore the natural beauty of Kanthalloor.</p>
            <div className="kb-actions">
              <a className="kb-button kb-primary" href="#farm">Explore Our Farm</a>
              <a className="kb-button" href="#contact">Book a Visit</a>
            </div>
          </div>
        </section>

        <div className="kb-marquee" aria-hidden="true">
          <span ref={marqueeRef}>KANTHALLOOR BERRIES &nbsp;•&nbsp; FRESH FROM THE HILLS &nbsp;•&nbsp; KANTHALLOOR BERRIES &nbsp;•&nbsp; FRESH FROM THE HILLS &nbsp;•&nbsp;</span>
        </div>

        <section id="about" data-c="-45,40,.8" className="kb-section kb-about">
          <div className="kb-about-copy kb-reveal">
            <h2>Where Freshness Meets Nature</h2>
            <p><strong>Growing Freshness, Creating Experiences.</strong></p>
            <p>Located in the beautiful region of Kanthalloor, KANTHALLOOR BERRIES brings together agriculture, fresh farm products and memorable farm experiences. Discover our story and explore the beauty of farming.</p>
            <div className="facts">
              <div><strong>Our Story</strong><br />Add your own story here.</div>
              <div><strong>Our Mission</strong><br />Add your mission here.</div>
              <div><strong>Our Vision</strong><br />Add your vision here.</div>
            </div>
            <div className="kb-actions"><a className="kb-button kb-primary" href="#farm">Discover Our Story</a></div>
          </div>
        </section>

        <section id="farm" data-c="70,30,.75" className="kb-farm">
          <h2 className="kb-farm-eyebrow">From Our Farm to You</h2>
          <div className="kb-farm-bounce-wrap" role="region" aria-label="Farm journey cards">
            <BounceCards
              images={farmImages.map((image, index) => ({ src: image, alt: `Farm journey: ${farmStages[index][1]}` }))}
              className="kb-farm-bounce"
              containerWidth={620}
              containerHeight={bounceLayout.height}
              cardSize={bounceLayout.cardSize}
              spread={bounceLayout.spread}
              transformStyles={farmStages.map((_, index) => {
                const offset = index - farmStage
                return `translate(${offset * bounceLayout.spread}px, ${Math.abs(offset) * 12}px) rotate(${offset * -4}deg)`
              })}
              rotation={12}
              arc={0}
              pushDistance={110}
              hoverScale={1.06}
              bounciness={0.6}
              animationDelay={0.15}
              animationStagger={0.06}
              borderWidth={5}
              borderColor="#ffffff"
              radius={22}
              shadow
              enableHover
              onCardClick={setFarmStage}
              style={{ width: '100%', maxWidth: '620px', height: `${bounceLayout.height}px` }}
            />
          </div>
          <div className="kb-bounce-controls">
            <button type="button" className="kb-bounce-arrow" aria-label="Previous farm stage" onClick={() => setFarmStage((stage) => (stage + farmStages.length - 1) % farmStages.length)}>←</button>
            <div className="kb-bounce-indicators" role="group" aria-label="Choose a farm stage">
              {farmStages.map(([number, title], index) => (
                <button
                  type="button"
                  key={number}
                  className={index === farmStage ? 'active' : ''}
                  aria-label={`Show stage ${number}: ${title}`}
                  aria-current={index === farmStage ? 'step' : undefined}
                  onClick={() => setFarmStage(index)}
                />
              ))}
            </div>
            <span className="kb-bounce-count" aria-live="polite">{String(farmStage + 1).padStart(2, '0')} / {String(farmStages.length).padStart(2, '0')}</span>
            <button type="button" className="kb-bounce-arrow" aria-label="Next farm stage" onClick={() => setFarmStage((stage) => (stage + 1) % farmStages.length)}>→</button>
          </div>
          <div className="kb-farm-selected" aria-live="polite">
            <span>{farmStages[farmStage][0]} / 06</span>
            <h3>{farmStages[farmStage][1]}</h3>
            <p>{farmStages[farmStage][2]}</p>
            {farmStage === 5 && (
              <div className="kb-actions">
                <a className="kb-button kb-primary" href={whatsappNumber ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent("Hi! I'd like to order fresh strawberries.")}` : '#contact'} target={whatsappNumber ? '_blank' : undefined} rel={whatsappNumber ? 'noopener noreferrer' : undefined}>Order Fresh Strawberries</a>
                <a className="kb-button kb-light" href="#products">See Products</a>
              </div>
            )}
          </div>
        </section>

        <section id="products" data-c="20,60,1.1" className="kb-section kb-content-section">
          <div className="kb-section-head kb-reveal">
            <h2>Fresh Picks From Our Farm</h2>
            <p>Discover the taste of Kanthalloor through our fresh farm products and local agricultural products.</p>
          </div>
          <div className="kb-product-bounce-wrap" role="region" aria-label="Farm products">
            <BounceCards
              images={products.map(({ name, image }) => ({ src: image, alt: name }))}
              className="kb-product-bounce"
              containerWidth={620}
              containerHeight={bounceLayout.height}
              cardSize={bounceLayout.cardSize}
              spread={bounceLayout.spread}
              transformStyles={products.map((_, index) => {
                const offset = index - productIndex
                return `translate(${offset * bounceLayout.spread}px, ${Math.abs(offset) * 12}px) rotate(${offset * -4}deg)`
              })}
              rotation={12}
              arc={0}
              pushDistance={110}
              hoverScale={1.06}
              bounciness={0.6}
              animationDelay={0.15}
              animationStagger={0.06}
              borderWidth={5}
              borderColor="#ffffff"
              radius={22}
              shadow
              enableHover
              onCardClick={setProductIndex}
              style={{ width: '100%', maxWidth: '620px', height: `${bounceLayout.height}px` }}
            />
          </div>
          <div className="kb-product-selector" role="group" aria-label="Choose a product">
            {products.map(({ name }, index) => (
              <button
                type="button"
                key={name}
                className={index === productIndex ? 'active' : ''}
                aria-pressed={index === productIndex}
                onClick={() => setProductIndex(index)}
              >
                {name}
              </button>
            ))}
          </div>
          <article className="kb-product-selected" aria-live="polite">
            <span>{String(productIndex + 1).padStart(2, '0')} / 06</span>
            <h3>{products[productIndex].name}</h3>
            <p>{products[productIndex].description}</p>
            <div className="kb-actions">
              <a className="kb-button" href="#contact">Explore Product</a>
              <a className="kb-button kb-primary" href="#contact">Buy Now</a>
            </div>
          </article>
          <div className="kb-actions kb-all-products"><a className="kb-button kb-primary" href="#contact">Explore All Products</a></div>
        </section>

        <section id="gallery" data-c="-40,-5,.9" className="kb-section kb-content-section">
          <div className="kb-section-head kb-reveal">
            <h2>Life at KANTHALLOOR BERRIES</h2>
            <p>Explore beautiful moments from our farm, fresh harvests and the natural surroundings of Kanthalloor.</p>
          </div>
          <div className="kb-gallery">
            {gallery.map((label) => (
              <button className="kb-reveal" type="button" key={label} onClick={() => setLightbox(label)}>{label}</button>
            ))}
          </div>
        </section>

        <section id="contact" data-c="60,20,.85" className="kb-section kb-contact">
          <div className="kb-reveal">
            <h2>Let's Connect</h2>
            <p>Have questions about our products or want to plan a farm visit? Contact us. We would love to hear from you.</p>
            <div className="kb-contact-info">
              <div><strong>KANTHALLOOR BERRIES</strong></div>
              <div>Phone: [add phone]</div>
              <div>Email: [add email]</div>
              <div>WhatsApp: {whatsappNumber || '[add number]'}</div>
              <div>Location: Kanthalloor, Kerala, India</div>
              <a className="kb-button" href="https://www.google.com/maps/search/?api=1&query=Kanthalloor+Kerala" target="_blank" rel="noopener noreferrer">Open in Google Maps</a>
            </div>
          </div>
          <form className="kb-form kb-reveal" onSubmit={handleSubmit}>
            <input name="n" placeholder="Full name" required />
            <input name="e" type="email" placeholder="Email address" required />
            <input name="p" placeholder="Phone number" />
            <input name="s" placeholder="Subject" />
            <textarea name="m" rows={4} placeholder="Message" required />
            <button className="kb-button kb-primary" type="submit">Send Message</button>
            <div className="kb-form-message" role="status">{formMessage}</div>
          </form>
        </section>
      </main>

      <footer className="kb-footer">
        <div className="kb-footer-grid">
          <div>
            <a className="kb-logo kb-footer-logo" href="#home"><BerryMark /><span>KANTHALLOOR BERRIES</span></a>
            <p className="kb-footer-description">Fresh strawberries, farm products and farm experiences from Kanthalloor, Kerala.</p>
          </div>
          <div>
            <h3>Explore</h3>
            <a href="#about">About</a><a href="#farm">Our Farm</a><a href="#products">Products</a><a href="#gallery">Gallery</a><a href="#contact">Contact</a>
          </div>
          <div>
            <h3>Follow</h3>
            <a href={instagramUrl || '#contact'} target={instagramUrl ? '_blank' : undefined} rel={instagramUrl ? 'noopener noreferrer' : undefined}>Instagram</a>
            <a href={whatsappNumber ? `https://wa.me/${whatsappNumber}` : '#contact'} target={whatsappNumber ? '_blank' : undefined} rel={whatsappNumber ? 'noopener noreferrer' : undefined}>WhatsApp</a>
            <a href="#contact">Privacy Policy</a><a href="#contact">Terms and Conditions</a>
          </div>
        </div>
        <div className="kb-footer-copy">© 2026 KANTHALLOOR BERRIES. All Rights Reserved.</div>
      </footer>

      {lightbox && (
        <button className="kb-lightbox" type="button" onClick={() => setLightbox(null)}>
          {lightbox}<small>Click anywhere to close.</small>
        </button>
      )}
    </div>
  )
}
