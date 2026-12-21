import { readFile } from 'node:fs/promises'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import {
  billingOfficePositions,
  createReimbursementPdf,
  donationWaiverPosition,
  reimbursementReceiptPositions,
  reimbursementDataPositions,
  reimbursementDataStyle,
} from './pdf'

describe('createReimbursementPdf', () => {
  test('places the donation waiver cross in the gray checkbox', () => {
    expect(donationWaiverPosition).toEqual({ x: 283, y: 701 })
  })
  test('provides ten positions for all receipt table rows', () => {
    expect(reimbursementReceiptPositions).toHaveLength(10)
    expect(reimbursementReceiptPositions[1].number).toEqual({
      x: 118,
      y: 464,
    })
    expect(reimbursementReceiptPositions[1].description.x).toBe(224)
  })
  test('uses larger bold dark-blue styling for reimbursement data', () => {
    expect(reimbursementDataStyle.size).toBeGreaterThanOrEqual(12)
    expect(reimbursementDataStyle.font).toBe('Helvetica-Bold')
    expect(reimbursementDataStyle.color).toEqual({ red: 0, green: 0.2, blue: 0.4 })
  })

  test('places data inside the reference gray fields', () => {
    expect(reimbursementDataPositions.applicantName).toEqual({ x: 72, y: 668 })
    expect(reimbursementDataPositions.email).toEqual({ x: 72, y: 625 })
    expect(reimbursementDataPositions.iban).toEqual({ x: 72, y: 582 })
    expect(reimbursementDataPositions.receipt).toEqual({
      number: { x: 72, y: 483 },
      date: { x: 137, y: 483 },
      description: { x: 290, y: 483 },
      amount: { x: 498, y: 483 },
    })
    expect(reimbursementDataPositions.total).toEqual({ x: 498, y: 289 })
  })

  test('places billing-office marks in the office checkboxes', () => {
    expect(billingOfficePositions['GH AA']).toEqual({ x: 438, y: 664 })
    expect(billingOfficePositions['GH FLB']).toEqual({ x: 438, y: 623 })
    expect(billingOfficePositions['GH Zentrale']).toEqual({ x: 538, y: 604 })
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
      receipts: [{
        number: '1',
        date: '21.12.2026',
        description: 'Testmaterial',
        amount: '12,34',
      }, {
        number: '2',
        date: '20.12.2026',
        description: 'Fahrtkosten',
        amount: '-2,34',
      }],
    })

    expect(result).toBeInstanceOf(Uint8Array)
    expect(result.byteLength).toBeGreaterThan(10_000)
    expect(new TextDecoder().decode(result.slice(0, 5))).toBe('%PDF-')
    await writeFile('/tmp/gh-reimbursement-preview.pdf', result)
  })
})
