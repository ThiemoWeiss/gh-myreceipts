import {
  getStoredPreferencesSnapshot,
  createDefaultPreferences,
  parsePreferences,
  preferencesEqual,
  restoreStoredPreferencesSnapshot,
  savePreferences,
} from './preferencesStore'
import type { Preferences } from './preferencesStore'
import { getStoredRequestsSnapshot, parseRequests, saveRequests } from './requestStore'
import type { ReimbursementRequest } from './requestStore'
import { formatDate } from './dateFormat'

export type Backup = {
  preferences: Preferences
  requests: ReimbursementRequest[]
}

export type BackupStorageSnapshot = {
  requests: string | null
  preferences: string | null
}

export class BackupRollbackError extends Error {}

export function captureBackupStorage(): BackupStorageSnapshot {
  return {
    requests: getStoredRequestsSnapshot(),
    preferences: getStoredPreferencesSnapshot(),
  }
}

export function assertRequestsMatchStorage(snapshot: BackupStorageSnapshot, requests: ReimbursementRequest[]): void {
  try {
    const stored = snapshot.requests === null ? [] : parseRequests(JSON.parse(snapshot.requests))
    if (JSON.stringify(stored) === JSON.stringify(parseRequests(requests))) return
  } catch {
    // The error below also covers invalid storage.
  }
  throw new Error('Die lokalen Anträge wurden zwischenzeitlich geändert oder sind nicht lesbar. Bitte lade die App erneut, bevor du die Sicherung verwendest.')
}

export function assertPreferencesMatchStorage(snapshot: BackupStorageSnapshot, preferences: Preferences): void {
  try {
    const stored = snapshot.preferences === null
      ? createDefaultPreferences()
      : parsePreferences(JSON.parse(snapshot.preferences))
    if (preferencesEqual(stored, preferences)) return
  } catch {
    // The error below also covers invalid storage.
  }
  throw new Error('Die lokalen Vorgaben wurden zwischenzeitlich geändert oder sind nicht lesbar. Bitte lade die App erneut, bevor du die Sicherung verwendest.')
}

export function hasUnreadablePreferences(snapshot: BackupStorageSnapshot): boolean {
  if (snapshot.preferences === null) return false
  try {
    parsePreferences(JSON.parse(snapshot.preferences))
    return false
  } catch {
    return true
  }
}

export function serializeBackup(
  preferences: Preferences, requests: ReimbursementRequest[], includeSignature = false,
): string {
  const serialized = JSON.stringify({
    format: 'gh-myreceipts-backup',
    version: 7,
    preferences: includeSignature ? preferences : { ...preferences, signature: null },
    requests: includeSignature ? requests : requests.map((request) => ({ ...request, signature: null })),
  }, null, 2)
  parseBackup(serialized)
  return serialized
}

export function parseBackup(serialized: string): Backup {
  let value: unknown
  try {
    value = JSON.parse(serialized)
  } catch {
    throw new Error('Die Sicherungsdatei ist keine gültige JSON-Datei.')
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Die Sicherungsdatei ist ungültig.')
  }
  const backup = value as Record<string, unknown>
  if (backup.format !== 'gh-myreceipts-backup'
    || (backup.version !== 1 && backup.version !== 2 && backup.version !== 3 && backup.version !== 4 && backup.version !== 5 && backup.version !== 6 && backup.version !== 7)) {
    throw new Error('Das Format oder die Version der Sicherungsdatei wird nicht unterstützt.')
  }
  if (Object.keys(backup).some((key) => !['format', 'version', 'preferences', 'requests'].includes(key))) {
    throw new Error('Die Sicherungsdatei enthält unbekannte Daten.')
  }
  if (!backup.preferences || typeof backup.preferences !== 'object'
    || Array.isArray(backup.preferences)) {
    throw new Error('Die Sicherungsdatei enthält ungültige Vorgaben.')
  }
  const requiredKeys = ['applicantName', 'email', 'iban', 'billingOffice', 'donationWaiver']
  if (requiredKeys.some((key) => !Object.hasOwn(backup.preferences!, key))) {
    throw new Error('Die Sicherungsdatei enthält unvollständige Vorgaben.')
  }
  if ((backup.version === 2 || backup.version === 3 || backup.version === 4 || backup.version === 5 || backup.version === 6 || backup.version === 7) && (
    !Object.hasOwn(backup.preferences, 'automaticReceiptNumbering')
    || !Array.isArray(backup.requests)
    || backup.requests.some((request: unknown) =>
      !request || typeof request !== 'object'
      || !Object.hasOwn(request, 'automaticReceiptNumbering'))
  )) {
    throw new Error('Die Sicherungsdatei enthält unvollständige Einstellungen zur Belegnummerierung.')
  }
  if ((backup.version === 3 || backup.version === 4 || backup.version === 5 || backup.version === 6 || backup.version === 7) && !Object.hasOwn(backup.preferences, 'appearance')) {
    throw new Error('Die Sicherungsdatei enthält kein Erscheinungsbild.')
  }
  if ((backup.version === 4 || backup.version === 5 || backup.version === 6 || backup.version === 7) && (
    !['dateFormat', 'applicantDetailsInitiallyOpen', 'receiptsInitiallyOpen']
      .every((key) => Object.hasOwn(backup.preferences!, key))
    || !Array.isArray(backup.requests)
    || backup.requests.some((request: unknown) =>
      !request || typeof request !== 'object' || !Object.hasOwn(request, 'dateFormat'))
  )) {
    throw new Error('Die Sicherungsdatei enthält unvollständige Datums- oder Bereichseinstellungen.')
  }
  if ((backup.version === 5 || backup.version === 6 || backup.version === 7) && (!Array.isArray(backup.requests) || backup.requests.some((request: unknown) =>
    !request || typeof request !== 'object' || !Object.hasOwn(request, 'submittedPdf')
  ))) {
    throw new Error('Die Sicherungsdatei enthält unvollständige Angaben zum eingereichten PDF.')
  }
  if ((backup.version === 6 || backup.version === 7) && (!Array.isArray(backup.requests) || backup.requests.some((request: unknown) =>
    !request || typeof request !== 'object' || !Object.hasOwn(request, 'submittedDate')
  ))) {
    throw new Error('Die Sicherungsdatei enthält unvollständige Angaben zum Einreichungsdatum.')
  }
  if (backup.version === 7 && (
    !['automaticSignatureDate', 'includeSignature', 'signature'].every((key) => Object.hasOwn(backup.preferences!, key))
    || !Array.isArray(backup.requests)
    || backup.requests.some((request: unknown) => !request || typeof request !== 'object'
      || !['automaticSignatureDate', 'includeSignature', 'signature', 'signatureDate', 'signatureIncluded']
        .every((key) => Object.hasOwn(request, key)))
  )) {
    throw new Error('Die Sicherungsdatei enthält unvollständige Unterschriftseinstellungen.')
  }
  try {
    return {
      preferences: parsePreferences(backup.preferences),
      requests: parseRequests(backup.requests),
    }
  } catch {
    throw new Error('Die Sicherungsdatei enthält ungültige Anträge oder Vorgaben.')
  }
}

export function findImportConflicts(requests: ReimbursementRequest[], incoming: ReimbursementRequest): ReimbursementRequest[] {
  const sameId = requests.find((request) => request.id === incoming.id)
  if (sameId) return [sameId]
  return incoming.billingOffice
    ? requests.filter((request) => request.billingOffice === incoming.billingOffice)
    : []
}

export function introducesOpenOfficeDuplicate(
  requests: ReimbursementRequest[],
  incoming: ReimbursementRequest,
  replacedId?: string,
): boolean {
  if (incoming.status !== 'open' || !incoming.billingOffice) return false
  const replacesSameOffice = requests.some((request) =>
    request.id === replacedId && request.status === 'open' && request.billingOffice === incoming.billingOffice)
  return !replacesSameOffice && requests.some((request) =>
    request.id !== replacedId && request.status === 'open' && request.billingOffice === incoming.billingOffice)
}

export function resolveImportConflict(
  existing: ReimbursementRequest,
  incoming: ReimbursementRequest,
  resolution: 'replace' | 'merge',
): ReimbursementRequest {
  if (resolution === 'replace') return incoming
  if (existing.status === 'submitted' || incoming.status === 'submitted') {
    throw new Error('Eingereichte Anträge können nicht zusammengeführt werden.')
  }
  const existingReceiptIds = new Set(existing.receipts.map((receipt) => receipt.id))
  return {
    ...existing,
    receipts: [
      ...existing.receipts,
      ...incoming.receipts
        .filter((receipt) => !existingReceiptIds.has(receipt.id))
        .map((receipt) => ({ ...receipt, date: formatDate(receipt.date, existing.dateFormat) })),
    ],
  }
}

export function persistImportedBackup(
  requests: ReimbursementRequest[],
  preferences: Preferences,
  snapshot: BackupStorageSnapshot,
  replaceUnreadablePreferences = false,
): boolean {
  const current = captureBackupStorage()
  if (current.requests !== snapshot.requests || current.preferences !== snapshot.preferences) {
    throw new Error('Die lokalen Daten wurden zwischenzeitlich geändert. Der Import wurde abgebrochen; bitte lade die App erneut.')
  }
  if (replaceUnreadablePreferences && !hasUnreadablePreferences(snapshot)) {
    throw new Error('Die vorhandenen Vorgaben sind lesbar und werden nicht überschrieben.')
  }
  let savedPreferences = false
  try {
    if (snapshot.preferences === null || replaceUnreadablePreferences) {
      savePreferences(preferences)
      savedPreferences = true
    }
    saveRequests(requests)
    return savedPreferences
  } catch {
    if (savedPreferences) {
      try {
        restoreStoredPreferencesSnapshot(snapshot.preferences)
      } catch {
        throw new BackupRollbackError('Der Import ist fehlgeschlagen. Die Vorgaben konnten nicht zurückgesetzt werden; bitte überprüfe sie.')
      }
    }
    throw new Error('Der Import konnte nicht gespeichert werden. Es wurden keine Änderungen übernommen.')
  }
}
