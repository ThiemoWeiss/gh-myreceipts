import { readFile } from 'node:fs/promises'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { BlendMode, PDFDict, PDFDocument, PDFName, PDFPage, PDFRawStream } from 'pdf-lib'
import { describe, expect, test, vi } from 'vitest'
import {
  billingOfficePositions,
  createReimbursementPdf,
  donationWaiverPosition,
  reimbursementReceiptPositions,
  reimbursementDataPositions,
  reimbursementDataStyle,
} from './pdf'

describe('createReimbursementPdf', () => {
  test('draws the applicant date and scaled JPG at the configured offset', async () => {
    const referencePdf = new Uint8Array(await readFile(
      join(process.cwd(), 'public/reference/Gospelhouse-Antrag-Kostenerstattung.pdf'),
    ))
    const image = vi.spyOn(PDFPage.prototype, 'drawImage')
    const text = vi.spyOn(PDFPage.prototype, 'drawText')
    try {
      const result = await createReimbursementPdf(referencePdf, {
        applicantName: 'Test',
        email: '',
        iban: '',
        donationWaiver: true,
        billingOffice: 'GH AA',
        receipts: [],
        signatureDate: '23.12.2026',
        signature: {
          jpeg: '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==',
          offsetX: 10,
          offsetY: 0,
          scale: 50,
        },
      })
      expect(text).toHaveBeenCalledWith('23.12.2026', expect.any(Object))
      expect(image).toHaveBeenCalledTimes(1)
      const placement = image.mock.calls[0][1]!
      expect(placement.blendMode).toBe(BlendMode.Multiply)
      expect(placement.x).toBeCloseTo(180 + 10 * 72 / 25.4)
      expect(placement.y).toBe(234)
      expect(placement.width).toBe(10)
      expect(placement.height).toBe(10)
      const pdf = await PDFDocument.load(result)
      const graphics = pdf.getPage(0).node.Resources()!.lookup(PDFName.of('ExtGState'), PDFDict)
      expect(graphics.entries().some(([, ref]) => {
        const state = pdf.context.lookup(ref)
        return state instanceof PDFDict && state.get(PDFName.of('BM'))?.toString() === '/Multiply'
      })).toBe(true)
    } finally {
      image.mockRestore()
      text.mockRestore()
    }
  })
  test('embeds a transparent PNG without replacing its alpha channel', async () => {
    const referencePdf = new Uint8Array(await readFile(
      join(process.cwd(), 'public/reference/Gospelhouse-Antrag-Kostenerstattung.pdf'),
    ))
    const png = vi.spyOn(PDFDocument.prototype, 'embedPng')
    const image = vi.spyOn(PDFPage.prototype, 'drawImage')
    try {
      const result = await createReimbursementPdf(referencePdf, {
        applicantName: 'Test',
        email: '',
        iban: '',
        donationWaiver: true,
        billingOffice: 'GH AA',
        receipts: [],
        signature: {
          png: 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAD0lEQVQI12NgYGD4z4AMAA4EAQClO89+AAAAAElFTkSuQmCC',
          offsetX: 0,
          offsetY: 0,
          scale: 100,
        },
      })
      expect(png).toHaveBeenCalledOnce()
      expect(image.mock.calls[0][1]?.blendMode).not.toBe(BlendMode.Multiply)
      const pdf = await PDFDocument.load(result)
      const objects = pdf.getPage(0).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict)
      expect(objects.entries().some(([, ref]) => {
        const stream = pdf.context.lookup(ref)
        return stream instanceof PDFRawStream && stream.dict.has(PDFName.of('SMask'))
      })).toBe(true)
    } finally {
      png.mockRestore()
      image.mockRestore()
    }
  })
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
        date: '2026-12-20',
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
