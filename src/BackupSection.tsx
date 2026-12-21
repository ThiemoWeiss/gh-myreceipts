import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import {
  assertPreferencesMatchStorage,
  assertRequestsMatchStorage,
  BackupRollbackError,
  captureBackupStorage,
  findImportConflict,
  hasUnreadablePreferences,
  parseBackup,
  persistImportedBackup,
  resolveImportConflict,
  serializeBackup,
} from './backup'
import type { Backup, BackupStorageSnapshot } from './backup'
import { applyPreferencesToOpenRequests } from './preferencesStore'
import type { Preferences } from './preferencesStore'
import { createOpenRequest } from './requestStore'
import type { OpenRequest } from './requestStore'

type Props = {
  requests: OpenRequest[]
  preferences: Preferences
  requestsError: boolean
  requestsSaveError: boolean
  preferencesError: boolean
  onBusyChange: (busy: boolean) => void
  onImported: (requests: OpenRequest[], preferences?: Preferences) => void
  onPreferencesUncertain: () => void
}

type ImportPlan = {
  backup: Backup
  snapshot: BackupStorageSnapshot
  requests: OpenRequest[]
  index: number
  added: number
  skipped: number
  replaced: number
  merged: number
  step: 'corrupt-requests' | 'corrupt-preferences' | 'current' | 'choice'
  unreadablePreferences: boolean
  replacePreferences: boolean
  conflict?: OpenRequest
}

export function BackupSection({
  requests,
  preferences,
  requestsError,
  requestsSaveError,
  preferencesError,
  onBusyChange,
  onImported,
  onPreferencesUncertain,
}: Props) {
  const [busy, setBusyState] = useState(false)
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const readerRef = useRef<FileReader | null>(null)
  const generation = useRef(0)
  const busyRef = useRef(false)

  useEffect(() => () => {
    generation.current += 1
    readerRef.current?.abort()
    if (busyRef.current) onBusyChange(false)
  }, [onBusyChange])

  const setBusy = (value: boolean) => {
    busyRef.current = value
    setBusyState(value)
    onBusyChange(value)
  }

  const failImport = (caught: unknown) => {
    if (caught instanceof BackupRollbackError) onPreferencesUncertain()
    setPlan(null)
    setBusy(false)
    setError(caught instanceof Error ? caught.message : 'Der Import ist fehlgeschlagen.')
  }

  const cancelImport = () => {
    generation.current += 1
    readerRef.current?.abort()
    readerRef.current = null
    setPlan(null)
    setBusy(false)
    setError('')
    setMessage('Import abgebrochen. Es wurden keine Änderungen übernommen.')
  }

  const exportBackup = () => {
    setError('')
    setMessage('')
    let url = ''
    try {
      const snapshot = captureBackupStorage()
      if (!requestsSaveError) assertRequestsMatchStorage(snapshot, requests)
      assertPreferencesMatchStorage(snapshot, preferences)
      const contents = serializeBackup(preferences, requests)
      url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'GH-MyReceipts-Sicherung.json'
      document.body.append(link)
      try {
        link.click()
      } finally {
        link.remove()
      }
      const downloadUrl = url
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
      setMessage('Der Download der Sicherung wurde gestartet.')
    } catch (caught) {
      if (url) URL.revokeObjectURL(url)
      setError(`Die Sicherung konnte nicht exportiert werden. ${caught instanceof Error ? caught.message : ''}`)
    }
  }

  const advance = (current: ImportPlan) => {
    try {
      const staged = [...current.requests]
      let index = current.index
      let added = current.added
      while (index < current.backup.requests.length) {
        const incoming = current.backup.requests[index]
        const conflict = findImportConflict(staged, incoming)
        if (conflict) {
          setPlan({ ...current, requests: staged, index, added, conflict, step: 'current' })
          return
        }
        staged.push(incoming)
        added += 1
        index += 1
      }

      if (staged.length === 0) {
        const request = createOpenRequest()
        const defaults = current.snapshot.preferences === null || current.replacePreferences
          ? current.backup.preferences
          : preferences
        staged.push(applyPreferencesToOpenRequests([request], [request.id], defaults)[0])
      }
      const preferencesImported = persistImportedBackup(
        staged,
        current.backup.preferences,
        current.snapshot,
        current.replacePreferences,
      )
      onImported(staged, preferencesImported ? current.backup.preferences : undefined)
      setPlan(null)
      setBusy(false)
      const overLimit = staged.some((request) => request.receipts.length > 10)
      setMessage(
        `Import abgeschlossen: ${added} hinzugefügt, ${current.merged} zusammengeführt, ${current.replaced} ersetzt, ${current.skipped} ausgelassen. `
        + (preferencesImported ? 'Vorgaben wurden übernommen.' : 'Vorhandene Vorgaben bleiben unverändert.')
        + (overLimit ? ' Mindestens ein Antrag enthält mehr als zehn Belege und muss vor der PDF-Erzeugung reduziert werden.' : ''),
      )
    } catch (caught) {
      failImport(caught)
    }
  }

  const selectBackup = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    setMessage('')
    setBusy(true)
    let snapshot: BackupStorageSnapshot
    try {
      snapshot = captureBackupStorage()
      if (!requestsError) assertRequestsMatchStorage(snapshot, requests)
      if (!preferencesError) assertPreferencesMatchStorage(snapshot, preferences)
    } catch (caught) {
      failImport(caught)
      return
    }
    const currentGeneration = ++generation.current
    let reader: FileReader
    try {
      reader = new FileReader()
    } catch {
      failImport(new Error('Die Sicherungsdatei konnte nicht gelesen werden.'))
      return
    }
    readerRef.current = reader
    reader.onload = () => {
      if (generation.current !== currentGeneration) return
      readerRef.current = null
      try {
        if (typeof reader.result !== 'string') throw new Error('Die Sicherungsdatei konnte nicht gelesen werden.')
        const backup = parseBackup(reader.result)
        const unreadablePreferences = preferencesError && hasUnreadablePreferences(snapshot)
        const next: ImportPlan = {
          backup,
          snapshot,
          requests: requestsError ? [] : [...requests],
          index: 0,
          added: 0,
          skipped: 0,
          replaced: 0,
          merged: 0,
          step: requestsError ? 'corrupt-requests' : unreadablePreferences ? 'corrupt-preferences' : 'current',
          unreadablePreferences,
          replacePreferences: false,
        }
        if (requestsError || unreadablePreferences) setPlan(next)
        else advance(next)
      } catch (caught) {
        failImport(caught)
      }
    }
    reader.onerror = () => {
      if (generation.current !== currentGeneration) return
      readerRef.current = null
      failImport(new Error('Die Sicherungsdatei konnte nicht gelesen werden.'))
    }
    try {
      reader.readAsText(file)
    } catch {
      readerRef.current = null
      failImport(new Error('Die Sicherungsdatei konnte nicht gelesen werden.'))
    }
  }

  const resolveConflict = (resolution: 'replace' | 'merge') => {
    if (!plan?.conflict) return
    const replacement = resolveImportConflict(plan.conflict, plan.backup.requests[plan.index], resolution)
    advance({
      ...plan,
      requests: plan.requests.map((request) => request.id === plan.conflict?.id ? replacement : request),
      index: plan.index + 1,
      replaced: plan.replaced + (resolution === 'replace' ? 1 : 0),
      merged: plan.merged + (resolution === 'merge' ? 1 : 0),
      conflict: undefined,
    })
  }

  return (
    <section className="backup-section" aria-labelledby="backup-heading">
      <h2 id="backup-heading">Datensicherung</h2>
      <p>Browserdaten können verloren gehen, zum Beispiel wenn sie gelöscht werden. Sichere sie regelmäßig.</p>
      <p>Die Sicherung enthält persönliche Daten und IBANs unverschlüsselt. Speicherorte mit Cloud-Synchronisierung können die Datei außerhalb dieses Geräts speichern.</p>
      <p>Ändere während des Imports keine Daten in anderen Tabs.</p>
      <button type="button" onClick={exportBackup} disabled={busy || requestsError || preferencesError}>
        Sicherung exportieren
      </button>
      <label>
        Sicherungsdatei auswählen
        <input type="file" accept=".json,application/json" onChange={selectBackup} disabled={busy || requestsSaveError} />
      </label>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      {plan?.step === 'corrupt-requests' && (
        <div className="backup-conflict">
          <p>Die vorhandenen Antragsdaten sind nicht lesbar. Möchtest du die beschädigten lokalen Antragsdaten ersetzen? Sie werden dabei verworfen.</p>
          <button type="button" onClick={() => {
            if (plan.unreadablePreferences) setPlan({ ...plan, step: 'corrupt-preferences' })
            else advance({ ...plan, step: 'current' })
          }}>
            Beschädigte Anträge ersetzen
          </button>
        </div>
      )}
      {plan?.step === 'corrupt-preferences' && (
        <div className="backup-conflict">
          <p>Die vorhandenen Vorgaben sind nicht lesbar. Möchtest du die beschädigten lokalen Vorgaben ersetzen? Sie werden dabei verworfen.</p>
          <button type="button" onClick={() => advance({ ...plan, step: 'current', replacePreferences: true })}>
            Vorgaben wiederherstellen
          </button>
          <button type="button" onClick={() => advance({ ...plan, step: 'current' })}>
            Vorgaben unverändert lassen
          </button>
        </div>
      )}
      {plan?.conflict && (
        <div className="backup-conflict">
          <p>Ein vorhandener Antrag steht mit dem Antrag aus der Sicherung in Konflikt.</p>
          <p>Vorhanden: {plan.conflict.applicantName || 'kein Name'}, {plan.conflict.billingOffice || 'keine Abrechnungsstelle'}, {plan.conflict.receipts.length} Belege</p>
          <p>Sicherung: {plan.backup.requests[plan.index].applicantName || 'kein Name'}, {plan.backup.requests[plan.index].billingOffice || 'keine Abrechnungsstelle'}, {plan.backup.requests[plan.index].receipts.length} Belege</p>
          {[{ label: 'Vorhandene Daten', request: plan.conflict }, {
            label: 'Daten aus der Sicherung', request: plan.backup.requests[plan.index],
          }].map(({ label, request }) => (
            <details key={label}>
              <summary>{label} anzeigen</summary>
              <p>E-Mail: {request.email || '–'} · IBAN: {request.iban || '–'} · Spendenverzicht: {request.donationWaiver ? 'Ja' : 'Nein'}</p>
              <p>Automatische Belegnummerierung: {request.automaticReceiptNumbering ? 'Ja' : 'Nein'}</p>
              <ul>
                {request.receipts.map((receipt) => (
                  <li key={receipt.id}>{receipt.number} · {receipt.date} · {receipt.description} · {receipt.amount} €</li>
                ))}
              </ul>
            </details>
          ))}
          {plan.step === 'current' ? (
            <>
              <p>Ist der zu importierende Antrag noch aktuell?</p>
              <button type="button" onClick={() => setPlan({ ...plan, step: 'choice' })}>Ja, importieren</button>
              <button type="button" onClick={() => advance({ ...plan, index: plan.index + 1, skipped: plan.skipped + 1, conflict: undefined })}>
                Nein, auslassen
              </button>
            </>
          ) : (
            <>
              <p>Soll der vorhandene Antrag ersetzt werden? Beim Zusammenführen bleiben seine Antragsdaten und gleich identifizierte Belege erhalten.</p>
              <button type="button" onClick={() => resolveConflict('replace')}>Antrag ersetzen</button>
              <button type="button" onClick={() => resolveConflict('merge')}>Anträge zusammenführen</button>
            </>
          )}
        </div>
      )}
      {busy && <button type="button" onClick={cancelImport}>Import abbrechen</button>}
    </section>
  )
}
