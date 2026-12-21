import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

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
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const page = pdf.getPage(0)
  const ink = rgb(0.1, 0.1, 0.1)

  page.drawText(data.donationWaiver ? 'X' : '', {
    x: 170,
    y: 755,
    size: 10,
    font,
    color: ink,
  })
  page.drawText(data.applicantName, { x: 52, y: 682, size: 10, font, color: ink })
  page.drawText(data.email, { x: 52, y: 639, size: 9, font, color: ink })

  const billingOfficeX = data.billingOffice === 'GH Zentrale'
    ? 425
    : data.billingOffice.endsWith('AA') || data.billingOffice.endsWith('NÖ')
      ? 425
      : 325
  page.drawText('X', { x: billingOfficeX, y: 682, size: 10, font, color: ink })

  if (!data.donationWaiver) {
    page.drawText(data.iban, { x: 52, y: 597, size: 9, font, color: ink })
  }

  page.drawText(data.receiptNumber, { x: 52, y: 526, size: 9, font, color: ink })
  page.drawText(data.receiptDate, { x: 137, y: 526, size: 9, font, color: ink })
  page.drawText(data.receiptDescription, { x: 290, y: 526, size: 9, font, color: ink })
  page.drawText(`${data.receiptAmount} €`, { x: 498, y: 526, size: 9, font, color: ink })
  page.drawText(`${data.receiptAmount} €`, { x: 498, y: 474, size: 9, font, color: ink })

  return pdf.save()
}
