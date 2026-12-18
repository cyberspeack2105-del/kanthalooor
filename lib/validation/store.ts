import { z } from 'zod'

const phoneSchema = z.string()
  .trim()
  .regex(/^(?:\+?91[\s-]?)?[6-9](?:[\s-]?\d){9}$/, 'Enter a valid Indian mobile number.')

export const storeSearchSchema = z.object({
  search: z.string().trim().max(100).optional().default(''),
  category: z.string().trim().max(60).optional().default(''),
  farm: z.string().trim().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
  sort: z.enum(['recommended', 'price_low', 'price_high', 'name']).optional().default('recommended'),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
})

export const storeOrderRequestSchema = z.object({
  items: z.array(z.object({
    productId: z.string().regex(/^[a-f\d]{24}$/i),
    quantity: z.number().int().min(1).max(100),
  })).min(1).max(50),
  customer: z.object({
    name: z.string().trim().min(2).max(100),
    phone: phoneSchema,
    notes: z.string().trim().max(1000).optional().default(''),
  }),
  website: z.string().max(0).optional(),
}).superRefine(({ items }, context) => {
  const ids = new Set<string>()
  items.forEach((item, index) => {
    const id = item.productId.toLowerCase()
    if (ids.has(id)) context.addIssue({ code: 'custom', path: ['items', index, 'productId'], message: 'A product may appear only once in the cart.' })
    ids.add(id)
  })
})

export const storeOrderLookupSchema = z.object({
  checkoutId: z.string().trim().toUpperCase().regex(/^RQO-[A-Z0-9]{10}$/),
  phone: phoneSchema,
  website: z.string().max(0).optional(),
})

export function normalizeStorePhone(phone: string) {
  return `+91${phone.replace(/\D/g, '').slice(-10)}`
}
