import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { createReimbursementPdf } from './pdf'
import type { ReimbursementData } from './pdf'
import {
  addReceipt,
  calculateReceiptTotal,
  createOpenRequest,
  loadOpenRequests,
  removeReceipt,
  saveOpenRequests,
  updateReceipt,
} from './requestStore'
import type { OpenRequest, Receipt } from './requestStore'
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
    return [{ ...createOpenRequest(), name: 'Antrag 1' }]
  })
  const [activeRequestId, setActiveRequestId] = useState(() => requests[0]?.id ?? '')
  const [error, setError] = useState('')
  const [previewUrl, setPreviewUrl] = useState('')

  const activeRequest = requests.find((request) => request.id === activeRequestId) ?? requests[0]!

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  useEffect(() => {
    saveOpenRequests(requests)
  }, [requests])

  const updateRequest = (changes: Partial<OpenRequest>) => {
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
    const request = {
      ...createOpenRequest(),
      name: `Antrag ${requests.length + 1}`,
    }
    setRequests((current) => [...current, request])
    setActiveRequestId(request.id)
  }

  const deleteRequest = () => {
    if (requests.length === 1) {
      const request = { ...createOpenRequest(), name: 'Antrag 1' }
      setRequests([request])
      setActiveRequestId(request.id)
      return
    }
    const remaining = requests.filter((request) => request.id !== activeRequest.id)
    setRequests(remaining)
    setActiveRequestId(remaining[0].id)
  }

  const addActiveReceipt = () => {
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
    setRequests((current) =>
      current.map((request) =>
        request.id === activeRequest.id
          ? updateReceipt(request, receiptId, changes)
          : request))
  }

  const removeActiveReceipt = (receiptId: string) => {
    setRequests((current) =>
      current.map((request) =>
        request.id === activeRequest.id
          ? removeReceipt(request, receiptId)
          : request))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')

    if (!activeRequest.applicantName.trim() || !activeRequest.billingOffice) {
      setError('Name und Abrechnungsstelle sind erforderlich.')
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
      const firstReceipt = activeRequest.receipts[0]
      const pdfData: ReimbursementData = {
        applicantName: activeRequest.applicantName,
        email: activeRequest.email,
        iban: activeRequest.iban,
        donationWaiver: activeRequest.donationWaiver,
        billingOffice: activeRequest.billingOffice,
        receiptNumber: firstReceipt.number,
        receiptDate: firstReceipt.date,
        receiptDescription: firstReceipt.description,
        receiptAmount: firstReceipt.amount,
      }
      const pdf = await createReimbursementPdf(
        new Uint8Array(await response.arrayBuffer()),
        pdfData,
      )
      const pdfBuffer = new ArrayBuffer(pdf.byteLength)
      new Uint8Array(pdfBuffer).set(pdf)
      const url = URL.createObjectURL(new Blob([pdfBuffer], { type: 'application/pdf' }))
      setPreviewUrl(url)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Das PDF konnte nicht erzeugt werden.')
    }
  }

  return (
    <main>
      <h1>GH MyReceipts</h1>
      <aside>
        <h2>Offene Anträge</h2>
        {requests.map((request, index) => (
          <button
            type="button"
            key={request.id}
            className={request.id === activeRequest.id ? 'active-request' : ''}
            onClick={() => setActiveRequestId(request.id)}
          >
            {request.name === 'Neuer Antrag' ? `Antrag ${index + 1}` : request.name}
          </button>
        ))}
        <button type="button" onClick={createRequest}>Neuen Antrag erstellen</button>
        <button type="button" onClick={deleteRequest}>Antrag löschen</button>
      </aside>
      <form onSubmit={submit}>
        <label>
          Antragsname
          <input
            value={activeRequest.name}
            onChange={(event) => updateRequest({ name: event.target.value })}
          />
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
        <label>
          <input
            type="checkbox"
            checked={activeRequest.donationWaiver}
            onChange={(event) => updateActiveRequestField(
              'donationWaiver',
              event.target.checked,
            )}
          />
          Spende - Verzicht auf Erstattung
        </label>
        <label>
          IBAN
          <input
            value={activeRequest.iban}
            onChange={(event) => updateActiveRequestField('iban', event.target.value)}
            required={!activeRequest.donationWaiver}
          />
        </label>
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
            {billingOffices.map((office) => (
              <option key={office} value={office}>{office}</option>
            ))}
          </select>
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
            />
          </label>
            <button type="button" onClick={() => removeActiveReceipt(receipt.id)}>
              Beleg löschen
            </button>
          </fieldset>
        ))}

        <p>
          Gesamtbetrag: {calculateReceiptTotal(activeRequest.receipts).toFixed(2).replace('.', ',')} €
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
