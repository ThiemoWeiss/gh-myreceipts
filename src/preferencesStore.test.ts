import { beforeEach, describe, expect, test } from 'vitest'
import {
  loadPreferences,
  savePreferences,
  applyPreferencesToOpenRequests,
  createDefaultPreferences,
} from './preferencesStore'
import { createOpenRequest } from './requestStore'
import type { ReimbursementRequest } from './requestStore'

beforeEach(() => {
  localStorage.clear()
})

describe('preferences', () => {
  test('reports invalid saved preferences without overwriting them', () => {
    localStorage.setItem('gh-myreceipts.preferences.v1', '{invalid')
    expect(() => loadPreferences()).toThrow()
    expect(localStorage.getItem('gh-myreceipts.preferences.v1')).toBe('{invalid')
  })

  test('reports invalid preference field types', () => {
    localStorage.setItem('gh-myreceipts.preferences.v1', '{"billingOffice":42}')
    expect(() => loadPreferences()).toThrow()
    localStorage.setItem('gh-myreceipts.preferences.v1', '{"appearance":"invalid"}')
    expect(() => loadPreferences()).toThrow()
  })

  test('uses the system appearance for settings saved before appearance was supported', () => {
    localStorage.setItem('gh-myreceipts.preferences.v1', '{"applicantName":"Erika Muster"}')
    expect(loadPreferences().appearance).toBe('system')
  })

  test('restores legacy preferences with automatic numbering enabled and rejects invalid settings', () => {
    localStorage.setItem('gh-myreceipts.preferences.v1', '{"applicantName":"Erika Muster"}')
    expect(loadPreferences().automaticReceiptNumbering).toBe(true)
    localStorage.setItem('gh-myreceipts.preferences.v1', '{"automaticReceiptNumbering":"false"}')
    expect(() => loadPreferences()).toThrow()
  })

  test('migrates old settings and rejects malformed date and section settings', () => {
    localStorage.setItem('gh-myreceipts.preferences.v1', '{}')
    expect(loadPreferences()).toMatchObject({
      dateFormat: 'german', applicantDetailsInitiallyOpen: true, receiptsInitiallyOpen: true,
    })
    for (const setting of [
      { dateFormat: 'other' },
      { applicantDetailsInitiallyOpen: 'yes' },
      { receiptsInitiallyOpen: 0 },
    ]) {
      localStorage.setItem('gh-myreceipts.preferences.v1', JSON.stringify(setting))
      expect(() => loadPreferences()).toThrow()
    }
  })

  test('converts only valid dates in selected requests when adopting date preferences', () => {
    const first = {
      ...createOpenRequest(),
      receipts: ['29.02.2024', '31.02.2024', 'unvollständig'].map((date, index) => ({
        id: String(index), number: String(index), date, description: '', amount: '',
      })),
    }
    const second = { ...createOpenRequest(), receipts: first.receipts }
    const updated = applyPreferencesToOpenRequests([first, second], [first.id], {
      ...createDefaultPreferences(), dateFormat: 'iso',
    })
    expect(updated[0].dateFormat).toBe('iso')
    expect(updated[0].receipts.map((receipt) => receipt.date)).toEqual([
      '2024-02-29', '31.02.2024', 'unvollständig',
    ])
    expect(updated[1]).toEqual(second)
  })

  test('stores and loads default applicant values locally', () => {
    savePreferences({
      ...createDefaultPreferences(),
      applicantName: 'Erika Muster',
      email: 'erika@example.test',
      iban: 'DE02123456789012345678',
      donationWaiver: false,
      billingOffice: 'GH FLB',
    })
    expect(loadPreferences().applicantName).toBe('Erika Muster')
  })

  test('applies preferences only to selected open requests', () => {
    const first = createOpenRequest()
    const second = createOpenRequest()
    const requests: ReimbursementRequest[] = [
      { ...first, billingOffice: 'GH AA' },
      { ...second, billingOffice: 'GH DON' },
    ]
    const updated = applyPreferencesToOpenRequests(requests, [first.id], {
      ...createDefaultPreferences(),
      applicantName: 'Erika Muster',
      email: 'erika@example.test',
      iban: 'DE02123456789012345678',
      donationWaiver: false,
      billingOffice: '',
    })
    expect(updated[0].applicantName).toBe('Erika Muster')
    expect(updated[1].applicantName).toBe('')
  })

  test('applies the same office to selected requests even if it is already in use', () => {
    const first = { ...createOpenRequest(), billingOffice: 'GH AA' }
    const second = { ...createOpenRequest(), billingOffice: 'GH DON' }
    const preferences = {
      ...createDefaultPreferences(),
      applicantName: 'Erika Muster', email: '', iban: '', donationWaiver: false, billingOffice: 'GH AA',
    }

    const updated = applyPreferencesToOpenRequests([first, second], [second.id], preferences)

    expect(updated[0].billingOffice).toBe('GH AA')
    expect(updated[1].billingOffice).toBe('GH AA')
    expect(updated[1].applicantName).toBe('Erika Muster')
  })

  test('assigns the default office to each selected open request', () => {
    const first = { ...createOpenRequest(), billingOffice: 'GH DON' }
    const second = { ...createOpenRequest(), billingOffice: 'GH AA' }
    const preferences = {
      ...createDefaultPreferences(),
      applicantName: 'Erika Muster', email: '', iban: '', donationWaiver: false, billingOffice: 'GH AA',
    }

    const updated = applyPreferencesToOpenRequests([first, second], [first.id, second.id], preferences)

    expect(updated.map((request) => request.billingOffice)).toEqual(['GH AA', 'GH AA'])
    expect(updated.map((request) => request.applicantName)).toEqual(['Erika Muster', 'Erika Muster'])
  })

  test('does not apply settings to submitted requests', () => {
    const first = createOpenRequest()
    const second = { ...createOpenRequest(), status: 'submitted' as const, submittedPdf: 'JVBERi0xLjQ=' }
    const preferences = {
      ...createDefaultPreferences(),
      applicantName: '', email: '', iban: '', donationWaiver: false, billingOffice: 'GH AA',
    }

    const updated = applyPreferencesToOpenRequests([first, second], [first.id, second.id], preferences)

    expect(updated[0].billingOffice).toBe('GH AA')
    expect(updated[1]).toEqual(second)
  })
})
