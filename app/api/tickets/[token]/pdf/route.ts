import PDFDocument from 'pdfkit'
import QRCode from 'qrcode'
import Booking from '@/lib/models/Booking'
import Farm from '@/lib/models/Farm'
import Slot from '@/lib/models/Slot'
import { bookingIdFromQrToken } from '@/lib/qr-token.mjs'
import { connectToDatabase } from '@/lib/mongodb'
import { getQrSigningSecret, jsonResponse } from '@/lib/server-utils'
import { realFarmFilter } from '@/lib/farm-data'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function printable(value: string) {
  return value.replace(/[^\x20-\x7E]/g, ' ')
}

async function createTicketPdf(data: {
  bookingId: string
  farmName: string
  address: string
  date: string
  startTime: string
  endTime: string
  adults: number
  children: number
  total: number
  status: string
  qrImage: Buffer
}) {
  return new Promise<Buffer>((resolve, reject) => {
    const document = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `ROOTQ ticket ${data.bookingId}`, Author: 'ROOTQ FarmVisit' } })
    const chunks: Buffer[] = []
    document.on('data', (chunk: Buffer) => chunks.push(chunk))
    document.once('error', reject)
    document.once('end', () => resolve(Buffer.concat(chunks)))

    document.fillColor('#1B4D3E').font('Helvetica-Bold').fontSize(13).text('ROOTQ FARMVISIT', 48, 48)
    document.font('Helvetica-Bold').fontSize(27).text('Farm visit ticket', 48, 82)
    document.font('Helvetica').fontSize(11).fillColor('#52635A').text('Show this booking ticket at the farm entrance.', 48, 120)

    document.roundedRect(48, 160, 499, 390, 14).lineWidth(1).strokeColor('#DCE8DF').stroke()
    document.fillColor('#1B4D3E').font('Helvetica-Bold').fontSize(22).text(printable(data.farmName), 68, 185, { width: 455 })
    document.font('Helvetica').fontSize(10).fillColor('#52635A').text(printable(data.address), 68, 218, { width: 455 })
    document.moveTo(68, 250).lineTo(527, 250).strokeColor('#DCE8DF').stroke()

    const field = (label: string, value: string, x: number, y: number) => {
      document.font('Helvetica-Bold').fontSize(8).fillColor('#718078').text(label.toUpperCase(), x, y)
      document.font('Helvetica-Bold').fontSize(13).fillColor('#1B4D3E').text(printable(value), x, y + 15, { width: 200 })
    }

    field('Booking ID', data.bookingId, 68, 272)
    field('Visit date', data.date, 68, 322)
    field('Time', `${data.startTime} - ${data.endTime}`, 68, 372)
    field('Visitors', `${data.adults} adult(s), ${data.children} child(ren)`, 68, 422)
    field('Total', `INR ${data.total.toLocaleString('en-IN')}`, 68, 472)
    field('Status', data.status.replaceAll('_', ' '), 68, 522)

    document.image(data.qrImage, 355, 285, { fit: [150, 150], align: 'center', valign: 'center' })
    document.font('Helvetica').fontSize(9).fillColor('#52635A').text('Scan this QR to open the booking ticket.', 340, 450, { width: 180, align: 'center' })
    document.font('Helvetica').fontSize(10).fillColor('#52635A').text('Payment is due at the farm. This QR contains no personal contact details.', 48, 588, { width: 499, align: 'center' })

    document.end()
  })
}

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  let bookingId: string | null
  try {
    bookingId = bookingIdFromQrToken(token, getQrSigningSecret())
  } catch {
    return jsonResponse({ error: 'Ticket verification is not configured.' }, 503)
  }
  if (!bookingId) return jsonResponse({ error: 'Ticket was not found.' }, 404)

  try {
    await connectToDatabase()
    const booking = await Booking.findOne({ bookingId, qrToken: token })
      .select('bookingId farmId slotId date visitors priceBreakdown status')
      .lean()
    if (!booking) return jsonResponse({ error: 'Ticket was not found.' }, 404)

    const [farm, slot] = await Promise.all([
      Farm.findOne({ ...realFarmFilter, _id: booking.farmId }).select('name location.address').lean(),
      Slot.findOne({ _id: booking.slotId, farmId: booking.farmId }).select('startTime endTime').lean(),
    ])
    if (!farm || !slot) return jsonResponse({ error: 'Ticket details are temporarily unavailable.' }, 503)

    const publicOrigin = process.env.NEXT_PUBLIC_SITE_URL
      ? new URL(process.env.NEXT_PUBLIC_SITE_URL).origin
      : new URL(request.url).origin
    const ticketUrl = new URL(`/ticket/${encodeURIComponent(token)}`, publicOrigin).toString()
    const qrImage = await QRCode.toBuffer(ticketUrl, { type: 'png', errorCorrectionLevel: 'M', margin: 2, width: 240 })
    const pdf = await createTicketPdf({
      bookingId,
      farmName: farm.name,
      address: farm.location.address,
      date: booking.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      adults: booking.visitors.adults,
      children: booking.visitors.children,
      total: booking.priceBreakdown.total,
      status: booking.status,
      qrImage,
    })

    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${bookingId}-ticket.pdf"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    console.error('Booking PDF ticket request failed:', error instanceof Error ? error.name : 'Unknown error')
    return jsonResponse({ error: 'PDF ticket is temporarily unavailable.' }, 503)
  }
}
