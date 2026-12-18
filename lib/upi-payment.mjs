export function normalizeIndianPaymentPhone(value) {
  const digits = typeof value === 'string' ? value.replace(/\D/g, '') : ''
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`
  if (/^91[6-9]\d{9}$/.test(digits)) return digits
  return null
}

export function createFarmUpiPayment({ upiId, farmName, bookingId, amount }) {
  const payeeId = typeof upiId === 'string' ? upiId.trim() : ''
  if (!/^[a-z\d._-]{2,100}@[a-z\d.-]{2,40}$/i.test(payeeId)) return null
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return null
  if (!/^RQ-[A-Z0-9]{10}$/.test(bookingId)) return null

  const params = new URLSearchParams({
    pa: payeeId,
    pn: String(farmName).trim().slice(0, 60),
    am: (Math.round(amount * 100) / 100).toFixed(2),
    cu: 'INR',
    tn: `ROOTQ ${bookingId}`,
  })
  return `upi://pay?${params.toString()}`
}

export function createRootqSubscriptionUpiPayment({ upiId, amount, reference }) {
  const payeeId = typeof upiId === 'string' ? upiId.trim() : ''
  if (!/^[a-z\d._-]{2,100}@[a-z\d.-]{2,40}$/i.test(payeeId)) return null
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return null
  if (!/^RQSUB-[A-F0-9]{10}$/.test(reference)) return null

  const params = new URLSearchParams({
    pa: payeeId,
    pn: 'ROOTQ FarmVisit',
    am: (Math.round(amount * 100) / 100).toFixed(2),
    cu: 'INR',
    tn: `ROOTQ SaaS ${reference}`,
  })
  return `upi://pay?${params.toString()}`
}

export function createFarmBookingWhatsAppUrl({ phone, bookingId, farmName, date, startTime, endTime, adults, children, amount }) {
  const number = normalizeIndianPaymentPhone(phone)
  if (!number || !/^RQ-[A-Z0-9]{10}$/.test(bookingId) || !Number.isFinite(amount) || amount < 0) return null
  const message = [
    `Hello ${String(farmName).trim()}, I have requested a ROOTQ FarmVisit booking.`,
    `Booking ID: ${bookingId}`,
    `Visit: ${date}, ${startTime}-${endTime}`,
    `Visitors: ${adults} adult(s), ${children} child(ren)`,
    `Amount: ₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`,
    'I will pay using your UPI QR/ID and attach the payment screenshot in this WhatsApp chat. Please confirm my booking after checking the payment.',
  ].join('\n')
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}
