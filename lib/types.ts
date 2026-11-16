export interface Farm {
  id: string
  slug?: string
  name: string
  category: string | null
  description: string
  address: string
  mapUrl: string
  startingPrice: number | null
  photos: string[]
  crops: string[]
  experiences: string[]
  ratingAvg?: number
}

export interface FarmApiResponse {
  farms?: Farm[]
  filters?: { experiences: string[]; crops: string[] }
  pagination?: { page: number; pageSize: number; total: number; totalPages: number }
  error?: string
}
