'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

export type StoreCartItem = {
  productId: string
  name: string
  category: string
  price: number
  unit: string
  stock: number
  imageUrl: string | null
  imageAlt: string
  farmId: string
  farmSlug: string
  farmName: string
  quantity: number
}

type StoreCartContextValue = {
  items: StoreCartItem[]
  ready: boolean
  storageError: string
  addItem: (item: Omit<StoreCartItem, 'quantity'>, quantity?: number) => void
  setQuantity: (productId: string, quantity: number) => void
  removeItem: (productId: string) => void
  clearCart: () => void
}

const storageKey = 'rootq-farm-shop-cart-v1'
const StoreCartContext = createContext<StoreCartContextValue | null>(null)

export function StoreCartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<StoreCartItem[]>([])
  const [ready, setReady] = useState(false)
  const [storageError, setStorageError] = useState('')

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey)
      if (saved) {
        const parsed: unknown = JSON.parse(saved)
        if (!Array.isArray(parsed) || !parsed.every(isStoreCartItem)) throw new Error('Saved cart format is invalid.')
        setItems(parsed)
      }
    } catch {
      setStorageError('The saved cart could not be read. Clear your browser storage or add products again.')
    } finally {
      setReady(true)
    }
  }, [])

  useEffect(() => {
    if (!ready) return
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(items))
    } catch {
      setStorageError('Browser storage is unavailable or full. Cart changes may not survive a refresh.')
    }
  }, [items, ready])

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== storageKey) return
      try {
        const parsed: unknown = event.newValue ? JSON.parse(event.newValue) : []
        if (!Array.isArray(parsed) || !parsed.every(isStoreCartItem)) throw new Error('Saved cart format is invalid.')
        setItems(parsed)
        setStorageError('')
      } catch {
        setStorageError('Cart data changed in another tab and could not be read. Refresh this page.')
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const addItem = useCallback((item: Omit<StoreCartItem, 'quantity'>, requestedQuantity = 1) => {
    if (!Number.isInteger(item.stock) || item.stock < 1) return
    const quantity = Number.isFinite(requestedQuantity)
      ? Math.min(Math.max(1, Math.floor(requestedQuantity)), item.stock)
      : 1
    setItems((current) => {
      const existing = current.find((entry) => entry.productId === item.productId)
      if (!existing) return [...current, { ...item, quantity }]
      return current.map((entry) => entry.productId === item.productId
        ? { ...entry, ...item, quantity: Math.min(entry.quantity + quantity, item.stock) }
        : entry)
    })
  }, [])

  const setQuantity = useCallback((productId: string, quantity: number) => {
    setItems((current) => current.map((item) => item.productId === productId
      ? { ...item, quantity: Math.max(1, Math.min(Math.floor(quantity), item.stock)) }
      : item))
  }, [])

  const removeItem = useCallback((productId: string) => {
    setItems((current) => current.filter((item) => item.productId !== productId))
  }, [])

  const clearCart = useCallback(() => setItems([]), [])
  const value = useMemo(() => ({ items, ready, storageError, addItem, setQuantity, removeItem, clearCart }), [items, ready, storageError, addItem, setQuantity, removeItem, clearCart])

  return <StoreCartContext.Provider value={value}>{children}</StoreCartContext.Provider>
}

function isStoreCartItem(value: unknown): value is StoreCartItem {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return typeof item.productId === 'string'
    && typeof item.name === 'string'
    && typeof item.category === 'string'
    && typeof item.price === 'number'
    && Number.isFinite(item.price)
    && typeof item.unit === 'string'
    && typeof item.stock === 'number'
    && Number.isInteger(item.stock)
    && (typeof item.imageUrl === 'string' || item.imageUrl === null)
    && typeof item.imageAlt === 'string'
    && typeof item.farmId === 'string'
    && typeof item.farmSlug === 'string'
    && typeof item.farmName === 'string'
    && typeof item.quantity === 'number'
    && Number.isInteger(item.quantity)
    && item.quantity > 0
    && item.quantity <= item.stock
}

export function useStoreCart() {
  const value = useContext(StoreCartContext)
  if (!value) throw new Error('useStoreCart must be used inside StoreCartProvider.')
  return value
}
