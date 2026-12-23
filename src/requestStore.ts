import { formatDate, isDateFormat, isValidDate } from './dateFormat'
import type { DateFormat } from './dateFormat'

export type Receipt = {
  id: string
  number: string
  date: string
  description: string
  amount: string
}

export type Signature = {
  offsetX: number
  offsetY: number
  scale: number
} & ({ jpeg: string } | { png: string })

export function signatureDataUrl(signature: Signature): string {
  return 'png' in signature
    ? `data:image/png;base64,${signature.png}`
    : `data:image/jpeg;base64,${signature.jpeg}`
}

export function parseSignature(value: unknown): Signature | null {
  if (value === undefined || value === null) return null
  const signature = record(value, ['jpeg', 'png', 'offsetX', 'offsetY', 'scale'])
  const hasJpeg = typeof signature.jpeg === 'string'
  const hasPng = typeof signature.png === 'string'
  if (hasJpeg === hasPng
    || (signature.jpeg !== undefined && !hasJpeg)
    || (signature.png !== undefined && !hasPng)
    || typeof signature.offsetX !== 'number' || !Number.isFinite(signature.offsetX)
    || typeof signature.offsetY !== 'number' || !Number.isFinite(signature.offsetY)
    || typeof signature.scale !== 'number' || !Number.isFinite(signature.scale) || signature.scale <= 0) {
    throw new Error('Invalid signature data')
  }
  const placement = {
    offsetX: signature.offsetX,
    offsetY: signature.offsetY,
    scale: signature.scale,
  }
  if (typeof signature.png === 'string') return { ...placement, png: signature.png }
  if (typeof signature.jpeg === 'string') return { ...placement, jpeg: signature.jpeg }
  throw new Error('Invalid signature data')
}

export type ReimbursementRequest = {
  id: string
  applicantName: string
  email: string
  iban: string
  donationWaiver: boolean
  billingOffice: string
  automaticReceiptNumbering: boolean
  automaticSignatureDate: boolean
  includeSignature: boolean
  signature: Signature | null
  signatureDate: string | null
  signatureIncluded: boolean | null
  dateFormat: DateFormat
  status: 'open' | 'submitted'
  submittedPdf: string | null
  submittedDate: string | null
  receipts: Receipt[]
}

const STORAGE_KEY = 'gh-myreceipts.open-requests.v1'

export const billingOffices = [
  'GH AA',
  'GH DON',
  'GH FLB',
  'GH GD',
  'GH NÖ',
  'GH SHA',
  'GH WÜ',
  'GH Zentrale',
] as const

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function createOpenRequest(): ReimbursementRequest {
  return {
    id: createId('request'),
    applicantName: '',
    email: '',
    iban: '',
    donationWaiver: false,
    billingOffice: '',
    automaticReceiptNumbering: true,
    automaticSignatureDate: true,
    includeSignature: false,
    signature: null,
    signatureDate: null,
    signatureIncluded: null,
    dateFormat: 'german',
    status: 'open',
    submittedPdf: null,
    submittedDate: null,
    receipts: [],
  }
}

function record(value: unknown, allowedKeys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid request data')
  }
  if (Object.keys(value).some((key) => !allowedKeys.includes(key))) {
    throw new Error('Invalid request data')
  }
  return value as Record<string, unknown>
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Invalid request data')
  return value
}

export function parseRequests(value: unknown): ReimbursementRequest[] {
  if (!Array.isArray(value)) throw new Error('Invalid request data')
  const requestIds = new Set<string>()
  return value.map((item: unknown): ReimbursementRequest => {
    const request = record(item, [
      'id', 'applicantName', 'email', 'iban', 'donationWaiver', 'billingOffice',
      'automaticReceiptNumbering', 'automaticSignatureDate', 'includeSignature', 'signature', 'signatureDate', 'signatureIncluded',
      'dateFormat', 'status', 'submittedPdf', 'submittedDate', 'receipts',
    ])
    const id = text(request.id)
    const office = text(request.billingOffice)
    if (!id || requestIds.has(id) || (request.status !== 'open' && request.status !== 'submitted')
      || (request.submittedPdf !== undefined && request.submittedPdf !== null
        && (typeof request.submittedPdf !== 'string'
          || !request.submittedPdf.startsWith('JVBERi0')
          || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(request.submittedPdf)))
      || (request.status === 'open' && request.submittedPdf != null)
      || (request.submittedDate !== undefined && request.submittedDate !== null
        && (typeof request.submittedDate !== 'string'
          || !/^\d{4}-\d{2}-\d{2}$/.test(request.submittedDate)
          || !isValidDate(request.submittedDate)))
      || (request.status === 'open' && request.submittedDate != null)
      || (office && !billingOffices.some((candidate) => candidate === office))
      || typeof request.donationWaiver !== 'boolean'
      || (request.automaticReceiptNumbering !== undefined
        && typeof request.automaticReceiptNumbering !== 'boolean')
      || (request.automaticSignatureDate !== undefined && typeof request.automaticSignatureDate !== 'boolean')
      || (request.includeSignature !== undefined && typeof request.includeSignature !== 'boolean')
      || (request.signatureDate != null
        && (typeof request.signatureDate !== 'string'
          || !/^\d{4}-\d{2}-\d{2}$/.test(request.signatureDate) || !isValidDate(request.signatureDate)))
      || (request.signatureIncluded != null && typeof request.signatureIncluded !== 'boolean')
      || (request.status === 'open' && request.signatureIncluded != null)
      || (request.dateFormat !== undefined && !isDateFormat(request.dateFormat))
      || !Array.isArray(request.receipts)) {
      throw new Error('Invalid request data')
    }
    requestIds.add(id)
    const dateFormat = isDateFormat(request.dateFormat) ? request.dateFormat : 'german'
    const receiptIds = new Set<string>()
    const receipts = request.receipts.map((item: unknown) => {
      const receipt = record(item, ['id', 'number', 'date', 'description', 'amount'])
      const receiptId = text(receipt.id)
      if (!receiptId || receiptIds.has(receiptId)) throw new Error('Invalid receipt data')
      receiptIds.add(receiptId)
      return {
        id: receiptId,
        number: text(receipt.number),
        date: request.status === 'submitted' ? text(receipt.date) : formatDate(text(receipt.date), dateFormat),
        description: text(receipt.description),
        amount: text(receipt.amount),
      }
    })
    return {
      id,
      applicantName: text(request.applicantName),
      email: text(request.email),
      iban: text(request.iban),
      donationWaiver: request.donationWaiver,
      billingOffice: office,
      automaticReceiptNumbering: request.automaticReceiptNumbering ?? true,
      automaticSignatureDate: request.automaticSignatureDate ?? request.status === 'open',
      includeSignature: request.includeSignature ?? false,
      signature: parseSignature(request.signature),
      signatureDate: typeof request.signatureDate === 'string' ? request.signatureDate : null,
      signatureIncluded: typeof request.signatureIncluded === 'boolean' ? request.signatureIncluded : null,
      dateFormat,
      status: request.status,
      submittedPdf: typeof request.submittedPdf === 'string' ? request.submittedPdf : null,
      submittedDate: typeof request.submittedDate === 'string' ? request.submittedDate : null,
      receipts,
    }
  })
}

export function nextReceiptNumber(receipts: Receipt[]): string {
  const highest = receipts.reduce((maximum, receipt) => {
    const number = receipt.number.trim()
    if (!/^[0-9]+$/.test(number)) return maximum
    const value = BigInt(number)
    return value > maximum ? value : maximum
  }, 0n)
  return String(highest + 1n)
}

export function hasDuplicateReceiptNumbers(receipts: Receipt[]): boolean {
  const numbers = new Set<string>()
  for (const receipt of receipts) {
    const number = receipt.number.trim()
    if (!number) continue
    if (numbers.has(number)) return true
    numbers.add(number)
  }
  return false
}

export function loadRequests(): ReimbursementRequest[] {
  const serialized = getStoredRequestsSnapshot()
  if (serialized === null) {
    return []
  }
  return parseRequests(JSON.parse(serialized))
}

export function getStoredRequestsSnapshot(): string | null {
  return localStorage.getItem(STORAGE_KEY)
}

export function saveRequests(requests: ReimbursementRequest[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(requests))
}

export function addReceipt(request: ReimbursementRequest, receipt: Omit<Receipt, 'id'>): ReimbursementRequest {
  if (request.receipts.length >= 10) {
    throw new Error('Ein Antrag kann höchstens zehn Belege enthalten.')
  }
  return {
    ...request,
    receipts: [...request.receipts, { id: createId('receipt'), ...receipt }],
  }
}

export function updateReceipt(
  request: ReimbursementRequest,
  receiptId: string,
  changes: Partial<Omit<Receipt, 'id'>>,
): ReimbursementRequest {
  return {
    ...request,
    receipts: request.receipts.map((receipt) =>
      receipt.id === receiptId ? { ...receipt, ...changes } : receipt),
  }
}

export function removeReceipt(request: ReimbursementRequest, receiptId: string): ReimbursementRequest {
  return {
    ...request,
    receipts: request.receipts.filter((receipt) => receipt.id !== receiptId),
  }
}

export function calculateReceiptTotal(receipts: Receipt[]): number {
  const totalCents = receipts.reduce((total, receipt) => {
    const amount = parseReceiptAmount(receipt.amount)
    if (amount === null) return total
    return total + Math.round(amount * 100)
  }, 0)
  return totalCents / 100
}

export function parseReceiptAmount(amount: string): number | null {
  const trimmed = amount.trim()
  const normalized = trimmed.includes(',')
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed
  if (!normalized) return null
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

export function formatReceiptAmount(amount: string): string {
  if (!amount.trim()) return '0,00'
  const parsed = parseReceiptAmount(amount)
  if (parsed === null) return amount
  const [integer, decimal] = parsed.toFixed(2).split('.')
  const groupedInteger = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${groupedInteger},${decimal}`
}
