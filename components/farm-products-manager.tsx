'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { LoaderCircle, PackagePlus, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { readApiJson } from '@/lib/client-api'

type Product = {
  id: string
  name: string
  description: string
  category: string
  price: number
  unit: string
  stock: number
  status: 'pending_review' | 'approved' | 'rejected'
  images: { id: string; url: string; altText: string }[]
}

type ProductForm = Omit<Product, 'id' | 'status' | 'images'>
const emptyProduct: ProductForm = { name: '', description: '', category: '', price: 0, unit: 'item', stock: 0 }

const statusNames: Record<Product['status'], string> = {
  pending_review: 'Waiting for ROOTQ review',
  approved: 'Approved',
  rejected: 'Needs changes',
}

export function FarmProductsManager() {
  const [products, setProducts] = useState<Product[]>([])
  const [form, setForm] = useState<ProductForm>(emptyProduct)
  const [editingId, setEditingId] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imageAlt, setImageAlt] = useState('')
  const [imageBusyId, setImageBusyId] = useState('')

  const loadProducts = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch('/api/owners/products', { signal, cache: 'no-store' })
    const result = await readApiJson<{ products?: Product[]; error?: string }>(response)
    if (!response.ok) throw new Error(result.error || 'Products could not be loaded.')
    setProducts((result.products ?? []).map((product) => ({ ...product, images: product.images ?? [] })))
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void loadProducts(controller.signal)
      .catch((loadError: unknown) => {
        if (loadError instanceof DOMException && loadError.name === 'AbortError') return
        setError(loadError instanceof Error ? loadError.message : 'Products could not be loaded.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [loadProducts])

  const reset = () => {
    setEditingId('')
    setForm(emptyProduct)
    setMessage('')
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch(editingId ? `/api/owners/products/${editingId}` : '/api/owners/products', {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const result = await readApiJson<{ error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Product could not be saved.')
      await loadProducts()
      reset()
      setMessage(editingId ? 'Product updated. It will be reviewed again before publication.' : 'Product added and sent to ROOTQ for review.')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Product could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  const edit = (product: Product) => {
    setEditingId(product.id)
    setForm({ name: product.name, description: product.description, category: product.category, price: product.price, unit: product.unit, stock: product.stock })
    setError('')
    setMessage('')
  }

  const remove = async (product: Product) => {
    if (!window.confirm(`Permanently delete "${product.name}" from this farm?`)) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch(`/api/owners/products/${product.id}`, { method: 'DELETE' })
      const result = await readApiJson<{ error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Product could not be deleted.')
      setProducts((current) => current.filter((item) => item.id !== product.id))
      if (editingId === product.id) reset()
      setMessage('Product deleted.')
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Product could not be deleted.')
    } finally {
      setBusy(false)
    }
  }

  const uploadImage = async (product: Product) => {
    if (!imageFile) {
      setError('Choose a product photo to upload.')
      return
    }
    if (imageFile.size > 5 * 1024 * 1024) {
      setError('Product photos must be 5 MB or smaller.')
      return
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(imageFile.type)) {
      setError('Choose a JPEG, PNG or WebP product photo.')
      return
    }
    if (imageAlt.trim().length < 3 || imageAlt.trim().length > 240) {
      setError('Describe the photo in 3 to 240 characters.')
      return
    }
    setImageBusyId(product.id)
    setError('')
    setMessage('')
    try {
      const response = await fetch(`/api/owners/products/${product.id}/images`, {
        method: 'POST',
        headers: { 'Content-Type': imageFile.type, 'X-Image-Alt': imageAlt.trim() },
        body: imageFile,
      })
      const result = await readApiJson<{ error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Product photo could not be uploaded.')
      await loadProducts()
      setImageFile(null)
      setImageAlt('')
      setMessage('Product photo saved and sent for ROOTQ review.')
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Product photo could not be uploaded.')
    } finally {
      setImageBusyId('')
    }
  }

  const removeImage = async (product: Product, image: Product['images'][number]) => {
    if (!window.confirm(`Remove "${image.altText}" from ${product.name}?`)) return
    setImageBusyId(product.id)
    setError('')
    setMessage('')
    try {
      const response = await fetch(`/api/owners/products/${product.id}/images/${image.id}`, { method: 'DELETE' })
      const result = await readApiJson<{ error?: string }>(response)
      if (!response.ok) throw new Error(result.error || 'Product photo could not be removed.')
      await loadProducts()
      setMessage('Product photo removed. The product will be reviewed again.')
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'Product photo could not be removed.')
    } finally {
      setImageBusyId('')
    }
  }

  const change = (key: keyof ProductForm, value: string | number) => setForm((current) => ({ ...current, [key]: value }))

  return (
    <section id="products" className="scroll-mt-24 rounded-[26px] border border-forest/10 bg-white p-6 shadow-[0_12px_42px_rgba(27,55,37,.04)] sm:p-8">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-mist text-forest"><PackagePlus size={21} /></span>
        <div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-moss">Farm product catalogue</p><h2 className="mt-1 font-editorial text-3xl text-forest">Manage products</h2><p className="mt-2 text-sm leading-6 text-ink/60">Add produce, prices, stock and product photos for ROOTQ review. Approved products appear in the Farm Shop; edits and photo changes are reviewed again before republication.</p></div>
      </div>

      <form onSubmit={save} className="mt-6 grid gap-4 rounded-2xl bg-cream p-5 sm:grid-cols-2 lg:grid-cols-3">
        <ProductField label="Product name"><input required minLength={2} maxLength={100} value={form.name} onChange={(event) => change('name', event.target.value)} placeholder="Fresh strawberries" /></ProductField>
        <ProductField label="Category"><input required minLength={2} maxLength={60} value={form.category} onChange={(event) => change('category', event.target.value)} placeholder="Fresh fruit" /></ProductField>
        <ProductField label="Price (₹)"><input required type="number" min="0" max="1000000" step="0.01" value={form.price} onChange={(event) => change('price', Number(event.target.value))} /></ProductField>
        <ProductField label="Unit"><input required minLength={1} maxLength={30} value={form.unit} onChange={(event) => change('unit', event.target.value)} placeholder="kg, packet, item" /></ProductField>
        <ProductField label="Available stock"><input required type="number" min="0" max="1000000" step="1" value={form.stock} onChange={(event) => change('stock', Number(event.target.value))} /></ProductField>
        <label className="block sm:col-span-2 lg:col-span-3"><span className="mb-2 block text-xs font-semibold text-ink/75">Description</span><textarea required minLength={5} maxLength={2000} rows={3} value={form.description} onChange={(event) => change('description', event.target.value)} className="w-full rounded-xl border border-forest/15 px-4 py-3 text-sm outline-none focus:border-moss" /></label>
        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3">
          <button disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-forest px-5 text-sm font-semibold text-white hover:bg-moss disabled:opacity-60">{busy ? <LoaderCircle size={15} className="animate-spin" /> : editingId ? <Save size={15} /> : <Plus size={16} />}{editingId ? 'Save product' : 'Add product'}</button>
          {editingId && <button type="button" onClick={reset} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-forest/15 px-5 text-sm font-semibold text-forest"><X size={15} /> Cancel edit</button>}
        </div>
      </form>

      {error && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</p>}
      {message && <p className="mt-4 rounded-xl border border-moss/20 bg-mist px-4 py-3 text-sm text-forest" role="status">{message}</p>}
      {loading ? <p className="mt-6 flex items-center gap-2 text-sm text-ink/55"><LoaderCircle size={16} className="animate-spin" /> Loading products…</p> : products.length ? (
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          {products.map((product) => <article key={product.id} className="rounded-2xl border border-forest/10 p-4">
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${product.status === 'approved' ? 'bg-green-50 text-green-800' : product.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>{statusNames[product.status]}</span><h3 className="mt-3 truncate font-semibold text-forest">{product.name}</h3><p className="mt-1 text-xs text-ink/55">{product.category} · ₹{product.price.toLocaleString('en-IN')} / {product.unit}</p><p className="mt-1 text-xs text-ink/55">{product.stock} in stock</p></div><div className="flex shrink-0 gap-1"><button type="button" onClick={() => edit(product)} aria-label={`Edit ${product.name}`} className="grid size-9 place-items-center rounded-full border border-forest/15 text-forest hover:bg-mist"><Pencil size={14} /></button><button type="button" onClick={() => void remove(product)} disabled={busy} aria-label={`Delete ${product.name}`} className="grid size-9 place-items-center rounded-full border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 size={14} /></button></div></div>
            <p className="mt-3 line-clamp-2 text-xs leading-5 text-ink/60">{product.description}</p>
            <div className="mt-4 border-t border-forest/10 pt-4">
              <p className="text-[10px] font-bold uppercase tracking-wide text-ink/50">Product photos · {product.images.length}/8</p>
              {product.images.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{product.images.map((image) => <figure key={image.id} className="group relative size-16 overflow-hidden rounded-lg border border-forest/10"><img src={image.url} alt={image.altText} className="size-full object-cover" /><button type="button" onClick={() => void removeImage(product, image)} disabled={Boolean(imageBusyId)} aria-label={`Remove ${image.altText}`} className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-white/95 text-red-700 shadow disabled:opacity-50"><Trash2 size={12} /></button></figure>)}</div>}
              {product.images.length < 8 && <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <label className="block"><span className="mb-1 block text-[10px] font-semibold text-ink/60">Photo · max 5 MB</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImageFile(event.target.files?.[0] ?? null)} className="w-full text-xs" /></label>
                <label className="block"><span className="mb-1 block text-[10px] font-semibold text-ink/60">Photo description</span><input value={imageAlt} maxLength={240} onChange={(event) => setImageAlt(event.target.value)} placeholder="Fresh berries in a basket" className="min-h-9 w-full rounded-lg border border-forest/15 px-2 text-xs" /></label>
                <button type="button" onClick={() => void uploadImage(product)} disabled={Boolean(imageBusyId) || !imageFile} className="min-h-9 rounded-full border border-forest/15 px-3 text-xs font-semibold text-forest hover:bg-mist disabled:opacity-50">{imageBusyId === product.id ? 'Saving…' : 'Upload photo'}</button>
              </div>}
            </div>
          </article>)}
        </div>
      ) : <div className="mt-6 rounded-2xl bg-mist/60 px-5 py-8 text-center"><p className="font-semibold text-forest">No products yet</p><p className="mt-2 text-sm text-ink/55">Add your first farm product above.</p></div>}
    </section>
  )
}

function ProductField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-2 block text-xs font-semibold text-ink/75">{label}</span><span className="block [&_input]:min-h-11 [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-forest/15 [&_input]:bg-white [&_input]:px-3 [&_input]:text-sm [&_input]:outline-none [&_input]:focus:border-moss">{children}</span></label>
}
