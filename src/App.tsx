import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createReimbursementPdf } from './pdf'
import type { ReimbursementData } from './pdf'
import {
  addReceipt,
  calculateReceiptTotal,
  createOpenRequest,
  formatReceiptAmount,
  loadOpenRequests,
  removeReceipt,
  saveOpenRequests,
  updateReceipt,
} from './requestStore'
import type { OpenRequest, Receipt } from './requestStore'
import {
  applyPreferencesToOpenRequests,
  loadPreferences,
  savePreferences,
} from './preferencesStore'
import type { Preferences } from './preferencesStore'
import './App.css'

const billingOffices = [
  'GH AA',
  'GH DON',
  'GH FLB',
  'GH GD',
  'GH NÖ',
  'GH SHA',
  'GH WÜ',
  'GH Zentrale',
] as const

export default function App() {
  const [requests, setRequests] = useState<OpenRequest[]>(() => {
    const stored = loadOpenRequests()
    if (stored.length > 0) {
      return stored
    }
    return [createOpenRequest()]
  })
  const [activeRequestId, setActiveRequestId] = useState(() => requests[0]?.id ?? '')
  const [error, setError] = useState('')
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({})
  const [configurationOpen, setConfigurationOpen] = useState(false)
  const [preferences, setPreferences] = useState<Preferences>(() => loadPreferences())
  const [adoptionIds, setAdoptionIds] = useState<string[]>([])
  const previewUrlsRef = useRef(previewUrls)

  useEffect(() => {
    previewUrlsRef.current = previewUrls
  }, [previewUrls])

  const activeRequest = requests.find((request) => request.id === activeRequestId) ?? requests[0]!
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
    saveOpenRequests(requests)
  }, [requests])

  const invalidatePreview = (requestId: string) => {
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
    updateRequest({ [field]: value })
  }

  const createRequest = () => {
    const request = createOpenRequest()
    setRequests((current) => [...current, request])
    setActiveRequestId(request.id)
  }

  const deleteRequest = () => {
    invalidatePreview(activeRequest.id)
    if (requests.length === 1) {
      const request = createOpenRequest()
      setRequests([request])
      setActiveRequestId(request.id)
      return
    }
    const remaining = requests.filter((request) => request.id !== activeRequest.id)
    setRequests(remaining)
    setActiveRequestId(remaining[0].id)
  }

  const openConfiguration = () => {
    setPreferences(loadPreferences())
    setAdoptionIds([])
    setConfigurationOpen(true)
  }

  const updatePreferences = (changes: Partial<Preferences>) => {
    const nextPreferences = { ...preferences, ...changes }
    setPreferences(nextPreferences)
    savePreferences(nextPreferences)
  }

  const toggleRequestAdoption = (requestId: string) => {
    setAdoptionIds((current) =>
      current.includes(requestId)
        ? current.filter((id) => id !== requestId)
        : [...current, requestId],
    )
  }

  const applyPreferences = () => {
    setRequests((current) =>
      applyPreferencesToOpenRequests(current, adoptionIds, preferences),
    )
  }

  const addActiveReceipt = () => {
    invalidatePreview(activeRequest.id)
    try {
      setRequests((current) =>
        current.map((request) =>
          request.id === activeRequest.id
            ? addReceipt(request, {
                number: String(request.receipts.length + 1),
                date: '',
                description: '',
                amount: '0,00',
              })
            : request))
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
    setRequests((current) =>
      current.map((request) =>
        request.id === activeRequest.id
          ? removeReceipt(request, receiptId)
          : request))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')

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
          date: receipt.date,
          description: receipt.description,
          amount: receipt.amount,
        })),
      }
      const pdf = await createReimbursementPdf(
        new Uint8Array(await response.arrayBuffer()),
        pdfData,
      )
      const pdfBuffer = new ArrayBuffer(pdf.byteLength)
      new Uint8Array(pdfBuffer).set(pdf)
      const url = URL.createObjectURL(new Blob([pdfBuffer], { type: 'application/pdf' }))
      setPreviewUrls((current) => ({ ...current, [activeRequest.id]: url }))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Das PDF konnte nicht erzeugt werden.')
    }
  }

  return (
    <main>
      <h1>GH MyReceipts</h1>
      <aside>
        <h2>Offene Anträge</h2>
        {requests.map((request) => (
          <button
            type="button"
            key={request.id}
            className={request.id === activeRequest.id ? 'active-request' : ''}
            onClick={() => setActiveRequestId(request.id)}
          >
            {request.billingOffice || 'Bitte Abrechnungsstelle wählen'}
          </button>
        ))}
        <button type="button" onClick={createRequest}>Neuen Antrag erstellen</button>
        <button type="button" onClick={deleteRequest}>Antrag löschen</button>
        <button type="button" onClick={openConfiguration}>Konfiguration</button>
      </aside>
      {configurationOpen && (
        <section className="configuration">
          <h2>Konfiguration und Vorgaben</h2>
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
          <button type="button" onClick={() => setConfigurationOpen(false)}>Schließen</button>
        </section>
      )}
      <form onSubmit={submit} noValidate>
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

        {activeRequest.receipts.map((receipt, index) => (
          <fieldset key={receipt.id}>
            <legend>Beleg {index + 1}</legend>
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
              onChange={(event) => updateActiveReceipt(receipt.id, {
                date: event.target.value,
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
            <button type="button" onClick={() => removeActiveReceipt(receipt.id)}>
              Beleg löschen
            </button>
          </fieldset>
        ))}

        <p>
          Gesamtbetrag: {formatReceiptAmount(
            String(calculateReceiptTotal(activeRequest.receipts)),
          )} €
        </p>
        <button
          type="button"
          onClick={addActiveReceipt}
          disabled={activeRequest.receipts.length >= 10}
        >
          Beleg hinzufügen
        </button>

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
    </main>
  )
}
