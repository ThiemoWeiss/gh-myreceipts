export type Receipt = {
  id: string
  number: string
  date: string
  description: string
  amount: string
}

export type OpenRequest = {
  id: string
  applicantName: string
  email: string
  iban: string
  donationWaiver: boolean
  billingOffice: string
  status: 'open'
  receipts: Receipt[]
}

const STORAGE_KEY = 'gh-myreceipts.open-requests.v1'

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function createOpenRequest(): OpenRequest {
  return {
    id: createId('request'),
    applicantName: '',
    email: '',
    iban: '',
    donationWaiver: false,
    billingOffice: '',
    status: 'open',
    receipts: [],
  }
}

export function loadOpenRequests(): OpenRequest[] {
  const serialized = localStorage.getItem(STORAGE_KEY)
  if (!serialized) {
    return []
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(serialized)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) {
    return []
  }
  return parsed as OpenRequest[]
}

export function saveOpenRequests(requests: OpenRequest[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(requests))
}

export function addReceipt(request: OpenRequest, receipt: Omit<Receipt, 'id'>): OpenRequest {
  if (request.receipts.length >= 10) {
    throw new Error('Ein Antrag kann höchstens zehn Belege enthalten.')
  }
  return {
    ...request,
    receipts: [...request.receipts, { id: createId('receipt'), ...receipt }],
  }
}

export function updateReceipt(
  request: OpenRequest,
  receiptId: string,
  changes: Partial<Omit<Receipt, 'id'>>,
): OpenRequest {
  return {
    ...request,
    receipts: request.receipts.map((receipt) =>
      receipt.id === receiptId ? { ...receipt, ...changes } : receipt),
  }
}

export function removeReceipt(request: OpenRequest, receiptId: string): OpenRequest {
  return {
    ...request,
    receipts: request.receipts.filter((receipt) => receipt.id !== receiptId),
  }
}

export function calculateReceiptTotal(receipts: Receipt[]): number {
  const totalCents = receipts.reduce((total, receipt) => {
    const trimmed = receipt.amount.trim()
    const normalized = trimmed.includes(',')
      ? trimmed.replace(/\./g, '').replace(',', '.')
      : trimmed
    const amount = Number(normalized)
    if (!Number.isFinite(amount)) {
      return total
    }
    return total + Math.round(amount * 100)
  }, 0)
  return totalCents / 100
}

export function formatReceiptAmount(amount: string): string {
  const trimmed = amount.trim()
  const normalized = trimmed.includes(',')
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed
  if (!normalized) {
    return '0,00'
  }
  const parsed = Number(normalized)
  if (!Number.isFinite(parsed)) {
    return amount
  }
  const [integer, decimal] = parsed.toFixed(2).split('.')
  const groupedInteger = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${groupedInteger},${decimal}`
}
