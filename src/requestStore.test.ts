import { beforeEach, describe, expect, test } from 'vitest'
import {
  addReceipt,
  calculateReceiptTotal,
  createOpenRequest,
  formatReceiptAmount,
  loadRequests,
  nextReceiptNumber,
  removeReceipt,
  saveRequests,
  updateReceipt,
} from './requestStore'

beforeEach(() => {
  localStorage.clear()
})

describe('open request storage', () => {
  test('formats receipt amounts with exactly two decimal places', () => {
    expect(formatReceiptAmount('12')).toBe('12,00')
    expect(formatReceiptAmount('12.3')).toBe('12,30')
    expect(formatReceiptAmount('-2,5')).toBe('-2,50')
    expect(formatReceiptAmount('0')).toBe('0,00')
    expect(formatReceiptAmount('1234.5')).toBe('1.234,50')
  })
  test('calculates positive, negative, and zero receipt amounts', () => {
    let request = createOpenRequest()
    for (const amount of ['12,34', '-2,34', '0,00']) {
      request = addReceipt(request, {
        number: '1',
        date: '21.12.2026',
        description: 'Betrag',
        amount,
      })
    }
    expect(calculateReceiptTotal(request.receipts)).toBe(10)
  })
  test('sums formatted German amounts exactly in cents', () => {
    let request = createOpenRequest()
    for (const amount of [
      '12,00',
      '3,77',
      '1.234,66',
      '9,00',
      '555,00',
      '56.789,00',
      '98,00',
      '97,00',
      '9,00',
      '9,00',
    ]) {
      request = addReceipt(request, {
        number: '1',
        date: '21.12.2026',
        description: 'Betrag',
        amount,
      })
    }
    expect(calculateReceiptTotal(request.receipts).toFixed(2)).toBe('58816.43')
  })
  test('creates an open request with an empty receipt list', () => {
    const request = createOpenRequest()
    expect(request.status).toBe('open')
    expect(request.receipts).toEqual([])
  })

  test('stores and loads multiple open requests locally', () => {
    const first = createOpenRequest()
    const second = createOpenRequest()
    saveRequests([first, second])
    expect(loadRequests()).toHaveLength(2)
  })

  test('reports invalid stored requests without overwriting them', () => {
    localStorage.setItem('gh-myreceipts.open-requests.v1', '{invalid')
    expect(() => loadRequests()).toThrow()
    expect(localStorage.getItem('gh-myreceipts.open-requests.v1')).toBe('{invalid')
  })

  test('restores legacy requests with automatic numbering enabled', () => {
    const request = createOpenRequest()
    const { automaticReceiptNumbering: _, ...legacy } = request
    localStorage.setItem('gh-myreceipts.open-requests.v1', JSON.stringify([legacy]))
    expect(loadRequests()[0].automaticReceiptNumbering).toBe(true)
  })

  test('retains submitted PDF data and restores older requests as open', () => {
    const request = createOpenRequest()
    const submitted = { ...request, status: 'submitted' as const, submittedPdf: 'JVBERi0xLjQ=' }
    saveRequests([submitted])
    expect(loadRequests()[0]).toEqual(submitted)
    const legacy = { ...request }
    delete (legacy as Partial<typeof legacy>).submittedPdf
    localStorage.setItem('gh-myreceipts.open-requests.v1', JSON.stringify([legacy]))
    expect(loadRequests()[0]).toMatchObject({ status: 'open', submittedPdf: null })
  })

  test('rejects invalid submitted PDF data instead of discarding it', () => {
    const request = { ...createOpenRequest(), status: 'submitted', submittedPdf: 'not-a-pdf' }
    localStorage.setItem('gh-myreceipts.open-requests.v1', JSON.stringify([request]))
    expect(() => loadRequests()).toThrow()
    expect(localStorage.getItem('gh-myreceipts.open-requests.v1')).toContain('not-a-pdf')
  })

  test('preserves valid submission dates, migrates missing dates, and rejects invalid ones', () => {
    const submitted = { ...createOpenRequest(), status: 'submitted' as const, submittedDate: '2026-12-22' }
    saveRequests([submitted])
    expect(loadRequests()[0]).toMatchObject({ submittedDate: '2026-12-22' })
    const { submittedDate: _, ...legacy } = submitted
    localStorage.setItem('gh-myreceipts.open-requests.v1', JSON.stringify([legacy]))
    expect(loadRequests()[0]).toMatchObject({ submittedDate: null })
    localStorage.setItem('gh-myreceipts.open-requests.v1', JSON.stringify([{ ...submitted, submittedDate: '2026-02-31' }]))
    expect(() => loadRequests()).toThrow()
    localStorage.setItem('gh-myreceipts.open-requests.v1', JSON.stringify([{ ...submitted, status: 'open' }]))
    expect(() => loadRequests()).toThrow()
  })

  test('migrates legacy requests without losing unclear dates', () => {
    const request = createOpenRequest()
    const { dateFormat: _, ...legacy } = request
    localStorage.setItem('gh-myreceipts.open-requests.v1', JSON.stringify([{
      ...legacy,
      receipts: ['2024-02-29', '29.02.2023', 'offen'].map((date, index) => ({
        id: String(index), number: '', date, description: '', amount: '',
      })),
    }]))
    const loaded = loadRequests()[0]
    expect(loaded.dateFormat).toBe('german')
    expect(loaded.receipts.map((receipt) => receipt.date)).toEqual(['29.02.2024', '29.02.2023', 'offen'])
  })

  test('finds the next number after numeric values without losing integer precision', () => {
    const receipts = ['01', 'B-10', '', '9007199254740993'].map((number, index) => ({
      id: String(index), number, date: '', description: '', amount: '',
    }))
    expect(nextReceiptNumber(receipts)).toBe('9007199254740994')
    expect(nextReceiptNumber(receipts.slice(1, 3))).toBe('1')
  })

  test('adds, updates, and removes a receipt', () => {
    let request = createOpenRequest()
    request = addReceipt(request, {
      number: '1',
      date: '21.12.2026',
      description: 'Testmaterial',
      amount: '12,34',
    })
    request = updateReceipt(request, request.receipts[0].id, { description: 'Busfahrt' })
    expect(request.receipts[0].description).toBe('Busfahrt')
    request = removeReceipt(request, request.receipts[0].id)
    expect(request.receipts).toHaveLength(0)
  })

  test('rejects an eleventh receipt', () => {
    let request = createOpenRequest()
    for (let index = 1; index <= 10; index += 1) {
      request = addReceipt(request, {
        number: String(index),
        date: '21.12.2026',
        description: 'Beleg',
        amount: '1,00',
      })
    }
    expect(() => addReceipt(request, {
      number: '11',
      date: '21.12.2026',
      description: 'Zu viele',
      amount: '1,00',
    })).toThrow('Ein Antrag kann höchstens zehn Belege enthalten.')
  })
})
