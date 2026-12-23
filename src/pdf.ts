import { BlendMode, PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { signatureDataUrl } from './requestStore'
import type { Signature } from './requestStore'

export const reimbursementDataStyle = {
  size: 12,
  font: 'Helvetica-Bold',
  color: { red: 0, green: 0.2, blue: 0.4 },
} as const

export const donationWaiverPosition = { x: 283, y: 701 } as const

export const reimbursementDataPositions = {
  applicantName: { x: 72, y: 668 },
  email: { x: 72, y: 625 },
  iban: { x: 72, y: 582 },
  receipt: {
    number: { x: 72, y: 483 },
    date: { x: 137, y: 483 },
    description: { x: 290, y: 483 },
    amount: { x: 498, y: 483 },
  },
  total: { x: 498, y: 289 },
} as const

export const reimbursementReceiptPositions = Array.from({ length: 10 }, (_, index) => ({
  number: { x: 118, y: 483 - index * 19 },
  date: { x: 137, y: 483 - index * 19 },
  description: { x: 224, y: 483 - index * 19 },
  amount: { x: 498, y: 483 - index * 19 },
}))

export const billingOfficePositions: Record<string, { x: number; y: number }> = {
  'GH AA': { x: 438, y: 664 },
  'GH DON': { x: 438, y: 642 },
  'GH FLB': { x: 438, y: 623 },
  'GH GD': { x: 438, y: 604 },
  'GH NÖ': { x: 538, y: 664 },
  'GH SHA': { x: 538, y: 642 },
  'GH WÜ': { x: 538, y: 623 },
  'GH Zentrale': { x: 538, y: 604 },
}

export type ReimbursementData = {
  applicantName: string
  email: string
  iban: string
  donationWaiver: boolean
  billingOffice: string
  signatureDate?: string
  signature?: Signature | null
  receipts: Array<{
    number: string
    date: string
    description: string
    amount: string
  }>
  receiptNumber?: string
  receiptDate?: string
  receiptDescription?: string
  receiptAmount?: string
}

export async function validateSignature(signature: Signature): Promise<void> {
  const bytes = Uint8Array.from(atob('png' in signature ? signature.png : signature.jpeg), (character) => character.charCodeAt(0))
  const pdf = await PDFDocument.create()
  if ('png' in signature) await pdf.embedPng(bytes)
  else await pdf.embedJpg(bytes)
  await new Promise<void>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve()
    image.onerror = () => reject(new Error('Invalid JPG'))
    image.src = signatureDataUrl(signature)
  })
}

export async function createReimbursementPdf(
  referencePdf: Uint8Array,
  data: ReimbursementData,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(referencePdf)
  const dataFont = await pdf.embedFont(StandardFonts.HelveticaBold)
  const page = pdf.getPage(0)
  const dataInk = rgb(
    reimbursementDataStyle.color.red,
    reimbursementDataStyle.color.green,
    reimbursementDataStyle.color.blue,
  )

  const formatAmount = (amount: string): string => {
    const trimmed = amount.trim()
    const normalized = trimmed.includes(',')
      ? trimmed.replace(/\./g, '').replace(',', '.')
      : trimmed
    const parsed = Number(normalized)
    if (!Number.isFinite(parsed)) {
      return `${amount} €`
    }
    const [integer, decimal] = parsed.toFixed(2).split('.')
    const groupedInteger = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
    return `${groupedInteger},${decimal} €`
  }

  page.drawText(data.donationWaiver ? 'X' : '', {
    x: donationWaiverPosition.x,
    y: donationWaiverPosition.y,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })
  page.drawText(data.applicantName, {
    x: reimbursementDataPositions.applicantName.x,
    y: reimbursementDataPositions.applicantName.y,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })
  page.drawText(data.email, {
    x: reimbursementDataPositions.email.x,
    y: reimbursementDataPositions.email.y,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })

  const billingOfficePosition = billingOfficePositions[data.billingOffice]
  if (billingOfficePosition) {
    page.drawText('X', {
      x: billingOfficePosition.x,
      y: billingOfficePosition.y,
      size: reimbursementDataStyle.size,
      font: dataFont,
      color: dataInk,
    })
  }

  if (!data.donationWaiver) {
    page.drawText(data.iban, {
      x: reimbursementDataPositions.iban.x,
      y: reimbursementDataPositions.iban.y,
      size: reimbursementDataStyle.size,
      font: dataFont,
      color: dataInk,
    })
  }

  const receipts = data.receipts ?? (
    data.receiptNumber !== undefined
      ? [{
          number: data.receiptNumber,
          date: data.receiptDate ?? '',
          description: data.receiptDescription ?? '',
          amount: data.receiptAmount ?? '',
        }]
      : []
  )

  receipts.slice(0, 10).forEach((receipt, index) => {
    const position = reimbursementReceiptPositions[index]
    const receiptNumberWidth = dataFont.widthOfTextAtSize(
      receipt.number,
      reimbursementDataStyle.size,
    )
    page.drawText(receipt.number, {
      x: position.number.x - receiptNumberWidth,
      y: position.number.y,
      size: reimbursementDataStyle.size,
      font: dataFont,
      color: dataInk,
    })
    page.drawText(receipt.date, {
      x: position.date.x,
      y: position.date.y,
      size: reimbursementDataStyle.size,
      font: dataFont,
      color: dataInk,
    })
    page.drawText(receipt.description, {
      x: position.description.x,
      y: position.description.y,
      size: reimbursementDataStyle.size,
      font: dataFont,
      color: dataInk,
    })
    const formattedAmount = formatAmount(receipt.amount)
    const amountWidth = dataFont.widthOfTextAtSize(
      formattedAmount,
      reimbursementDataStyle.size,
    )
    page.drawText(formattedAmount, {
      x: 551 - amountWidth,
      y: position.amount.y,
      size: reimbursementDataStyle.size,
      font: dataFont,
      color: dataInk,
    })
  })

  const totalCents = receipts.reduce((sum, receipt) => {
    const trimmed = receipt.amount.trim()
    const normalized = trimmed.includes(',')
      ? trimmed.replace(/\./g, '').replace(',', '.')
      : trimmed
    const amount = Number(normalized)
    return sum + (Number.isFinite(amount) ? Math.round(amount * 100) : 0)
  }, 0)
  const total = totalCents / 100
  const formattedTotal = formatAmount(String(total))
  const totalWidth = dataFont.widthOfTextAtSize(
    formattedTotal,
    reimbursementDataStyle.size,
  )
  page.drawText(formattedTotal, {
    x: 551 - totalWidth,
    y: reimbursementDataPositions.total.y,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })

  if (data.signatureDate) {
    page.drawText(data.signatureDate, {
      x: 72,
      y: 242,
      size: reimbursementDataStyle.size,
      font: dataFont,
      color: dataInk,
    })
  }
  if (data.signature) {
    const signature = data.signature
    const bytes = Uint8Array.from(atob('png' in signature ? signature.png : signature.jpeg), (character) => character.charCodeAt(0))
    const image = 'png' in signature ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes)
    const factor = Math.min(90 / image.width, 20 / image.height) * data.signature.scale / 100
    page.drawImage(image, {
      x: 180 + data.signature.offsetX * 72 / 25.4,
      y: 234 + data.signature.offsetY * 72 / 25.4,
      width: image.width * factor,
      height: image.height * factor,
      blendMode: 'jpeg' in signature ? BlendMode.Multiply : undefined,
    })
  }

  return pdf.save()
}
