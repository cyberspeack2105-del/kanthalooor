'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Leaf,
  MapPin,
  Minus,
  Plus,
  Search,
  ShoppingBasket,
  ShoppingBag,
  SlidersHorizontal,
  Sprout,
  Trash2,
} from 'lucide-react'
import { Brand, SiteHeader } from '@/components/site-header'
import { useStoreCart, type StoreCartItem } from '@/components/store-cart-provider'
import { readApiJson } from '@/lib/client-api'

type StoreProduct = Omit<StoreCartItem, 'quantity'> & { id: string; description: string }
type CatalogResponse = {
  products: StoreProduct[]
  categories: string[]
  farms: { id: string; slug: string; name: string }[]
  pagination: { page: number; pageSize: number; total: number; totalPages: number }
  error?: string
}

function formatPrice(price: number) {
  return `₹${price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

export function FarmShop() {
  const [products, setProducts] = useState<StoreProduct[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [farms, setFarms] = useState<CatalogResponse['farms']>([])
  const [search, setSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [category, setCategory] = useState('')
  const [farmSlug, setFarmSlug] = useState('')
  const [sort, setSort] = useState('recommended')
  const [page, setPage] = useState(1)
  const [totalProducts, setTotalProducts] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const { addItem, items, ready, storageError, setQuantity, removeItem } = useStoreCart()
  const cartCount = items.reduce((total, item) => total + item.quantity, 0)
  const cartSubtotal = items.reduce((total, item) => total + item.price * item.quantity, 0)

  const loadProducts = useCallback(async (signal?: AbortSignal) => {
    const params = new URLSearchParams({ page: String(page), sort })
    if (search) params.set('search', search)
    if (category) params.set('category', category)
    if (farmSlug) params.set('farm', farmSlug)
    const response = await fetch(`/api/store/products?${params}`, { signal, cache: 'no-store' })
    const result = await readApiJson<CatalogResponse>(response)
    if (!response.ok) throw new Error(result.error || 'Farm products could not be loaded.')
    setProducts(result.products)
    setCategories(result.categories)
    setFarms(result.farms)
    setTotalProducts(result.pagination.total)
    setTotalPages(result.pagination.totalPages)
  }, [category, farmSlug, page, search, sort])

  useEffect(() => {
    const initialFarm = new URLSearchParams(window.location.search).get('farm')
    if (initialFarm) setFarmSlug(initialFarm)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    void loadProducts(controller.signal)
      .catch((loadError: unknown) => {
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return
        setError(loadError instanceof Error ? loadError.message : 'Farm products could not be loaded.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [loadProducts])

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPage(1)
    setSearch(searchInput.trim())
  }

  const add = (product: StoreProduct, requestedQuantity: number) => {
    if (!product.farmId || !product.farmSlug || !product.farmName) {
      setNotice('This product is missing its farm details and cannot be added.')
      return
    }
    const alreadyInCart = items.find((item) => item.productId === product.id)?.quantity ?? 0
    const quantity = Math.min(requestedQuantity, Math.max(0, product.stock - alreadyInCart))
    if (quantity < 1) {
      setNotice(`${product.name} has no additional stock available.`)
      return
    }
    addItem({
      productId: product.id,
      name: product.name,
      category: product.category,
      price: product.price,
      unit: product.unit,
      stock: product.stock,
      imageUrl: product.imageUrl,
      imageAlt: product.imageAlt,
      farmId: product.farmId,
      farmSlug: product.farmSlug,
      farmName: product.farmName,
    }, quantity)
    setNotice(`${quantity} ${product.unit} of ${product.name} added to your basket.`)
  }

  const retryProducts = async () => {
    setLoading(true)
    setError('')
    try {
      await loadProducts()
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : 'Farm products could not be loaded.')
    } finally {
      setLoading(false)
    }
  }

  const clearFilters = () => {
    setCategory('')
    setFarmSlug('')
    setSearch('')
    setSearchInput('')
    setSort('recommended')
    setPage(1)
  }

  const searchForm = () => (
    <form onSubmit={submitSearch} className="relative flex w-full items-center">
      <Search size={16} className="pointer-events-none absolute left-3 text-[#727974]" />
      <input
        value={searchInput}
        onChange={(event) => setSearchInput(event.target.value)}
        maxLength={100}
        placeholder="Search farm products…"
        aria-label="Search farm products"
        className="min-h-10 w-full rounded-md border border-[#c2c8c2]/70 bg-white pl-9 pr-3 text-xs text-[#042217] outline-none transition focus:border-[#486730]"
      />
      <button type="submit" className="sr-only">Search products</button>
    </form>
  )

  return (
    <div className="min-h-screen bg-[#fbf9f4] text-[#1b1c19]">
      <header className="fixed inset-x-0 top-0 z-50 border-b border-[#1b382b]/10 bg-[#fbf9f4]/95 shadow-[0_1px_8px_rgba(27,56,43,.05)] backdrop-blur-xl">
        <div className="mx-auto max-w-[1600px] px-4 sm:px-7 lg:px-12">
          <div className="flex h-16 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Brand />
              <span className="hidden items-center gap-1.5 rounded-md bg-[#f0eee9] px-2.5 py-1.5 text-[9px] font-semibold text-[#424844] md:inline-flex"><MapPin size={12} className="text-[#486730]" /> Kanthalloor farm listings</span>
            </div>

            <div className="hidden max-w-xl flex-1 px-4 lg:block">{searchForm()}</div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden items-center gap-1.5 rounded-md bg-[#f0eee9] px-2.5 py-2 text-[9px] font-semibold text-[#486730] sm:flex"><span className={`size-1.5 rounded-full ${loading ? 'animate-pulse bg-[#727974]' : error ? 'bg-[#ba1a1a]' : 'bg-[#486730]'}`} />{loading ? 'Loading listings' : error ? 'Catalog unavailable' : `${totalProducts} listed products`}</span>
              <Link href="/shop/cart" className="hidden min-h-9 items-center gap-2 rounded-md bg-[#042217] px-3 text-[10px] font-semibold text-white sm:inline-flex" aria-label={`Basket, ${cartCount} items`}>
                <ShoppingBasket size={15} className="text-[#c9eea9]" /> Basket <span className="rounded-full bg-[#c9eea9] px-1.5 py-0.5 text-[9px] font-bold text-[#042217]">{cartCount}</span><span className="text-[#c9eea9]">{formatPrice(cartSubtotal)}</span>
              </Link>
              <Link href="/shop/cart" className="relative grid size-9 place-items-center rounded-md bg-[#042217] text-white sm:hidden" aria-label={`Open basket, ${cartCount} items`}>
                <ShoppingBasket size={17} />
                {cartCount > 0 && <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-[#c9eea9] px-1 text-[9px] font-bold text-[#042217]">{cartCount}</span>}
              </Link>
            </div>
          </div>

          <div className="pb-2 lg:hidden">{searchForm()}</div>

          <div className="flex items-center justify-between gap-3 overflow-x-auto border-t border-[#c2c8c2]/50 py-2">
            <nav className="flex shrink-0 items-center gap-1" aria-label="Farm shop navigation">
              <Link href="/shop" aria-current="page" className="rounded-md bg-[#1b382b] px-3 py-1.5 text-[10px] font-semibold text-white">Marketplace</Link>
              <Link href="/farms" className="rounded-md px-3 py-1.5 text-[10px] font-medium text-[#424844] transition hover:bg-[#eae8e3]">Farm visits</Link>
              <Link href="/shop/order-status" className="rounded-md px-3 py-1.5 text-[10px] font-medium text-[#424844] transition hover:bg-[#eae8e3]">My orders</Link>
              <Link href="/login" className="rounded-md px-3 py-1.5 text-[10px] font-medium text-[#424844] transition hover:bg-[#eae8e3]">Grower portal</Link>
            </nav>
            <div className="hidden shrink-0 items-center gap-1 xl:flex">
              <span className="mr-1 text-[8px] font-medium uppercase tracking-wider text-[#727974]">Categories</span>
              {categories.slice(0, 3).map((value) => <button key={value} type="button" onClick={() => { setCategory(category === value ? '' : value); setPage(1) }} className={`rounded-full px-2.5 py-1 text-[8px] font-semibold uppercase tracking-wide transition ${category === value ? 'bg-[#c9eea9] text-[#314e1b]' : 'bg-[#f0eee9] text-[#424844] hover:bg-[#eae8e3]'}`}>{value}</button>)}
            </div>
          </div>
        </div>
      </header>

      <main className="w-full pt-[138px] lg:pt-[108px]">
        {storageError && <p role="alert" className="mx-auto mb-2 max-w-[1600px] px-4 text-xs text-[#93000a] sm:px-7 lg:px-12">{storageError}</p>}
        <div className="flex w-full items-center justify-between gap-2 bg-[#042217] px-4 py-2 text-[8px] font-semibold uppercase tracking-[.13em] text-[#c9eea9] sm:px-7 lg:px-12">
          <div className="flex min-w-0 items-center gap-2"><span className={`size-1.5 shrink-0 rounded-full ${loading ? 'animate-pulse bg-[#c9eea9]' : error ? 'bg-[#ffdad6]' : 'bg-[#c9eea9]'}`} /><span className="truncate">{loading ? 'Loading approved product listings' : error ? 'Product listings unavailable' : `${totalProducts} approved in-stock product${totalProducts === 1 ? '' : 's'}`}</span><span className="hidden text-[#82a291] sm:inline">/</span><span className="hidden truncate font-medium text-[#82a291] sm:inline">Orders and payment are coordinated with each grower</span></div>
          <Link href="/shop/delivery-info" className="shrink-0 text-[#c9eea9] underline-offset-2 hover:underline">Order details <ArrowUpRight size={11} className="inline" /></Link>
        </div>

        <section className="w-full px-4 pb-3 pt-4 sm:px-7 lg:px-12">
          <div className="mx-auto flex max-w-[1600px] flex-col justify-between gap-4 rounded-lg bg-[#f0eee9] p-3 shadow-sm lg:flex-row lg:items-center lg:p-4">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="relative size-16 shrink-0 overflow-hidden rounded-md bg-[#eae8e3] sm:size-[76px]">
                {products[0]?.imageUrl ? <img src={products[0].imageUrl} alt={products[0].imageAlt} className="size-full object-cover" /> : <div className="grid size-full place-items-center text-[#486730]"><Sprout size={27} /></div>}
                <span className="absolute bottom-1 right-1 rounded bg-[#042217]/90 px-1 py-0.5 text-[7px] font-bold uppercase text-[#c9eea9]">FarmShop</span>
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-[#486730] px-1.5 py-0.5 text-[7px] font-bold uppercase tracking-wider text-white">Live catalog</span>
                  {products[0] && <span className="text-[8px] font-medium uppercase tracking-wider text-[#727974]">{products[0].category} · {products[0].farmName}</span>}
                </div>
                <h1 className="mt-1 truncate font-editorial text-lg leading-tight text-[#042217] sm:text-xl">{products[0]?.name ?? (loading ? 'Farm products from Kanthalloor' : 'Shop products from Kanthalloor farms')}</h1>
                <p className="mt-1 line-clamp-2 max-w-2xl text-[9px] leading-4 text-[#424844]">{products[0]?.description ?? 'Browse products published by ROOTQ-approved growers. Product availability and order details are confirmed directly with each farm.'}</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-md bg-[#eae8e3] px-3 py-2 lg:w-[390px] lg:shrink-0">
              <SpotlightMetric label="Listed products" value={loading ? '…' : error ? '—' : totalProducts.toLocaleString('en-IN')} />
              <SpotlightMetric label="Categories" value={loading ? '…' : error ? '—' : categories.length.toLocaleString('en-IN')} />
              <SpotlightMetric label="Farm options" value={loading ? '…' : error ? '—' : farms.length.toLocaleString('en-IN')} />
            </div>
          </div>
        </section>

        <section className="w-full px-4 pb-8 pt-2 sm:px-7 lg:px-12">
          {notice && <p role="status" className="mx-auto mb-3 max-w-[1600px] rounded-md border border-[#486730]/20 bg-[#c9eea9]/50 px-3 py-2 text-xs text-[#314e1b]">{notice} <Link href="/shop/cart" className="ml-1 font-bold underline">View basket</Link></p>}
          <div className="mx-auto grid max-w-[1600px] grid-cols-1 items-start gap-3 lg:grid-cols-12">
            <aside className="flex flex-col gap-3 lg:col-span-3" aria-label="Farm product filters">
              <div className="space-y-4 rounded-lg bg-[#f5f3ee] p-3 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5"><SlidersHorizontal size={14} className="text-[#042217]" /><h2 className="text-[10px] font-bold uppercase tracking-wider text-[#042217]">Shop filters</h2></div>
                  <button type="button" onClick={clearFilters} className="text-[8px] font-semibold uppercase tracking-wider text-[#486730] hover:text-[#042217]">Clear all</button>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-[8px] font-semibold uppercase tracking-[.14em] text-[#424844]">Product category</h3>
                  <button type="button" onClick={() => { setCategory(''); setPage(1) }} aria-pressed={!category} className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[10px] transition ${!category ? 'bg-[#042217] font-semibold text-white' : 'text-[#424844] hover:bg-[#eae8e3]'}`}><span>All categories</span><span aria-hidden="true">›</span></button>
                  {categories.map((value) => <button key={value} type="button" onClick={() => { setCategory(category === value ? '' : value); setPage(1) }} aria-pressed={category === value} className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[10px] transition ${category === value ? 'bg-[#042217] font-semibold text-white' : 'text-[#424844] hover:bg-[#eae8e3]'}`}><span className="truncate">{value}</span><span aria-hidden="true">›</span></button>)}
                </div>

                <div className="space-y-1.5 border-t border-[#c2c8c2]/70 pt-3">
                  <h3 className="text-[8px] font-semibold uppercase tracking-[.14em] text-[#424844]">Farm</h3>
                  <button type="button" onClick={() => { setFarmSlug(''); setPage(1) }} aria-pressed={!farmSlug} className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[10px] transition ${!farmSlug ? 'bg-[#eae8e3] font-semibold text-[#042217]' : 'text-[#424844] hover:bg-[#eae8e3]'}`}><span>All farm listings</span><span aria-hidden="true">›</span></button>
                  {farms.map((farm) => <button key={farm.slug} type="button" onClick={() => { setFarmSlug(farmSlug === farm.slug ? '' : farm.slug); setPage(1) }} aria-pressed={farmSlug === farm.slug} className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[10px] transition ${farmSlug === farm.slug ? 'bg-[#eae8e3] font-semibold text-[#042217]' : 'text-[#424844] hover:bg-[#eae8e3]'}`}><span className="truncate">{farm.name}</span><span aria-hidden="true">›</span></button>)}
                </div>

                <div className="space-y-1.5 border-t border-[#c2c8c2]/70 pt-3">
                  <h3 className="text-[8px] font-semibold uppercase tracking-[.14em] text-[#424844]">Listing availability</h3>
                  <div className="flex items-center justify-between rounded bg-white px-2 py-2"><span className="text-[9px] font-semibold text-[#486730]">In-stock products only</span><BadgeCheck size={13} className="text-[#486730]" /></div>
                  <p className="text-[8px] leading-4 text-[#727974]">Availability can change. The grower confirms each order request directly.</p>
                </div>

                <div className="rounded-md bg-[#eae8e3] p-2.5">
                  <h3 className="text-[8px] font-bold uppercase tracking-wider text-[#042217]">Direct grower orders</h3>
                  <p className="mt-1 text-[8px] leading-4 text-[#424844]">Payment, collection and delivery are arranged with the farm after you request an order.</p>
                </div>
              </div>
            </aside>

            <section id="products" className="flex min-w-0 flex-col gap-2 lg:col-span-6" aria-label="Farm products">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-[#f5f3ee] px-3 py-2">
                <div className="flex items-center gap-1.5 text-[8px]">
                  <span className="font-semibold uppercase tracking-wider text-[#424844]">Showing</span>
                  <span className="text-[10px] font-bold text-[#042217]">{loading ? '…' : error ? '—' : `${products.length} of ${totalProducts}`}</span>
                  <span className="text-[#727974]">products</span>
                </div>
                <label className="flex items-center gap-1.5 text-[8px] font-semibold uppercase tracking-wider text-[#424844]">
                  Sort by
                  <select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1) }} className="rounded bg-white px-2 py-1 text-[8px] font-semibold text-[#042217] outline-none">
                    <option value="recommended">Recently listed</option>
                    <option value="price_low">Price: low to high</option>
                    <option value="price_high">Price: high to low</option>
                    <option value="name">Name</option>
                  </select>
                </label>
              </div>

              {error && <div role="alert" className="rounded-md border border-[#ba1a1a]/20 bg-[#ffdad6]/40 p-4 text-xs text-[#93000a]">{error}<button type="button" onClick={() => void retryProducts()} className="ml-2 font-bold underline">Retry</button></div>}
              {loading ? <div className="grid gap-2 sm:grid-cols-2" aria-label="Loading farm products">{Array.from({ length: 6 }, (_, index) => <div key={index} className="h-[330px] animate-pulse rounded-lg bg-[#f0eee9]" />)}</div>
                : !error && products.length ? <>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {products.map((product) => <ProductCard key={product.id} product={product} cartQuantity={items.find((item) => item.productId === product.id)?.quantity ?? 0} onAdd={(quantity) => add(product, quantity)} />)}
                  </div>
                  {totalPages > 1 && <div className="flex items-center justify-center gap-3 rounded-md bg-[#f5f3ee] p-2">
                    <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="min-h-8 rounded bg-white px-3 text-[9px] font-semibold text-[#042217] disabled:opacity-40">Previous</button>
                    <span className="text-[9px] text-[#424844]">Page {page} of {totalPages}</span>
                    <button type="button" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} className="min-h-8 rounded bg-white px-3 text-[9px] font-semibold text-[#042217] disabled:opacity-40">Next</button>
                  </div>}
                </> : !error && <div className="rounded-lg border border-dashed border-[#c2c8c2] bg-white px-5 py-12 text-center"><span className="mx-auto grid size-10 place-items-center rounded-md bg-[#f0eee9] text-[#486730]"><Sprout size={20} /></span><h2 className="mt-3 font-editorial text-xl text-[#042217]">No products match these filters</h2><p className="mt-1 text-xs leading-5 text-[#727974]">Try clearing the search or filters. Grower listings appear here after ROOTQ approval.</p><button type="button" onClick={clearFilters} className="mt-3 text-[10px] font-bold text-[#486730] underline">Clear filters</button></div>}
            </section>

            <aside className="flex flex-col gap-3 lg:col-span-3" aria-label="Shopping basket">
              <div className="space-y-3 rounded-lg bg-white p-3 shadow-sm ring-1 ring-[#c2c8c2]/60 lg:sticky lg:top-32">
                <div className="flex items-center justify-between border-b border-[#eae8e3] pb-2">
                  <div className="flex items-center gap-2"><ShoppingBasket size={16} className="text-[#042217]" /><div><h2 className="text-[9px] font-bold uppercase tracking-wider text-[#042217]">Your basket</h2><p className="text-[8px] text-[#486730]">Saved in this browser</p></div></div>
                  <span className="rounded bg-[#c9eea9] px-2 py-1 text-[8px] font-bold uppercase text-[#314e1b]">{cartCount} item{cartCount === 1 ? '' : 's'}</span>
                </div>

                {!ready ? <p className="py-4 text-center text-[9px] text-[#727974]">Loading saved basket…</p>
                  : items.length ? <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
                    {items.map((item) => <BasketItem key={item.productId} item={item} onDecrease={() => item.quantity <= 1 ? removeItem(item.productId) : setQuantity(item.productId, item.quantity - 1)} onIncrease={() => setQuantity(item.productId, item.quantity + 1)} onRemove={() => removeItem(item.productId)} />)}
                  </div>
                  : <div className="rounded-md bg-[#f5f3ee] px-3 py-5 text-center"><ShoppingBag size={18} className="mx-auto text-[#486730]" /><p className="mt-2 text-[9px] font-semibold text-[#042217]">Your basket is empty</p><p className="mt-1 text-[8px] text-[#727974]">Add a product to see your estimate.</p></div>}

                <div className="space-y-2 border-t border-[#eae8e3] pt-2">
                  <div className="flex items-center justify-between text-[9px]"><span className="text-[#424844]">Product subtotal</span><span className="font-bold text-[#042217]">{formatPrice(cartSubtotal)}</span></div>
                  <p className="rounded bg-[#f5f3ee] p-2 text-[8px] leading-4 text-[#424844]">This is an item estimate only. Each grower confirms availability, final amount and pickup or delivery details.</p>
                  {items.length ? <Link href="/shop/cart" className="inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-md bg-[#042217] px-3 text-[9px] font-semibold text-white transition hover:bg-[#1b382b]">Review basket <ArrowRight size={13} /></Link> : <a href="#products" className="inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-md bg-[#eae8e3] px-3 text-[9px] font-semibold text-[#042217]">Browse products <ArrowRight size={13} /></a>}
                  <p className="text-center text-[7px] leading-3 text-[#727974]">No product payment is collected by ROOTQ on this page.</p>
                </div>
              </div>
            </aside>
          </div>
        </section>

        <section className="w-full bg-[#f0eee9] px-4 py-6 sm:px-7 lg:px-12">
          <div className="mx-auto grid max-w-[1600px] gap-5 md:grid-cols-3">
            <PolicyNote icon={<MapPin size={15} />} title="Farm-submitted listings" text="Product names, photos, descriptions, prices and stock are provided through approved grower listings." />
            <PolicyNote icon={<BadgeCheck size={15} />} title="Stock shown per listing" text="The catalog displays the available stock returned by the farm shop. Farms confirm availability when you place an order request." />
            <PolicyNote icon={<ShoppingBag size={15} />} title="Direct farm coordination" text="Customers coordinate payment and collection or delivery with each grower. ROOTQ does not collect product payments." />
          </div>
        </section>
      </main>

      <footer className="w-full bg-[#f5f3ee]">
        <div className="mx-auto max-w-[1600px] px-4 py-8 sm:px-7 lg:px-12">
          <div className="grid gap-6 border-b border-[#c2c8c2]/70 pb-6 sm:grid-cols-2 lg:grid-cols-4">
            <div><Link href="/" className="font-editorial text-lg font-bold text-[#042217]">ROOTQ</Link><p className="mt-2 max-w-xs text-[9px] leading-4 text-[#424844]">Farm visits and grower storefronts for ROOTQ-approved farms in Kanthalloor.</p><span className="mt-2 inline-flex items-center gap-1 text-[8px] font-bold uppercase tracking-wider text-[#486730]"><Leaf size={11} /> FarmShop</span></div>
            <FooterLinks title="Marketplace" links={[[`Browse products`, '/shop'], ['Shopping basket', '/shop/cart'], ['Order status', '/shop/order-status']]} />
            <FooterLinks title="FarmVisit" links={[[`Explore farms`, '/farms'], ['My bookings', '/my-booking'], ['Visit planning', '/farms']]} />
            <FooterLinks title="Grower tools" links={[[`Farmer portal`, '/login'], ['Register a farm', '/register'], ['Delivery information', '/shop/delivery-info']]} />
          </div>
          <div className="flex flex-col justify-between gap-2 pt-4 text-[8px] text-[#727974] sm:flex-row"><span>© {new Date().getFullYear()} ROOTQ FarmVisit · Kanthalloor, Kerala</span><span>Farm orders and payment are coordinated directly with each grower.</span></div>
        </div>
      </footer>
    </div>
  )
}

function ProductCard({ product, cartQuantity, onAdd }: { product: StoreProduct; cartQuantity: number; onAdd: (quantity: number) => void }) {
  const [quantity, setQuantity] = useState(1)
  const remainingStock = Math.max(0, product.stock - cartQuantity)

  useEffect(() => {
    setQuantity((current) => Math.min(current, Math.max(1, remainingStock)))
  }, [remainingStock])

  return (
    <article className="group flex min-w-0 flex-col justify-between rounded-lg bg-white p-2 shadow-sm transition-shadow hover:shadow-md">
      <div className="space-y-2">
        <Link href={`/shop/products/${product.id}`} className="relative block aspect-[4/3] overflow-hidden rounded bg-[#f0eee9]">
          {product.imageUrl ? <img src={product.imageUrl} alt={product.imageAlt} loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" /> : <div className="grid size-full place-items-center text-[#486730]"><Sprout size={34} /></div>}
          <span className="absolute left-2 top-2 rounded bg-[#042217]/90 px-1.5 py-1 text-[7px] font-bold uppercase tracking-wide text-[#c9eea9]">{product.category}</span>
          <span className="absolute bottom-2 right-2 rounded bg-[#fbf9f4]/90 px-1.5 py-1 text-[7px] font-semibold text-[#042217]">{product.stock} in stock</span>
        </Link>
        <div className="flex items-center justify-between gap-2 text-[7px] font-semibold uppercase tracking-wider text-[#727974]"><span className="truncate">{product.farmName}</span><Link href={`/shop?farm=${encodeURIComponent(product.farmSlug)}`} className="shrink-0 text-[#486730] hover:underline">View farm</Link></div>
        <Link href={`/shop/products/${product.id}`} className="line-clamp-2 min-h-9 font-editorial text-base leading-tight text-[#042217] hover:text-[#486730]">{product.name}</Link>
        <p className="line-clamp-2 min-h-8 text-[8px] leading-4 text-[#424844]">{product.description}</p>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#eae8e3] bg-[#f5f3ee]/70 px-2 py-2">
        <div><span className="block text-[7px] uppercase tracking-wider text-[#727974]">Unit · {product.unit}</span><span className="font-bold text-[#042217]">{formatPrice(product.price)} <span className="text-[8px] font-normal text-[#424844]">/ {product.unit}</span></span></div>
        <div className="flex items-center gap-1">
          <div className="flex items-center rounded bg-[#eae8e3] p-0.5">
            <button type="button" onClick={() => setQuantity((value) => Math.max(1, value - 1))} disabled={quantity <= 1} aria-label={`Decrease ${product.name} quantity`} className="grid size-6 place-items-center rounded bg-white text-[#042217] disabled:opacity-40"><Minus size={11} /></button>
            <span className="min-w-6 text-center text-[9px] font-bold text-[#042217]">{quantity}</span>
            <button type="button" onClick={() => setQuantity((value) => Math.min(Math.max(1, remainingStock), value + 1))} disabled={quantity >= remainingStock} aria-label={`Increase ${product.name} quantity`} className="grid size-6 place-items-center rounded bg-white text-[#042217] disabled:opacity-40"><Plus size={11} /></button>
          </div>
          <button type="button" onClick={() => onAdd(quantity)} disabled={remainingStock < 1} className="inline-flex min-h-7 items-center gap-1 rounded bg-[#042217] px-2 text-[8px] font-semibold uppercase tracking-wide text-white transition hover:bg-[#1b382b] disabled:cursor-not-allowed disabled:opacity-45"><ShoppingBasket size={11} /> Add</button>
        </div>
      </div>
    </article>
  )
}

function BasketItem({ item, onDecrease, onIncrease, onRemove }: { item: StoreCartItem; onDecrease: () => void; onIncrease: () => void; onRemove: () => void }) {
  return (
    <div className="flex items-start gap-2 rounded bg-[#f5f3ee] p-2">
      <div className="size-10 shrink-0 overflow-hidden rounded bg-[#eae8e3]">{item.imageUrl ? <img src={item.imageUrl} alt={item.imageAlt} className="size-full object-cover" /> : <div className="grid size-full place-items-center text-[#486730]"><Sprout size={15} /></div>}</div>
      <div className="min-w-0 flex-1">
        <Link href={`/shop/products/${item.productId}`} className="block truncate text-[8px] font-semibold text-[#042217] hover:underline">{item.name}</Link>
        <p className="truncate text-[7px] text-[#727974]">{item.unit} · {item.farmName}</p>
        <div className="mt-1 flex items-center gap-1">
          <button type="button" onClick={onDecrease} aria-label={`Decrease ${item.name} quantity`} className="grid size-5 place-items-center rounded bg-white text-[#042217]"><Minus size={9} /></button>
          <span className="min-w-4 text-center text-[8px] font-bold text-[#042217]">{item.quantity}</span>
          <button type="button" onClick={onIncrease} disabled={item.quantity >= item.stock} aria-label={`Increase ${item.name} quantity`} className="grid size-5 place-items-center rounded bg-white text-[#042217] disabled:opacity-40"><Plus size={9} /></button>
          <button type="button" onClick={onRemove} aria-label={`Remove ${item.name} from basket`} className="ml-auto grid size-5 place-items-center rounded text-[#93000a] hover:bg-[#ffdad6]/70"><Trash2 size={10} /></button>
        </div>
      </div>
      <span className="shrink-0 text-[8px] font-bold text-[#042217]">{formatPrice(item.price * item.quantity)}</span>
    </div>
  )
}

function SpotlightMetric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0"><span className="block text-[7px] font-medium uppercase tracking-wider text-[#424844]">{label}</span><span className="mt-0.5 block truncate font-editorial text-lg leading-none text-[#042217]">{value}</span></div>
}

function PolicyNote({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return <article className="space-y-1"><div className="flex items-center gap-1.5 text-[#042217]">{icon}<h2 className="text-[9px] font-bold uppercase tracking-wider">{title}</h2></div><p className="text-[8px] leading-4 text-[#424844]">{text}</p></article>
}

function FooterLinks({ title, links }: { title: string; links: [string, string][] }) {
  return <div><h2 className="text-[9px] font-bold uppercase tracking-wider text-[#042217]">{title}</h2><ul className="mt-2 space-y-1.5">{links.map(([label, href]) => <li key={href + label}><Link href={href} className="text-[8px] text-[#424844] hover:text-[#042217] hover:underline">{label}</Link></li>)}</ul></div>
}

type ProductDetailResponse = { product?: StoreProduct & { farm: { id: string; slug: string; name: string; address: string } }; error?: string }

export function FarmProductDetail({ productId }: { productId: string }) {
  const [product, setProduct] = useState<ProductDetailResponse['product']>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const { addItem } = useStoreCart()

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/store/products/${productId}`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result = await readApiJson<ProductDetailResponse>(response)
        if (!response.ok || !result.product) throw new Error(result.error || 'Product could not be loaded.')
        setProduct(result.product)
      })
      .catch((loadError: unknown) => {
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return
        setError(loadError instanceof Error ? loadError.message : 'Product could not be loaded.')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [productId])

  return (
    <>
      <SiteHeader active="shop" />
      <main className="min-h-screen bg-cream px-5 pb-16 pt-28 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <Link href="/shop" className="text-sm font-semibold text-forest hover:underline">← Back to farm shop</Link>
          {loading ? <div className="mt-6 grid animate-pulse gap-8 md:grid-cols-2"><div className="aspect-square rounded-3xl bg-white" /><div className="h-96 rounded-3xl bg-white" /></div>
            : error || !product ? <p role="alert" className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{error || 'Product is unavailable.'}</p>
              : <article className="mt-6 grid gap-8 rounded-3xl border border-forest/10 bg-white p-5 shadow-soft md:grid-cols-2 md:p-8">
                <div className="aspect-square overflow-hidden rounded-2xl bg-mist">{product.imageUrl ? <img src={product.imageUrl} alt={product.imageAlt} className="size-full object-cover" /> : <div className="grid size-full place-items-center text-moss"><Sprout size={54} /></div>}</div>
                <div className="flex flex-col justify-center">
                  <p className="text-xs font-bold uppercase tracking-wider text-moss">{product.category}</p>
                  <h1 className="mt-2 font-editorial text-4xl font-bold text-forest">{product.name}</h1>
                  <p className="mt-3 text-sm text-ink/55">Grown and sold by <Link href={`/shop?farm=${product.farm.slug}`} className="font-semibold text-forest underline">{product.farm.name}</Link></p>
                  <p className="mt-6 whitespace-pre-line text-sm leading-7 text-ink/70">{product.description}</p>
                  <p className="mt-7 text-3xl font-bold text-forest">₹{product.price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}<span className="ml-2 text-sm font-normal text-ink/50">/ {product.unit}</span></p>
                  <p className="mt-2 text-xs text-ink/50">{product.stock} currently available</p>
                  <p className="mt-6 rounded-xl bg-mist/70 p-4 text-xs leading-5 text-forest">Order payment and pickup/delivery details are confirmed directly with this farm on WhatsApp. No payment is collected on this website.</p>
                  {notice && <p className="mt-3 text-sm text-forest" role="status">{notice}</p>}
                  <button type="button" onClick={() => { addItem({ productId: product.id, name: product.name, category: product.category, price: product.price, unit: product.unit, stock: product.stock, imageUrl: product.imageUrl, imageAlt: product.imageAlt, farmId: product.farm.id, farmSlug: product.farm.slug, farmName: product.farm.name }); setNotice('Added to your cart.') }} className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-forest px-6 text-sm font-semibold text-white hover:bg-moss"><ShoppingBag size={17} /> Add to cart</button>
                </div>
              </article>}
        </div>
      </main>
    </>
  )
}
