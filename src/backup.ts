import {
  getStoredPreferencesSnapshot,
  createDefaultPreferences,
  parsePreferences,
  preferencesEqual,
  restoreStoredPreferencesSnapshot,
  savePreferences,
} from './preferencesStore'
import type { Preferences } from './preferencesStore'
import { getStoredRequestsSnapshot, parseOpenRequests, saveOpenRequests } from './requestStore'
import type { OpenRequest } from './requestStore'
import { formatDate } from './dateFormat'

export type Backup = {
  preferences: Preferences
  requests: OpenRequest[]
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

export function assertRequestsMatchStorage(snapshot: BackupStorageSnapshot, requests: OpenRequest[]): void {
  try {
    const stored = snapshot.requests === null ? [] : parseOpenRequests(JSON.parse(snapshot.requests))
    if (JSON.stringify(stored) === JSON.stringify(parseOpenRequests(requests))) return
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

export function serializeBackup(preferences: Preferences, requests: OpenRequest[]): string {
  const serialized = JSON.stringify({
    format: 'gh-myreceipts-backup',
    version: 4,
    preferences,
    requests,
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
    || (backup.version !== 1 && backup.version !== 2 && backup.version !== 3 && backup.version !== 4)) {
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
  if ((backup.version === 2 || backup.version === 3 || backup.version === 4) && (
    !Object.hasOwn(backup.preferences, 'automaticReceiptNumbering')
    || !Array.isArray(backup.requests)
    || backup.requests.some((request: unknown) =>
      !request || typeof request !== 'object'
      || !Object.hasOwn(request, 'automaticReceiptNumbering'))
  )) {
    throw new Error('Die Sicherungsdatei enthält unvollständige Einstellungen zur Belegnummerierung.')
  }
  if ((backup.version === 3 || backup.version === 4) && !Object.hasOwn(backup.preferences, 'appearance')) {
    throw new Error('Die Sicherungsdatei enthält kein Erscheinungsbild.')
  }
  if (backup.version === 4 && (
    !['dateFormat', 'applicantDetailsInitiallyOpen', 'receiptsInitiallyOpen']
      .every((key) => Object.hasOwn(backup.preferences!, key))
    || !Array.isArray(backup.requests)
    || backup.requests.some((request: unknown) =>
      !request || typeof request !== 'object' || !Object.hasOwn(request, 'dateFormat'))
  )) {
    throw new Error('Die Sicherungsdatei enthält unvollständige Datums- oder Bereichseinstellungen.')
  }
  try {
    return {
      preferences: parsePreferences(backup.preferences),
      requests: parseOpenRequests(backup.requests),
    }
  } catch {
    throw new Error('Die Sicherungsdatei enthält ungültige Anträge oder Vorgaben.')
  }
}

export function findImportConflict(requests: OpenRequest[], incoming: OpenRequest): OpenRequest | undefined {
  const conflicts = requests.filter((request) =>
    request.id === incoming.id
    || (incoming.billingOffice && request.billingOffice === incoming.billingOffice),
  )
  if (conflicts.length > 1) {
    throw new Error('Ein Antrag der Sicherung steht mit mehreren vorhandenen Anträgen in Konflikt. Bitte die Konflikte vor dem Import auflösen.')
  }
  return conflicts[0]
}

export function resolveImportConflict(
  existing: OpenRequest,
  incoming: OpenRequest,
  resolution: 'replace' | 'merge',
): OpenRequest {
  if (resolution === 'replace') return incoming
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
  requests: OpenRequest[],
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
    saveOpenRequests(requests)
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
