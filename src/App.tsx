import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { createReimbursementPdf } from './pdf'
import type { ReimbursementData } from './pdf'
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
  const [data, setData] = useState<ReimbursementData>({
    applicantName: '',
    email: '',
    iban: '',
    donationWaiver: false,
    billingOffice: '',
    receiptNumber: '',
    receiptDate: '',
    receiptDescription: '',
    receiptAmount: '',
  })
  const [error, setError] = useState('')
  const [previewUrl, setPreviewUrl] = useState('')

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  const update = (field: keyof ReimbursementData, value: string | boolean) => {
    setData((current) => ({ ...current, [field]: value }))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')

    if (!data.applicantName.trim() || !data.billingOffice) {
      setError('Name und Abrechnungsstelle sind erforderlich.')
      return
    }
    if (!data.receiptNumber.trim() || !data.receiptDate.trim()
      || !data.receiptDescription.trim() || !data.receiptAmount.trim()) {
      setError('Alle Belegfelder sind erforderlich.')
      return
    }
    if (!data.donationWaiver && !data.iban.trim()) {
      setError('Bei Erstattung ist die IBAN erforderlich.')
      return
    }

    try {
      const response = await fetch(`${import.meta.env.BASE_URL}reference/Gospelhouse-Antrag-Kostenerstattung.pdf`)
      if (!response.ok) {
        throw new Error(`Vorlage konnte nicht geladen werden (${response.status}).`)
      }
      const pdf = await createReimbursementPdf(new Uint8Array(await response.arrayBuffer()), data)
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
      <form onSubmit={submit}>
        <label>
          Name, Vorname
          <input
            value={data.applicantName}
            onChange={(event) => update('applicantName', event.target.value)}
          />
        </label>
        <label>
          E-Mail-Adresse
          <input
            type="email"
            value={data.email}
            onChange={(event) => update('email', event.target.value)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={data.donationWaiver}
            onChange={(event) => update('donationWaiver', event.target.checked)}
          />
          Spende - Verzicht auf Erstattung
        </label>
        <label>
          IBAN
          <input
            value={data.iban}
            onChange={(event) => update('iban', event.target.value)}
            required={!data.donationWaiver}
          />
        </label>
        <label>
          Abrechnungsstelle
          <select
            value={data.billingOffice}
            onChange={(event) => update('billingOffice', event.target.value)}
          >
            <option value="">Bitte wählen</option>
            {billingOffices.map((office) => (
              <option key={office} value={office}>{office}</option>
            ))}
          </select>
        </label>

        <fieldset>
          <legend>Beleg</legend>
          <label>
            Belegnummer
            <input
              value={data.receiptNumber}
              onChange={(event) => update('receiptNumber', event.target.value)}
            />
          </label>
          <label>
            Datum
            <input
              value={data.receiptDate}
              onChange={(event) => update('receiptDate', event.target.value)}
            />
          </label>
          <label>
            Beschreibung
            <input
              value={data.receiptDescription}
              onChange={(event) => update('receiptDescription', event.target.value)}
            />
          </label>
          <label>
            Betrag
            <input
              value={data.receiptAmount}
              onChange={(event) => update('receiptAmount', event.target.value)}
            />
          </label>
        </fieldset>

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
