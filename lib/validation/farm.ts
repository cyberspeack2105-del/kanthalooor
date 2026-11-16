import { z } from 'zod'

export const farmSlugSchema = z.string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)

const dateSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`)
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  })

const integerString = (maximum: number) => z.string()
  .regex(/^\d+$/)
  .transform(Number)
  .refine((value) => value <= maximum)

export const farmSearchSchema = z.object({
  search: z.string().trim().max(100).optional().default(''),
  experience: z.string().trim().max(120).optional().default(''),
  minPrice: integerString(1_000_000).optional(),
  maxPrice: integerString(1_000_000).optional(),
  date: dateSchema.optional(),
  visitors: integerString(100).optional().default(1).pipe(z.number().int().min(1)),
  sort: z.enum(['recommended', 'price_low', 'price_high', 'rating', 'name']).optional().default('recommended'),
  page: integerString(Number.MAX_SAFE_INTEGER).optional().default(1).pipe(z.number().int().min(1)),
}).refine((value) => value.minPrice === undefined || value.maxPrice === undefined || value.minPrice <= value.maxPrice, {
  message: 'Minimum price cannot exceed maximum price.',
})

export const availabilityMonthSchema = z.string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .refine((value) => Number(value.slice(0, 4)) > 0)
