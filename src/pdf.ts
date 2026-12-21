import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

export const reimbursementDataStyle = {
  size: 12,
  font: 'Helvetica-Bold',
  color: { red: 0, green: 0.2, blue: 0.4 },
} as const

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
    x: 52,
    y: 682,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })
  page.drawText(data.email, {
    x: 52,
    y: 639,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })

  const billingOfficePositions: Record<string, { x: number; y: number }> = {
    'GH AA': { x: 405, y: 665 },
    'GH DON': { x: 395, y: 644 },
    'GH FLB': { x: 400, y: 622 },
    'GH GD': { x: 405, y: 601 },
    'GH NÖ': { x: 509, y: 663 },
    'GH SHA': { x: 502, y: 640 },
    'GH WÜ': { x: 506, y: 621 },
    'GH Zentrale': { x: 478, y: 599 },
  }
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
      x: 52,
      y: 597,
      size: reimbursementDataStyle.size,
      font: dataFont,
      color: dataInk,
    })
  }

  page.drawText(data.receiptNumber, {
    x: 52,
    y: 526,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })
  page.drawText(data.receiptDate, {
    x: 137,
    y: 526,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })
  page.drawText(data.receiptDescription, {
    x: 290,
    y: 526,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })
  page.drawText(`${data.receiptAmount} €`, {
    x: 498,
    y: 526,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })
  page.drawText(`${data.receiptAmount} €`, {
    x: 498,
    y: 474,
    size: reimbursementDataStyle.size,
    font: dataFont,
    color: dataInk,
  })

  return pdf.save()
}
