import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, SyntheticEvent } from 'react'
import { createReimbursementPdf, validateSignature } from './pdf'
import { BackupSection } from './BackupSection'
import { Help } from './Help'
import { SignatureSettings } from './SignatureSettings'
import { SubmittedRequestList } from './SubmittedRequestList'
import { ReceiptDescriptionInput } from './ReceiptDescriptionInput'
import { currentDateExample, formatDate, formatDateInput, isDateFormat, isValidDate } from './dateFormat'
import { displayIban, formatIbanInput, isValidIban } from './iban'
import type { DateFormat } from './dateFormat'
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
  parseReceiptAmount,
  parseRequests,
  removeReceipt,
  saveRequests,
  updateReceipt,
} from './requestStore'
import type { ReimbursementRequest, Receipt } from './requestStore'
import {
  applyPreferencesToOpenRequests,
  createDefaultPreferences,
  getStoredPreferencesSnapshot,
  loadPreferences,
  preferencesEqual,
  savePreferences,
} from './preferencesStore'
import type { Preferences } from './preferencesStore'
import './App.css'

function PdfIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 28" width="30" height="35" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
      <path d="M4 1.5h11l5 5V26.5H4z M15 1.5v5h5" />
      <text x="12" y="19.5" textAnchor="middle" fill="currentColor" stroke="none" fontFamily="Arial, sans-serif" fontSize="6.5" fontWeight="bold">PDF</text>
    </svg>
  )
}

function hasReceiptFields(receipt: Receipt): boolean {
  return Boolean(receipt.number.trim() && receipt.date.trim()
    && receipt.description.trim() && receipt.amount.trim())
}

function selectZeroAmount(event: SyntheticEvent<HTMLInputElement>) {
  const input = event.currentTarget
  if (!input.value.trim() || parseReceiptAmount(input.value) === 0) input.select()
}

function readDateInput(event: ChangeEvent<HTMLInputElement>, previous: string, format: DateFormat): string {
  const input = event.target
  const nativeEvent = event.nativeEvent
  const inputType = 'inputType' in nativeEvent && typeof nativeEvent.inputType === 'string'
    ? nativeEvent.inputType : ''
  const formatted = formatDateInput(
    input.value, previous, format, input.selectionStart ?? input.value.length, inputType,
  )
  input.value = formatted.value
  input.setSelectionRange(formatted.cursor, formatted.cursor)
  return formatted.value
}

function readIbanInput(event: ChangeEvent<HTMLInputElement>, previous: string): string {
  const input = event.target
  const nativeEvent = event.nativeEvent
  const inputType = 'inputType' in nativeEvent && typeof nativeEvent.inputType === 'string'
    ? nativeEvent.inputType : ''
  const formatted = formatIbanInput(input.value, previous, input.selectionStart ?? input.value.length, inputType)
  input.value = formatted.value
  input.setSelectionRange(formatted.cursor, formatted.cursor)
  return formatted.value
}

function createRequestWithPreferences(requests: ReimbursementRequest[], preferences: Preferences): ReimbursementRequest {
  const request = createOpenRequest()
  const updated = applyPreferencesToOpenRequests([...requests, request], [request.id], preferences)
  const created = updated[updated.length - 1]
  return created.billingOffice && requests.some((existing) =>
    existing.status === 'open' && existing.billingOffice === created.billingOffice)
    ? { ...created, billingOffice: '' }
    : created
}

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
      value: snapshot === null ? [] : parseRequests(JSON.parse(snapshot)),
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
  const [requests, setRequests] = useState<ReimbursementRequest[]>(() => {
    const stored = initialRequests.value
    if (stored.length > 0) {
      return stored
    }
    return [createRequestWithPreferences([], initialPreferences.value)]
  })
  const [activeRequestId, setActiveRequestId] = useState(() => (requests.find((request) => request.status === 'open') ?? requests[0])?.id ?? '')
  const [requestTab, setRequestTab] = useState<'open' | 'submitted'>('open')
  const [error, setError] = useState('')
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({})
  const [previewRequestId, setPreviewRequestId] = useState<string | null>(null)
  const [configurationOpen, setConfigurationOpen] = useState(
    () => window.location.hash === '#einstellungen' || window.location.hash === '#konfiguration',
  )
  const [backupOpen, setBackupOpen] = useState(() => window.location.hash === '#datensicherung')
  const [helpOpen, setHelpOpen] = useState(() => window.location.hash === '#hilfe')
  const [menuOpen, setMenuOpen] = useState(false)
  const [pendingRequestPreferences, setPendingRequestPreferences] = useState<Preferences | null>(null)
  const [officeSelectionError, setOfficeSelectionError] = useState('')
  const [savedDefaultsRequestId, setSavedDefaultsRequestId] = useState<string | null>(null)
  const [applicantDetailsOpen, setApplicantDetailsOpen] = useState(initialPreferences.value.applicantDetailsInitiallyOpen)
  const [receiptsOpen, setReceiptsOpen] = useState(initialPreferences.value.receiptsInitiallyOpen)
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(null)
  const [adoptionIds, setAdoptionIds] = useState<string[]>([])
  const [backupActive, setBackupActive] = useState(false)
  const [submissionBusy, setSubmissionBusy] = useState(false)
  const [manualSubmissionDate, setManualSubmissionDate] = useState({ requestId: '', value: '' })
  const [expandedOccurrence, setExpandedOccurrence] = useState<string | null>(null)
  const [autoOpenOffice, setAutoOpenOffice] = useState<string | null>(null)
  const previewUrlsRef = useRef(previewUrls)
  const menuRef = useRef<HTMLDivElement>(null)
  const officeDialogRef = useRef<HTMLDialogElement>(null)
  const previewDialogRef = useRef<HTMLDialogElement>(null)
  const previewFrameRef = useRef<HTMLIFrameElement>(null)
  const autoPrintRequest = useRef<string | null>(null)
  const previewRevisions = useRef<Record<string, number>>({})
  const skipNextRequestSave = useRef(false)
  const persistedRequestStates = useRef(new WeakSet<ReimbursementRequest[]>())
  const requestStorageSnapshot = useRef(initialRequests.snapshot)

  const persistRequests = (updated: ReimbursementRequest[]): boolean => {
    try {
      if (getStoredRequestsSnapshot() !== requestStorageSnapshot.current) {
        setRequestSaveError('Die Anträge wurden zwischenzeitlich geändert und nicht gespeichert. Sichere deine Änderungen vor dem erneuten Laden als Datei.')
        return false
      }
      saveRequests(updated)
      requestStorageSnapshot.current = JSON.stringify(updated)
      persistedRequestStates.current.add(updated)
      setRequestSaveError('')
      return true
    } catch {
      setRequestSaveError('Die Anträge konnten nicht gespeichert werden. Sichere deine Änderungen vor dem erneuten Laden als Datei.')
      return false
    }
  }

  useEffect(() => {
    previewUrlsRef.current = previewUrls
  }, [previewUrls])

  useEffect(() => {
    document.documentElement.dataset.appearance = preferences.appearance
  }, [preferences.appearance])

  useEffect(() => {
    if (!menuOpen) return
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setMenuOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsidePointer)
    return () => document.removeEventListener('pointerdown', closeOnOutsidePointer)
  }, [menuOpen])

  useEffect(() => {
    if (!pendingRequestPreferences) return
    try {
      if (!officeDialogRef.current) throw new Error('Der Auswahldialog ist nicht verfügbar.')
      officeDialogRef.current.showModal()
    } catch {
      setPendingRequestPreferences(null)
      setError('Der Auswahldialog konnte nicht geöffnet werden. Bitte versuche es erneut.')
    }
  }, [pendingRequestPreferences])

  const activeRequest = requests.find((request) => request.id === activeRequestId) ?? requests[0]!
  const openRequests = requests.filter((request) => request.status === 'open')
  const availableOffices = billingOffices.filter((office) =>
    !openRequests.some((request) => request.billingOffice === office))
  const createRequestReason = openRequests.some((request) => !request.billingOffice)
    ? 'Weise zuerst dem offenen Antrag ohne Abrechnungsstelle eine Abrechnungsstelle zu.'
    : billingOffices.every((office) => openRequests.some((request) => request.billingOffice === office))
      ? 'Alle Abrechnungsstellen haben bereits einen offenen Antrag.'
      : ''
  const hasValidReceipt = activeRequest.receipts.some((receipt) =>
    hasReceiptFields(receipt) && parseReceiptAmount(receipt.amount) !== null)
  const invalidDateIds = new Set(activeRequest.receipts
    .filter((receipt) => receipt.date && !isValidDate(receipt.date))
    .map((receipt) => receipt.id))
  const previewUrl = previewRequestId ? previewUrls[previewRequestId] ?? '' : ''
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
    if (persistedRequestStates.current.has(requests)) {
      persistedRequestStates.current.delete(requests)
      return
    }
    persistRequests(requests)
  }, [requests, requestsError])

  const invalidatePreview = (requestId: string) => {
    if (autoPrintRequest.current === requestId) autoPrintRequest.current = null
    setPreviewRequestId((current) => current === requestId ? null : current)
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

  useEffect(() => {
    const handleNavigation = () => {
      invalidatePreview(activeRequestId)
      const settingsOpen = window.location.hash === '#einstellungen' || window.location.hash === '#konfiguration'
      if (configurationOpen && !settingsOpen) {
        setApplicantDetailsOpen(preferences.applicantDetailsInitiallyOpen)
        setReceiptsOpen(preferences.receiptsInitiallyOpen)
      }
      setConfigurationOpen(settingsOpen)
      setBackupOpen(window.location.hash === '#datensicherung')
      setHelpOpen(window.location.hash === '#hilfe')
    }
    window.addEventListener('popstate', handleNavigation)
    return () => window.removeEventListener('popstate', handleNavigation)
  }, [activeRequestId, configurationOpen, preferences.applicantDetailsInitiallyOpen, preferences.receiptsInitiallyOpen])

  useLayoutEffect(() => {
    if (!previewUrl || !previewRequestId) return
    try {
      if (!previewDialogRef.current) throw new Error('Der Vorschaudialog ist nicht verfügbar.')
      previewDialogRef.current.showModal()
    } catch (caught) {
      invalidatePreview(previewRequestId)
      setError(caught instanceof Error ? caught.message : 'Die PDF-Vorschau konnte nicht geöffnet werden.')
    }
  }, [previewRequestId, previewUrl])

  const updateRequest = (changes: Partial<ReimbursementRequest>) => {
    if (activeRequest.status !== 'open' || submissionBusy) return
    invalidatePreview(activeRequest.id)
    setRequests((current) =>
      current.map((request) =>
        request.id === activeRequest.id ? { ...request, ...changes } : request))
  }

  const updateActiveRequestField = (
    field: 'applicantName' | 'email' | 'iban' | 'donationWaiver' | 'billingOffice',
    value: string | boolean,
  ) => {
    setSavedDefaultsRequestId(null)
    updateRequest({ [field]: value })
  }

  const refreshPreferences = () => {
    const result = readPreferences()
    setPreferences(result.value)
    setPreferencesError(result.error)
    return result.value
  }

  const addRequestWithPreferences = (savedPreferences: Preferences, office?: string) => {
    invalidatePreview(activeRequest.id)
    const request = createRequestWithPreferences(requests, savedPreferences)
    if (office) request.billingOffice = office
    setRequests((current) => [...current, request])
    setActiveRequestId(request.id)
    setRequestTab('open')
    setExpandedReceiptId(null)
  }

  const createRequest = () => {
    if (createRequestReason) {
      setError(createRequestReason)
      return
    }
    invalidatePreview(activeRequest.id)
    const savedPreferences = refreshPreferences()
    if (availableOffices.length === 1) {
      addRequestWithPreferences(savedPreferences, availableOffices[0])
    } else if (savedPreferences.billingOffice
      && !availableOffices.some((office) => office === savedPreferences.billingOffice)) {
      setOfficeSelectionError('')
      setPendingRequestPreferences(savedPreferences)
    } else {
      addRequestWithPreferences(savedPreferences)
    }
  }

  const chooseNewOffice = (office: string) => {
    if (!pendingRequestPreferences || !availableOffices.some((available) => available === office)) {
      setOfficeSelectionError('Bitte eine freie Abrechnungsstelle auswählen.')
      return
    }
    addRequestWithPreferences(pendingRequestPreferences, office)
    officeDialogRef.current?.close()
  }

  const deleteRequest = (target: ReimbursementRequest) => {
    const message = target.status === 'submitted'
      ? 'Den eingereichten Antrag und sein gespeichertes PDF endgültig löschen?'
      : 'Diesen offenen Antrag und seine Belege endgültig löschen?'
    if (!window.confirm(message)) return
    invalidatePreview(target.id)
    if (target.id === activeRequest.id) {
      setExpandedReceiptId(null)
      setExpandedOccurrence(null)
      setAutoOpenOffice(null)
    }
    if (requests.length === 1) {
      const request = createRequestWithPreferences([], refreshPreferences())
      setRequests([request])
      setActiveRequestId(request.id)
      setRequestTab('open')
      return
    }
    const remaining = requests.filter((request) => request.id !== target.id)
    setRequests(remaining)
    if (target.id === activeRequest.id) {
      setActiveRequestId((remaining.find((request) => request.status === requestTab) ?? remaining[0]).id)
    }
  }

  const openConfiguration = () => {
    invalidatePreview(activeRequest.id)
    refreshPreferences()
    setAdoptionIds([])
    window.history.pushState(null, '', '#einstellungen')
    setBackupOpen(false)
    setHelpOpen(false)
    setConfigurationOpen(true)
  }

  const openBackup = () => {
    invalidatePreview(activeRequest.id)
    if (configurationOpen) {
      setApplicantDetailsOpen(preferences.applicantDetailsInitiallyOpen)
      setReceiptsOpen(preferences.receiptsInitiallyOpen)
    }
    refreshPreferences()
    window.history.pushState(null, '', '#datensicherung')
    setConfigurationOpen(false)
    setHelpOpen(false)
    setBackupOpen(true)
  }

  const openHelp = () => {
    invalidatePreview(activeRequest.id)
    if (configurationOpen) {
      setApplicantDetailsOpen(preferences.applicantDetailsInitiallyOpen)
      setReceiptsOpen(preferences.receiptsInitiallyOpen)
    }
    window.history.pushState(null, '', '#hilfe')
    setConfigurationOpen(false)
    setBackupOpen(false)
    setHelpOpen(true)
  }

  const closeConfiguration = () => {
    window.history.pushState(null, '', window.location.pathname + window.location.search)
    setApplicantDetailsOpen(preferences.applicantDetailsInitiallyOpen)
    setReceiptsOpen(preferences.receiptsInitiallyOpen)
    setConfigurationOpen(false)
    setBackupOpen(false)
    setHelpOpen(false)
  }

  const updatePreferences = (changes: Partial<Preferences>): boolean => {
    const nextPreferences = { ...preferences, ...changes }
    try {
      if (!preferencesEqual(loadPreferences(), preferences)) {
        setPreferencesError('Die Einstellungen wurden zwischenzeitlich geändert. Öffne die Einstellungen erneut, bevor du sie änderst.')
        return false
      }
      savePreferences(nextPreferences)
      setPreferences(nextPreferences)
      if ('automaticSignatureDate' in changes || 'includeSignature' in changes || 'signature' in changes) {
        openRequests.forEach((request) => invalidatePreview(request.id))
      }
      return true
    } catch {
      setPreferencesError('Die Vorgaben konnten nicht gespeichert werden. Die Änderung wurde nicht übernommen; ihre Bearbeitung ist gesperrt.')
      return false
    }
  }

  const saveRequestDefaults = () => {
    if (preferencesError || submissionBusy) return
    if (!window.confirm('Antragsdaten als Vorgaben speichern? Bestehende Vorgaben werden auch durch leere Felder ersetzt.')) return
    setSavedDefaultsRequestId(null)
    if (updatePreferences({
      applicantName: activeRequest.applicantName,
      email: activeRequest.email,
      iban: activeRequest.iban,
      billingOffice: activeRequest.billingOffice,
      donationWaiver: activeRequest.donationWaiver,
    })) {
      setSavedDefaultsRequestId(activeRequest.id)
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
    adoptionIds.forEach(invalidatePreview)
    setRequests(updated)
  }

  const completeBackupImport = (updated: ReimbursementRequest[], importedPreferences?: Preferences) => {
    for (const request of requests) {
      if (!updated.includes(request)) invalidatePreview(request.id)
    }
    skipNextRequestSave.current = true
    requestStorageSnapshot.current = JSON.stringify(updated)
    setRequests(updated)
    setRequestsError('')
    setRequestSaveError('')
    const selected = updated.find((request) => request.id === activeRequestId && request.status === requestTab)
      ?? updated.find((request) => request.status === requestTab)
      ?? updated[0]
    setActiveRequestId(selected.id)
    setExpandedReceiptId(null)
    setAdoptionIds([])
    if (importedPreferences) {
      setPreferences(importedPreferences)
      setPreferencesError('')
    }
  }

  const addActiveReceipt = () => {
    if (activeRequest.status !== 'open' || submissionBusy) return
    try {
      const updatedRequest = addReceipt(activeRequest, {
        number: activeRequest.automaticReceiptNumbering ? nextReceiptNumber(activeRequest.receipts) : '',
        date: currentDateExample(activeRequest.dateFormat),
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
      setReceiptsOpen(true)
      setExpandedReceiptId(newReceipt.id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Beleg konnte nicht hinzugefügt werden.')
    }
  }

  const updateActiveReceipt = (
    receiptId: string,
    changes: Partial<Omit<Receipt, 'id'>>,
  ) => {
    if (activeRequest.status !== 'open' || submissionBusy) return
    invalidatePreview(activeRequest.id)
    setRequests((current) =>
      current.map((request) =>
        request.id === activeRequest.id
          ? updateReceipt(request, receiptId, changes)
          : request))
  }

  const removeActiveReceipt = (receiptId: string) => {
    if (activeRequest.status !== 'open' || submissionBusy) return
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

  const validateRequest = (checkIban = false): boolean => {
    setError('')

    if (activeRequest.receipts.length > 10) {
      setError('Für die PDF-Erzeugung sind höchstens zehn Belege erlaubt. Bitte entferne überzählige Belege.')
      return false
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
      return false
    }
    if (activeRequest.receipts.length === 0
      || activeRequest.receipts.some((receipt) => !hasReceiptFields(receipt))) {
      setError('Alle Belegfelder sind erforderlich.')
      return false
    }
    if (activeRequest.receipts.some((receipt) => parseReceiptAmount(receipt.amount) === null)) {
      setError('Bitte für jeden Beleg einen gültigen Betrag eingeben.')
      return false
    }
    if (!activeRequest.donationWaiver && !activeRequest.iban.trim()) {
      setError('Bei Erstattung ist die IBAN erforderlich.')
      return false
    }
    if (checkIban && activeRequest.iban.trim() && !isValidIban(activeRequest.iban)) {
      setError('Bitte eine gültige IBAN mit 22 Zeichen und gültiger Prüfziffer eingeben.')
      return false
    }
    return true
  }

  const generatePdf = async (request: ReimbursementRequest, withoutSignature = false): Promise<Uint8Array> => {
    const response = await fetch(`${import.meta.env.BASE_URL}reference/Gospelhouse-Antrag-Kostenerstattung.pdf`)
    if (!response.ok) {
      throw new Error(`Vorlage konnte nicht geladen werden (${response.status}).`)
    }
    const pdfData: ReimbursementData = {
      applicantName: request.applicantName,
      email: request.email,
      iban: displayIban(request.iban),
      donationWaiver: request.donationWaiver,
      billingOffice: request.billingOffice,
      signatureDate: request.automaticSignatureDate
        ? formatDate(request.signatureDate ?? currentDateExample('iso'), request.dateFormat)
        : '',
      signature: request.includeSignature && !withoutSignature ? request.signature : null,
      receipts: request.receipts.map((receipt) => ({
        number: receipt.number,
        date: formatDate(receipt.date, request.dateFormat),
        description: receipt.description,
        amount: receipt.amount,
      })),
    }
    return createReimbursementPdf(
      new Uint8Array(await response.arrayBuffer()),
      pdfData,
    )
  }

  const withCurrentSubmissionSettings = (request: ReimbursementRequest): ReimbursementRequest | null => {
    if (preferencesError) {
      setError('Die Einreichungseinstellungen sind gesperrt. Bitte öffne und prüfe die Einstellungen erneut.')
      return null
    }
    const current = readPreferences()
    if (current.error) {
      setPreferencesError(current.error)
      setError('Die aktuellen Einreichungseinstellungen konnten nicht gelesen werden.')
      return null
    }
    setPreferences(current.value)
    setPreferencesError('')
    return {
      ...request,
      automaticSignatureDate: current.value.automaticSignatureDate,
      includeSignature: current.value.includeSignature,
      signature: current.value.includeSignature ? current.value.signature : null,
    }
  }

  const showPdf = (requestId: string, pdf: Uint8Array, print: boolean) => {
    const pdfBuffer = new ArrayBuffer(pdf.byteLength)
    new Uint8Array(pdfBuffer).set(pdf)
    const url = URL.createObjectURL(new Blob([pdfBuffer], { type: 'application/pdf' }))
    autoPrintRequest.current = print ? requestId : null
    setPreviewUrls((current) => {
      if (current[requestId]) URL.revokeObjectURL(current[requestId])
      return { ...current, [requestId]: url }
    })
    setPreviewRequestId(requestId)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (activeRequest.status !== 'open' || submissionBusy || !validateRequest()) return
    invalidatePreview(activeRequest.id)
    const revision = previewRevisions.current[activeRequest.id] ?? 0
    try {
      const settingsSnapshot = getStoredPreferencesSnapshot()
      const request = withCurrentSubmissionSettings(activeRequest)
      if (!request) return
      if (request.includeSignature && !request.signature) {
        setError('Die Unterschrift fehlt. Die Vorschau wird ohne Unterschrift erzeugt.')
      }
      const pdf = await generatePdf(request)
      if ((previewRevisions.current[activeRequest.id] ?? 0) !== revision) return
      if (getStoredPreferencesSnapshot() !== settingsSnapshot) {
        setError('Die Einstellungen wurden während der PDF-Erzeugung geändert. Bitte erzeuge die Vorschau erneut.')
        return
      }
      showPdf(activeRequest.id, pdf, false)
    } catch (caught) {
      if ((previewRevisions.current[activeRequest.id] ?? 0) === revision) {
        setError(caught instanceof Error ? caught.message : 'Das PDF konnte nicht erzeugt werden.')
      }
    }
  }

  const submitRequest = async () => {
    if (submissionBusy || (activeRequest.status === 'submitted' && activeRequest.submittedPdf)
      || (activeRequest.status === 'open' && !validateRequest(true))) return
    invalidatePreview(activeRequest.id)
    setError('')
    const submissionRequest = activeRequest.status === 'open'
      ? withCurrentSubmissionSettings(activeRequest) : activeRequest
    if (!submissionRequest) return
    let withoutSignature = false
    if (submissionRequest.includeSignature) {
      if (!submissionRequest.signature) {
        if (!window.confirm('Die Unterschrift fehlt. Möchtest du ohne Unterschrift einreichen?')) return
        withoutSignature = true
      } else {
        setSubmissionBusy(true)
        try {
          await validateSignature(submissionRequest.signature)
        } catch {
          if (!window.confirm('Die Unterschrift kann nicht gelesen werden. Möchtest du ohne Unterschrift einreichen?')) {
            setSubmissionBusy(false)
            return
          }
          withoutSignature = true
        }
      }
    }
    let signatureDate = activeRequest.signatureDate
    if (activeRequest.status === 'open' && submissionRequest.automaticSignatureDate) {
      if (!signatureDate || window.confirm(
        `Das bisherige Unterschriftsdatum ${formatDate(signatureDate, activeRequest.dateFormat)} aktualisieren?`,
      )) signatureDate = currentDateExample('iso')
    }
    const request = {
      ...submissionRequest, status: 'submitted' as const, submittedPdf: null,
      submittedDate: activeRequest.status === 'open' ? currentDateExample('iso') : activeRequest.submittedDate,
      signatureDate,
      signatureIncluded: null,
    }
    const submitted = requests.map((item) => item.id === request.id ? request : item)
    if (!persistRequests(submitted)) {
      setSubmissionBusy(false)
      return
    }
    invalidatePreview(request.id)
    setRequests(submitted)
    setRequestTab('submitted')
    if (activeRequest.status === 'open') {
      setExpandedOccurrence(JSON.stringify(['office', request.billingOffice, request.id]))
      setAutoOpenOffice(request.billingOffice)
    }
    setSubmissionBusy(true)
    let pdf: Uint8Array
    let saveFailed = false
    try {
      pdf = await generatePdf(request, withoutSignature)
      const submittedPdf = btoa(Array.from(pdf, (byte) => String.fromCharCode(byte)).join(''))
      const saved = submitted.map((item) => item.id === request.id
        ? { ...item, submittedPdf, signatureIncluded: Boolean(request.includeSignature && request.signature && !withoutSignature) }
        : item)
      if (!persistRequests(saved)) {
        saveFailed = true
        throw new Error('Das erzeugte PDF konnte nicht lokal gespeichert werden.')
      }
      setRequests(saved)
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Das PDF konnte nicht erzeugt werden.'
      const keepSubmitted = window.confirm(`${message}\n\nSoll der Antrag ohne PDF als eingereicht markiert bleiben?`)
      if (!keepSubmitted) {
        const reopened = submitted.map((item) => item.id === request.id
          ? {
              ...item, status: 'open' as const, submittedPdf: null, submittedDate: null,
              signatureDate: activeRequest.signatureDate,
              automaticSignatureDate: activeRequest.automaticSignatureDate,
              includeSignature: activeRequest.includeSignature,
              signature: activeRequest.signature,
            } : item)
        if (persistRequests(reopened)) {
          setRequests(reopened)
          setRequestTab('open')
        }
        else saveFailed = true
      }
      setError(`${message} ${saveFailed
        ? 'Bitte überprüfe den Antragsstatus und die lokale Speicherung.'
        : keepSubmitted ? 'Der Antrag bleibt ohne PDF eingereicht.' : 'Der Antrag ist wieder offen.'}`)
      return
    } finally {
      setSubmissionBusy(false)
    }
    try {
      showPdf(request.id, pdf, true)
    } catch (caught) {
      setError(`Das PDF wurde gespeichert, aber die Vorschau konnte nicht geöffnet werden. ${caught instanceof Error ? caught.message : ''}`)
    }
  }

  const withdrawRequest = () => {
    if (!window.confirm('Antrag zurückziehen? Das eingereichte PDF, Einreichungs- und Unterschriftsdatum sowie die Unterschriftskopie des Antrags werden entfernt.')) return
    const updated = requests.map((request) => request.id === activeRequest.id
      ? {
          ...request, status: 'open' as const, submittedPdf: null, submittedDate: null,
          signatureIncluded: null, signatureDate: null, signature: null, includeSignature: false,
        } : request)
    if (!persistRequests(updated)) return
    invalidatePreview(activeRequest.id)
    setRequests(updated)
    setRequestTab('open')
    setExpandedOccurrence(null)
    setAutoOpenOffice(null)
    setError('')
  }

  const selectRequestTab = (tab: 'open' | 'submitted') => {
    invalidatePreview(activeRequest.id)
    setRequestTab(tab)
    const selected = requests.find((request) => request.status === tab && request.id === activeRequestId)
      ?? requests.find((request) => request.status === tab)
    if (selected) setActiveRequestId(selected.id)
    setExpandedReceiptId(null)
    setExpandedOccurrence(null)
    setAutoOpenOffice(null)
    setError('')
  }

  const saveManualSubmissionDate = () => {
    if (activeRequest.status !== 'submitted' || activeRequest.submittedDate !== null || submissionBusy) return
    const value = manualSubmissionDate.requestId === activeRequest.id ? manualSubmissionDate.value : ''
    if (!isValidDate(value)) {
      setError('Bitte ein gültiges Datum im Format TT.MM.JJJJ oder JJJJ-MM-TT eingeben.')
      return
    }
    const submittedDate = formatDate(value, 'iso')
    if (!window.confirm(`Einreichungsdatum ${formatDate(submittedDate, activeRequest.dateFormat)} speichern? Das Datum kann später nicht geändert werden.`)) return
    const updated = requests.map((request) => request.id === activeRequest.id ? { ...request, submittedDate } : request)
    if (!persistRequests(updated)) return
    setRequests(updated)
    setManualSubmissionDate({ requestId: '', value: '' })
    setError('')
  }

  const printPreview = () => {
    try {
      const target = previewFrameRef.current?.contentWindow
      if (!target) throw new Error('Die PDF-Vorschau ist nicht verfügbar.')
      target.focus()
      target.print()
    } catch (caught) {
      setError(`${caught instanceof Error ? caught.message : 'Der Druckdialog konnte nicht geöffnet werden.'} Bitte verwende die Druckfunktion der PDF-Vorschau.`)
    }
  }

  const pdfPreview = previewUrl && (
    <dialog ref={previewDialogRef} className="pdf-preview" aria-labelledby="pdf-preview-title"
      onCancel={(event) => {
        event.preventDefault()
        event.currentTarget.close()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.currentTarget.close()
        }
      }}
      onClose={() => {
        if (previewRequestId) invalidatePreview(previewRequestId)
      }}>
      <h2 id="pdf-preview-title">PDF-Vorschau</h2>
      <button type="button" onClick={() => previewDialogRef.current?.close()}>Vorschau schließen</button>
      {error && <p role="alert">{error}</p>}
      <iframe
        ref={previewFrameRef}
        title="PDF-Vorschau"
        src={previewUrl}
        onLoad={() => {
          if (autoPrintRequest.current === activeRequest.id) {
            autoPrintRequest.current = null
            printPreview()
          }
        }}
      />
      <button type="button" onClick={printPreview}>PDF drucken</button>
      <a href={previewUrl} download="Gospelhouse-Antrag-Kostenerstattung.pdf" role="link">
        PDF herunterladen
      </a>
    </dialog>
  )

  const requestDetails = (
      <>
      <form onSubmit={submit} noValidate>
        {activeRequest.status === 'submitted' && activeRequest.signatureIncluded !== null && (
          <p>Eingereichtes PDF: {activeRequest.signatureIncluded ? 'mit' : 'ohne'} Unterschrift</p>
        )}
        {activeRequest.status === 'submitted' && (activeRequest.submittedDate ? (
          <p>Einreichungsdatum: {formatDate(activeRequest.submittedDate, activeRequest.dateFormat)}</p>
        ) : (
          <>
            <label>
              Einreichungsdatum nachtragen
              <input value={manualSubmissionDate.requestId === activeRequest.id ? manualSubmissionDate.value : ''}
                placeholder={activeRequest.dateFormat === 'german' ? 'TT.MM.JJJJ' : 'JJJJ-MM-TT'}
                inputMode="numeric"
                disabled={submissionBusy}
                onChange={(event) => setManualSubmissionDate({
                  requestId: activeRequest.id,
                  value: readDateInput(
                    event, manualSubmissionDate.requestId === activeRequest.id ? manualSubmissionDate.value : '', activeRequest.dateFormat,
                  ),
                })} />
            </label>
            <p>Das Datum kann nach dem Speichern nicht geändert werden.</p>
            <button type="button" disabled={submissionBusy} onClick={saveManualSubmissionDate}>Einreichungsdatum speichern</button>
          </>
        ))}
        {activeRequest.status === 'submitted' && !activeRequest.submittedPdf && (
          <p>Für diesen eingereichten Antrag ist kein PDF gespeichert. Du kannst es erneut erzeugen.</p>
        )}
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
            disabled={activeRequest.status === 'submitted' || submissionBusy}
            onChange={(event) => updateActiveRequestField(
              'billingOffice',
              event.target.value,
            )}
          >
            <option value="">Bitte wählen</option>
            {billingOffices.map((office) => (
              <option key={office} value={office}>{office}</option>
            ))}
          </select>
        </label>
        <label>
          Name, Vorname
          <input
            value={activeRequest.applicantName}
            disabled={activeRequest.status === 'submitted' || submissionBusy}
            onChange={(event) => updateActiveRequestField('applicantName', event.target.value)}
          />
        </label>
        <label>
          E-Mail-Adresse
          <input
            type="email"
            value={activeRequest.email}
            disabled={activeRequest.status === 'submitted' || submissionBusy}
            onChange={(event) => updateActiveRequestField('email', event.target.value)}
          />
        </label>
        <label className="switch-row">
          <span>Spende - Verzicht auf Erstattung</span>
          <input
            type="checkbox"
            role="switch"
            className="switch"
            checked={activeRequest.donationWaiver}
            disabled={activeRequest.status === 'submitted' || submissionBusy}
            onChange={(event) => updateActiveRequestField(
              'donationWaiver',
              event.target.checked,
            )}
          />
        </label>
        <label>
          IBAN
          <input
            value={displayIban(activeRequest.iban)}
            disabled={activeRequest.status === 'submitted' || submissionBusy}
            onChange={(event) => updateActiveRequestField('iban', readIbanInput(event, displayIban(activeRequest.iban)))}
            autoCapitalize="characters"
            autoComplete="off"
            required={!activeRequest.donationWaiver}
          />
        </label>
        <button type="button" className="save-defaults-button" onClick={saveRequestDefaults}
          aria-label="Antragsdaten als Vorgaben speichern" title="Antragsdaten als Vorgaben speichern"
          disabled={Boolean(preferencesError) || submissionBusy}>
          <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
            <path d="M4 3h13l3 3v15H4z M7 3v6h9V3 M7 21v-8h10v8 M13 5v2" />
          </svg>
        </button>
        {savedDefaultsRequestId === activeRequest.id && <p role="status">Vorgaben gespeichert.</p>}
        </div>
        )}
        </section>

        <section className="form-section">
        <div className="receipt-section-heading">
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
        <button type="button" className="add-receipt" aria-label="Beleg hinzufügen" title="Beleg hinzufügen"
          onClick={addActiveReceipt}
          disabled={activeRequest.status === 'submitted' || submissionBusy || activeRequest.receipts.length >= 10}>+</button>
        </div>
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
                disabled={activeRequest.status === 'submitted' || submissionBusy}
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
              disabled={activeRequest.status === 'submitted' || submissionBusy}
              onChange={(event) => updateActiveReceipt(receipt.id, {
                number: event.target.value,
              })}
            />
          </label>
          <label>
            Datum
            <input
              value={receipt.date}
              disabled={activeRequest.status === 'submitted' || submissionBusy}
              inputMode="numeric"
              placeholder={activeRequest.dateFormat === 'german' ? 'TT.MM.JJJJ' : 'JJJJ-MM-TT'}
              aria-invalid={invalidDateIds.has(receipt.id) || undefined}
              aria-describedby={invalidDateIds.has(receipt.id) ? 'receipt-date-warning' : undefined}
              onChange={(event) => updateActiveReceipt(receipt.id, {
                date: readDateInput(event, receipt.date, activeRequest.dateFormat),
              })}
              onBlur={(event) => updateActiveReceipt(receipt.id, {
                date: formatDate(event.target.value, activeRequest.dateFormat),
              })}
            />
          </label>
          <ReceiptDescriptionInput
            value={receipt.description}
            disabled={activeRequest.status === 'submitted' || submissionBusy}
            enabled={preferences.receiptSuggestions && !preferencesError}
            match={preferences.receiptSuggestionMatch}
            requests={requests}
            onChange={(description) => updateActiveReceipt(receipt.id, { description })}
          />
          <div className="receipt-amount-entry">
          <label>
            Betrag
            <input
              value={receipt.amount}
              disabled={activeRequest.status === 'submitted' || submissionBusy}
              aria-describedby="receipt-currency"
              onFocus={selectZeroAmount}
              onClick={selectZeroAmount}
              onChange={(event) => updateActiveReceipt(receipt.id, {
                amount: event.target.value,
              })}
              onBlur={(event) => updateActiveReceipt(receipt.id, {
                amount: formatReceiptAmount(event.target.value),
              })}
            />
          </label>
          <span id="receipt-currency">€</span>
          </div>
            </div>
            )}
          </section>
        ))}

        <button type="button" onClick={renumberReceipts} disabled={activeRequest.status === 'submitted' || submissionBusy || activeRequest.receipts.length === 0}>
          Belege neu nummerieren
        </button>
        </div>
        )}
        </section>

        {activeRequest.status === 'open' ? (
          <>
            <button type="submit" className="pdf-button" aria-label="PDF erzeugen" title="PDF erzeugen" disabled={submissionBusy}>
              <PdfIcon />
            </button>
            {!hasValidReceipt && <p id="submit-receipt-hint">Für das Einreichen ist mindestens ein vollständiger Beleg mit gültigem Betrag erforderlich.</p>}
            <button type="button" onClick={submitRequest} disabled={submissionBusy || !hasValidReceipt}
              aria-describedby={!hasValidReceipt ? 'submit-receipt-hint' : undefined}>Einreichen</button>
          </>
        ) : (
          <>
            <button type="button" onClick={withdrawRequest} disabled={submissionBusy}>Antrag zurückziehen</button>
            {activeRequest.submittedPdf ? (
              <button type="button" className="pdf-button" aria-label="Eingereichtes PDF anzeigen" title="Eingereichtes PDF anzeigen" onClick={() => {
                if (!activeRequest.submittedPdf) {
                  setError('Das eingereichte PDF ist nicht verfügbar.')
                  return
                }
                const bytes = Uint8Array.from(atob(activeRequest.submittedPdf), (character) => character.charCodeAt(0))
                showPdf(activeRequest.id, bytes, false)
              }} disabled={submissionBusy}><PdfIcon /></button>
            ) : (
              <button type="button" onClick={submitRequest} disabled={submissionBusy}>PDF erneut erzeugen und drucken</button>
            )}
          </>
        )}
      </form>
      </>
  )

  return (
    <main>
      {pdfPreview}
      {pendingRequestPreferences && (
        <dialog ref={officeDialogRef} className="office-dialog" aria-labelledby="office-dialog-title"
          onClose={() => {
            setPendingRequestPreferences(null)
            setOfficeSelectionError('')
          }}
          onCancel={(event) => {
            event.preventDefault()
            event.currentTarget.close()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              event.currentTarget.close()
            }
          }}>
          <div className="office-dialog-content">
            <h2 id="office-dialog-title">Abrechnungsstelle wählen</h2>
            <p>Für die vorgegebene Abrechnungsstelle besteht bereits ein offener Antrag.</p>
            <div className="office-dialog-options">
              {availableOffices.map((office, index) => (
                <button type="button" key={office} autoFocus={index === 0} onClick={() => chooseNewOffice(office)}>
                  {office}
                </button>
              ))}
            </div>
            {officeSelectionError && <p role="alert">{officeSelectionError}</p>}
            <button type="button" onClick={() => officeDialogRef.current?.close()}>Abbrechen</button>
          </div>
        </dialog>
      )}
      <header className="app-header">
        <h1>{configurationOpen ? 'Einstellungen' : backupOpen ? 'Datensicherung' : helpOpen ? 'Hilfe'
          : requestTab === 'open' ? 'Offene Anträge' : 'Eingereichte Anträge'}</h1>
        <div className="app-menu" ref={menuRef}
          onBlur={(event) => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && menuOpen) {
              setMenuOpen(false)
              document.getElementById('menu-button')?.focus()
            }
          }}>
          <button type="button" id="menu-button" className="menu-button" aria-label="Menü"
            aria-expanded={menuOpen} aria-controls={menuOpen ? 'app-navigation' : undefined} disabled={submissionBusy || backupActive}
            onClick={() => setMenuOpen(!menuOpen)}>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M3 6h18M3 12h18M3 18h18" />
            </svg>
          </button>
          {menuOpen && <nav id="app-navigation" aria-label="Hauptmenü">
            {(['open', 'submitted'] as const).map((tab) => (
              <button type="button" key={tab} aria-current={!configurationOpen && !backupOpen && !helpOpen && requestTab === tab ? 'page' : undefined}
                onClick={() => {
                  if (configurationOpen || backupOpen || helpOpen) closeConfiguration()
                  selectRequestTab(tab)
                  setMenuOpen(false)
                }}>
                {tab === 'open' ? 'Offene Anträge' : 'Eingereichte Anträge'}
              </button>
            ))}
            <button type="button" aria-current={configurationOpen ? 'page' : undefined} onClick={() => {
              if (!configurationOpen) openConfiguration()
              setMenuOpen(false)
            }}>Einstellungen</button>
            <button type="button" aria-current={backupOpen ? 'page' : undefined} onClick={() => {
              if (!backupOpen) openBackup()
              setMenuOpen(false)
            }}>Datensicherung</button>
            <button type="button" aria-current={helpOpen ? 'page' : undefined} onClick={() => {
              if (!helpOpen) openHelp()
              setMenuOpen(false)
            }}>Hilfe</button>
            <button type="button" disabled>Kontakt</button>
            <button type="button" disabled>Impressum</button>
            <button type="button" disabled>Über</button>
          </nav>}
        </div>
      </header>
      {preferencesError && <p role="alert">{preferencesError}</p>}
      {requestsError && <p role="alert">{requestsError}</p>}
      {requestSaveError && (
        <div role="alert">
          <p>{requestSaveError}</p>
          <button type="button" onClick={() => persistRequests(requests)}>Anträge erneut speichern</button>
        </div>
      )}
      {!configurationOpen && !backupOpen && !helpOpen && !previewUrl && error && <p role="alert">{error}</p>}
      {configurationOpen ? (
        <section className="configuration">
          <fieldset className="settings-group" disabled={Boolean(preferencesError) || backupActive}>
            <legend>Darstellung</legend>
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
            <label className="switch-row">
              <span>Antragsdaten standardmäßig aufgeklappt</span>
              <input
                type="checkbox"
                role="switch"
                className="switch"
                checked={preferences.applicantDetailsInitiallyOpen}
                disabled={Boolean(preferencesError) || backupActive}
                onChange={(event) => updatePreferences({ applicantDetailsInitiallyOpen: event.target.checked })}
              />
            </label>
            <label className="switch-row">
              <span>Belege standardmäßig aufgeklappt</span>
              <input
                type="checkbox"
                role="switch"
                className="switch"
                checked={preferences.receiptsInitiallyOpen}
                disabled={Boolean(preferencesError) || backupActive}
                onChange={(event) => updatePreferences({ receiptsInitiallyOpen: event.target.checked })}
              />
            </label>
            <label className="switch-row">
              <span>Belegtexte vorschlagen</span>
              <input type="checkbox" role="switch" className="switch" checked={preferences.receiptSuggestions}
                onChange={(event) => updatePreferences({ receiptSuggestions: event.target.checked })} />
            </label>
            <label>
              Belegtexte suchen
              <select value={preferences.receiptSuggestionMatch} disabled={!preferences.receiptSuggestions}
                onChange={(event) => {
                  const value = event.target.value
                  if (value === 'starts' || value === 'contains') {
                    updatePreferences({ receiptSuggestionMatch: value })
                  } else {
                    setPreferencesError('Die ausgewählte Belegtextsuche ist ungültig. Öffne die Einstellungen erneut.')
                  }
                }}>
                <option value="starts">Belegtext startet mit Zeichenfolge</option>
                <option value="contains">Belegtext enthält Zeichenfolge</option>
              </select>
            </label>
          </fieldset>
          <fieldset className="configuration-fields" disabled={Boolean(preferencesError) || backupActive || Boolean(requestsError)}>
            <fieldset className="settings-group">
              <legend>Vorgaben für neue Anträge</legend>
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
                  value={displayIban(preferences.iban)}
                  onChange={(event) => updatePreferences({ iban: readIbanInput(event, displayIban(preferences.iban)) })}
                  autoCapitalize="characters"
                  autoComplete="off"
                />
              </label>
              <label className="switch-row">
                <span>Vorgabe Spendenverzicht</span>
                <input
                  type="checkbox"
                  role="switch"
                  className="switch"
                  checked={preferences.donationWaiver}
                  onChange={(event) => updatePreferences({ donationWaiver: event.target.checked })}
                />
              </label>
              <label className="switch-row">
                <span>Automatische Belegnummerierung</span>
                <input
                  type="checkbox"
                  role="switch"
                  className="switch"
                  checked={preferences.automaticReceiptNumbering}
                  onChange={(event) => updatePreferences({ automaticReceiptNumbering: event.target.checked })}
                />
              </label>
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
            </fieldset>
            <fieldset className="settings-group">
              <legend>Einreichen</legend>
              <label className="switch-row">
                <span>Datum beim Einreichen automatisch einfügen</span>
                <input type="checkbox" role="switch" className="switch" checked={preferences.automaticSignatureDate}
                  onChange={(event) => updatePreferences({ automaticSignatureDate: event.target.checked })} />
              </label>
              <label className="switch-row">
                <span>Unterschrift beim Einreichen einfügen</span>
                <input type="checkbox" role="switch" className="switch" checked={preferences.includeSignature}
                  onChange={(event) => updatePreferences({ includeSignature: event.target.checked })} />
              </label>
              <SignatureSettings signature={preferences.signature}
                disabled={Boolean(preferencesError) || backupActive || Boolean(requestsError) || !preferences.includeSignature}
                dateExample={preferences.automaticSignatureDate ? currentDateExample(preferences.dateFormat) : ''}
                onChange={(signature) => updatePreferences({ signature })} />
            </fieldset>
            <fieldset className="settings-group adoption-list">
              <legend>Offene Anträge übernehmen</legend>
              {requests.filter((request) => request.status === 'open').map((request, index) => (
                <label key={request.id}>
                  <input
                    type="checkbox"
                    checked={adoptionIds.includes(request.id)}
                    onChange={() => toggleRequestAdoption(request.id)}
                    aria-label="Vorgabe übernehmen"
                    aria-describedby={`adoption-request-${index}`}
                  />
                  <span id={`adoption-request-${index}`}>
                    {request.billingOffice || 'Bitte Abrechnungsstelle wählen'} · {request.applicantName || 'ohne Namen'} · {index + 1}
                  </span>
                </label>
              ))}
              <button type="button" onClick={applyPreferences}
                disabled={!openRequests.some((request) => adoptionIds.includes(request.id))}>
                Vorgaben übernehmen
              </button>
            </fieldset>
          </fieldset>
        </section>
      ) : backupOpen ? (
        <section className="configuration">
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
      ) : helpOpen ? <Help /> : requestsError ? null : (
      <>
      <aside>
        <div className="request-list">
        {requests.filter((request) => request.status === requestTab).length === 0 && (
          <p>Keine {requestTab === 'open' ? 'offenen' : 'eingereichten'} Anträge vorhanden.</p>
        )}
        {requestTab === 'submitted' && (
          <SubmittedRequestList requests={requests.filter((request) => request.status === 'submitted')}
            activeRequestId={activeRequest.id} dateFormat={preferences.dateFormat} disabled={submissionBusy}
            expandedOccurrence={expandedOccurrence} autoOpenOffice={autoOpenOffice} details={requestDetails}
            onDelete={deleteRequest}
            onGroupingChange={() => {
              setExpandedOccurrence(null)
              setAutoOpenOffice(null)
            }}
            onToggle={(id, occurrence) => {
              if (id !== activeRequest.id) invalidatePreview(activeRequest.id)
              setActiveRequestId(id)
              setExpandedOccurrence((current) => current === occurrence ? null : occurrence)
              setExpandedReceiptId(null)
              setError('')
            }} />
        )}
        {requestTab === 'open' && requests.filter((request) => request.status === 'open').map((request, index, visibleRequests) => {
          const label = (request.billingOffice || 'Bitte Abrechnungsstelle wählen')
            + (visibleRequests.filter((item) => item.billingOffice === request.billingOffice).length > 1
              ? ` · ${request.applicantName || 'ohne Namen'} · ${index + 1}` : '')
          return (
          <div className="open-request-row" key={request.id}>
          <button
            type="button"
            className={request.id === activeRequest.id ? 'active-request' : ''}
            disabled={submissionBusy}
            onClick={() => {
              if (request.id !== activeRequest.id) invalidatePreview(activeRequest.id)
              setActiveRequestId(request.id)
              setExpandedReceiptId(null)
            }}
          >
            {label}
          </button>
          <button type="button" className="delete-receipt" disabled={submissionBusy}
            aria-label={`Antrag ${label} löschen`} title="Antrag löschen" onClick={() => deleteRequest(request)}>
            <svg aria-hidden="true" fill="none" height="20" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="20">
              <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7" />
            </svg>
          </button>
          </div>
        )})}
        {requestTab === 'open' && (
          <>
            <button type="button" className="add-receipt" onClick={createRequest} disabled={submissionBusy || Boolean(createRequestReason)}
              aria-label="Neuen Antrag erstellen" title="Neuen Antrag erstellen"
              aria-describedby={createRequestReason ? 'create-request-hint' : undefined}>+</button>
            {createRequestReason && <p id="create-request-hint">{createRequestReason}</p>}
          </>
        )}
        </div>
      </aside>
      {requestTab === 'open' && activeRequest.status === 'open' && requestDetails}
      </>
      )}
    </main>
  )
}
