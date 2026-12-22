import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createReimbursementPdf } from './pdf'
import { BackupSection } from './BackupSection'
import { currentDateExample, formatDate, isDateFormat, isValidDate } from './dateFormat'
import type { ReimbursementData } from './pdf'
import {
  addReceipt,
  billingOffices,
  calculateReceiptTotal,
  createOpenRequest,
  formatReceiptAmount,
  getStoredRequestsSnapshot,
  hasDuplicateReceiptNumbers,
  nextReceiptNumber,
  parseOpenRequests,
  removeReceipt,
  saveOpenRequests,
  updateReceipt,
} from './requestStore'
import type { OpenRequest, Receipt } from './requestStore'
import {
  applyPreferencesToOpenRequests,
  createDefaultPreferences,
  loadPreferences,
  preferencesEqual,
  savePreferences,
} from './preferencesStore'
import type { Preferences } from './preferencesStore'
import './App.css'

function createRequestWithPreferences(requests: OpenRequest[], preferences: Preferences): OpenRequest {
  const request = createOpenRequest()
  const updated = applyPreferencesToOpenRequests([...requests, request], [request.id], preferences)
  return updated[updated.length - 1]
}

const officeConflictNotice =
  'Die vorgegebene Abrechnungsstelle ist bereits einem anderen offenen Antrag zugeordnet und wurde nicht übernommen. Bitte eine freie Abrechnungsstelle auswählen.'

function readPreferences() {
  try {
    return { value: loadPreferences(), error: '' }
  } catch {
    return {
      value: createDefaultPreferences(),
      error: 'Die gespeicherten Vorgaben konnten nicht gelesen werden. Sie wurden nicht überschrieben; ihre Bearbeitung ist gesperrt.',
    }
  }
}

function readRequests() {
  try {
    const snapshot = getStoredRequestsSnapshot()
    return {
      value: snapshot === null ? [] : parseOpenRequests(JSON.parse(snapshot)),
      snapshot,
      error: '',
    }
  } catch {
    return {
      value: [],
      snapshot: null,
      error: 'Die gespeicherten Anträge konnten nicht gelesen werden. Sie wurden nicht überschrieben.',
    }
  }
}

export default function App() {
  const [initialPreferences] = useState(readPreferences)
  const [preferences, setPreferences] = useState(initialPreferences.value)
  const [preferencesError, setPreferencesError] = useState(initialPreferences.error)
  const [initialRequests] = useState(readRequests)
  const [requestsError, setRequestsError] = useState(initialRequests.error)
  const [requestSaveError, setRequestSaveError] = useState('')
  const [requests, setRequests] = useState<OpenRequest[]>(() => {
    const stored = initialRequests.value
    if (stored.length > 0) {
      return stored
    }
    return [createRequestWithPreferences([], initialPreferences.value)]
  })
  const [activeRequestId, setActiveRequestId] = useState(() => requests[0]?.id ?? '')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({})
  const [configurationOpen, setConfigurationOpen] = useState(
    () => window.location.hash === '#einstellungen' || window.location.hash === '#konfiguration',
  )
  const [applicantDetailsOpen, setApplicantDetailsOpen] = useState(initialPreferences.value.applicantDetailsInitiallyOpen)
  const [receiptsOpen, setReceiptsOpen] = useState(initialPreferences.value.receiptsInitiallyOpen)
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null)
  const [adoptionIds, setAdoptionIds] = useState<string[]>([])
  const [backupActive, setBackupActive] = useState(false)
  const previewUrlsRef = useRef(previewUrls)
  const previewRevisions = useRef<Record<string, number>>({})
  const skipNextRequestSave = useRef(false)
  const requestStorageSnapshot = useRef(initialRequests.snapshot)

  const persistRequests = (updated: OpenRequest[]) => {
    try {
      if (getStoredRequestsSnapshot() !== requestStorageSnapshot.current) {
        setRequestSaveError('Die Anträge wurden zwischenzeitlich geändert und nicht gespeichert. Sichere deine Änderungen vor dem erneuten Laden als Datei.')
        return
      }
      saveOpenRequests(updated)
      requestStorageSnapshot.current = JSON.stringify(updated)
      setRequestSaveError('')
    } catch {
      setRequestSaveError('Die Anträge konnten nicht gespeichert werden. Sichere deine Änderungen vor dem erneuten Laden als Datei.')
    }
  }

  useEffect(() => {
    previewUrlsRef.current = previewUrls
  }, [previewUrls])

  useEffect(() => {
    document.documentElement.dataset.appearance = preferences.appearance
  }, [preferences.appearance])

  const activeRequest = requests.find((request) => request.id === activeRequestId) ?? requests[0]!
  const invalidDateIds = new Set(activeRequest.receipts
    .filter((receipt) => receipt.date && !isValidDate(receipt.date))
    .map((receipt) => receipt.id))
  const previewUrl = previewUrls[activeRequest.id] ?? ''
  const usedBillingOffices = new Set(
    requests
      .filter((request) => request.id !== activeRequest.id)
      .map((request) => request.billingOffice)
      .filter(Boolean),
  )
  const availableBillingOffices = billingOffices.filter((office) =>
    office === activeRequest.billingOffice || !usedBillingOffices.has(office),
  )

  useEffect(() => {
    return () => {
      Object.values(previewUrlsRef.current).forEach((url) => URL.revokeObjectURL(url))
    }
  }, [])

  useEffect(() => {
    if (requestsError) return
    if (skipNextRequestSave.current) {
      skipNextRequestSave.current = false
      return
    }
    persistRequests(requests)
  }, [requests, requestsError])

  useEffect(() => {
    const handleNavigation = () => {
      const settingsOpen = window.location.hash === '#einstellungen' || window.location.hash === '#konfiguration'
      if (configurationOpen && !settingsOpen) {
        setApplicantDetailsOpen(preferences.applicantDetailsInitiallyOpen)
        setReceiptsOpen(preferences.receiptsInitiallyOpen)
      }
      setConfigurationOpen(settingsOpen)
    }
    window.addEventListener('popstate', handleNavigation)
    return () => window.removeEventListener('popstate', handleNavigation)
  }, [configurationOpen, preferences.applicantDetailsInitiallyOpen, preferences.receiptsInitiallyOpen])

  const invalidatePreview = (requestId: string) => {
    previewRevisions.current[requestId] = (previewRevisions.current[requestId] ?? 0) + 1
    setPreviewUrls((current) => {
      const url = current[requestId]
      if (url) {
        URL.revokeObjectURL(url)
      }
      const remaining = { ...current }
      delete remaining[requestId]
      return remaining
    })
  }

  const updateRequest = (changes: Partial<OpenRequest>) => {
    invalidatePreview(activeRequest.id)
    setRequests((current) =>
      current.map((request) =>
        request.id === activeRequest.id ? { ...request, ...changes } : request))
  }

  const updateActiveRequestField = (
    field: 'applicantName' | 'email' | 'iban' | 'donationWaiver' | 'billingOffice',
    value: string | boolean,
  ) => {
    if (field === 'billingOffice') setNotice('')
    updateRequest({ [field]: value })
  }

  const refreshPreferences = () => {
    const result = readPreferences()
    setPreferences(result.value)
    setPreferencesError(result.error)
    return result.value
  }

  const createRequest = () => {
    const savedPreferences = refreshPreferences()
    const request = createRequestWithPreferences(requests, savedPreferences)
    setRequests((current) => [...current, request])
    setActiveRequestId(request.id)
    setExpandedReceiptId(null)
    setNotice(savedPreferences.billingOffice && !request.billingOffice ? officeConflictNotice : '')
  }

  const deleteRequest = () => {
    invalidatePreview(activeRequest.id)
    setExpandedReceiptId(null)
    setNotice('')
    if (requests.length === 1) {
      const request = createRequestWithPreferences([], refreshPreferences())
      setRequests([request])
      setActiveRequestId(request.id)
      return
    }
    const remaining = requests.filter((request) => request.id !== activeRequest.id)
    setRequests(remaining)
    setActiveRequestId(remaining[0].id)
  }

  const openConfiguration = () => {
    refreshPreferences()
    setAdoptionIds([])
    setNotice('')
    window.history.pushState(null, '', '#einstellungen')
    setConfigurationOpen(true)
  }

  const closeConfiguration = () => {
    window.history.pushState(null, '', window.location.pathname + window.location.search)
    setApplicantDetailsOpen(preferences.applicantDetailsInitiallyOpen)
    setReceiptsOpen(preferences.receiptsInitiallyOpen)
    setConfigurationOpen(false)
  }

  const updatePreferences = (changes: Partial<Preferences>) => {
    const nextPreferences = { ...preferences, ...changes }
    try {
      if (!preferencesEqual(loadPreferences(), preferences)) {
        setPreferencesError('Die Einstellungen wurden zwischenzeitlich geändert. Öffne die Einstellungen erneut, bevor du sie änderst.')
        return
      }
      savePreferences(nextPreferences)
      setPreferences(nextPreferences)
    } catch {
      setPreferencesError('Die Vorgaben konnten nicht gespeichert werden. Die Änderung wurde nicht übernommen; ihre Bearbeitung ist gesperrt.')
    }
  }

  const toggleRequestAdoption = (requestId: string) => {
    setAdoptionIds((current) =>
      current.includes(requestId)
        ? current.filter((id) => id !== requestId)
        : [...current, requestId],
    )
  }

  const applyPreferences = () => {
    const updated = applyPreferencesToOpenRequests(requests, adoptionIds, preferences)
    const conflict = preferences.billingOffice && updated.some((request) =>
      adoptionIds.includes(request.id) && !request.billingOffice,
    )
    adoptionIds.forEach(invalidatePreview)
    setRequests(updated)
    setNotice(conflict ? officeConflictNotice : '')
  }

  const completeBackupImport = (updated: OpenRequest[], importedPreferences?: Preferences) => {
    for (const request of requests) {
      if (!updated.includes(request)) invalidatePreview(request.id)
    }
    skipNextRequestSave.current = true
    requestStorageSnapshot.current = JSON.stringify(updated)
    setRequests(updated)
    setRequestsError('')
    setRequestSaveError('')
    if (!updated.some((request) => request.id === activeRequestId)) {
      setActiveRequestId(updated[0].id)
    }
    setExpandedReceiptId(null)
    setAdoptionIds([])
    if (importedPreferences) {
      setPreferences(importedPreferences)
      setPreferencesError('')
    }
  }

  const addActiveReceipt = () => {
    try {
      const updatedRequest = addReceipt(activeRequest, {
        number: activeRequest.automaticReceiptNumbering ? nextReceiptNumber(activeRequest.receipts) : '',
        date: '',
        description: '',
        amount: '0,00',
      })
      const newReceipt = updatedRequest.receipts[updatedRequest.receipts.length - 1]
      invalidatePreview(activeRequest.id)
      setRequests((current) =>
        current.map((request) =>
          request.id === activeRequest.id
            ? updatedRequest
            : request))
      setExpandedReceiptId(newReceipt.id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Beleg konnte nicht hinzugefügt werden.')
    }
  }

  const updateActiveReceipt = (
    receiptId: string,
    changes: Partial<Omit<Receipt, 'id'>>,
  ) => {
    invalidatePreview(activeRequest.id)
    setRequests((current) =>
      current.map((request) =>
        request.id === activeRequest.id
          ? updateReceipt(request, receiptId, changes)
          : request))
  }

  const removeActiveReceipt = (receiptId: string) => {
    invalidatePreview(activeRequest.id)
    if (expandedReceiptId === receiptId) setExpandedReceiptId(null)
    setRequests((current) =>
      current.map((request) =>
        request.id === activeRequest.id
          ? removeReceipt(request, receiptId)
          : request))
  }

  const renumberReceipts = () => {
    if (!window.confirm('Alle Belegnummern dieses Antrags ab 1 neu vergeben? Vorhandene Nummern werden überschrieben.')) return
    updateRequest({
      receipts: activeRequest.receipts.map((receipt, index) => ({ ...receipt, number: String(index + 1) })),
    })
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')

    if (activeRequest.receipts.length > 10) {
      setError('Für die PDF-Erzeugung sind höchstens zehn Belege erlaubt. Bitte entferne überzählige Belege.')
      return
    }
    const missingFields: string[] = []
    if (!activeRequest.applicantName.trim()) {
      missingFields.push('Name und Vorname sind erforderlich.')
    }
    if (!activeRequest.billingOffice) {
      missingFields.push('Abrechnungsstelle ist erforderlich.')
    }
    if (missingFields.length > 0) {
      setError(missingFields.join(' '))
      return
    }
    if (activeRequest.receipts.length === 0
      || activeRequest.receipts.some((receipt) =>
        !receipt.number.trim() || !receipt.date.trim()
        || !receipt.description.trim() || !receipt.amount.trim())) {
      setError('Alle Belegfelder sind erforderlich.')
      return
    }
    if (!activeRequest.donationWaiver && !activeRequest.iban.trim()) {
      setError('Bei Erstattung ist die IBAN erforderlich.')
      return
    }

    const revision = previewRevisions.current[activeRequest.id] ?? 0
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}reference/Gospelhouse-Antrag-Kostenerstattung.pdf`)
      if (!response.ok) {
        throw new Error(`Vorlage konnte nicht geladen werden (${response.status}).`)
      }
      const pdfData: ReimbursementData = {
        applicantName: activeRequest.applicantName,
        email: activeRequest.email,
        iban: activeRequest.iban,
        donationWaiver: activeRequest.donationWaiver,
        billingOffice: activeRequest.billingOffice,
        receipts: activeRequest.receipts.map((receipt) => ({
          number: receipt.number,
          date: formatDate(receipt.date, activeRequest.dateFormat),
          description: receipt.description,
          amount: receipt.amount,
        })),
      }
      const pdf = await createReimbursementPdf(
        new Uint8Array(await response.arrayBuffer()),
        pdfData,
      )
      if ((previewRevisions.current[activeRequest.id] ?? 0) !== revision) return
      const pdfBuffer = new ArrayBuffer(pdf.byteLength)
      new Uint8Array(pdfBuffer).set(pdf)
      const url = URL.createObjectURL(new Blob([pdfBuffer], { type: 'application/pdf' }))
      setPreviewUrls((current) => ({ ...current, [activeRequest.id]: url }))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Das PDF konnte nicht erzeugt werden.')
    }
  }

  const settingsButton = (
    <button type="button" className="settings-button" onClick={openConfiguration} aria-label="Einstellungen" title="Einstellungen">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <path d="M10 2h4l.4 2.1 1.7.7 1.8-1.2 2.8 2.8-1.2 1.8.7 1.7 2.1.4v4l-2.1.4-.7 1.7 1.2 1.8-2.8 2.8-1.8-1.2-1.7.7-.4 2.1h-4l-.4-2.1-1.7-.7-1.8 1.2-2.8-2.8 1.2-1.8-.7-1.7L2 14v-4l2.1-.4.7-1.7-1.2-1.8 2.8-2.8 1.8 1.2 1.7-.7z" />
      </svg>
    </button>
  )

  return (
    <main>
      <h1>GH MyReceipts</h1>
      {preferencesError && <p role="alert">{preferencesError}</p>}
      {requestsError && <p role="alert">{requestsError}</p>}
      {requestSaveError && (
        <div role="alert">
          <p>{requestSaveError}</p>
          <button type="button" onClick={() => persistRequests(requests)}>Anträge erneut speichern</button>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      {configurationOpen ? (
        <section className="configuration">
          <button type="button" onClick={closeConfiguration} disabled={backupActive}>
            <span aria-hidden="true">← </span>Zurück zum Antrag
          </button>
          <h2>Einstellungen</h2>
          <label>
            Erscheinungsbild
            <select
              value={preferences.appearance}
              disabled={Boolean(preferencesError) || backupActive}
              onChange={(event) => {
                const value = event.target.value
                if (value === 'system' || value === 'light' || value === 'dark') {
                  updatePreferences({ appearance: value })
                } else {
                  setPreferencesError('Das ausgewählte Erscheinungsbild ist ungültig. Öffne die Einstellungen erneut.')
                }
              }}
            >
              <option value="system">Systemeinstellung</option>
              <option value="light">Hell</option>
              <option value="dark">Dunkel</option>
            </select>
          </label>
          <label className="donation-waiver-option">
            <span>Antragsdaten standardmäßig aufgeklappt</span>
            <input
              type="checkbox"
              checked={preferences.applicantDetailsInitiallyOpen}
              disabled={Boolean(preferencesError) || backupActive}
              onChange={(event) => updatePreferences({ applicantDetailsInitiallyOpen: event.target.checked })}
            />
          </label>
          <label className="donation-waiver-option">
            <span>Belege standardmäßig aufgeklappt</span>
            <input
              type="checkbox"
              checked={preferences.receiptsInitiallyOpen}
              disabled={Boolean(preferencesError) || backupActive}
              onChange={(event) => updatePreferences({ receiptsInitiallyOpen: event.target.checked })}
            />
          </label>
          <fieldset className="configuration-fields" disabled={Boolean(preferencesError) || backupActive || Boolean(requestsError)}>
          <label>
            Vorgabe Datumsformat
            <select
              value={preferences.dateFormat}
              onChange={(event) => {
                if (isDateFormat(event.target.value)) {
                  updatePreferences({ dateFormat: event.target.value })
                } else {
                  setPreferencesError('Das ausgewählte Datumsformat ist ungültig. Öffne die Einstellungen erneut.')
                }
              }}
            >
              <option value="german">TT.MM.JJJJ ({currentDateExample('german')})</option>
              <option value="iso">JJJJ-MM-TT ({currentDateExample('iso')})</option>
            </select>
          </label>
          <p>Das Datumsformat gilt für neue Anträge. Bestehende Anträge können es unten übernehmen.</p>
          <label>
            Vorgabe Name, Vorname
            <input
              value={preferences.applicantName}
              onChange={(event) => updatePreferences({ applicantName: event.target.value })}
            />
          </label>
          <label>
            Vorgabe E-Mail-Adresse
            <input
              type="email"
              value={preferences.email}
              onChange={(event) => updatePreferences({ email: event.target.value })}
            />
          </label>
          <label>
            Vorgabe IBAN
            <input
              value={preferences.iban}
              onChange={(event) => updatePreferences({ iban: event.target.value })}
            />
          </label>
          <label className="donation-waiver-option">
            <span>Vorgabe Spendenverzicht</span>
            <input
              type="checkbox"
              checked={preferences.donationWaiver}
              onChange={(event) => updatePreferences({ donationWaiver: event.target.checked })}
            />
          </label>
          <label className="donation-waiver-option">
            <span>Automatische Belegnummerierung</span>
            <input
              type="checkbox"
              checked={preferences.automaticReceiptNumbering}
              onChange={(event) => updatePreferences({ automaticReceiptNumbering: event.target.checked })}
            />
          </label>
          <p>Die Einstellung gilt für neue Anträge. Bestehende Anträge können sie unten übernehmen.</p>
          <label>
            Vorgabe Abrechnungsstelle
            <select
              value={preferences.billingOffice}
              onChange={(event) => updatePreferences({ billingOffice: event.target.value })}
            >
              <option value="">Keine Vorgabe</option>
              {billingOffices.map((office) => (
                <option key={office} value={office}>{office}</option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>Offene Anträge übernehmen</legend>
            {requests.map((request) => (
              <label key={request.id}>
                <input
                  type="checkbox"
                  checked={adoptionIds.includes(request.id)}
                  onChange={() => toggleRequestAdoption(request.id)}
                  aria-label="Vorgabe übernehmen"
                />
                {request.billingOffice || 'Bitte Abrechnungsstelle wählen'}
              </label>
            ))}
          </fieldset>
          <button type="button" onClick={applyPreferences}>Vorgaben übernehmen</button>
          </fieldset>
          <BackupSection
            requests={requests}
            preferences={preferences}
            requestsError={Boolean(requestsError)}
            requestsSaveError={Boolean(requestSaveError)}
            preferencesError={Boolean(preferencesError)}
            onBusyChange={setBackupActive}
            onImported={completeBackupImport}
            onPreferencesUncertain={() => setPreferencesError(
              'Die Vorgaben müssen neu geladen werden. Öffne die Einstellungen erneut, bevor du sie änderst.',
            )}
          />
        </section>
      ) : requestsError ? (
        settingsButton
      ) : (
      <>
      <aside>
        <h2>Offene Anträge</h2>
        {requests.map((request) => (
          <button
            type="button"
            key={request.id}
            className={request.id === activeRequest.id ? 'active-request' : ''}
            onClick={() => {
              setActiveRequestId(request.id)
              setExpandedReceiptId(null)
            }}
          >
            {request.billingOffice || 'Bitte Abrechnungsstelle wählen'}
          </button>
        ))}
        <button type="button" onClick={createRequest}>Neuen Antrag erstellen</button>
        <button type="button" onClick={deleteRequest}>Antrag löschen</button>
        {settingsButton}
      </aside>
      <form onSubmit={submit} noValidate>
        <section className="form-section">
        <h2 className="form-section-heading">
        <button
          type="button"
          className="form-section-toggle"
          aria-expanded={applicantDetailsOpen}
          aria-controls={applicantDetailsOpen ? 'applicant-details' : undefined}
          onClick={() => setApplicantDetailsOpen(!applicantDetailsOpen)}
        >
          <span><span aria-hidden="true">{applicantDetailsOpen ? '▾' : '▸'} </span>Antragsdaten</span>
        </button>
        </h2>
        {applicantDetailsOpen && (
        <div id="applicant-details" className="form-section-content applicant-details">
        <label>
          Abrechnungsstelle
          <select
            value={activeRequest.billingOffice}
            onChange={(event) => updateActiveRequestField(
              'billingOffice',
              event.target.value,
            )}
          >
            <option value="">Bitte wählen</option>
            {availableBillingOffices.map((office) => (
              <option key={office} value={office}>{office}</option>
            ))}
          </select>
        </label>
        <label>
          Name, Vorname
          <input
            value={activeRequest.applicantName}
            onChange={(event) => updateActiveRequestField('applicantName', event.target.value)}
          />
        </label>
        <label>
          E-Mail-Adresse
          <input
            type="email"
            value={activeRequest.email}
            onChange={(event) => updateActiveRequestField('email', event.target.value)}
          />
        </label>
        <label className="donation-waiver-option">
          <span>Spende - Verzicht auf Erstattung</span>
          <input
            type="checkbox"
            checked={activeRequest.donationWaiver}
            onChange={(event) => updateActiveRequestField(
              'donationWaiver',
              event.target.checked,
            )}
          />
        </label>
        <label>
          IBAN
          <input
            value={activeRequest.iban}
            onChange={(event) => updateActiveRequestField('iban', event.target.value)}
            required={!activeRequest.donationWaiver}
          />
        </label>
        </div>
        )}
        </section>

        <section className="form-section">
        <h2 className="form-section-heading">
        <button
          type="button"
          className="form-section-toggle"
          aria-expanded={receiptsOpen}
          aria-controls={receiptsOpen ? 'receipt-section' : undefined}
          onClick={() => setReceiptsOpen(!receiptsOpen)}
        >
          <span><span aria-hidden="true">{receiptsOpen ? '▾' : '▸'} </span>Belege </span>
          <span className="form-section-total">
            Gesamtbetrag: {formatReceiptAmount(String(calculateReceiptTotal(activeRequest.receipts)))} €
          </span>
        </button>
        </h2>
        {hasDuplicateReceiptNumbers(activeRequest.receipts) && (
          <p role="status" className="form-section-warning">Belegnummern sind mehrfach vergeben. Das PDF kann trotzdem erzeugt werden.</p>
        )}
        {invalidDateIds.size > 0 && (
          <p id="receipt-date-warning" role="status" className="form-section-warning">
            Ungültige oder nicht eindeutig lesbare Datumsangaben bleiben unverändert. Das PDF kann trotzdem erzeugt werden.
          </p>
        )}
        {receiptsOpen && (
        <div id="receipt-section" className="form-section-content">
        {activeRequest.receipts.map((receipt, index) => (
          <section className={`receipt${invalidDateIds.has(receipt.id) ? ' receipt--invalid-date' : ''}`} key={receipt.id}>
            <div className="receipt-row">
              <button
                type="button"
                className="receipt-summary"
                aria-label={`Beleg ${receipt.number || index + 1} ${receipt.date} ${receipt.description} ${receipt.amount} €${invalidDateIds.has(receipt.id) ? ', Ungültiges Datum' : ''}`}
                aria-expanded={expandedReceiptId === receipt.id}
                aria-controls={expandedReceiptId === receipt.id ? `receipt-${receipt.id}` : undefined}
                onClick={() => setExpandedReceiptId(
                  expandedReceiptId === receipt.id ? null : receipt.id,
                )}
              >
                <span aria-hidden="true">{expandedReceiptId === receipt.id ? '▾' : '▸'}</span>
                <span>{receipt.number}</span>
                <span>{receipt.date}</span>
                <span className="receipt-description">{receipt.description}</span>
                <span className="receipt-amount">{receipt.amount} €</span>
              </button>
              <button
                type="button"
                className="delete-receipt"
                aria-label={`Beleg ${index + 1} löschen`}
                onClick={() => removeActiveReceipt(receipt.id)}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7" />
                </svg>
              </button>
            </div>
            {expandedReceiptId === receipt.id && (
            <div id={`receipt-${receipt.id}`} className="receipt-fields">
          <label>
            Belegnummer
            <input
              value={receipt.number}
              onChange={(event) => updateActiveReceipt(receipt.id, {
                number: event.target.value,
              })}
            />
          </label>
          <label>
            Datum
            <input
              value={receipt.date}
              placeholder={activeRequest.dateFormat === 'german' ? 'TT.MM.JJJJ' : 'JJJJ-MM-TT'}
              aria-invalid={invalidDateIds.has(receipt.id) || undefined}
              aria-describedby={invalidDateIds.has(receipt.id) ? 'receipt-date-warning' : undefined}
              onChange={(event) => updateActiveReceipt(receipt.id, {
                date: event.target.value,
              })}
              onBlur={(event) => updateActiveReceipt(receipt.id, {
                date: formatDate(event.target.value, activeRequest.dateFormat),
              })}
            />
          </label>
          <label>
            Beschreibung
            <input
              value={receipt.description}
              onChange={(event) => updateActiveReceipt(receipt.id, {
                description: event.target.value,
              })}
            />
          </label>
          <label>
            Betrag
            <input
              value={receipt.amount}
              onChange={(event) => updateActiveReceipt(receipt.id, {
                amount: event.target.value,
              })}
              onBlur={(event) => updateActiveReceipt(receipt.id, {
                amount: formatReceiptAmount(event.target.value),
              })}
            />
          </label>
            </div>
            )}
          </section>
        ))}

        <p>Automatische Belegnummerierung für diesen Antrag: {activeRequest.automaticReceiptNumbering ? 'aktiviert' : 'deaktiviert'}</p>
        <button
          type="button"
          onClick={addActiveReceipt}
          disabled={activeRequest.receipts.length >= 10}
        >
          Beleg hinzufügen
        </button>
        <button type="button" onClick={renumberReceipts} disabled={activeRequest.receipts.length === 0}>
          Belege neu nummerieren
        </button>
        </div>
        )}
        </section>

        {error && <p role="alert">{error}</p>}
        <button type="submit">PDF erzeugen</button>
      </form>
      {previewUrl && (
        <section className="pdf-preview">
          <h2>PDF-Vorschau</h2>
          <iframe
            title="PDF-Vorschau"
            src={previewUrl}
          />
          <a
            href={previewUrl}
            download="Gospelhouse-Antrag-Kostenerstattung.pdf"
            role="link"
          >
            PDF herunterladen
          </a>
        </section>
      )}
      </>
      )}
    </main>
  )
}
