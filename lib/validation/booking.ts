import { z } from 'zod'

const phoneSchema = z.string()
  .trim()
  .regex(/^(?:\+91[\s-]?)?[6-9]\d{9}$/, 'Enter a valid Indian mobile number.')

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid visit date.')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`)
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  }, 'Choose a valid visit date.')

export const bookingRequestSchema = z.object({
  farmSlug: z.string().min(1).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  slotId: z.string().regex(/^[a-f\d]{24}$/i),
  date: dateSchema,
  visitors: z.object({
    adults: z.number().int().min(0).max(100),
    children: z.number().int().min(0).max(100),
  }).refine(({ adults, children }) => adults + children >= 1 && adults + children <= 100, 'Choose between 1 and 100 visitors.'),
  addOns: z.array(z.object({
    code: z.string().trim().min(1).max(60),
    quantity: z.number().int().min(1).max(100),
  })).max(20),
  customer: z.object({
    name: z.string().trim().min(2).max(100),
    phone: phoneSchema,
    email: z.union([z.string().trim().email().max(254), z.literal('')]).optional(),
    notes: z.string().trim().max(1000).optional(),
  }),
  payment: z.object({ method: z.enum(['upi', 'cash']) }),
  idempotencyKey: z.string().uuid(),
  website: z.string().max(500).optional(),
})

export const lookupSchema = z.object({
  bookingId: z.string().trim().toUpperCase().regex(/^RQ-[A-Z0-9]{10}$/),
  phone: phoneSchema,
  website: z.string().max(0).optional(),
})

export function normalizeIndianPhone(phone: string) {
  return `+91${phone.replace(/\D/g, '').slice(-10)}`
}

export type BookingRequest = z.infer<typeof bookingRequestSchema>
