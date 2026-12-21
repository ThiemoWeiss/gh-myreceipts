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
  if (serialized === null) {
    return createDefaultPreferences()
  }

  const parsed: unknown = JSON.parse(serialized)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid preferences')
  }
  const values = parsed as Record<string, unknown>
  const defaults = createDefaultPreferences()
  for (const key of ['applicantName', 'email', 'iban', 'billingOffice'] as const) {
    if (values[key] !== undefined && typeof values[key] !== 'string') {
      throw new Error('Invalid preferences')
    }
  }
  if (values.donationWaiver !== undefined && typeof values.donationWaiver !== 'boolean') {
    throw new Error('Invalid preferences')
  }
  return {
    applicantName: typeof values.applicantName === 'string' ? values.applicantName : defaults.applicantName,
    email: typeof values.email === 'string' ? values.email : defaults.email,
    iban: typeof values.iban === 'string' ? values.iban : defaults.iban,
    billingOffice: typeof values.billingOffice === 'string' ? values.billingOffice : defaults.billingOffice,
    donationWaiver: typeof values.donationWaiver === 'boolean' ? values.donationWaiver : defaults.donationWaiver,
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
