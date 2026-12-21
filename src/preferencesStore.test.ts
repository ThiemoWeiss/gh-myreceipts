import { beforeEach, describe, expect, test } from 'vitest'
import {
  loadPreferences,
  savePreferences,
  applyPreferencesToOpenRequests,
} from './preferencesStore'
import { createOpenRequest } from './requestStore'
import type { OpenRequest } from './requestStore'

beforeEach(() => {
  localStorage.clear()
})

describe('preferences', () => {
  test('stores and loads default applicant values locally', () => {
    savePreferences({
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
    const requests: OpenRequest[] = [
      { ...first, billingOffice: 'GH AA' },
      { ...second, billingOffice: 'GH DON' },
    ]
    const updated = applyPreferencesToOpenRequests(requests, [first.id], {
      applicantName: 'Erika Muster',
      email: 'erika@example.test',
      iban: 'DE02123456789012345678',
      donationWaiver: false,
      billingOffice: '',
    })
    expect(updated[0].applicantName).toBe('Erika Muster')
    expect(updated[1].applicantName).toBe('')
  })
})
