import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createReimbursementPdf, reimbursementDataStyle } from './pdf'

describe('createReimbursementPdf', () => {
  test('uses larger bold dark-blue styling for reimbursement data', () => {
    expect(reimbursementDataStyle.size).toBeGreaterThanOrEqual(12)
    expect(reimbursementDataStyle.font).toBe('Helvetica-Bold')
    expect(reimbursementDataStyle.color).toEqual({ red: 0, green: 0.2, blue: 0.4 })
  })

  test('creates an A4 PDF from synthetic reimbursement data', async () => {
    const referencePdf = new Uint8Array(await readFile(
      join(process.cwd(), 'public/reference/Gospelhouse-Antrag-Kostenerstattung.pdf'),
    ))

    const result = await createReimbursementPdf(referencePdf, {
      applicantName: 'Erika Muster',
      email: 'erika@example.test',
      iban: 'DE02123456789012345678',
      donationWaiver: false,
      billingOffice: 'GH FLB',
      receiptNumber: '1',
      receiptDate: '21.12.2026',
      receiptDescription: 'Testmaterial',
      receiptAmount: '12,34',
    })

    expect(result).toBeInstanceOf(Uint8Array)
    expect(result.byteLength).toBeGreaterThan(10_000)
    expect(new TextDecoder().decode(result.slice(0, 5))).toBe('%PDF-')
  })
})
