export const supportedLocales = ['en', 'ml', 'ta'] as const
export type Locale = typeof supportedLocales[number]

const english = {
  exploreFarms: 'Explore farms',
  findBooking: 'Find my booking',
  bookVisit: 'Book this farm',
  chooseDate: 'Choose date & time',
  chooseVisitors: 'Who is coming?',
  contactDetails: 'Your contact details',
  choosePayment: 'Choose how to pay',
}

export type MessageKey = keyof typeof english

const catalogs: Partial<Record<Locale, Partial<Record<MessageKey, string>>>> = {
  en: english,
  ml: {},
  ta: {},
}

export function translate(locale: Locale, key: MessageKey) {
  return catalogs[locale]?.[key] ?? english[key]
}
