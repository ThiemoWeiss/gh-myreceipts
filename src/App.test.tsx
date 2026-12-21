import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'

vi.mock('./pdf', () => ({
  createReimbursementPdf: vi.fn().mockResolvedValue(
    new Uint8Array([37, 80, 68, 70, 45, 49]),
  ),
}))

beforeEach(() => {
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

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })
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
  expect(screen.getAllByText('Beleg 1').length).toBeGreaterThan(0)
})

test('does not offer an office already used by another open request', () => {
  cleanup()
  render(<App />)
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH FLB' } })
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  const officeSelect = screen.getByLabelText('Abrechnungsstelle') as HTMLSelectElement
  expect(Array.from(officeSelect.options).some((option) => option.value === 'GH FLB')).toBe(false)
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
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
  expect((screen.getByLabelText('E-Mail-Adresse') as HTMLInputElement).value).toBe('erika@example.test')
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
