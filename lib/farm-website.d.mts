export interface ContactEnquiryInput {
  name: string
  email: string
  phone: string
  message: string
}

export function createEmptyWebsiteContent(input: {
  tenantId: unknown
  farmId: unknown
}): Record<string, unknown>

export function validateWebsiteContent(
  input: unknown,
  context: { tenantId: unknown; farmId: unknown; allowedImageUrls?: string[] },
): { error: string } | { value: Record<string, unknown> }

export function validateContactEnquiry(input: unknown):
  | { error: string }
  | { value: ContactEnquiryInput }

export function unauthorizedWebsiteSection(
  current: Record<string, unknown>,
  next: Record<string, unknown>,
  permissions: string[],
): string | null
