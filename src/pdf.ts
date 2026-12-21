import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

export const reimbursementDataStyle = {
  size: 12,
  font: 'Helvetica-Bold',
  color: { red: 0, green: 0.2, blue: 0.4 },
} as const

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

export const billingOfficePositions: Record<string, { x: number; y: number }> = {
  'GH AA': { x: 431, y: 665 },
  'GH DON': { x: 431, y: 644 },
  'GH FLB': { x: 431, y: 622 },
  'GH GD': { x: 431, y: 601 },
  'GH NÖ': { x: 531, y: 663 },
  'GH SHA': { x: 531, y: 640 },
  'GH WÜ': { x: 531, y: 621 },
  'GH Zentrale': { x: 531, y: 599 },
}

export type ReimbursementData = {
  applicantName: string
  email: string
  iban: string
  donationWaiver: boolean
  billingOffice: string
  receiptNumber: string
  receiptDate: string
  receiptDescription: string
  receiptAmount: string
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

  page.drawText(data.donationWaiver ? 'X' : '', {
    x: 170,
    y: 755,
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

  page.drawText(data.receiptNumber, {
    x: reimbursementDataPositions.receipt.number.x,
    y: reimbursementDataPositions.receipt.number.y,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })
  page.drawText(data.receiptDate, {
    x: reimbursementDataPositions.receipt.date.x,
    y: reimbursementDataPositions.receipt.date.y,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })
  page.drawText(data.receiptDescription, {
    x: reimbursementDataPositions.receipt.description.x,
    y: reimbursementDataPositions.receipt.description.y,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })
  page.drawText(`${data.receiptAmount} €`, {
    x: reimbursementDataPositions.receipt.amount.x,
    y: reimbursementDataPositions.receipt.amount.y,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })
  page.drawText(`${data.receiptAmount} €`, {
    x: reimbursementDataPositions.total.x,
    y: reimbursementDataPositions.total.y,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })

  return pdf.save()
}
