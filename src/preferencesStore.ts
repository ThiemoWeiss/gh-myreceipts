import type { OpenRequest } from './requestStore'

export type Preferences = {
  applicantName: string
  email: string
  iban: string
  donationWaiver: boolean
  billingOffice: string
}

const STORAGE_KEY = 'gh-myreceipts.preferences.v1'

export function loadPreferences(): Preferences {
  const serialized = localStorage.getItem(STORAGE_KEY)
  if (!serialized) {
    return {
      applicantName: '',
      email: '',
      iban: '',
      donationWaiver: false,
      billingOffice: '',
    }
  }
  try {
    return { ...createDefaultPreferences(), ...JSON.parse(serialized) }
  } catch {
    return createDefaultPreferences()
  }
}

export function createDefaultPreferences(): Preferences {
  return {
    applicantName: '',
    email: '',
    iban: '',
    donationWaiver: false,
    billingOffice: '',
  }
}

export function savePreferences(preferences: Preferences): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences))
}

export function applyPreferencesToOpenRequests(
  requests: OpenRequest[],
  requestIds: string[],
  preferences: Preferences,
): OpenRequest[] {
  const selectedIds = new Set(requestIds)
  const selected = requests.filter((request) =>
    selectedIds.has(request.id) && request.status === 'open',
  )
  const officeInUse = requests.some((request) =>
    !selectedIds.has(request.id) && request.billingOffice === preferences.billingOffice,
  )
  const officeRecipient = preferences.billingOffice && !officeInUse
    ? selected.find((request) => request.billingOffice === preferences.billingOffice) ?? selected[0]
    : undefined
  return requests.map((request) => {
    if (!selectedIds.has(request.id) || request.status !== 'open') {
      return request
    }
    return {
      ...request,
      applicantName: preferences.applicantName,
      email: preferences.email,
      iban: preferences.iban,
      donationWaiver: preferences.donationWaiver,
      billingOffice: preferences.billingOffice
        ? request.id === officeRecipient?.id ? preferences.billingOffice : ''
        : request.billingOffice,
    }
  })
}
