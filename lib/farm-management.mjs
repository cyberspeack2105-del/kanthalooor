function commaSeparatedValues(value, maximumCount, maximumLength) {
  if (typeof value !== 'string') return null
  const values = [...new Set(value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean))]
  return values.length <= maximumCount && values.every((item) => item.length <= maximumLength) ? values : null
}

export function validateFarmProfile(input, categories) {
  const ownerName = typeof input?.ownerName === 'string' ? input.ownerName.trim() : ''
  const phone = typeof input?.phone === 'string' ? input.phone.trim() : ''
  const farmName = typeof input?.farmName === 'string' ? input.farmName.trim() : ''
  const category = typeof input?.category === 'string' ? input.category.trim() : ''
  const description = typeof input?.description === 'string' ? input.description.trim() : ''
  const address = typeof input?.address === 'string' ? input.address.trim() : ''
  const mapUrl = typeof input?.mapUrl === 'string' ? input.mapUrl.trim() : ''
  const crops = commaSeparatedValues(input?.crops, 30, 60)
  const experiences = commaSeparatedValues(input?.experiences, 30, 120)
  let validMapUrl = false
  try {
    const url = new URL(mapUrl)
    validMapUrl = url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    validMapUrl = false
  }

  if (ownerName.length < 2 || ownerName.length > 80) return { error: 'Owner name must be between 2 and 80 characters.' }
  if (!/^\+?[0-9\s()-]{8,20}$/.test(phone)) return { error: 'Enter a valid owner and farm contact number.' }
  if (farmName.length < 2 || farmName.length > 100) return { error: 'Farm name must be between 2 and 100 characters.' }
  if (!categories.has(category)) return { error: 'Choose a valid farm category.' }
  if (description.length < 10 || description.length > 2000) return { error: 'Farm description must be between 10 and 2,000 characters.' }
  if (address.length < 8 || address.length > 500 || !/kanthalloor/i.test(address)) return { error: 'Enter a valid Kanthalloor farm address.' }
  if (!validMapUrl) return { error: 'Enter a valid HTTP or HTTPS map link.' }
  if (!crops || !experiences) return { error: 'Crops and experiences must each have at most 30 items with valid lengths.' }
  return { value: { ownerName, phone, farmName, category, description, address, mapUrl, crops, experiences } }
}

export function validateFarmProduct(input) {
  const name = typeof input?.name === 'string' ? input.name.trim() : ''
  const description = typeof input?.description === 'string' ? input.description.trim() : ''
  const category = typeof input?.category === 'string' ? input.category.trim() : ''
  const unit = typeof input?.unit === 'string' ? input.unit.trim() : ''
  const price = Number(input?.price)
  const stock = Number(input?.stock)
  if (name.length < 2 || name.length > 100) return { error: 'Product name must be between 2 and 100 characters.' }
  if (description.length < 5 || description.length > 2000) return { error: 'Product description must be between 5 and 2,000 characters.' }
  if (category.length < 2 || category.length > 60) return { error: 'Product category must be between 2 and 60 characters.' }
  if (!Number.isFinite(price) || price < 0 || price > 1_000_000) return { error: 'Enter a valid product price.' }
  if (!Number.isInteger(stock) || stock < 0 || stock > 1_000_000) return { error: 'Stock must be a whole number from 0 to 1,000,000.' }
  if (unit.length < 1 || unit.length > 30) return { error: 'Enter a unit such as kg, packet or item.' }
  return { value: { name, description, category, price, stock, unit } }
}
