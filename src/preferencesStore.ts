import { billingOffices, parseSignature, signatureDataUrl } from './requestStore'
import type { ReimbursementRequest, Signature } from './requestStore'
import { formatDate, isDateFormat } from './dateFormat'
import type { DateFormat } from './dateFormat'

export type Appearance = 'system' | 'light' | 'dark'
export type ReceiptSuggestionMatch = 'starts' | 'contains'

export type Preferences = {
  applicantName: string
  email: string
  iban: string
  donationWaiver: boolean
  billingOffice: string
  automaticReceiptNumbering: boolean
  automaticSignatureDate: boolean
  includeSignature: boolean
  signature: Signature | null
  appearance: Appearance
  dateFormat: DateFormat
  applicantDetailsInitiallyOpen: boolean
  receiptsInitiallyOpen: boolean
  receiptSuggestions: boolean
  receiptSuggestionMatch: ReceiptSuggestionMatch
}

const STORAGE_KEY = 'gh-myreceipts.preferences.v1'

export function loadPreferences(): Preferences {
  const serialized = getStoredPreferencesSnapshot()
  if (serialized === null) {
    return createDefaultPreferences()
  }

  return parsePreferences(JSON.parse(serialized))
}

export function parsePreferences(parsed: unknown): Preferences {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid preferences')
  }
  const values = parsed as Record<string, unknown>
  const defaults = createDefaultPreferences()
  if (Object.keys(values).some((key) => !Object.hasOwn(defaults, key))) {
    throw new Error('Invalid preferences')
  }
  for (const key of ['applicantName', 'email', 'iban', 'billingOffice'] as const) {
    if (values[key] !== undefined && typeof values[key] !== 'string') {
      throw new Error('Invalid preferences')
    }
  }
  if (values.donationWaiver !== undefined && typeof values.donationWaiver !== 'boolean') {
    throw new Error('Invalid preferences')
  }
  if (values.automaticReceiptNumbering !== undefined
    && typeof values.automaticReceiptNumbering !== 'boolean') {
    throw new Error('Invalid preferences')
  }
  if ((values.automaticSignatureDate !== undefined && typeof values.automaticSignatureDate !== 'boolean')
    || (values.includeSignature !== undefined && typeof values.includeSignature !== 'boolean')) {
    throw new Error('Invalid preferences')
  }
  if (values.appearance !== undefined
    && values.appearance !== 'system' && values.appearance !== 'light' && values.appearance !== 'dark') {
    throw new Error('Invalid preferences')
  }
  if ((values.dateFormat !== undefined && !isDateFormat(values.dateFormat))
    || (values.applicantDetailsInitiallyOpen !== undefined && typeof values.applicantDetailsInitiallyOpen !== 'boolean')
    || (values.receiptsInitiallyOpen !== undefined && typeof values.receiptsInitiallyOpen !== 'boolean')) {
    throw new Error('Invalid preferences')
  }
  if ((values.receiptSuggestions !== undefined && typeof values.receiptSuggestions !== 'boolean')
    || (values.receiptSuggestionMatch !== undefined
      && values.receiptSuggestionMatch !== 'starts' && values.receiptSuggestionMatch !== 'contains')) {
    throw new Error('Invalid preferences')
  }
  if (typeof values.billingOffice === 'string' && values.billingOffice
    && !billingOffices.some((office) => office === values.billingOffice)) {
    throw new Error('Invalid preferences')
  }
  return {
    applicantName: typeof values.applicantName === 'string' ? values.applicantName : defaults.applicantName,
    email: typeof values.email === 'string' ? values.email : defaults.email,
    iban: typeof values.iban === 'string' ? values.iban : defaults.iban,
    billingOffice: typeof values.billingOffice === 'string' ? values.billingOffice : defaults.billingOffice,
    donationWaiver: typeof values.donationWaiver === 'boolean' ? values.donationWaiver : defaults.donationWaiver,
    automaticReceiptNumbering: typeof values.automaticReceiptNumbering === 'boolean'
      ? values.automaticReceiptNumbering : defaults.automaticReceiptNumbering,
    automaticSignatureDate: values.automaticSignatureDate ?? defaults.automaticSignatureDate,
    includeSignature: values.includeSignature ?? defaults.includeSignature,
    signature: parseSignature(values.signature),
    appearance: values.appearance ?? defaults.appearance,
    dateFormat: isDateFormat(values.dateFormat) ? values.dateFormat : defaults.dateFormat,
    applicantDetailsInitiallyOpen: values.applicantDetailsInitiallyOpen ?? defaults.applicantDetailsInitiallyOpen,
    receiptsInitiallyOpen: values.receiptsInitiallyOpen ?? defaults.receiptsInitiallyOpen,
    receiptSuggestions: values.receiptSuggestions ?? defaults.receiptSuggestions,
    receiptSuggestionMatch: values.receiptSuggestionMatch ?? defaults.receiptSuggestionMatch,
  }
}

export function createDefaultPreferences(): Preferences {
  return {
    applicantName: '',
    email: '',
    iban: '',
    donationWaiver: false,
    automaticReceiptNumbering: true,
    automaticSignatureDate: true,
    includeSignature: false,
    signature: null,
    appearance: 'system',
    dateFormat: 'german',
    applicantDetailsInitiallyOpen: true,
    receiptsInitiallyOpen: true,
    receiptSuggestions: true,
    receiptSuggestionMatch: 'starts',
    billingOffice: '',
  }
}

export function preferencesEqual(left: Preferences, right: Preferences): boolean {
  return left.applicantName === right.applicantName
    && left.email === right.email
    && left.iban === right.iban
    && left.donationWaiver === right.donationWaiver
    && left.billingOffice === right.billingOffice
    && left.automaticReceiptNumbering === right.automaticReceiptNumbering
    && left.automaticSignatureDate === right.automaticSignatureDate
    && left.includeSignature === right.includeSignature
    && (left.signature === null || right.signature === null
      ? left.signature === right.signature
      : left.signature.offsetX === right.signature.offsetX
        && left.signature.offsetY === right.signature.offsetY
        && left.signature.scale === right.signature.scale
        && signatureDataUrl(left.signature) === signatureDataUrl(right.signature))
    && left.appearance === right.appearance
    && left.dateFormat === right.dateFormat
    && left.applicantDetailsInitiallyOpen === right.applicantDetailsInitiallyOpen
    && left.receiptsInitiallyOpen === right.receiptsInitiallyOpen
    && left.receiptSuggestions === right.receiptSuggestions
    && left.receiptSuggestionMatch === right.receiptSuggestionMatch
}

export function savePreferences(preferences: Preferences): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences))
}

export function getStoredPreferencesSnapshot(): string | null {
  return localStorage.getItem(STORAGE_KEY)
}

export function restoreStoredPreferencesSnapshot(serialized: string | null): void {
  if (serialized === null) localStorage.removeItem(STORAGE_KEY)
  else localStorage.setItem(STORAGE_KEY, serialized)
}

export function applyPreferencesToOpenRequests(
  requests: ReimbursementRequest[],
  requestIds: string[],
  preferences: Preferences,
): ReimbursementRequest[] {
  const selectedIds = new Set(requestIds)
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
      automaticReceiptNumbering: preferences.automaticReceiptNumbering,
      dateFormat: preferences.dateFormat,
      receipts: request.receipts.map((receipt) => ({
        ...receipt, date: formatDate(receipt.date, preferences.dateFormat),
      })),
      billingOffice: preferences.billingOffice || request.billingOffice,
    }
  })
}
