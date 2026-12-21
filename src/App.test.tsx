import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { savePreferences } from './preferencesStore'
import { createReimbursementPdf } from './pdf'

vi.mock('./pdf', () => ({
  createReimbursementPdf: vi.fn().mockResolvedValue(
    new Uint8Array([37, 80, 68, 70, 45, 49]),
  ),
}))

beforeEach(() => {
  vi.clearAllMocks()
  window.history.replaceState(null, '', window.location.pathname)
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true,
    arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(32)),
  }))
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => 'blob:reimbursement-preview'),
    revokeObjectURL: vi.fn(),
  })

})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('warns about unreadable preferences and prevents overwriting them', () => {
  localStorage.setItem('gh-myreceipts.preferences.v1', '{invalid')
  render(<App />)
  expect(screen.getByRole('alert').textContent).toContain('Vorgaben')
  fireEvent.click(screen.getByRole('button', { name: 'Konfiguration' }))
  expect(screen.getByLabelText('Vorgabe Name, Vorname').matches(':disabled')).toBe(true)
  expect(localStorage.getItem('gh-myreceipts.preferences.v1')).toBe('{invalid')
})

test('reports preference save failures without applying unsaved values', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Konfiguration' }))
  const setItem = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === 'gh-myreceipts.preferences.v1') throw new Error('Storage unavailable')
    return setItem.call(this, key, value)
  })
  fireEvent.change(screen.getByLabelText('Vorgabe Name, Vorname'), { target: { value: 'Erika Muster' } })
  expect(screen.getByRole('alert').textContent).toContain('gespeichert')
  expect((screen.getByLabelText('Vorgabe Name, Vorname') as HTMLInputElement).value).toBe('')
})

test('shows the reimbursement form', () => {
  cleanup()
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  expect(screen.getByRole('heading', { name: 'GH MyReceipts' })).toBeTruthy()
  expect(screen.getByLabelText('Name, Vorname')).toBeTruthy()
  expect(screen.getByLabelText('E-Mail-Adresse')).toBeTruthy()
  expect(screen.getByLabelText('IBAN')).toBeTruthy()
  expect(screen.getByLabelText('Abrechnungsstelle')).toBeTruthy()
  expect(screen.getByLabelText('Belegnummer')).toBeTruthy()
  expect(screen.getByLabelText('Datum')).toBeTruthy()
  expect(screen.getByLabelText('Beschreibung')).toBeTruthy()
  expect(screen.getByLabelText('Betrag')).toBeTruthy()
  expect(screen.getByRole('checkbox', { name: 'Spende - Verzicht auf Erstattung' })).toBeTruthy()
})

test('shows the generated PDF in a preview and offers a download', async () => {
  cleanup()
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Erika Muster' } })
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH FLB' } })
  fireEvent.change(screen.getByLabelText('Belegnummer'), { target: { value: '1' } })
  fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '21.12.2026' } })
  fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Testmaterial' } })
  fireEvent.change(screen.getByLabelText('Betrag'), { target: { value: '12,34' } })
  fireEvent.change(screen.getByLabelText('IBAN'), { target: { value: 'DE02123456789012345678' } })
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))

  await waitFor(() => {
    expect(screen.getByTitle('PDF-Vorschau')).toBeTruthy()
  })
  expect(screen.getByRole('link', { name: 'PDF herunterladen' })).toBeTruthy()
})

test('creates a second open request and manages its receipts', () => {
  cleanup()
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  expect(screen.getAllByRole('button', { name: 'Bitte Abrechnungsstelle wählen' }).length).toBeGreaterThan(0)
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH FLB' } })
  expect(screen.getAllByRole('button', { name: 'GH FLB' }).length).toBeGreaterThan(0)
  expect(screen.getByRole('heading', { name: 'Offene Anträge' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  expect(screen.getByRole('button', { name: /Beleg 1.*0,00/ })).toBeTruthy()
})

test('does not offer an office already used by another open request', () => {
  cleanup()
  render(<App />)
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH FLB' } })
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  const officeSelect = screen.getByLabelText('Abrechnungsstelle') as HTMLSelectElement
  expect(Array.from(officeSelect.options).some((option) => option.value === 'GH FLB')).toBe(false)
})

test('applies saved preferences to new requests without duplicating offices', () => {
  savePreferences({
    applicantName: 'Erika Muster', email: 'erika@example.test', iban: '',
    donationWaiver: true, billingOffice: 'GH AA',
  })
  render(<App />)
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
  expect((screen.getByLabelText('Abrechnungsstelle') as HTMLSelectElement).value).toBe('GH AA')

  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  const office = screen.getByLabelText('Abrechnungsstelle') as HTMLSelectElement
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
  expect((screen.getByLabelText('E-Mail-Adresse') as HTMLInputElement).value).toBe('erika@example.test')
  expect((screen.getByRole('checkbox', { name: 'Spende - Verzicht auf Erstattung' }) as HTMLInputElement).checked).toBe(true)
  expect(office.value).toBe('')
  expect(Array.from(office.options).some((option) => option.value === 'GH AA')).toBe(false)
  expect(screen.getByRole('status').textContent).toContain('Abrechnungsstelle')

  fireEvent.click(screen.getByRole('button', { name: 'GH AA' }))
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH DON' } })
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  expect((screen.getByLabelText('Abrechnungsstelle') as HTMLSelectElement).value).toBe('GH AA')
  expect(screen.queryByRole('status')).toBeNull()
})

test('clears a conflicting office and explains the conflict when applying preferences', () => {
  render(<App />)
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH AA' } })
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH DON' } })
  fireEvent.click(screen.getByRole('button', { name: 'Konfiguration' }))
  fireEvent.change(screen.getByLabelText('Vorgabe Name, Vorname'), { target: { value: 'Erika Muster' } })
  fireEvent.change(screen.getByLabelText('Vorgabe Abrechnungsstelle'), { target: { value: 'GH AA' } })
  fireEvent.click(screen.getAllByRole('checkbox', { name: 'Vorgabe übernehmen' })[1])
  fireEvent.click(screen.getByRole('button', { name: 'Vorgaben übernehmen' }))
  expect(screen.getByRole('status').textContent).toContain('Abrechnungsstelle')
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zum Antrag' }))
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
  expect((screen.getByLabelText('Abrechnungsstelle') as HTMLSelectElement).value).toBe('')
  expect(screen.getByRole('button', { name: 'GH AA' })).toBeTruthy()
})

test('reports missing applicant name separately', () => {
  cleanup()
  render(<App />)
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH FLB' } })
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Belegnummer'), { target: { value: '1' } })
  fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '21.12.2026' } })
  fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Testmaterial' } })
  fireEvent.change(screen.getByLabelText('Betrag'), { target: { value: '12,34' } })
  fireEvent.change(screen.getByLabelText('IBAN'), { target: { value: 'DE02123456789012345678' } })
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  expect(screen.getByRole('alert').textContent).toBe('Name und Vorname sind erforderlich.')
})

test('reports missing billing office separately', () => {
  cleanup()
  render(<App />)
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Erika Muster' } })
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Belegnummer'), { target: { value: '1' } })
  fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '21.12.2026' } })
  fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Testmaterial' } })
  fireEvent.change(screen.getByLabelText('Betrag'), { target: { value: '12,34' } })
  fireEvent.change(screen.getByLabelText('IBAN'), { target: { value: 'DE02123456789012345678' } })
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  expect(screen.getByRole('alert').textContent).toBe('Abrechnungsstelle ist erforderlich.')
})

test('reports missing name and billing office separately in one attempt', () => {
  cleanup()
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  expect(screen.getByRole('alert').textContent).toBe(
    'Name und Vorname sind erforderlich. Abrechnungsstelle ist erforderlich.',
  )
})

test('shows and applies applicant preferences to selected open requests', () => {
  cleanup()
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Konfiguration' }))
  fireEvent.change(screen.getByLabelText('Vorgabe Name, Vorname'), {
    target: { value: 'Erika Muster' },
  })

  fireEvent.change(screen.getByLabelText('Vorgabe E-Mail-Adresse'), {
    target: { value: 'erika@example.test' },
  })
  fireEvent.change(screen.getByLabelText('Vorgabe IBAN'), {
    target: { value: 'DE02123456789012345678' },
  })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Vorgabe übernehmen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Vorgaben übernehmen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zum Antrag' }))
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
  expect((screen.getByLabelText('E-Mail-Adresse') as HTMLInputElement).value).toBe('erika@example.test')
})

test('invalidates an existing PDF preview after applying preferences', async () => {
  render(<App />)
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Erika Muster' } })
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH FLB' } })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Spende - Verzicht auf Erstattung' }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '21.12.2026' } })
  fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Testmaterial' } })
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(screen.getByTitle('PDF-Vorschau')).toBeTruthy())

  fireEvent.click(screen.getByRole('button', { name: 'Konfiguration' }))
  fireEvent.change(screen.getByLabelText('Vorgabe Name, Vorname'), { target: { value: 'Max Muster' } })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Vorgabe übernehmen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Vorgaben übernehmen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zum Antrag' }))
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Max Muster')
  expect(screen.queryByTitle('PDF-Vorschau')).toBeNull()
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:reimbursement-preview')
})

test('does not show a PDF generated from data changed during generation', async () => {
  let resolvePdf: (pdf: Uint8Array) => void = () => {}
  vi.mocked(createReimbursementPdf).mockImplementationOnce(() => new Promise((resolve) => {
    resolvePdf = resolve
  }))
  render(<App />)
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Erika Muster' } })
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH FLB' } })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Spende - Verzicht auf Erstattung' }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '21.12.2026' } })
  fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Testmaterial' } })
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())

  fireEvent.click(screen.getByRole('button', { name: 'Konfiguration' }))
  fireEvent.change(screen.getByLabelText('Vorgabe Name, Vorname'), { target: { value: 'Max Muster' } })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Vorgabe übernehmen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Vorgaben übernehmen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zum Antrag' }))
  await act(async () => resolvePdf(new Uint8Array([37, 80, 68, 70])))
  expect(screen.queryByTitle('PDF-Vorschau')).toBeNull()
  expect(URL.createObjectURL).not.toHaveBeenCalled()
})

test('opens configuration on a separate page and returns to the request', () => {
  cleanup()
  render(<App />)
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Erika Muster' } })
  fireEvent.click(screen.getByRole('button', { name: 'Konfiguration' }))
  expect(screen.getByRole('heading', { name: 'Konfiguration und Vorgaben' })).toBeTruthy()
  expect(screen.queryByLabelText('Name, Vorname')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zum Antrag' }))
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
})

test('expands one receipt at a time and allows deleting a compact receipt', () => {
  cleanup()
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Testmaterial' } })
  fireEvent.change(screen.getByLabelText('Betrag'), { target: { value: '12,34' } })
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  const first = screen.getByRole('button', { name: /Beleg 1.*Testmaterial.*12,34/ })
  expect(first.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(first)
  expect(screen.getByRole('button', { name: /Beleg 2.*0,00/ }).getAttribute('aria-expanded')).toBe('false')
  expect((screen.getByLabelText('Beschreibung') as HTMLInputElement).value).toBe('Testmaterial')
  fireEvent.click(screen.getByRole('button', { name: /Beleg 1.*Testmaterial.*12,34/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg 1 löschen' }))
  expect(screen.queryByText('Testmaterial')).toBeNull()
})

test('shows the receipt number without a redundant prefix in the compact row', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Belegnummer'), { target: { value: '42' } })
  fireEvent.click(screen.getByRole('button', { name: /Beleg 42/ }))
  expect(screen.queryByText('Beleg 1')).toBeNull()
  expect(screen.getByText('42')).toBeTruthy()
})

test('collapses a receipt without a separate finish button and keeps edits', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Testmaterial' } })
  expect(screen.queryByRole('button', { name: 'Fertig' })).toBeNull()
  const receipt = screen.getByRole('button', { name: /Beleg 1.*Testmaterial/ })
  fireEvent.click(receipt)
  expect(screen.queryByLabelText('Beschreibung')).toBeNull()
  fireEvent.click(receipt)
  expect((screen.getByLabelText('Beschreibung') as HTMLInputElement).value).toBe('Testmaterial')
})

test('restores saved receipts in compact form', () => {
  cleanup()
  const { unmount } = render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Testmaterial' } })
  unmount()
  render(<App />)
  expect(screen.getByRole('button', { name: /Beleg 1.*Testmaterial/ }).getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByLabelText('Beschreibung')).toBeNull()
})

test('follows browser history between the request and configuration', () => {
  cleanup()
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Konfiguration' }))
  window.history.replaceState(null, '', window.location.pathname)
  fireEvent.popState(window)
  expect(screen.getByLabelText('Name, Vorname')).toBeTruthy()
  window.history.replaceState(null, '', '#konfiguration')
  fireEvent.popState(window)
  expect(screen.getByRole('heading', { name: 'Konfiguration und Vorgaben' })).toBeTruthy()
})

test('collapses and expands applicant details without losing values', () => {
  cleanup()
  render(<App />)
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Erika Muster' } })
  const toggle = screen.getByRole('button', { name: 'Antragsdaten' })
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByLabelText('Name, Vorname')).toBeNull()
  fireEvent.click(toggle)
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
})

test('switches the PDF preview with the selected open request', async () => {
  cleanup()
  render(<App />)
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH FLB' } })
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Erika Muster' } })
  fireEvent.change(screen.getByLabelText('Belegnummer'), { target: { value: '1' } })
  fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '21.12.2026' } })
  fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Testmaterial' } })
  fireEvent.change(screen.getByLabelText('Betrag'), { target: { value: '12,34' } })
  fireEvent.change(screen.getByLabelText('IBAN'), { target: { value: 'DE02123456789012345678' } })
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(screen.getByTitle('PDF-Vorschau')).toBeTruthy())

  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  expect(screen.queryByTitle('PDF-Vorschau')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'GH FLB' }))
  expect(screen.getByTitle('PDF-Vorschau')).toBeTruthy()
})
