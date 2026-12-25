import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createDefaultPreferences, loadPreferences, savePreferences } from './preferencesStore'
import { createOpenRequest, loadRequests, saveRequests } from './requestStore'
import { captureBackupStorage, findImportConflicts, introducesOpenOfficeDuplicate, parseBackup, persistImportedBackup, resolveImportConflict, serializeBackup } from './backup'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('local backup', () => {
  test('backs up suggestion settings and migrates older backups', () => {
    const preferences = { ...createDefaultPreferences(), receiptSuggestions: false, receiptSuggestionMatch: 'contains' as const }
    const backup = JSON.parse(serializeBackup(preferences, [createOpenRequest()]))
    expect(backup.version).toBe(8)
    expect(parseBackup(JSON.stringify(backup)).preferences).toEqual(preferences)
    delete backup.preferences.receiptSuggestionMatch
    expect(() => parseBackup(JSON.stringify(backup))).toThrow()
    backup.version = 7
    delete backup.preferences.receiptSuggestions
    expect(parseBackup(JSON.stringify(backup)).preferences).toMatchObject({
      receiptSuggestions: true, receiptSuggestionMatch: 'starts',
    })
  })

  test.each([
    { jpeg: '/9j/2Q==', offsetX: 2, offsetY: -1, scale: 100 },
    { png: 'iVBORw0KGgo=', offsetX: 2, offsetY: -1, scale: 100 },
  ])('includes local signatures only when explicitly selected: %s', (signature) => {
    const preferences = { ...createDefaultPreferences(), signature }
    const request = { ...createOpenRequest(), signature, includeSignature: true }

    const without = parseBackup(serializeBackup(preferences, [request], false))
    expect(without.preferences.signature).toBeNull()
    expect(without.requests[0].signature).toBeNull()
    expect(without.requests[0].includeSignature).toBe(true)

    const withSignature = parseBackup(serializeBackup(preferences, [request], true))
    expect(withSignature.preferences.signature).toEqual(signature)
    expect(withSignature.requests[0].signature).toEqual(signature)
  })

  test('migrates version 6 without inventing applicant dates on old submissions', () => {
    const backup = JSON.parse(serializeBackup(createDefaultPreferences(), [
      createOpenRequest(), { ...createOpenRequest(), status: 'submitted' },
    ]))
    backup.version = 6
    for (const key of ['automaticSignatureDate', 'includeSignature', 'signature']) {
      delete backup.preferences[key]
      for (const request of backup.requests) delete request[key]
    }
    for (const request of backup.requests) delete request.signatureDate
    const imported = parseBackup(JSON.stringify(backup))
    expect(imported.requests[0]).toMatchObject({
      automaticSignatureDate: true, includeSignature: false, signatureDate: null,
    })
    expect(imported.requests[1]).toMatchObject({
      automaticSignatureDate: false, includeSignature: false, signatureDate: null,
    })
  })

  test('preserves appearance in version 3 and migrates older backups to system appearance', () => {
    const request = createOpenRequest()
    const preferences = { ...createDefaultPreferences(), appearance: 'dark' as const }
    const serialized = serializeBackup(preferences, [request])
    expect(JSON.parse(serialized).version).toBe(8)
    expect(parseBackup(serialized).preferences.appearance).toBe('dark')
    const legacy = JSON.parse(serialized)
    legacy.version = 2
    delete legacy.preferences.appearance
    expect(parseBackup(JSON.stringify(legacy)).preferences.appearance).toBe('system')
    legacy.version = 3
    expect(() => parseBackup(JSON.stringify(legacy))).toThrow()
    legacy.preferences.appearance = 'invalid'
    expect(() => parseBackup(JSON.stringify(legacy))).toThrow()
  })

  test('imports version 1 backups without numbering settings and preserves current settings', () => {
    const request = createOpenRequest()
    const legacy = {
      format: 'gh-myreceipts-backup',
      version: 1,
      preferences: { applicantName: '', email: '', iban: '', billingOffice: '', donationWaiver: false },
      requests: [{ id: request.id, applicantName: '', email: '', iban: '', billingOffice: '', donationWaiver: false, status: 'open', receipts: [] }],
    }
    const imported = parseBackup(JSON.stringify(legacy))
    expect(imported.preferences.automaticReceiptNumbering).toBe(true)
    expect(imported.requests[0].automaticReceiptNumbering).toBe(true)
    const disabled = { ...createDefaultPreferences(), automaticReceiptNumbering: false }
    const disabledRequest = { ...request, automaticReceiptNumbering: false }
    const serialized = serializeBackup(disabled, [disabledRequest])
    expect(JSON.parse(serialized).version).toBe(8)
    expect(parseBackup(serialized)).toEqual({ preferences: disabled, requests: [disabledRequest] })
    const incomplete = JSON.parse(serialized)
    delete incomplete.requests[0].automaticReceiptNumbering
    expect(() => parseBackup(JSON.stringify(incomplete))).toThrow()
    incomplete.requests[0].automaticReceiptNumbering = false
    delete incomplete.preferences.automaticReceiptNumbering
    expect(() => parseBackup(JSON.stringify(incomplete))).toThrow()
  })

  test('round-trips settings, requests, and receipt data', () => {
    const request = {
      ...createOpenRequest(),
      billingOffice: 'GH AA',
      receipts: [{ id: 'receipt-1', number: '1', date: '', description: 'Material', amount: '12,34' }],
    }
    const preferences = { ...createDefaultPreferences(), applicantName: 'Erika Muster' }
    const serialized = serializeBackup(preferences, [request])
    expect(JSON.parse(serialized)).toEqual({
      format: 'gh-myreceipts-backup',
      version: 8,
      preferences,
      requests: [request],
    })
    const backup = parseBackup(serialized)
    expect(backup.preferences).toEqual(preferences)
    expect(backup.requests).toEqual([request])
  })

  test('rejects invalid files and unknown backup versions', () => {
    expect(() => parseBackup('{invalid')).toThrow()
    expect(() => parseBackup('{"format":"gh-myreceipts-backup","version":9}')).toThrow()
    expect(() => parseBackup('{"format":"gh-myreceipts-backup","version":1,"preferences":{},"requests":[]}')).toThrow()
  })

  test('round-trips date and section preferences and migrates version 3 backups', () => {
    const preferences = {
      ...createDefaultPreferences(), dateFormat: 'iso' as const,
      applicantDetailsInitiallyOpen: false, receiptsInitiallyOpen: false,
    }
    const request = {
      ...createOpenRequest(), dateFormat: 'iso' as const,
      receipts: [{ id: 'one', number: '1', date: '2024-02-29', description: 'Test', amount: '1,00' }],
    }
    const backup = JSON.parse(serializeBackup(preferences, [request]))
    expect(parseBackup(JSON.stringify(backup))).toEqual({ preferences, requests: [request] })
    const incomplete = structuredClone(backup)
    delete incomplete.requests[0].dateFormat
    expect(() => parseBackup(JSON.stringify(incomplete))).toThrow()
    delete backup.preferences.dateFormat
    expect(() => parseBackup(JSON.stringify(backup))).toThrow()
    backup.version = 3
    delete backup.preferences.applicantDetailsInitiallyOpen
    delete backup.preferences.receiptsInitiallyOpen
    delete backup.requests[0].dateFormat
    const legacy = parseBackup(JSON.stringify(backup))
    expect(legacy.preferences).toMatchObject({
      dateFormat: 'german', applicantDetailsInitiallyOpen: true, receiptsInitiallyOpen: true,
    })
    expect(legacy.requests[0].receipts[0].date).toBe('29.02.2024')
  })

  test('merges receipt dates using the existing request format without changing invalid text', () => {
    const existing = { ...createOpenRequest(), dateFormat: 'german' as const }
    const incoming = {
      ...createOpenRequest(), dateFormat: 'iso' as const,
      receipts: ['2024-02-29', 'invalid'].map((date, index) => ({
        id: String(index), number: String(index), date, description: '', amount: '',
      })),
    }
    const merged = resolveImportConflict(existing, incoming, 'merge')
    expect(merged.receipts.map((receipt) => receipt.date)).toEqual(['29.02.2024', 'invalid'])
  })

  test('rejects malformed or duplicate request and receipt identifiers', () => {
    const request = createOpenRequest()
    const data = {
      format: 'gh-myreceipts-backup',
      version: 1,
      preferences: createDefaultPreferences(),
      requests: [request, request],
    }
    expect(() => parseBackup(JSON.stringify(data))).toThrow()
    const duplicateReceipt = { id: 'same', number: '', date: '', description: '', amount: '0,00' }
    data.requests = [{ ...request, receipts: [duplicateReceipt, duplicateReceipt] }]
    expect(() => parseBackup(JSON.stringify(data))).toThrow()
  })

  test('rejects unknown fields instead of silently discarding data', () => {
    const request = { ...createOpenRequest(), unexpectedField: 'data' }
    const data = {
      format: 'gh-myreceipts-backup',
      version: 1,
      preferences: createDefaultPreferences(),
      requests: [request],
    }
    expect(() => parseBackup(JSON.stringify(data))).toThrow()
    expect(() => parseBackup(JSON.stringify({
      ...data,
      requests: [createOpenRequest()],
      preferences: { ...data.preferences, unexpectedField: 'data' },
    }))).toThrow()
  })

  test('preserves submitted PDFs in version 5 and migrates version 4', () => {
    const request = { ...createOpenRequest(), status: 'submitted' as const, submittedPdf: 'JVBERi0xLjQ=' }
    const backup = JSON.parse(serializeBackup(createDefaultPreferences(), [request]))
    expect(parseBackup(JSON.stringify(backup)).requests).toEqual([request])
    delete backup.requests[0].submittedPdf
    expect(() => parseBackup(JSON.stringify(backup))).toThrow()
    backup.version = 4
    backup.requests[0].status = 'open'
    expect(parseBackup(JSON.stringify(backup)).requests[0]).toMatchObject({ status: 'open', submittedPdf: null })
  })

  test('backs up submission dates and migrates version 5 without them', () => {
    const request = { ...createOpenRequest(), status: 'submitted' as const, submittedDate: '2026-12-22' }
    const backup = JSON.parse(serializeBackup(createDefaultPreferences(), [request]))
    expect(backup.version).toBe(8)
    expect(parseBackup(JSON.stringify(backup)).requests[0].submittedDate).toBe('2026-12-22')
    delete backup.requests[0].submittedDate
    expect(() => parseBackup(JSON.stringify(backup))).toThrow()
    backup.version = 5
    expect(parseBackup(JSON.stringify(backup)).requests[0].submittedDate).toBeNull()
  })

  test('finds conflicts by request ID or assigned billing office', () => {
    const existing = { ...createOpenRequest(), billingOffice: 'GH AA' }
    expect(findImportConflicts([existing], { ...createOpenRequest(), billingOffice: 'GH AA' })).toEqual([existing])
    expect(findImportConflicts([existing], { ...existing, billingOffice: 'GH DON' })).toEqual([existing])
    expect(findImportConflicts([existing], { ...createOpenRequest(), billingOffice: '' })).toEqual([])
  })

  test('returns all office conflicts but gives an exact ID match priority', () => {
    const first = { ...createOpenRequest(), billingOffice: 'GH AA' }
    const second = { ...createOpenRequest(), billingOffice: 'GH AA' }
    expect(findImportConflicts([first, second], { ...createOpenRequest(), billingOffice: 'GH AA' })).toEqual([first, second])
    expect(findImportConflicts([first, second], { ...first, billingOffice: 'GH AA' })).toEqual([first])
  })

  test('detects new open-office duplicates without blocking submitted requests or existing duplicates', () => {
    const first = { ...createOpenRequest(), billingOffice: 'GH AA' }
    const second = { ...createOpenRequest(), billingOffice: 'GH AA' }
    const submitted = { ...createOpenRequest(), status: 'submitted' as const, billingOffice: 'GH AA' }
    const incoming = { ...createOpenRequest(), billingOffice: 'GH AA' }
    expect(introducesOpenOfficeDuplicate([first], incoming)).toBe(true)
    expect(introducesOpenOfficeDuplicate([first, submitted], incoming, submitted.id)).toBe(true)
    expect(introducesOpenOfficeDuplicate([first, second], incoming, first.id)).toBe(false)
    expect(introducesOpenOfficeDuplicate([first], submitted)).toBe(false)
    expect(introducesOpenOfficeDuplicate([submitted], incoming)).toBe(false)
  })

  test('does not merge either into or from a submitted request', () => {
    const submitted = { ...createOpenRequest(), status: 'submitted' as const, submittedPdf: 'JVBERi0xLjQ=' }
    expect(() => resolveImportConflict(submitted, createOpenRequest(), 'merge')).toThrow()
    expect(() => resolveImportConflict(createOpenRequest(), submitted, 'merge')).toThrow()
  })

  test('merges receipts by ID, preserving existing fields and permitting more than ten', () => {
    const existing = {
      ...createOpenRequest(),
      applicantName: 'Erika Muster',
      billingOffice: 'GH AA',
      receipts: Array.from({ length: 6 }, (_, index) => ({
        id: `existing-${index}`, number: String(index), date: '', description: 'Alt', amount: '1,00',
      })),
    }
    const imported = {
      ...createOpenRequest(),
      applicantName: 'Max Muster',
      billingOffice: 'GH AA',
      receipts: [
        { ...existing.receipts[0], description: 'Anders' },
        ...Array.from({ length: 6 }, (_, index) => ({
          id: `imported-${index}`, number: String(index), date: '', description: 'Neu', amount: '2,00',
        })),
      ],
    }
    const merged = resolveImportConflict(existing, imported, 'merge')
    expect(merged.id).toBe(existing.id)
    expect(merged.applicantName).toBe('Erika Muster')
    expect(merged.receipts).toHaveLength(12)
    expect(merged.receipts[0].description).toBe('Alt')
    expect(parseBackup(serializeBackup(createDefaultPreferences(), [merged])).requests[0].receipts).toHaveLength(12)
  })

  test('replaces an existing request only when explicitly selected', () => {
    const existing = { ...createOpenRequest(), billingOffice: 'GH AA' }
    const imported = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Erika Muster' }
    expect(resolveImportConflict(existing, imported, 'replace')).toEqual(imported)
  })

  test('keeps existing settings while saving imported requests', () => {
    const current = { ...createDefaultPreferences(), applicantName: 'Erika Muster' }
    const incoming = { ...createDefaultPreferences(), applicantName: 'Max Muster' }
    const request = createOpenRequest()
    savePreferences(current)
    persistImportedBackup([request], incoming, captureBackupStorage())
    expect(loadPreferences()).toEqual(current)
    expect(loadRequests()).toEqual([request])
  })

  test('imports settings when none are stored', () => {
    const incoming = { ...createDefaultPreferences(), applicantName: 'Max Muster' }
    const request = createOpenRequest()
    expect(persistImportedBackup([request], incoming, captureBackupStorage())).toBe(true)
    expect(loadPreferences()).toEqual(incoming)
    expect(loadRequests()).toEqual([request])
  })

  test('restores unreadable settings only when explicitly requested', () => {
    localStorage.setItem('gh-myreceipts.preferences.v1', '{invalid')
    const incoming = { ...createDefaultPreferences(), applicantName: 'Max Muster' }
    const snapshot = captureBackupStorage()
    expect(persistImportedBackup([createOpenRequest()], incoming, snapshot, true)).toBe(true)
    expect(loadPreferences()).toEqual(incoming)
  })

  test('restores the original unreadable settings when saving requests fails', () => {
    localStorage.setItem('gh-myreceipts.preferences.v1', '{invalid')
    const snapshot = captureBackupStorage()
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === 'gh-myreceipts.open-requests.v1') throw new Error('Storage unavailable')
      return setItem.call(this, key, value)
    })
    expect(() => persistImportedBackup([createOpenRequest()], createDefaultPreferences(), snapshot, true)).toThrow()
    expect(localStorage.getItem('gh-myreceipts.preferences.v1')).toBe('{invalid')
  })

  test('rolls back newly imported settings if saving requests fails', () => {
    const existing = createOpenRequest()
    saveRequests([existing])
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === 'gh-myreceipts.open-requests.v1') throw new Error('Storage unavailable')
      return setItem.call(this, key, value)
    })
    const snapshot = captureBackupStorage()
    expect(() => persistImportedBackup([createOpenRequest()], createDefaultPreferences(), snapshot)).toThrow()
    expect(localStorage.getItem('gh-myreceipts.preferences.v1')).toBeNull()
    expect(loadRequests()).toEqual([existing])
  })

  test('reports explicitly when rollback of imported settings also fails', () => {
    const setItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key === 'gh-myreceipts.open-requests.v1') throw new Error('Storage unavailable')
      return setItem.call(this, key, value)
    })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('Storage unavailable')
    })
    const snapshot = captureBackupStorage()
    expect(() => persistImportedBackup([createOpenRequest()], createDefaultPreferences(), snapshot))
      .toThrow('Vorgaben konnten nicht zurückgesetzt werden')
  })

  test('does not overwrite requests changed in another tab during import', () => {
    saveRequests([createOpenRequest()])
    const snapshot = captureBackupStorage()
    const newer = { ...createOpenRequest(), applicantName: 'Neuer Antrag' }
    saveRequests([newer])
    expect(() => persistImportedBackup([createOpenRequest()], createDefaultPreferences(), snapshot))
      .toThrow('zwischenzeitlich geändert')
    expect(loadRequests()).toEqual([newer])
    expect(localStorage.getItem('gh-myreceipts.preferences.v1')).toBeNull()
  })

  test('does not overwrite settings changed in another tab during import', () => {
    const snapshot = captureBackupStorage()
    const newer = { ...createDefaultPreferences(), applicantName: 'Neue Vorgabe' }
    savePreferences(newer)
    expect(() => persistImportedBackup([createOpenRequest()], createDefaultPreferences(), snapshot))
      .toThrow('zwischenzeitlich geändert')
    expect(loadPreferences()).toEqual(newer)
    expect(localStorage.getItem('gh-myreceipts.open-requests.v1')).toBeNull()
  })
})
