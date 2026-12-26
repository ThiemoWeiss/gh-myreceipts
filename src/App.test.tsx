import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from './App'
import { SignatureSettings } from './SignatureSettings'
import { createDefaultPreferences, loadPreferences, savePreferences } from './preferencesStore'
import { createReimbursementPdf, validateSignature } from './pdf'
import { billingOffices, createOpenRequest, loadRequests, saveRequests } from './requestStore'
import { serializeBackup } from './backup'
import { currentDateExample } from './dateFormat'

vi.mock('./pdf', () => ({
  validateSignature: vi.fn().mockResolvedValue(undefined),
  createReimbursementPdf: vi.fn().mockResolvedValue(
    new Uint8Array([37, 80, 68, 70, 45, 49]),
  ),
}))

beforeEach(() => {
  vi.clearAllMocks()
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.setAttribute('open', '') } },
    close: { configurable: true, value(this: HTMLDialogElement) {
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    } },
  })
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
  delete document.documentElement.dataset.appearance
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
})

function navigate(page: 'Offene Anträge' | 'Eingereichte Anträge' | 'Einstellungen' | 'Datensicherung' | 'Hilfe') {
  fireEvent.click(screen.getByRole('button', { name: 'Menü' }))
  fireEvent.click(screen.getByRole('button', { name: page }))
}

test('opens the in-app user guide in collapsible sections and preserves request data', () => {
  render(<App />)
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Testperson' } })
  navigate('Hilfe')
  expect(screen.getByRole('heading', { name: 'Hilfe', level: 1 })).toBeTruthy()
  expect(window.location.hash).toBe('#hilfe')
  expect(screen.queryByLabelText('Name, Vorname')).toBeNull()
  for (const title of ['Erste Schritte', 'Offene Anträge und Belege', 'Einreichen und Zurückziehen',
    'Einstellungen', 'Datensicherung', 'Zum Startbildschirm hinzufügen']) {
    const summary = screen.getByText(title, { selector: 'summary' })
    expect((summary.parentElement as HTMLDetailsElement).open).toBe(false)
  }
  const gettingStarted = screen.getByText('Erste Schritte', { selector: 'summary' })
  fireEvent.click(gettingStarted)
  expect(within(gettingStarted.parentElement!).getByText(/Mit dieser App kannst du Auslagen für das Gospelhouse als Spende registrieren oder dir erstatten lassen/)).toBeTruthy()
  expect(within(gettingStarted.parentElement!).getByText(/Reiche die Belege für deine Auslagen zusammen mit dem Antrag ein/)).toBeTruthy()
  expect(within(gettingStarted.parentElement!).getByText(/Die App sieht grundsätzlich höchstens einen offenen Antrag pro Abrechnungsstelle vor/)).toBeTruthy()
  const backup = screen.getByText('Datensicherung', { selector: 'summary' })
  fireEvent.click(backup)
  expect((backup.parentElement as HTMLDetailsElement).open).toBe(true)
  expect(within(backup.parentElement!).getByText(/Datei enthält persönliche Daten und IBANs/)).toBeTruthy()
  expect(within(backup.parentElement!).getByText('unverschlüsselt').tagName).toBe('STRONG')
  expect(screen.queryByText('Development')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Menü' }))
  expect(screen.getByRole('button', { name: 'Hilfe' }).getAttribute('aria-current')).toBe('page')
  fireEvent.click(screen.getByRole('button', { name: 'Offene Anträge' }))
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Testperson')
})

test('loads help by its link and restores it with browser navigation', () => {
  window.history.replaceState(null, '', '#hilfe')
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Hilfe', level: 1 })).toBeTruthy()
  navigate('Datensicherung')
  expect(screen.getByRole('heading', { name: 'Datensicherung', level: 1 })).toBeTruthy()
  window.history.replaceState(null, '', '#hilfe')
  fireEvent.popState(window)
  expect(screen.getByRole('heading', { name: 'Hilfe', level: 1 })).toBeTruthy()
  expect(screen.queryByLabelText('Sicherungsdatei auswählen')).toBeNull()
})

test('keeps help accessible if stored request data cannot be read', () => {
  localStorage.setItem('gh-myreceipts.open-requests.v1', '{invalid')
  render(<App />)
  navigate('Hilfe')
  expect(screen.getByRole('heading', { name: 'Hilfe', level: 1 })).toBeTruthy()
  expect(screen.getByText('Datensicherung', { selector: 'summary' })).toBeTruthy()
  expect(screen.getByRole('alert').textContent).toContain('Anträge konnten nicht gelesen werden')
})

test('does not open a pending PDF preview after navigating to help', async () => {
  let resolvePdf: (pdf: Uint8Array) => void = () => {}
  vi.mocked(createReimbursementPdf).mockImplementationOnce(() => new Promise((resolve) => {
    resolvePdf = resolve
  }))
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  navigate('Hilfe')
  await act(async () => resolvePdf(new Uint8Array([37, 80, 68, 70])))
  expect(screen.queryByRole('dialog', { name: 'PDF-Vorschau' })).toBeNull()
  expect(screen.getByRole('heading', { name: 'Hilfe', level: 1 })).toBeTruthy()
})

function setupReceiptSuggestions(description = '') {
  const receipt = (id: string, text: string) => ({
    id, number: '1', date: '21.12.2026', description: text, amount: '1,00',
  })
  saveRequests([
    { ...createOpenRequest(), billingOffice: 'GH AA', receipts: [receipt('open', description)] },
    { ...createOpenRequest(), status: 'submitted', billingOffice: 'GH DON', applicantName: 'Historisch', receipts: [
      receipt('first', 'Material'), receipt('second', 'Büromaterial'), receipt('duplicate', 'MATERIAL'),
      receipt('empty', '  '),
    ] },
    { ...createOpenRequest(), receipts: [receipt('draft', 'Nur Entwurf')] },
  ])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /^Beleg 1 21\.12\.2026 / }))
  return screen.getByLabelText('Beschreibung') as HTMLInputElement
}

test('offers unique submitted descriptions on focus and filters prefixes case-insensitively', async () => {
  const input = setupReceiptSuggestions()
  fireEvent.focus(input)
  expect(within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Material', 'Büromaterial'])
  fireEvent.change(input, { target: { value: 'mAt' } })
  expect(within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Material'])
  fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: 'Material' }))
  expect(input.value).toBe('Material')
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(loadRequests()[0].receipts[0].description).toBe('Material')
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Testperson' } })
  fireEvent.click(screen.getByRole('switch', { name: 'Spende - Verzicht auf Erstattung' }))
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  expect(vi.mocked(createReimbursementPdf).mock.calls[0][1].receipts[0].description).toBe('Material')
})

test('filters existing text on focus and supports case-insensitive substring matching', () => {
  savePreferences({ ...createDefaultPreferences(), receiptSuggestionMatch: 'contains' })
  const input = setupReceiptSuggestions('mAt')
  fireEvent.focus(input)
  expect(within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Material', 'Büromaterial'])
  fireEvent.change(input, { target: { value: 'BÜRO' } })
  expect(within(screen.getByRole('listbox')).getAllByRole('option').map((option) => option.textContent)).toEqual(['Büromaterial'])
  fireEvent.change(input, { target: { value: 'kein Treffer' } })
  expect(screen.queryByRole('listbox')).toBeNull()
})

test('supports keyboard selection and dismissal of suggestions', () => {
  const input = setupReceiptSuggestions()
  fireEvent.focus(input)
  fireEvent.keyDown(input, { key: 'ArrowDown' })
  fireEvent.keyDown(input, { key: 'ArrowDown' })
  fireEvent.keyDown(input, { key: 'Enter' })
  expect(input.value).toBe('Büromaterial')
  expect(screen.queryByRole('listbox')).toBeNull()
  fireEvent.click(input)
  fireEvent.keyDown(input, { key: 'Escape' })
  expect(screen.queryByRole('listbox')).toBeNull()
})

test('persists suggestion settings and disables matching controls and suggestions', () => {
  const input = setupReceiptSuggestions()
  fireEvent.focus(input)
  expect(screen.getByRole('listbox')).toBeTruthy()
  navigate('Einstellungen')
  fireEvent.change(screen.getByLabelText('Belegtexte suchen'), { target: { value: 'contains' } })
  fireEvent.click(screen.getByRole('switch', { name: 'Belegtexte vorschlagen' }))
  expect((screen.getByLabelText('Belegtexte suchen') as HTMLSelectElement).disabled).toBe(true)
  expect(loadPreferences()).toMatchObject({ receiptSuggestions: false, receiptSuggestionMatch: 'contains' })
  navigate('Offene Anträge')
  fireEvent.click(screen.getByRole('button', { name: /^Beleg 1 21\.12\.2026 / }))
  fireEvent.focus(screen.getByLabelText('Beschreibung'))
  expect(screen.queryByRole('listbox')).toBeNull()
})

test('does not show suggestions when saved settings cannot be read', () => {
  localStorage.setItem('gh-myreceipts.preferences.v1', '{invalid')
  const input = setupReceiptSuggestions()
  fireEvent.focus(input)
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(screen.getByRole('alert').textContent).toContain('Vorgaben konnten nicht gelesen werden')
})

test('closes suggestions on blur without changing the receipt text', () => {
  const input = setupReceiptSuggestions('Mat')
  fireEvent.focus(input)
  expect(screen.getByRole('listbox')).toBeTruthy()
  fireEvent.blur(input)
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(input.value).toBe('Mat')
})

test('removes withdrawn requests from suggestion sources', () => {
  const input = setupReceiptSuggestions()
  fireEvent.focus(input)
  expect(screen.getByRole('listbox')).toBeTruthy()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  navigate('Eingereichte Anträge')
  fireEvent.click(screen.getByText('GH DON (1)'))
  fireEvent.click(screen.getByRole('button', { name: 'Historisch' }))
  fireEvent.click(screen.getByRole('button', { name: 'Antrag zurückziehen' }))
  fireEvent.click(screen.getByRole('button', { name: 'GH AA' }))
  fireEvent.click(screen.getByRole('button', { name: /^Beleg 1 21\.12\.2026 / }))
  fireEvent.focus(screen.getByLabelText('Beschreibung'))
  expect(screen.queryByRole('listbox')).toBeNull()
})

test('uses current submission settings for an existing open request preview and submission', async () => {
  const signature = { jpeg: '/9j/2Q==', offsetX: 2, offsetY: -1, scale: 80 }
  savePreferences({ ...createDefaultPreferences(), automaticSignatureDate: false, includeSignature: true, signature })
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    automaticSignatureDate: true, includeSignature: false,
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  const dialog = await screen.findByRole('dialog', { name: 'PDF-Vorschau' })
  expect(vi.mocked(createReimbursementPdf).mock.calls[0][1]).toMatchObject({ signatureDate: '', signature })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Vorschau schließen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(loadRequests()[0].submittedPdf).not.toBeNull())
  expect(loadRequests()[0]).toMatchObject({ automaticSignatureDate: false, includeSignature: true, signature })
  expect(vi.mocked(createReimbursementPdf).mock.calls[1][1]).toMatchObject({ signatureDate: '', signature })
})

test('uses current settings instead of stored per-request signature options when submitting', async () => {
  const signature = { jpeg: '/9j/2Q==', offsetX: 2, offsetY: -1, scale: 80 }
  savePreferences({ ...createDefaultPreferences(), automaticSignatureDate: false, includeSignature: true, signature })
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    automaticSignatureDate: true, includeSignature: false,
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(loadRequests()[0].submittedPdf).not.toBeNull())
  expect(loadRequests()[0]).toMatchObject({ automaticSignatureDate: false, includeSignature: true, signature })
  expect(vi.mocked(createReimbursementPdf).mock.calls[0][1]).toMatchObject({ signatureDate: '', signature })
})

test('does not preview or submit with fallback settings when preferences are unreadable', () => {
  localStorage.setItem('gh-myreceipts.preferences.v1', '{invalid')
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  expect(createReimbursementPdf).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  expect(loadRequests()[0].status).toBe('open')
  expect(screen.getAllByRole('alert').some((alert) =>
    alert.textContent?.includes('Einreichungseinstellungen'))).toBe(true)
})

test('withdrawal removes the submission date and signature and resubmits without an old-date prompt', async () => {
  const signature = { jpeg: '/9j/2Q==', offsetX: 2, offsetY: -1, scale: 80 }
  savePreferences({ ...createDefaultPreferences(), signature })
  saveRequests([{
    ...createOpenRequest(), status: 'submitted', submittedPdf: 'JVBERi0x', submittedDate: '2025-01-02',
    billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    signature, signatureDate: '2025-01-02', signatureIncluded: true, includeSignature: true,
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }])
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  render(<App />)
  navigate('Eingereichte Anträge')
  fireEvent.click(screen.getByText('GH AA (1)'))
  fireEvent.click(screen.getByRole('button', { name: 'Test' }))
  fireEvent.click(screen.getByRole('button', { name: 'Antrag zurückziehen' }))
  expect(loadRequests()[0]).toMatchObject({
    status: 'open', submittedPdf: null, submittedDate: null,
    signatureDate: null, signature: null, signatureIncluded: null,
  })
  expect(loadPreferences().signature).toEqual(signature)
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(loadRequests()[0].submittedPdf).not.toBeNull())
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(loadRequests()[0].signatureDate).toBe(currentDateExample('iso'))
})

test('requires a PDF preview to be closed before continuing with the form', async () => {
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  const dialog = await screen.findByRole('dialog', { name: 'PDF-Vorschau' })
  expect(dialog.hasAttribute('open')).toBe(true)
  expect(within(dialog).getByTitle('PDF-Vorschau')).toBeTruthy()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Vorschau schließen' }))
  expect(screen.queryByRole('dialog', { name: 'PDF-Vorschau' })).toBeNull()
  expect(screen.getByLabelText('Name, Vorname')).toBeTruthy()
})

test.each(['cancel', 'keydown'] as const)('closes the preview on %s and releases its temporary PDF', async (eventType) => {
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  const dialog = await screen.findByRole('dialog', { name: 'PDF-Vorschau' })
  if (eventType === 'cancel') fireEvent(dialog, new Event('cancel', { cancelable: true }))
  else fireEvent.keyDown(within(dialog).getByRole('button', { name: 'Vorschau schließen' }), { key: 'Escape' })
  expect(screen.queryByRole('dialog', { name: 'PDF-Vorschau' })).toBeNull()
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:reimbursement-preview')
})

test('shows backup as a separate menu page without a return button in settings', () => {
  render(<App />)
  navigate('Einstellungen')
  expect(screen.queryByRole('button', { name: 'Zurück zum Antrag' })).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Datensicherung' })).toBeNull()
  navigate('Datensicherung')
  expect(screen.getByRole('heading', { name: 'Datensicherung', level: 1 })).toBeTruthy()
  expect(screen.getByLabelText('Sicherungsdatei auswählen')).toBeTruthy()
  expect(screen.queryByLabelText('Vorgabe Name, Vorname')).toBeNull()
  navigate('Offene Anträge')
  expect(screen.getByLabelText('Name, Vorname')).toBeTruthy()
})

test('saves the current open request as defaults only after confirmation', () => {
  const preferences = {
    ...createDefaultPreferences(), applicantName: 'Alt', email: 'alt@example.test', iban: 'alt',
    billingOffice: 'GH DON', donationWaiver: true, appearance: 'dark' as const, dateFormat: 'iso' as const,
  }
  const first = { ...createOpenRequest(), applicantName: 'Testperson', email: '', iban: '', billingOffice: 'GH AA' }
  const second = { ...createOpenRequest(), applicantName: 'Andere Person', billingOffice: 'GH DON' }
  savePreferences(preferences)
  saveRequests([first, second])
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  render(<App />)
  const save = screen.getByRole('button', { name: 'Antragsdaten als Vorgaben speichern' })
  expect(save.getAttribute('title')).toBe('Antragsdaten als Vorgaben speichern')
  expect(save.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
  fireEvent.click(save)
  expect(loadPreferences()).toEqual(preferences)
  expect(loadRequests()).toEqual([first, second])
  fireEvent.click(save)
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(loadPreferences()).toEqual({
    ...preferences, applicantName: 'Testperson', email: '', iban: '', billingOffice: 'GH AA', donationWaiver: false,
  })
  expect(loadRequests()).toEqual([first, second])
  expect(screen.getByRole('status').textContent).toContain('Vorgaben gespeichert')
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  const dialog = screen.getByRole('dialog', { name: 'Abrechnungsstelle wählen' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'GH FLB' }))
  expect(loadRequests()[2]).toMatchObject({
    applicantName: 'Testperson', email: '', iban: '', billingOffice: 'GH FLB', donationWaiver: false,
  })
})

test('can save defaults from a submitted request without modifying it or its PDF', () => {
  const submitted = {
    ...createOpenRequest(), status: 'submitted' as const, submittedPdf: 'JVBERi0x',
    applicantName: 'Testperson', billingOffice: 'GH AA', donationWaiver: true,
  }
  saveRequests([submitted])
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  render(<App />)
  navigate('Eingereichte Anträge')
  fireEvent.click(screen.getByText('GH AA (1)'))
  fireEvent.click(screen.getByRole('button', { name: 'Testperson' }))
  fireEvent.click(screen.getByRole('button', { name: 'Antragsdaten als Vorgaben speichern' }))
  expect(loadPreferences()).toMatchObject({
    applicantName: 'Testperson', billingOffice: 'GH AA', donationWaiver: true,
  })
  expect(loadRequests()).toEqual([submitted])
})

test('does not overwrite defaults changed in another tab when saving request data', () => {
  saveRequests([{ ...createOpenRequest(), applicantName: 'Testperson', billingOffice: 'GH AA' }])
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  render(<App />)
  const updated = { ...createDefaultPreferences(), applicantName: 'Andere Vorgabe' }
  savePreferences(updated)
  fireEvent.click(screen.getByRole('button', { name: 'Antragsdaten als Vorgaben speichern' }))
  expect(screen.getByRole('alert').textContent).toContain('zwischenzeitlich geändert')
  expect(screen.queryByRole('status')).toBeNull()
  expect(loadPreferences()).toEqual(updated)
})

test('reports a storage failure when saving request data as defaults', () => {
  saveRequests([{ ...createOpenRequest(), applicantName: 'Testperson', billingOffice: 'GH AA' }])
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  render(<App />)
  const setItem = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === 'gh-myreceipts.preferences.v1') throw new Error('Storage unavailable')
    return setItem.call(this, key, value)
  })
  fireEvent.click(screen.getByRole('button', { name: 'Antragsdaten als Vorgaben speichern' }))
  expect(screen.getByRole('alert').textContent).toContain('nicht gespeichert')
  expect(screen.queryByRole('status')).toBeNull()
  expect((screen.getByRole('button', { name: 'Antragsdaten als Vorgaben speichern' }) as HTMLButtonElement).disabled).toBe(true)
  expect(loadPreferences()).toEqual(createDefaultPreferences())
})

test('uses the same accessible PDF icon for previews of open and submitted requests', () => {
  saveRequests([
    { ...createOpenRequest(), billingOffice: 'GH AA' },
    { ...createOpenRequest(), status: 'submitted', submittedPdf: 'JVBERi0x', billingOffice: 'GH DON', applicantName: 'Test' },
  ])
  render(<App />)
  const open = screen.getByRole('button', { name: 'PDF erzeugen' })
  expect(open.getAttribute('title')).toBe('PDF erzeugen')
  const icon = open.querySelector('svg')
  expect(icon?.getAttribute('aria-hidden')).toBe('true')
  expect(icon?.textContent).toBe('PDF')

  navigate('Eingereichte Anträge')
  fireEvent.click(screen.getByText('GH DON (1)'))
  fireEvent.click(screen.getByRole('button', { name: 'Test' }))
  const submitted = screen.getByRole('button', { name: 'Eingereichtes PDF anzeigen' })
  expect(submitted.getAttribute('title')).toBe('Eingereichtes PDF anzeigen')
  expect(submitted.querySelector('svg')?.outerHTML).toBe(icon?.outerHTML)
})

test('navigates through an accessible menu with disabled placeholders', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Offene Anträge' })).toBeTruthy()
  expect(screen.queryByText('GH MyReceipts')).toBeNull()
  expect(screen.queryByText(/^Status:/)).toBeNull()
  expect(screen.queryByText(/^Unterschriftsdatum:/)).toBeNull()
  expect(screen.queryByRole('tab')).toBeNull()
  const menu = screen.getByRole('button', { name: 'Menü' })
  expect(menu.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(menu)
  expect(menu.getAttribute('aria-expanded')).toBe('true')
  for (const label of ['Kontakt', 'Impressum', 'Über']) {
    expect((screen.getByRole('button', { name: label }) as HTMLButtonElement).disabled).toBe(true)
  }
  fireEvent.click(screen.getByRole('button', { name: 'Eingereichte Anträge' }))
  expect(screen.getByRole('heading', { name: 'Eingereichte Anträge' })).toBeTruthy()
  expect(menu.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(menu)
  fireEvent.click(screen.getByRole('button', { name: 'Einstellungen' }))
  expect(screen.getByRole('heading', { name: 'Einstellungen' })).toBeTruthy()
})

test('deletes the intended open request only after confirmation', () => {
  const first = { ...createOpenRequest(), billingOffice: 'GH AA' }
  const second = { ...createOpenRequest(), billingOffice: 'GH DON' }
  saveRequests([first, second])
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  render(<App />)
  const deleteSecond = screen.getByRole('button', { name: 'Antrag GH DON löschen' })
  expect(deleteSecond.querySelector('svg')).toBeTruthy()
  expect(deleteSecond.parentElement?.contains(screen.getByRole('button', { name: 'GH DON' }))).toBe(true)
  fireEvent.click(deleteSecond)
  expect(loadRequests()).toHaveLength(2)
  fireEvent.click(deleteSecond)
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(loadRequests().map((request) => request.id)).toEqual([first.id])
})

test('formats both IBAN fields and checks the IBAN on submission without altering old data', async () => {
  const request = {
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test',
    iban: 'old-value',
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }
  saveRequests([request])
  render(<App />)
  const iban = screen.getByLabelText('IBAN') as HTMLInputElement
  expect(iban.value).toBe('old-value')
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  expect(screen.getByRole('alert').textContent).toMatch(/IBAN.*gültig/i)
  expect(loadRequests()[0].iban).toBe('old-value')
  fireEvent.change(iban, { target: { value: 'DE37000000000000000000' } })
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  expect(screen.getByRole('alert').textContent).toMatch(/IBAN.*gültig/i)
  expect(loadRequests()[0].status).toBe('open')
  fireEvent.change(iban, { target: { value: 'de36000000000000000000' } })
  expect(iban.value).toBe('DE36 0000 0000 0000 0000 00')
  navigate('Einstellungen')
  const defaultIban = screen.getByLabelText('Vorgabe IBAN') as HTMLInputElement
  fireEvent.change(defaultIban, { target: { value: 'de36000000000000000000' } })
  expect(defaultIban.value).toBe('DE36 0000 0000 0000 0000 00')
  navigate('Offene Anträge')
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(loadRequests()[0].status).toBe('submitted'))
})

test('displays and prints an existing unformatted IBAN without rewriting stored data', async () => {
  const iban = 'de36000000000000000000'
  saveRequests([{
    ...createOpenRequest(), iban, billingOffice: 'GH AA', applicantName: 'Test',
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }])
  savePreferences({ ...createDefaultPreferences(), iban })
  render(<App />)
  expect((screen.getByLabelText('IBAN') as HTMLInputElement).value).toBe('DE36 0000 0000 0000 0000 00')
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  expect(vi.mocked(createReimbursementPdf).mock.calls[0][1].iban).toBe('DE36 0000 0000 0000 0000 00')
  fireEvent.click(await screen.findByRole('button', { name: 'Vorschau schließen' }))
  navigate('Einstellungen')
  expect((screen.getByLabelText('Vorgabe IBAN') as HTMLInputElement).value).toBe('DE36 0000 0000 0000 0000 00')
  expect(loadRequests()[0].iban).toBe(iban)
  expect(loadPreferences().iban).toBe(iban)
})

test('previews and stores the optional applicant signature date on submission', async () => {
  const request = {
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }
  saveRequests([request])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  expect(vi.mocked(createReimbursementPdf).mock.calls[0][1]).toMatchObject({
    signatureDate: currentDateExample('german'),
  })
  fireEvent.click(await screen.findByRole('button', { name: 'Vorschau schließen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(loadRequests()[0].status).toBe('submitted'))
  expect(loadRequests()[0]).toMatchObject({ signatureDate: currentDateExample('iso') })
})

test('disables signature details when signature insertion is off without losing the saved graphic', () => {
  const signature = { jpeg: '/9j/2Q==', offsetX: 2, offsetY: -1, scale: 80 }
  savePreferences({ ...createDefaultPreferences(), signature })
  render(<App />)
  navigate('Einstellungen')

  const insertSignature = screen.getByRole('switch', { name: 'Unterschrift beim Einreichen einfügen' })
  const imageInput = screen.getByLabelText('JPG- oder PNG-Unterschrift auswählen') as HTMLInputElement
  const offset = screen.getByLabelText('Horizontaler Versatz (mm)') as HTMLInputElement
  const remove = screen.getByRole('button', { name: 'Unterschriftsvorgabe entfernen' }) as HTMLButtonElement
  expect(imageInput.disabled).toBe(true)
  expect(offset.disabled).toBe(true)
  expect(remove.disabled).toBe(true)

  fireEvent.click(insertSignature)
  expect(imageInput.disabled).toBe(false)
  expect(offset.disabled).toBe(false)
  expect(remove.disabled).toBe(false)
  fireEvent.click(insertSignature)
  expect(imageInput.disabled).toBe(true)
  expect(loadPreferences().signature).toEqual(signature)
})

test('uses switches for immediate settings but checkboxes for staged request selection', () => {
  saveRequests([{ ...createOpenRequest(), billingOffice: 'GH AA' }])
  render(<App />)
  navigate('Einstellungen')

  expect(screen.getByRole('switch', { name: 'Automatische Belegnummerierung' })).toBeTruthy()
  expect(screen.getByRole('checkbox', { name: 'Vorgabe übernehmen' })).toBeTruthy()
  navigate('Datensicherung')
  expect(screen.getByRole('switch', { name: 'Unterschriftsgrafiken in Sicherung aufnehmen' })).toBeTruthy()
})

test('allows enabling signature and choosing whether to include it in a backup', () => {
  render(<App />)
  navigate('Einstellungen')
  expect((screen.getByRole('switch', { name: 'Datum beim Einreichen automatisch einfügen' }) as HTMLInputElement).checked).toBe(true)
  fireEvent.click(screen.getByRole('switch', { name: 'Unterschrift beim Einreichen einfügen' }))
  expect((screen.getByRole('switch', { name: 'Unterschrift beim Einreichen einfügen' }) as HTMLInputElement).checked).toBe(true)
  expect(screen.getByLabelText('JPG- oder PNG-Unterschrift auswählen')).toBeTruthy()
  navigate('Datensicherung')
  expect((screen.getByRole('switch', { name: 'Unterschriftsgrafiken in Sicherung aufnehmen' }) as HTMLInputElement).checked).toBe(false)
})

test.each([
  [{ jpeg: '/9j/2Q==', offsetX: 0, offsetY: 0, scale: 100 }, 'image/jpeg', 'multiply'],
  [{ png: 'iVBORw0KGgo=', offsetX: 0, offsetY: 0, scale: 100 }, 'image/png', ''],
] as const)('shows a locally saved signature in the appropriate format', (signature, mime, blendMode) => {
  savePreferences({ ...createDefaultPreferences(), signature })
  render(<App />)
  navigate('Einstellungen')
  const image = screen.getByLabelText('Vorschau der Unterschriftsposition').querySelector('image')!
  expect(image.getAttribute('href')).toMatch(new RegExp(`^data:${mime};base64,`))
  expect(image.style.mixBlendMode).toBe(blendMode)
})

test('stores a selected PNG without flattening its transparency', async () => {
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAD0lEQVQI12NgYGD4z4AMAA4EAQClO89+AAAAAElFTkSuQmCC'
  class TestImage {
    naturalWidth = 2
    naturalHeight = 2
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    set src(_value: string) { queueMicrotask(() => this.onload?.()) }
  }
  vi.stubGlobal('Image', TestImage)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D)
  const encode = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL')
    .mockReturnValue(`data:image/png;base64,${png}`)
  const onChange = vi.fn()
  render(<SignatureSettings
    signature={{ jpeg: '/9j/2Q==', offsetX: -4, offsetY: 2, scale: 80 }}
    dateExample="" disabled={false} onChange={onChange} />)

  const bytes = Uint8Array.from(atob(png), (character) => character.charCodeAt(0))
  const file = new File([bytes], 'test.png', { type: 'image/png' })
  fireEvent.change(screen.getByLabelText('JPG- oder PNG-Unterschrift auswählen'), {
    target: { files: [file] },
  })

  await waitFor(() => expect(onChange).toHaveBeenCalledWith({
    png, offsetX: -4, offsetY: 2, scale: 80,
  }))
  expect(encode).toHaveBeenCalledWith('image/png', 0.95)
})

test('allows negative signature offsets and prevents native image dragging', () => {
  savePreferences({
    ...createDefaultPreferences(),
    includeSignature: true,
    signature: { jpeg: '/9j/2Q==', offsetX: 0, offsetY: 0, scale: 100 },
  })
  render(<App />)
  navigate('Einstellungen')
  const offset = screen.getByLabelText('Horizontaler Versatz (mm)')
  fireEvent.change(offset, { target: { value: '-4' } })
  fireEvent.blur(offset)
  expect(loadPreferences().signature?.offsetX).toBe(-4)
  const svg = screen.getByLabelText('Vorschau der Unterschriftsposition')
  Object.defineProperty(svg, 'setPointerCapture', { value: vi.fn() })
  const image = svg.querySelector('image')!
  expect(fireEvent.pointerDown(image, { cancelable: true })).toBe(false)
})

test('does not start dragging a signature while settings are disabled', () => {
  const onChange = vi.fn()
  render(<SignatureSettings
    signature={{ jpeg: '/9j/2Q==', offsetX: 0, offsetY: 0, scale: 100 }}
    dateExample="" disabled onChange={onChange} />)
  const svg = screen.getByLabelText('Vorschau der Unterschriftsposition')
  const capture = vi.fn()
  Object.defineProperty(svg, 'setPointerCapture', { value: capture })
  fireEvent.pointerDown(svg.querySelector('image')!)
  expect(capture).not.toHaveBeenCalled()
  expect(onChange).not.toHaveBeenCalled()
})

test('warns before submitting without a missing signature and allows cancellation', async () => {
  savePreferences({ ...createDefaultPreferences(), includeSignature: true })
  const request = {
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    includeSignature: true,
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }
  saveRequests([request])
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  expect(loadRequests()[0].status).toBe('open')
  expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/Unterschrift.*ohne Unterschrift/s))
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(loadRequests()[0].submittedPdf).not.toBeNull())
  expect(loadRequests()[0]).toMatchObject({ signatureIncluded: false })
  expect(screen.getByText('Eingereichtes PDF: ohne Unterschrift')).toBeTruthy()
})

test('allows submission without an unreadable signature after warning', async () => {
  savePreferences({
    ...createDefaultPreferences(), includeSignature: true,
    signature: { jpeg: 'broken', offsetX: 0, offsetY: 0, scale: 100 },
  })
  const request = {
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    includeSignature: true, signature: { jpeg: 'broken', offsetX: 0, offsetY: 0, scale: 100 },
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }
  saveRequests([request])
  vi.mocked(validateSignature).mockRejectedValueOnce(new Error('Invalid JPG'))
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(loadRequests()[0].status).toBe('submitted'))
  expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/Unterschrift.*ohne Unterschrift/s))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  expect(vi.mocked(createReimbursementPdf).mock.calls[0][1].signature).toBeNull()
})

test('records when a selected signature is included in the submitted PDF', async () => {
  const signature = { jpeg: '/9j/2Q==', offsetX: 2, offsetY: -1, scale: 80 }
  savePreferences({ ...createDefaultPreferences(), includeSignature: true, signature })
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    includeSignature: true, signature,
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(loadRequests()[0].submittedPdf).not.toBeNull())
  expect(loadRequests()[0].signatureIncluded).toBe(true)
  expect(vi.mocked(createReimbursementPdf).mock.calls[0][1].signature).toEqual(signature)
  expect(screen.getByText('Eingereichtes PDF: mit Unterschrift')).toBeTruthy()
})

test.each([false, true])('asks whether to update an earlier applicant date: %s', async (update) => {
  const request = {
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    signatureDate: '2025-01-02',
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }
  saveRequests([request])
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(update)
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(loadRequests()[0].status).toBe('submitted'))
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Unterschriftsdatum'))
  expect(loadRequests()[0].signatureDate).toBe(update ? currentDateExample('iso') : '2025-01-02')
})

test('omits the applicant date when the current setting is disabled', async () => {
  savePreferences({ ...createDefaultPreferences(), automaticSignatureDate: false })
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    automaticSignatureDate: false,
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  expect(vi.mocked(createReimbursementPdf).mock.calls[0][1].signatureDate).toBe('')
})

test('opens Einstellungen through the menu and preserves old links', () => {
  render(<App />)
  const menu = screen.getByRole('button', { name: 'Menü' })
  expect(menu.textContent).toBe('')
  expect(menu.querySelector('svg')).toBeTruthy()
  expect(menu.closest('header')).toBeTruthy()
  navigate('Einstellungen')
  expect(screen.getByRole('heading', { name: 'Einstellungen' })).toBeTruthy()
  expect(window.location.hash).toBe('#einstellungen')
  cleanup()
  window.history.replaceState(null, '', '#konfiguration')
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Einstellungen' })).toBeTruthy()
})

test('applies independent section defaults after settings and on startup, but not request switches', () => {
  const { unmount } = render(<App />)
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH AA' } })
  navigate('Einstellungen')
  fireEvent.click(screen.getByRole('switch', { name: 'Antragsdaten standardmäßig aufgeklappt' }))
  fireEvent.click(screen.getByRole('switch', { name: 'Belege standardmäßig aufgeklappt' }))
  navigate('Offene Anträge')
  expect(screen.getByRole('button', { name: 'Antragsdaten' }).getAttribute('aria-expanded')).toBe('false')
  const receipts = screen.getByRole('button', { name: /Belege.*Gesamtbetrag/ })
  expect(receipts.textContent).toMatch(/Belege\s*Gesamtbetrag:/)
  expect(receipts.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(receipts)
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  expect(screen.getByRole('button', { name: /Belege.*Gesamtbetrag/ }).getAttribute('aria-expanded')).toBe('true')
  navigate('Einstellungen')
  window.history.replaceState(null, '', window.location.pathname)
  fireEvent.popState(window)
  expect(screen.getByRole('button', { name: /Belege.*Gesamtbetrag/ }).getAttribute('aria-expanded')).toBe('false')
  unmount()
  render(<App />)
  expect(screen.getByRole('button', { name: /Belege.*Gesamtbetrag/ }).getAttribute('aria-expanded')).toBe('false')
})

test('shows date examples, applies the selected format to selected requests, and uses it in the PDF', async () => {
  const first = {
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '29.02.2024', description: 'Test', amount: '1,00' }],
  }
  const second = { ...createOpenRequest(), billingOffice: 'GH DON', receipts: first.receipts }
  saveRequests([first, second])
  render(<App />)
  navigate('Einstellungen')
  const format = screen.getByLabelText('Vorgabe Datumsformat') as HTMLSelectElement
  expect(format.options[0].textContent).toMatch(/\d{2}\.\d{2}\.\d{4}/)
  expect(format.options[1].textContent).toMatch(/\d{4}-\d{2}-\d{2}/)
  fireEvent.change(format, { target: { value: 'iso' } })
  fireEvent.change(screen.getByLabelText('Vorgabe Name, Vorname'), { target: { value: 'Test' } })
  fireEvent.click(screen.getByRole('switch', { name: 'Vorgabe Spendenverzicht' }))
  fireEvent.click(screen.getAllByRole('checkbox', { name: 'Vorgabe übernehmen' })[0])
  fireEvent.click(screen.getByRole('button', { name: 'Vorgaben übernehmen' }))
  navigate('Offene Anträge')
  expect(screen.getByRole('button', { name: /Beleg 1 2024-02-29/ })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  expect(vi.mocked(createReimbursementPdf).mock.calls[0][1].receipts[0].date).toBe('2024-02-29')
  fireEvent.click(screen.getByRole('button', { name: 'GH DON' }))
  expect(screen.getByRole('button', { name: /Beleg 1 29\.02\.2024/ })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  const date = screen.getByLabelText('Datum') as HTMLInputElement
  expect(date.placeholder).toBe('JJJJ-MM-TT')
  fireEvent.change(date, { target: { value: '29.02.2024' } })
  fireEvent.blur(date)
  expect(date.value).toBe('2024-02-29')
})

test('warns about invalid dates without blocking PDF generation or changing the text', async () => {
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '31.02.2026', description: 'Test', amount: '1,00' }],
  }])
  render(<App />)
  expect(screen.getByText(/Ungültige oder nicht eindeutig lesbare Datumsangaben/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /Belege.*Gesamtbetrag/ }))
  expect(screen.getByText(/Ungültige oder nicht eindeutig lesbare Datumsangaben/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  expect(vi.mocked(createReimbursementPdf).mock.calls[0][1].receipts[0].date).toBe('31.02.2026')
})

test('switches between request pages and handles empty lists', () => {
  const open = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Offen' }
  const submitted = { ...createOpenRequest(), status: 'submitted' as const, billingOffice: 'GH DON', applicantName: 'Eingereicht' }
  saveRequests([submitted, open])
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Offene Anträge' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }).textContent).toBe('+')
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Offen')
  expect(screen.queryByRole('button', { name: 'GH DON' })).toBeNull()
  navigate('Eingereichte Anträge')
  expect(screen.queryByRole('button', { name: 'Neuen Antrag erstellen' })).toBeNull()
  expect(screen.queryByLabelText('Name, Vorname')).toBeNull()
  fireEvent.click(screen.getByText('GH DON (1)'))
  fireEvent.click(screen.getByRole('button', { name: 'Eingereicht' }))
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Eingereicht')
  expect(screen.queryByRole('button', { name: 'GH AA' })).toBeNull()
  navigate('Offene Anträge')
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  fireEvent.click(screen.getByRole('button', { name: 'Antrag GH AA löschen' }))
  expect(screen.getByText('Keine offenen Anträge vorhanden.')).toBeTruthy()
  expect(screen.queryByLabelText('Name, Vorname')).toBeNull()
  expect(screen.queryByRole('button', { name: /Antrag .* löschen/ })).toBeNull()
})

test('expands one submitted request directly below its summary and deletes a different request', () => {
  const first = { ...createOpenRequest(), status: 'submitted' as const, billingOffice: 'GH AA', applicantName: 'Erster' }
  const second = { ...createOpenRequest(), status: 'submitted' as const, billingOffice: 'GH AA', applicantName: 'Zweiter' }
  saveRequests([first, second])
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  render(<App />)
  navigate('Eingereichte Anträge')
  expect(screen.queryByLabelText('Name, Vorname')).toBeNull()
  fireEvent.click(screen.getByText('GH AA (2)'))
  const firstButton = screen.getByRole('button', { name: 'Erster' })
  expect(firstButton.textContent).not.toContain('GH AA')
  expect(firstButton.querySelector('[aria-hidden="true"]')?.textContent).toBe('▸')
  fireEvent.click(firstButton)
  expect(firstButton.getAttribute('aria-expanded')).toBe('true')
  expect(firstButton.querySelector('[aria-hidden="true"]')?.textContent).toBe('▾')
  const firstRow = firstButton.closest('article')!
  expect(within(firstRow).getByLabelText('Name, Vorname')).toBeTruthy()
  const deleteSecond = screen.getByRole('button', { name: 'Antrag Zweiter löschen' })
  expect(deleteSecond.querySelector('svg')).toBeTruthy()
  expect(deleteSecond.textContent).toBe('')
  fireEvent.click(deleteSecond)
  expect(loadRequests()).toHaveLength(2)
  fireEvent.click(deleteSecond)
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(loadRequests().map((request) => request.id)).toEqual([first.id])
  expect(within(firstRow).getByLabelText('Name, Vorname')).toBeTruthy()
  fireEvent.click(firstButton)
  expect(screen.queryByLabelText('Name, Vorname')).toBeNull()
})

test('expands only the clicked occurrence of a submitted request grouped by receipt date', () => {
  const request = {
    ...createOpenRequest(), status: 'submitted' as const, billingOffice: 'GH AA', applicantName: 'Test',
    receipts: ['01.03.2026', '02.03.2026'].map((date, index) => ({
      id: String(index), number: String(index), date, description: 'Test', amount: '1,00',
    })),
  }
  saveRequests([request])
  render(<App />)
  navigate('Eingereichte Anträge')
  fireEvent.change(screen.getByLabelText('Gruppieren nach'), { target: { value: 'receiptDate' } })
  const firstGroup = screen.getByText('01.03.2026 (1)').closest('details')!
  const secondGroup = screen.getByText('02.03.2026 (1)').closest('details')!
  fireEvent.click(within(firstGroup).getByText('01.03.2026 (1)'))
  fireEvent.click(within(secondGroup).getByText('02.03.2026 (1)'))
  const firstButton = within(firstGroup).getByRole('button', { name: 'GH AA · Test' })
  const secondButton = within(secondGroup).getByRole('button', { name: 'GH AA · Test' })
  fireEvent.click(firstButton)
  expect(firstButton.getAttribute('aria-expanded')).toBe('true')
  expect(secondButton.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(secondButton)
  expect(firstButton.getAttribute('aria-expanded')).toBe('false')
  expect(secondButton.getAttribute('aria-expanded')).toBe('true')
  expect(within(secondGroup).getByLabelText('Name, Vorname')).toBeTruthy()
})

test('groups submitted requests by office, submission date or receipt dates with reversible sorting', () => {
  const first = {
    ...createOpenRequest(), status: 'submitted' as const, submittedDate: '2026-12-20',
    billingOffice: 'GH AA', applicantName: 'Erster',
    receipts: ['01.03.2026', '2026-03-01', '02.03.2026', 'unklar'].map((date, index) => ({
      id: String(index), number: String(index + 1), date, description: 'Test', amount: '1,00',
    })),
  }
  const second = {
    ...createOpenRequest(), status: 'submitted' as const, submittedDate: '2026-12-21',
    billingOffice: 'GH DON', applicantName: 'Zweiter', receipts: [],
  }
  saveRequests([first, second])
  render(<App />)
  navigate('Eingereichte Anträge')
  const panel = screen.getByLabelText('Gruppieren nach').closest<HTMLElement>('.request-list')!
  expect(Array.from(panel.querySelectorAll('summary')).map((element) => element.textContent)).toEqual(['GH AA (1)', 'GH DON (1)'])
  expect(Array.from(panel.querySelectorAll('details')).every((element) => !element.open)).toBe(true)
  fireEvent.change(screen.getByLabelText('Gruppieren nach'), { target: { value: 'submissionDate' } })
  expect(Array.from(panel.querySelectorAll('summary')).map((element) => element.textContent)).toEqual(['21.12.2026 (1)', '20.12.2026 (1)'])
  fireEvent.change(screen.getByLabelText('Sortierung der Gruppen'), { target: { value: 'asc' } })
  expect(Array.from(panel.querySelectorAll('summary')).map((element) => element.textContent)).toEqual(['20.12.2026 (1)', '21.12.2026 (1)'])
  fireEvent.change(screen.getByLabelText('Gruppieren nach'), { target: { value: 'receiptDate' } })
  expect(Array.from(panel.querySelectorAll('summary')).map((element) => element.textContent)).toEqual([
    '02.03.2026 (1)', '01.03.2026 (1)', 'Belegdatum unbekannt oder ungültig (2)',
  ])
  const dateGroup = within(panel).getByText('01.03.2026 (1)').closest('details')!
  fireEvent.click(within(dateGroup).getByText('01.03.2026 (1)'))
  expect(dateGroup.open).toBe(true)
  expect(within(dateGroup).getByRole('button', { name: 'GH AA · Erster' })).toBeTruthy()
})

test('orders requests within each group by submission date, with unknown dates last', () => {
  const requests = [
    { ...createOpenRequest(), status: 'submitted' as const, submittedDate: null, billingOffice: 'GH AA', applicantName: 'Unbekannt' },
    { ...createOpenRequest(), status: 'submitted' as const, submittedDate: '2026-03-01', billingOffice: 'GH AA', applicantName: 'Alt' },
    { ...createOpenRequest(), status: 'submitted' as const, submittedDate: '2026-12-01', billingOffice: 'GH AA', applicantName: 'Neu' },
  ]
  saveRequests(requests)
  render(<App />)
  navigate('Eingereichte Anträge')
  const group = screen.getByText('GH AA (3)').closest('details')!
  fireEvent.click(within(group).getByText('GH AA (3)'))
  expect(Array.from(group.querySelectorAll('.submitted-request-label')).map((label) => label.textContent)).toEqual([
    'Neu', 'Alt', 'Unbekannt',
  ])
})

test('distinguishes submitted requests with the same office and name', () => {
  const first = { ...createOpenRequest(), status: 'submitted' as const, submittedDate: '2026-12-01', billingOffice: 'GH AA', applicantName: 'Test' }
  const second = { ...createOpenRequest(), status: 'submitted' as const, submittedDate: '2026-12-01', billingOffice: 'GH AA', applicantName: 'Test' }
  saveRequests([first, second])
  render(<App />)
  navigate('Eingereichte Anträge')
  const group = screen.getByText('GH AA (2)').closest('details')!
  fireEvent.click(within(group).getByText('GH AA (2)'))
  const names = Array.from(group.querySelectorAll('button[aria-expanded]')).map((button) => button.textContent)
  expect(new Set(names).size).toBe(2)
})

test('does not repeat the grouping date in submitted request summaries', () => {
  const first = { ...createOpenRequest(), status: 'submitted' as const, submittedDate: '2026-12-01', billingOffice: 'GH AA', applicantName: 'Test' }
  const second = { ...createOpenRequest(), status: 'submitted' as const, submittedDate: '2026-12-01', billingOffice: 'GH AA', applicantName: 'Test' }
  saveRequests([first, second])
  render(<App />)
  navigate('Eingereichte Anträge')
  fireEvent.change(screen.getByLabelText('Gruppieren nach'), { target: { value: 'submissionDate' } })
  const group = screen.getByText('01.12.2026 (2)').closest('details')!
  const labels = Array.from(group.querySelectorAll('button[aria-expanded]')).map((button) => button.textContent)
  expect(labels).toHaveLength(2)
  expect(labels.every((label) => !label?.includes('01.12.2026'))).toBe(true)
  expect(new Set(labels).size).toBe(2)
})

test('allows an unknown submission date to be entered once, with confirmation', () => {
  const request = { ...createOpenRequest(), status: 'submitted' as const, billingOffice: 'GH AA', applicantName: 'Test' }
  saveRequests([request])
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  render(<App />)
  navigate('Eingereichte Anträge')
  fireEvent.click(screen.getByText('GH AA (1)'))
  fireEvent.click(screen.getByRole('button', { name: 'Test' }))
  const date = screen.getByLabelText('Einreichungsdatum nachtragen')
  expect((date as HTMLInputElement).value).toBe('')
  fireEvent.change(date, { target: { value: '31.02.2026' } })
  fireEvent.click(screen.getByRole('button', { name: 'Einreichungsdatum speichern' }))
  expect(screen.getByRole('alert').textContent).toContain('gültiges Datum')
  fireEvent.change(date, { target: { value: '22122026' } })
  expect((date as HTMLInputElement).value).toBe('22.12.2026')
  fireEvent.click(screen.getByRole('button', { name: 'Einreichungsdatum speichern' }))
  expect(loadRequests()[0].submittedDate).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Einreichungsdatum speichern' }))
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(loadRequests()[0]).toMatchObject({ submittedDate: '2026-12-22', submittedPdf: null })
  expect(screen.queryByLabelText('Einreichungsdatum nachtragen')).toBeNull()
  expect(screen.getByText('Einreichungsdatum: 22.12.2026')).toBeTruthy()
})

test('reports failure when saving a manually entered submission date', () => {
  const request = { ...createOpenRequest(), status: 'submitted' as const, billingOffice: 'GH AA' }
  saveRequests([request])
  vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
  render(<App />)
  navigate('Eingereichte Anträge')
  fireEvent.click(screen.getByText('GH AA (1)'))
  fireEvent.click(screen.getByRole('button', { name: 'ohne Namen' }))
  fireEvent.change(screen.getByLabelText('Einreichungsdatum nachtragen'), { target: { value: '22.12.2026' } })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable') })
  fireEvent.click(screen.getByRole('button', { name: 'Einreichungsdatum speichern' }))
  expect(screen.getByRole('alert').textContent).toContain('nicht gespeichert')
  expect(loadRequests()[0].submittedDate).toBeNull()
  expect(screen.getByLabelText('Einreichungsdatum nachtragen')).toBeTruthy()
})

test('enables submission only after at least one receipt has all fields and a numeric amount', () => {
  render(<App />)
  const submit = screen.getByRole('button', { name: 'Einreichen' }) as HTMLButtonElement
  expect(submit.disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  expect(submit.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '31.02.2026' } })
  expect(submit.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Test' } })
  expect(submit.disabled).toBe(false)
  expect(screen.getByText(/Ungültige oder nicht eindeutig lesbare Datumsangaben/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Betrag'), { target: { value: 'abc' } })
  expect(submit.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Betrag'), { target: { value: '-1,00' } })
  expect(submit.disabled).toBe(false)
  fireEvent.change(screen.getByLabelText('Belegnummer'), { target: { value: '' } })
  expect(submit.disabled).toBe(true)
})

test('allows submission with a warned invalid date but still checks every receipt', async () => {
  const receipt = { id: 'one', number: '1', date: '31.02.2026', description: 'Test', amount: '0,00' }
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [receipt, { ...receipt, id: 'two', description: '' }],
  }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  expect(screen.getByRole('alert').textContent).toContain('Alle Belegfelder')
  expect(loadRequests()[0].status).toBe('open')
  fireEvent.click(screen.getByRole('button', { name: 'Beleg 2 löschen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(loadRequests()[0].status).toBe('submitted'))
})

test('closes the menu with Escape and returns keyboard focus', () => {
  render(<App />)
  const menu = screen.getByRole('button', { name: 'Menü' })
  fireEvent.click(menu)
  const submitted = screen.getByRole('button', { name: 'Eingereichte Anträge' })
  submitted.focus()
  fireEvent.keyDown(submitted, { key: 'Escape' })
  expect(menu.getAttribute('aria-expanded')).toBe('false')
  expect(document.activeElement).toBe(menu)
})

test('closes the menu when focus moves outside it', () => {
  render(<App />)
  const menu = screen.getByRole('button', { name: 'Menü' })
  fireEvent.click(menu)
  const option = screen.getByRole('button', { name: 'Eingereichte Anträge' })
  option.focus()
  fireEvent.blur(option, { relatedTarget: screen.getByRole('button', { name: 'Beleg hinzufügen' }) })
  expect(menu.getAttribute('aria-expanded')).toBe('false')
})

test('closes the menu on an outside pointer action without dropping focus inside', () => {
  render(<App />)
  const menu = screen.getByRole('button', { name: 'Menü' })
  fireEvent.click(menu)
  fireEvent.blur(menu, { relatedTarget: null })
  expect(menu.getAttribute('aria-expanded')).toBe('true')
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  expect(menu.getAttribute('aria-expanded')).toBe('false')
})

test('submits a valid request, retains its PDF, prints it and allows withdrawal for correction', async () => {
  const request = {
    ...createOpenRequest(), billingOffice: 'GH NÖ', applicantName: 'Testperson', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '03.04.2026', description: 'Test', amount: '1,00' }],
  }
  saveRequests([request])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  const preview = await screen.findByTitle('PDF-Vorschau') as HTMLIFrameElement
  expect(loadRequests()[0]).toMatchObject({ status: 'submitted', submittedPdf: 'JVBERi0x' })
  expect(loadRequests()[0].submittedDate).toBe(currentDateExample('iso'))
  expect(screen.getByRole('heading', { name: 'Eingereichte Anträge' })).toBeTruthy()
  const requestButton = screen.getByRole('button', { name: 'Testperson' })
  expect(requestButton.getAttribute('aria-expanded')).toBe('true')
  const print = vi.spyOn(preview.contentWindow!, 'print').mockImplementation(() => {})
  vi.spyOn(preview.contentWindow!, 'focus').mockImplementation(() => {})
  fireEvent.load(preview)
  expect(print).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: 'Vorschau schließen' }))
  fireEvent.click(requestButton)
  expect(screen.queryByTitle('PDF-Vorschau')).toBeNull()
  fireEvent.click(requestButton)
  fireEvent.click(screen.getByRole('button', { name: 'Eingereichtes PDF anzeigen' }))
  const reopened = screen.getByTitle('PDF-Vorschau') as HTMLIFrameElement
  const reopenedPrint = vi.spyOn(reopened.contentWindow!, 'print').mockImplementation(() => {})
  fireEvent.load(reopened)
  expect(reopenedPrint).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Vorschau schließen' }))
  const group = screen.getByText('GH NÖ (1)').closest('details')!
  fireEvent.click(within(group).getByText('GH NÖ (1)'))
  expect(group.open).toBe(false)
  fireEvent.click(within(group).getByText('GH NÖ (1)'))
  expect(group.open).toBe(true)
  expect(screen.getByLabelText('Name, Vorname').matches(':disabled')).toBe(true)
  vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
  fireEvent.click(screen.getByRole('button', { name: 'Antrag zurückziehen' }))
  expect(loadRequests()[0]).toMatchObject({ status: 'open', submittedPdf: null, submittedDate: null })
  expect(screen.getByRole('heading', { name: 'Offene Anträge' })).toBeTruthy()
  expect(screen.getByLabelText('Name, Vorname').matches(':disabled')).toBe(false)
})

test('lets the user keep a submitted status if PDF generation fails and retry later', async () => {
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '03.04.2026', description: 'Test', amount: '1,00' }],
  }])
  vi.mocked(createReimbursementPdf).mockRejectedValueOnce(new Error('PDF fehlgeschlagen'))
  vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(loadRequests()[0].status).toBe('submitted'))
  await waitFor(() => expect(window.confirm).toHaveBeenCalled())
  expect(loadRequests()[0].submittedPdf).toBeNull()
  const submittedDate = loadRequests()[0].submittedDate
  expect(screen.getByRole('alert').textContent).toContain('PDF fehlgeschlagen')
  expect(screen.getByRole('button', { name: 'Test' }).getAttribute('aria-expanded')).toBe('true')
  fireEvent.change(screen.getByLabelText('Gruppieren nach'), { target: { value: 'receiptDate' } })
  const group = screen.getByText('03.04.2026 (1)').closest('details')!
  fireEvent.click(within(group).getByText('03.04.2026 (1)'))
  fireEvent.click(within(group).getByRole('button', { name: 'GH AA · Test' }))
  fireEvent.click(screen.getByRole('button', { name: 'PDF erneut erzeugen und drucken' }))
  await waitFor(() => expect(loadRequests()[0].submittedPdf).toBe('JVBERi0x'))
  expect(screen.getByTitle('PDF-Vorschau')).toBeTruthy()
  expect(loadRequests()[0].submittedDate).toBe(submittedDate)
})

test('returns a request to open when the user declines submitted status after a PDF error', async () => {
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '03.04.2026', description: 'Test', amount: '1,00' }],
  }])
  vi.mocked(createReimbursementPdf).mockRejectedValueOnce(new Error('PDF fehlgeschlagen'))
  vi.spyOn(window, 'confirm').mockReturnValueOnce(false)
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(window.confirm).toHaveBeenCalled())
  expect(loadRequests()[0]).toMatchObject({ status: 'open', submittedPdf: null })
  expect(screen.getByRole('button', { name: 'Einreichen' })).toBeTruthy()
})

test('does not claim the request was reopened if saving the status fails', async () => {
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '03.04.2026', description: 'Test', amount: '1,00' }],
  }])
  vi.mocked(createReimbursementPdf).mockRejectedValueOnce(new Error('PDF fehlgeschlagen'))
  vi.spyOn(window, 'confirm').mockReturnValueOnce(false)
  render(<App />)
  const setItem = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === 'gh-myreceipts.open-requests.v1' && value.includes('"status":"open"')) {
      throw new Error('Storage unavailable')
    }
    return setItem.call(this, key, value)
  })
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(window.confirm).toHaveBeenCalled())
  expect(loadRequests()[0].status).toBe('submitted')
  expect(screen.queryByText(/Der Antrag ist wieder offen/)).toBeNull()
  expect(screen.getByText(/Bitte überprüfe den Antragsstatus/)).toBeTruthy()
})

test('does not submit or generate a PDF if the new status cannot be saved', async () => {
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '03.04.2026', description: 'Test', amount: '1,00' }],
  }])
  render(<App />)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable') })
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  expect(screen.getByRole('alert').textContent).toContain('nicht gespeichert')
  expect(loadRequests()[0].status).toBe('open')
  expect(createReimbursementPdf).not.toHaveBeenCalled()
})

test('does not submit a nonnumeric receipt amount', () => {
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '03.04.2026', description: 'Test', amount: 'abc' }],
  }])
  render(<App />)
  expect((screen.getByRole('button', { name: 'Einreichen' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  expect(screen.getByRole('alert').textContent).toContain('gültigen Betrag')
  expect(loadRequests()[0].status).toBe('open')
  expect(createReimbursementPdf).not.toHaveBeenCalled()
})

test.each(['12,34', '-2,34', '0,00'])('submits a valid receipt amount of %s', async (amount) => {
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '03.04.2026', description: 'Test', amount }],
  }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(loadRequests()[0]).toMatchObject({ status: 'submitted', submittedPdf: 'JVBERi0x' }))
})

test('lets the user return to open when the generated PDF cannot be stored', async () => {
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '03.04.2026', description: 'Test', amount: '1,00' }],
  }])
  render(<App />)
  const setItem = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === 'gh-myreceipts.open-requests.v1' && value.includes('"submittedPdf":"')) {
      throw new Error('Storage full')
    }
    return setItem.call(this, key, value)
  })
  vi.spyOn(window, 'confirm').mockReturnValueOnce(false)
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  await waitFor(() => expect(window.confirm).toHaveBeenCalled())
  expect(loadRequests()[0]).toMatchObject({ status: 'open', submittedPdf: null })
  expect(screen.getByRole('alert').textContent).toContain('gespeichert')
  expect(screen.queryByTitle('PDF-Vorschau')).toBeNull()
})

test('keeps a successfully stored PDF and reports a preview error without asking about its status', async () => {
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '03.04.2026', description: 'Test', amount: '1,00' }],
  }])
  vi.mocked(URL.createObjectURL).mockImplementationOnce(() => { throw new Error('Vorschau nicht verfügbar') })
  const confirm = vi.spyOn(window, 'confirm')
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Einreichen' }))
  expect((await screen.findByRole('alert')).textContent).toContain('Vorschau')
  expect(loadRequests()[0]).toMatchObject({ status: 'submitted', submittedPdf: 'JVBERi0x' })
  expect(confirm).not.toHaveBeenCalled()
})

test('preserves a stored submitted PDF across reload without regenerating or automatically printing it', () => {
  saveRequests([{
    ...createOpenRequest(), status: 'submitted', submittedPdf: 'JVBERi0x',
    billingOffice: 'GH AA', applicantName: 'Test',
  }])
  render(<App />)
  navigate('Eingereichte Anträge')
  expect(screen.queryByTitle('PDF-Vorschau')).toBeNull()
  fireEvent.click(screen.getByText('GH AA (1)'))
  fireEvent.click(screen.getByRole('button', { name: 'Test' }))
  fireEvent.click(screen.getByRole('button', { name: 'Eingereichtes PDF anzeigen' }))
  const preview = screen.getByTitle('PDF-Vorschau') as HTMLIFrameElement
  const print = vi.spyOn(preview.contentWindow!, 'print').mockImplementation(() => {})
  fireEvent.load(preview)
  expect(print).not.toHaveBeenCalled()
  expect(createReimbursementPdf).not.toHaveBeenCalled()
})

test('closes a submitted PDF preview before switching to another request', () => {
  const first = { ...createOpenRequest(), status: 'submitted' as const, submittedPdf: 'JVBERi0x', billingOffice: 'GH AA', applicantName: 'Erster' }
  const second = { ...createOpenRequest(), status: 'submitted' as const, submittedPdf: 'JVBERi0y', billingOffice: 'GH AA', applicantName: 'Zweiter' }
  saveRequests([first, second])
  render(<App />)
  navigate('Eingereichte Anträge')
  fireEvent.click(screen.getByText('GH AA (2)'))
  const firstButton = screen.getByRole('button', { name: 'Erster' })
  const secondButton = screen.getByRole('button', { name: 'Zweiter' })
  fireEvent.click(firstButton)
  fireEvent.click(screen.getByRole('button', { name: 'Eingereichtes PDF anzeigen' }))
  expect(screen.getByTitle('PDF-Vorschau')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Vorschau schließen' }))
  fireEvent.click(secondButton)
  expect(screen.queryByTitle('PDF-Vorschau')).toBeNull()
  fireEvent.click(firstButton)
  fireEvent.click(screen.getByRole('button', { name: 'Eingereichtes PDF anzeigen' }))
  expect(screen.getByTitle('PDF-Vorschau')).toBeTruthy()
  expect(createReimbursementPdf).not.toHaveBeenCalled()
})

test('requires confirmation before deleting a submitted request', () => {
  saveRequests([{
    ...createOpenRequest(), status: 'submitted', submittedPdf: 'JVBERi0x',
    billingOffice: 'GH AA', applicantName: 'Test',
  }])
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  render(<App />)
  navigate('Eingereichte Anträge')
  fireEvent.click(screen.getByText('GH AA (1)'))
  fireEvent.click(screen.getByRole('button', { name: 'Antrag Test löschen' }))
  expect(loadRequests()[0].status).toBe('submitted')
  fireEvent.click(screen.getByRole('button', { name: 'Antrag Test löschen' }))
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(loadRequests()[0].status).toBe('open')
})

test('marks only receipts with invalid dates, including their date input, until corrected', () => {
  saveRequests([{
    ...createOpenRequest(),
    receipts: [
      { id: 'invalid', number: '1', date: '3.4.2026', description: 'Test', amount: '1,00' },
      { id: 'valid', number: '2', date: '03.04.2026', description: 'Test', amount: '1,00' },
    ],
  }])
  render(<App />)
  const invalid = screen.getByRole('button', { name: /Beleg 1.*Ungültiges Datum/ })
  const valid = screen.getByRole('button', { name: /Beleg 2 03\.04\.2026/ })
  expect(invalid.closest('section')?.classList.contains('receipt--invalid-date')).toBe(true)
  expect(valid.closest('section')?.classList.contains('receipt--invalid-date')).toBe(false)
  fireEvent.click(invalid)
  const date = screen.getByLabelText('Datum')
  expect(date.getAttribute('aria-invalid')).toBe('true')
  expect(date.getAttribute('aria-describedby')).toBe('receipt-date-warning')
  fireEvent.change(date, { target: { value: '03.04.2026' } })
  expect(date.getAttribute('aria-invalid')).toBeNull()
  expect(invalid.closest('section')?.classList.contains('receipt--invalid-date')).toBe(false)
  expect(screen.queryByText(/Ungültige oder nicht eindeutig lesbare Datumsangaben/)).toBeNull()
})

test('saves and restores appearance immediately without modifying requests', () => {
  const { unmount } = render(<App />)
  const original = localStorage.getItem('gh-myreceipts.open-requests.v1')
  expect(document.documentElement.dataset.appearance).toBe('system')
  navigate('Einstellungen')
  const appearance = screen.getByLabelText('Erscheinungsbild')
  expect((appearance as HTMLSelectElement).value).toBe('system')
  fireEvent.change(appearance, { target: { value: 'dark' } })
  expect(document.documentElement.dataset.appearance).toBe('dark')
  expect(localStorage.getItem('gh-myreceipts.open-requests.v1')).toBe(original)
  unmount()
  render(<App />)
  expect(document.documentElement.dataset.appearance).toBe('dark')
  expect((screen.getByLabelText('Erscheinungsbild') as HTMLSelectElement).value).toBe('dark')
  fireEvent.change(screen.getByLabelText('Erscheinungsbild'), { target: { value: 'light' } })
  expect(document.documentElement.dataset.appearance).toBe('light')
  fireEvent.change(screen.getByLabelText('Erscheinungsbild'), { target: { value: 'system' } })
  expect(document.documentElement.dataset.appearance).toBe('system')
})

test('does not apply an appearance that could not be saved', () => {
  render(<App />)
  navigate('Einstellungen')
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable') })
  fireEvent.change(screen.getByLabelText('Erscheinungsbild'), { target: { value: 'dark' } })
  expect(document.documentElement.dataset.appearance).toBe('system')
  expect(screen.getByRole('alert').textContent).toContain('nicht gespeichert')
})

test('does not overwrite preferences changed in another tab when changing appearance', () => {
  render(<App />)
  navigate('Einstellungen')
  savePreferences({ ...createDefaultPreferences(), applicantName: 'Andere Vorgabe' })
  fireEvent.change(screen.getByLabelText('Erscheinungsbild'), { target: { value: 'dark' } })
  expect(screen.getByRole('alert').textContent).toContain('zwischenzeitlich geändert')
  expect(localStorage.getItem('gh-myreceipts.preferences.v1')).toContain('Andere Vorgabe')
})

test('does not export an appearance changed in another tab', () => {
  render(<App />)
  navigate('Datensicherung')
  savePreferences({ ...createDefaultPreferences(), appearance: 'dark' })
  fireEvent.click(screen.getByRole('button', { name: 'Sicherung exportieren' }))
  expect(screen.getByRole('alert').textContent).toContain('zwischenzeitlich geändert')
  expect(URL.createObjectURL).not.toHaveBeenCalled()
})

test('applies restored appearance when a backup restores missing settings', async () => {
  const preferences = { ...createDefaultPreferences(), appearance: 'dark' as const }
  const imported = { ...createOpenRequest(), billingOffice: 'GH AA' }
  render(<App />)
  navigate('Datensicherung')
  const file = new File([serializeBackup(preferences, [imported])], 'backup.json')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  expect((await screen.findByRole('status')).textContent).toContain('Vorgaben wurden übernommen')
  await waitFor(() => expect(document.documentElement.dataset.appearance).toBe('dark'))
  navigate('Einstellungen')
  expect((screen.getByLabelText('Erscheinungsbild') as HTMLSelectElement).value).toBe('dark')
})

test('offers a local backup with a warning about sensitive and synchronized files', () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  render(<App />)
  navigate('Datensicherung')
  expect(screen.getByText(/Cloud-Synchronisierung/)).toBeTruthy()
  expect(screen.getByText(/Browserdaten können verloren gehen/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Sicherung exportieren' }))
  expect(URL.createObjectURL).toHaveBeenCalled()
  expect(click).toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
})

test('does not export stale settings changed in another tab', () => {
  render(<App />)
  navigate('Datensicherung')
  savePreferences({ ...createDefaultPreferences(), applicantName: 'Neue Vorgabe' })
  fireEvent.click(screen.getByRole('button', { name: 'Sicherung exportieren' }))
  expect(screen.getByRole('alert').textContent).toContain('zwischenzeitlich geändert')
  expect(URL.createObjectURL).not.toHaveBeenCalled()
})

test('asks before merging an imported request and blocks PDFs with more than ten receipts', async () => {
  const existing = {
    ...createOpenRequest(), applicantName: 'Erika Muster', billingOffice: 'GH AA', donationWaiver: true,
    receipts: Array.from({ length: 6 }, (_, index) => ({
      id: `existing-${index}`, number: String(index), date: '21.12.2026', description: 'Alt', amount: '1,00',
    })),
  }
  const imported = {
    ...createOpenRequest(), applicantName: 'Max Muster', billingOffice: 'GH AA',
    receipts: Array.from({ length: 6 }, (_, index) => ({
      id: `imported-${index}`, number: String(index), date: '21.12.2026', description: 'Neu', amount: '1,00',
    })),
  }
  saveRequests([existing])
  render(<App />)
  navigate('Datensicherung')
  const file = new File([serializeBackup(createDefaultPreferences(), [imported])], 'backup.json', { type: 'application/json' })
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })

  expect(await screen.findByText(/Ist der zu importierende Antrag noch aktuell/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Ja, importieren' }))
  fireEvent.click(screen.getByRole('button', { name: 'Anträge zusammenführen' }))
  expect(await screen.findByRole('status')).toBeTruthy()
  navigate('Offene Anträge')
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
  expect(screen.getAllByRole('button', { name: /löschen/ }).filter((button) =>
    button.getAttribute('aria-label')?.startsWith('Beleg '))).toHaveLength(12)
  expect((screen.getByRole('button', { name: 'Beleg hinzufügen' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  expect(screen.getByRole('alert').textContent).toContain('höchstens zehn')
  expect(createReimbursementPdf).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Beleg 12 löschen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg 11 löschen' }))
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  fireEvent.click(screen.getByRole('button', { name: 'Beleg 10 löschen' }))
  expect((screen.getByRole('button', { name: 'Beleg hinzufügen' }) as HTMLButtonElement).disabled).toBe(false)
})

test('skips an outdated conflicting request without changing the existing request', async () => {
  const existing = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Erika Muster' }
  const imported = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Max Muster' }
  saveRequests([existing])
  render(<App />)
  navigate('Datensicherung')
  const file = new File([serializeBackup(createDefaultPreferences(), [imported])], 'backup.json')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  await screen.findByText(/Ist der zu importierende Antrag noch aktuell/)
  fireEvent.click(screen.getByRole('button', { name: 'Nein, auslassen' }))
  expect((await screen.findByRole('status')).textContent).toContain('1 ausgelassen')
  navigate('Offene Anträge')
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
})

test('prevents adding another open office duplicate during import while preserving existing duplicates', async () => {
  const first = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Erster' }
  const second = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Zweiter' }
  const incoming = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Importiert' }
  saveRequests([first, second])
  render(<App />)
  navigate('Datensicherung')
  const file = new File([serializeBackup(createDefaultPreferences(), [incoming])], 'backup.json')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  expect(await screen.findByText(/mehrere vorhandene Anträge/)).toBeTruthy()
  expect((screen.getByRole('button', { name: 'Als weiteren Antrag hinzufügen' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Vorhandenen Antrag 2 auswählen' }))
  expect(screen.getByText(/Vorhanden: Zweiter/)).toBeTruthy()
  expect((screen.getByRole('button', { name: 'Als weiteren Antrag hinzufügen' }) as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Ja, importieren' }))
  fireEvent.click(screen.getByRole('button', { name: 'Antrag ersetzen' }))
  expect((await screen.findByRole('status')).textContent).toContain('1 ersetzt')
  expect(loadRequests().map((request) => request.applicantName)).toEqual(['Erster', 'Importiert'])
})

test('allows importing a submitted request alongside an open request at the same office', async () => {
  const existing = { ...createOpenRequest(), billingOffice: 'GH AA' }
  const incoming = { ...createOpenRequest(), status: 'submitted' as const, billingOffice: 'GH AA' }
  saveRequests([existing])
  render(<App />)
  navigate('Datensicherung')
  const file = new File([serializeBackup(createDefaultPreferences(), [incoming])], 'backup.json')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  await screen.findByText(/Ist der zu importierende Antrag noch aktuell/)
  fireEvent.click(screen.getByRole('button', { name: 'Als weiteren Antrag hinzufügen' }))
  expect((await screen.findByRole('status')).textContent).toContain('1 hinzugefügt')
  expect(loadRequests().map((request) => request.status)).toEqual(['open', 'submitted'])
})

test('prevents replacing an ID match if the replacement would create another open office duplicate', async () => {
  const existing = { ...createOpenRequest(), billingOffice: 'GH AA' }
  const other = { ...createOpenRequest(), billingOffice: 'GH DON' }
  const incoming = { ...existing, billingOffice: 'GH DON' }
  saveRequests([existing, other])
  render(<App />)
  navigate('Datensicherung')
  const file = new File([serializeBackup(createDefaultPreferences(), [incoming])], 'backup.json')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  await screen.findByText(/Ist der zu importierende Antrag noch aktuell/)
  fireEvent.click(screen.getByRole('button', { name: 'Ja, importieren' }))
  expect((screen.getByRole('button', { name: 'Antrag ersetzen' }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getByText(/Beim Ersetzen.*bereits ein offener Antrag/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zur Auswahl' }))
  fireEvent.click(screen.getByRole('button', { name: 'Nein, auslassen' }))
  expect((await screen.findByRole('status')).textContent).toContain('1 ausgelassen')
  expect(loadRequests()).toEqual([existing, other])
})

test('selects an open request when an import replaces the active one with a submitted request', async () => {
  const first = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Erster' }
  const second = { ...createOpenRequest(), billingOffice: 'GH DON', applicantName: 'Zweiter' }
  const incoming = { ...first, status: 'submitted' as const, submittedPdf: 'JVBERi0x' }
  saveRequests([first, second])
  render(<App />)
  navigate('Datensicherung')
  const file = new File([serializeBackup(createDefaultPreferences(), [incoming])], 'backup.json')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  await screen.findByText(/steht mit dem Antrag aus der Sicherung in Konflikt/)
  fireEvent.click(screen.getByRole('button', { name: 'Ja, importieren' }))
  fireEvent.click(screen.getByRole('button', { name: 'Antrag ersetzen' }))
  await screen.findByText(/Import abgeschlossen/)
  navigate('Offene Anträge')
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Zweiter')
})

test('replaces a conflicting request only after the user chooses to replace it', async () => {
  const existing = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Erika Muster', email: 'erika@example.test' }
  const imported = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Max Muster', email: 'max@example.test' }
  saveRequests([existing])
  render(<App />)
  navigate('Datensicherung')
  const file = new File([serializeBackup(createDefaultPreferences(), [imported])], 'backup.json')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  await screen.findByText(/Ist der zu importierende Antrag noch aktuell/)
  expect(screen.getByText(/Vorhanden: Erika Muster/)).toBeTruthy()
  expect(screen.getByText(/Sicherung: Max Muster/)).toBeTruthy()
  fireEvent.click(screen.getByText('Vorhandene Daten anzeigen'))
  fireEvent.click(screen.getByText('Daten aus der Sicherung anzeigen'))
  expect(screen.getByText(/erika@example.test/)).toBeTruthy()
  expect(screen.getByText(/max@example.test/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Ja, importieren' }))
  expect(localStorage.getItem('gh-myreceipts.open-requests.v1')).toContain('Erika Muster')
  fireEvent.click(screen.getByRole('button', { name: 'Antrag ersetzen' }))
  expect((await screen.findByRole('status')).textContent).toContain('1 ersetzt')
  expect(fetch).not.toHaveBeenCalled()
  navigate('Offene Anträge')
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Max Muster')
})

test('cancelling an import leaves even staged non-conflicting requests unchanged', async () => {
  const existing = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Erika Muster' }
  const free = { ...createOpenRequest(), billingOffice: 'GH DON', applicantName: 'Freier Antrag' }
  const conflict = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Max Muster' }
  saveRequests([existing])
  render(<App />)
  navigate('Datensicherung')
  const file = new File([serializeBackup(createDefaultPreferences(), [free, conflict])], 'backup.json')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  await screen.findByText(/Ist der zu importierende Antrag noch aktuell/)
  fireEvent.click(screen.getByRole('button', { name: 'Import abbrechen' }))
  expect(localStorage.getItem('gh-myreceipts.open-requests.v1')).not.toContain('Freier Antrag')
  navigate('Offene Anträge')
  expect(screen.queryByRole('button', { name: 'GH DON' })).toBeNull()
})

test('aborts an import if another tab changes data while a conflict is being resolved', async () => {
  const existing = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Erika Muster' }
  const imported = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Max Muster' }
  const newer = { ...createOpenRequest(), billingOffice: 'GH DON', applicantName: 'Anderer Tab' }
  saveRequests([existing])
  render(<App />)
  navigate('Datensicherung')
  const file = new File([serializeBackup(createDefaultPreferences(), [imported])], 'backup.json')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  await screen.findByText(/Ist der zu importierende Antrag noch aktuell/)
  saveRequests([newer])
  fireEvent.click(screen.getByRole('button', { name: 'Ja, importieren' }))
  fireEvent.click(screen.getByRole('button', { name: 'Antrag ersetzen' }))
  expect((await screen.findByRole('alert')).textContent).toContain('zwischenzeitlich geändert')
  expect(localStorage.getItem('gh-myreceipts.open-requests.v1')).toContain('Anderer Tab')
})

test('rejects invalid backups without changing existing requests', async () => {
  const existing = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Erika Muster' }
  saveRequests([existing])
  render(<App />)
  navigate('Datensicherung')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), {
    target: { files: [new File(['not a backup'], 'backup.json', { type: 'application/json' })] },
  })
  expect(await screen.findByRole('alert')).toBeTruthy()
  navigate('Offene Anträge')
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
})

test('reports file reader startup failure and lets the user retry', () => {
  vi.stubGlobal('FileReader', class {
    constructor() {
      throw new Error('Reader unavailable')
    }
  })
  render(<App />)
  navigate('Datensicherung')
  const file = new File(['{}'], 'backup.json')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  expect(screen.getByRole('alert').textContent).toContain('nicht gelesen')
  expect(screen.getByLabelText('Sicherungsdatei auswählen').matches(':disabled')).toBe(false)
  expect(screen.getByRole('button', { name: 'Menü' }).matches(':disabled')).toBe(false)
})

test('locks preference editing if import rollback fails until settings are reloaded', async () => {
  const imported = { ...createOpenRequest(), billingOffice: 'GH AA' }
  const preferences = { ...createDefaultPreferences(), applicantName: 'Max Muster' }
  render(<App />)
  navigate('Datensicherung')
  const setItem = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === 'gh-myreceipts.open-requests.v1') throw new Error('Storage unavailable')
    return setItem.call(this, key, value)
  })
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
    throw new Error('Storage unavailable')
  })
  const file = new File([serializeBackup(preferences, [imported])], 'backup.json')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  await waitFor(() => expect(screen.getAllByRole('alert').some((alert) =>
    alert.textContent?.includes('nicht zurückgesetzt'))).toBe(true))
  expect(screen.getByRole('button', { name: 'Sicherung exportieren' }).matches(':disabled')).toBe(true)
  navigate('Einstellungen')
  expect(screen.getByLabelText('Vorgabe Name, Vorname').matches(':disabled')).toBe(false)
})

test('requires a merged request to be reduced to ten receipts before generating a PDF', () => {
  const request = {
    ...createOpenRequest(), applicantName: 'Erika Muster', billingOffice: 'GH AA', donationWaiver: true,
    receipts: Array.from({ length: 11 }, (_, index) => ({
      id: `receipt-${index}`, number: String(index), date: '21.12.2026', description: 'Material', amount: '1,00',
    })),
  }
  saveRequests([request])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  expect(screen.getByRole('alert').textContent).toContain('höchstens zehn')
  expect(createReimbursementPdf).not.toHaveBeenCalled()
})

test('warns about unreadable preferences and prevents overwriting them', () => {
  localStorage.setItem('gh-myreceipts.preferences.v1', '{invalid')
  render(<App />)
  expect(screen.getByRole('alert').textContent).toContain('Vorgaben')
  expect((screen.getByRole('button', { name: 'Antragsdaten als Vorgaben speichern' }) as HTMLButtonElement).disabled).toBe(true)
  navigate('Einstellungen')
  expect(screen.getByLabelText('Vorgabe Name, Vorname').matches(':disabled')).toBe(true)
  expect(localStorage.getItem('gh-myreceipts.preferences.v1')).toBe('{invalid')
})

test('asks before restoring unreadable preferences from a backup', async () => {
  localStorage.setItem('gh-myreceipts.preferences.v1', '{invalid')
  const saved = { ...createDefaultPreferences(), applicantName: 'Erika Muster' }
  render(<App />)
  navigate('Datensicherung')
  const file = new File([serializeBackup(saved, [])], 'backup.json')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  expect(await screen.findByText(/beschädigten lokalen Vorgaben ersetzen/)).toBeTruthy()
  expect(localStorage.getItem('gh-myreceipts.preferences.v1')).toBe('{invalid')
  fireEvent.click(screen.getByRole('button', { name: 'Vorgaben wiederherstellen' }))
  expect((await screen.findByRole('status')).textContent).toContain('Vorgaben wurden übernommen')
  navigate('Einstellungen')
  expect((screen.getByLabelText('Vorgabe Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
})

test('can leave unreadable preferences untouched when importing requests', async () => {
  localStorage.setItem('gh-myreceipts.preferences.v1', '{invalid')
  const imported = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Erika Muster' }
  render(<App />)
  navigate('Datensicherung')
  const file = new File([serializeBackup(createDefaultPreferences(), [imported])], 'backup.json')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  await screen.findByText(/beschädigten lokalen Vorgaben ersetzen/)
  fireEvent.click(screen.getByRole('button', { name: 'Vorgaben unverändert lassen' }))
  expect((await screen.findByRole('status')).textContent).toContain('Vorhandene Vorgaben bleiben unverändert')
  expect(localStorage.getItem('gh-myreceipts.preferences.v1')).toBe('{invalid')
})

test('does not overwrite unreadable requests when opening the app', () => {
  localStorage.setItem('gh-myreceipts.open-requests.v1', '{invalid')
  render(<App />)
  expect(screen.getByRole('alert').textContent).toContain('Anträge')
  expect(localStorage.getItem('gh-myreceipts.open-requests.v1')).toBe('{invalid')
})

test('warns when request changes cannot be saved and allows exporting them', () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  render(<App />)
  const setItem = Storage.prototype.setItem
  const storageSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (key === 'gh-myreceipts.open-requests.v1') throw new Error('Storage unavailable')
    return setItem.call(this, key, value)
  })
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Erika Muster' } })
  expect(screen.getByRole('alert').textContent).toContain('nicht gespeichert')
  navigate('Datensicherung')
  expect(screen.getByLabelText('Sicherungsdatei auswählen').matches(':disabled')).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Sicherung exportieren' }))
  expect(URL.createObjectURL).toHaveBeenCalled()
  expect(click).toHaveBeenCalled()
  storageSpy.mockRestore()
  fireEvent.click(screen.getByRole('button', { name: 'Anträge erneut speichern' }))
  expect(screen.queryByRole('alert')).toBeNull()
  expect(localStorage.getItem('gh-myreceipts.open-requests.v1')).toContain('Erika Muster')
})

test('does not overwrite requests changed in another tab while editing', () => {
  render(<App />)
  const newer = { ...createOpenRequest(), applicantName: 'Anderer Tab' }
  saveRequests([newer])
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Erika Muster' } })
  expect(screen.getByRole('alert').textContent).toContain('zwischenzeitlich geändert')
  expect(localStorage.getItem('gh-myreceipts.open-requests.v1')).toContain('Anderer Tab')
})

test('requires confirmation before replacing unreadable requests from a backup', async () => {
  localStorage.setItem('gh-myreceipts.open-requests.v1', '{invalid')
  const imported = { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Erika Muster' }
  render(<App />)
  navigate('Datensicherung')
  const file = new File([serializeBackup(createDefaultPreferences(), [imported])], 'backup.json', { type: 'application/json' })
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  expect(await screen.findByText(/beschädigten lokalen Antragsdaten ersetzen/)).toBeTruthy()
  expect(localStorage.getItem('gh-myreceipts.open-requests.v1')).toBe('{invalid')
  fireEvent.click(screen.getByRole('button', { name: 'Beschädigte Anträge ersetzen' }))
  await waitFor(() => expect(localStorage.getItem('gh-myreceipts.open-requests.v1')).toContain('Erika Muster'))
  navigate('Offene Anträge')
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
})

test('reports preference save failures without applying unsaved values', () => {
  render(<App />)
  navigate('Einstellungen')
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
  expect(screen.getByRole('heading', { name: 'Offene Anträge' })).toBeTruthy()
  expect(screen.getByLabelText('Name, Vorname')).toBeTruthy()
  expect(screen.getByLabelText('E-Mail-Adresse')).toBeTruthy()
  expect(screen.getByLabelText('IBAN')).toBeTruthy()
  expect(screen.getByLabelText('Abrechnungsstelle')).toBeTruthy()
  expect(screen.getByLabelText('Belegnummer')).toBeTruthy()
  expect(screen.getByLabelText('Datum')).toBeTruthy()
  expect(screen.getByLabelText('Beschreibung')).toBeTruthy()
  expect(screen.getByLabelText('Betrag')).toBeTruthy()
  expect(screen.getByRole('switch', { name: 'Spende - Verzicht auf Erstattung' })).toBeTruthy()
})

test('adds a receipt from the collapsed heading and opens it', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /Belege.*Gesamtbetrag/ }))
  const add = screen.getByRole('button', { name: 'Beleg hinzufügen' })
  expect(add.textContent).toBe('+')
  expect(add.closest('section')).toBe(screen.getByRole('button', { name: /Belege.*Gesamtbetrag/ }).closest('section'))
  fireEvent.click(add)
  expect(screen.getByRole('button', { name: /Belege.*Gesamtbetrag/ }).getAttribute('aria-expanded')).toBe('true')
  expect(screen.getByLabelText('Beschreibung')).toBeTruthy()
  expect((screen.getByLabelText('Datum') as HTMLInputElement).value).toBe(currentDateExample('german'))
  expect(screen.queryByText(/Automatische Belegnummerierung für diesen Antrag/)).toBeNull()
})

test('initializes only new receipts with today in the request date format', () => {
  const request = {
    ...createOpenRequest(), dateFormat: 'iso' as const,
    receipts: [{ id: 'existing', number: '1', date: '', description: '', amount: '0,00' }],
  }
  saveRequests([request])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  expect((screen.getByLabelText('Datum') as HTMLInputElement).value).toBe(currentDateExample('iso'))
  expect(loadRequests()[0].receipts.map((receipt) => receipt.date)).toEqual(['', currentDateExample('iso')])
})

test('selects a zero amount for replacement and shows the currency', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  const amount = screen.getByLabelText('Betrag') as HTMLInputElement
  expect(amount.parentElement?.parentElement?.textContent).toContain('€')
  expect(amount.getAttribute('aria-describedby')).toBe('receipt-currency')
  fireEvent.focus(amount)
  expect([amount.selectionStart, amount.selectionEnd]).toEqual([0, amount.value.length])
  fireEvent.change(amount, { target: { value: '-12,34' } })
  amount.setSelectionRange(1, 1)
  fireEvent.click(amount)
  expect([amount.selectionStart, amount.selectionEnd]).toEqual([1, 1])
})

test('formats digit-only receipt dates while preserving other text and cursor edits', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  const date = screen.getByLabelText('Datum') as HTMLInputElement
  fireEvent.change(date, { target: { value: '231' } })
  expect(date.value).toBe('23.1')
  fireEvent.change(date, { target: { value: '23122026' } })
  expect(date.value).toBe('23.12.2026')
  fireEvent.input(date, {
    inputType: 'deleteContentBackward',
    target: { value: '2312.2026', selectionStart: 2, selectionEnd: 2 },
  })
  expect(date.value).toBe('21.22.026')
  expect(date.selectionStart).toBe(1)
  fireEvent.change(date, { target: { value: 'unklar' } })
  expect(date.value).toBe('unklar')
})

test('formats digit-only receipt dates according to ISO settings', () => {
  saveRequests([{ ...createOpenRequest(), dateFormat: 'iso' }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  const date = screen.getByLabelText('Datum') as HTMLInputElement
  fireEvent.change(date, { target: { value: '20261' } })
  expect(date.value).toBe('2026-1')
  fireEvent.change(date, { target: { value: '20261223' } })
  expect(date.value).toBe('2026-12-23')
})

test('uses the default receipt date when generating the PDF', async () => {
  render(<App />)
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Test' } })
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH AA' } })
  fireEvent.click(screen.getByRole('switch', { name: 'Spende - Verzicht auf Erstattung' }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Test' } })
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  expect(vi.mocked(createReimbursementPdf).mock.calls[0][1].receipts[0].date).toBe(currentDateExample('german'))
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
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH AA' } })
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  expect(loadRequests()).toHaveLength(2)
  expect(screen.getAllByRole('button', { name: /^Bitte Abrechnungsstelle wählen/ }).length).toBeGreaterThan(0)
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH FLB' } })
  expect(screen.getAllByRole('button', { name: 'GH FLB' }).length).toBeGreaterThan(0)
  expect(screen.getByRole('heading', { name: 'Offene Anträge' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  expect(screen.getByRole('button', { name: /Beleg 1.*0,00/ })).toBeTruthy()
})

test('numbers new receipts after the highest existing integer without renumbering deletions', () => {
  render(<App />)
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH AA' } })
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Belegnummer'), { target: { value: '3' } })
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  expect((screen.getByLabelText('Belegnummer') as HTMLInputElement).value).toBe('4')
  fireEvent.click(screen.getByRole('button', { name: 'Beleg 1 löschen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  expect((screen.getByLabelText('Belegnummer') as HTMLInputElement).value).toBe('5')
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  expect((screen.getByLabelText('Belegnummer') as HTMLInputElement).value).toBe('1')
})

test('applies automatic numbering only to selected requests and new requests', () => {
  const { unmount } = render(<App />)
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH AA' } })
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH DON' } })
  navigate('Einstellungen')
  fireEvent.click(screen.getByRole('switch', { name: 'Automatische Belegnummerierung' }))
  fireEvent.click(screen.getAllByRole('checkbox', { name: 'Vorgabe übernehmen' })[0])
  fireEvent.click(screen.getByRole('button', { name: 'Vorgaben übernehmen' }))
  navigate('Offene Anträge')
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  expect((screen.getByLabelText('Belegnummer') as HTMLInputElement).value).toBe('1')
  fireEvent.click(screen.getByRole('button', { name: 'GH AA' }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  expect((screen.getByLabelText('Belegnummer') as HTMLInputElement).value).toBe('')
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  expect((screen.getByLabelText('Belegnummer') as HTMLInputElement).value).toBe('')
  unmount()
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'GH AA' }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  expect((screen.getByLabelText('Belegnummer') as HTMLInputElement).value).toBe('')
})

test('imports a version 1 backup and enables numbering for its legacy requests', async () => {
  const legacy = {
    format: 'gh-myreceipts-backup',
    version: 1,
    preferences: { applicantName: '', email: '', iban: '', billingOffice: '', donationWaiver: false },
    requests: [{
      id: 'legacy-request', applicantName: 'Erika Muster', email: '', iban: '', billingOffice: 'GH AA',
      donationWaiver: false, status: 'open', receipts: [],
    }],
  }
  render(<App />)
  navigate('Datensicherung')
  const file = new File([JSON.stringify(legacy)], 'legacy.json')
  fireEvent.change(screen.getByLabelText('Sicherungsdatei auswählen'), { target: { files: [file] } })
  expect((await screen.findByRole('status')).textContent).toContain('1 hinzugefügt')
  navigate('Offene Anträge')
  fireEvent.click(screen.getByRole('button', { name: 'GH AA' }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  expect((screen.getByLabelText('Belegnummer') as HTMLInputElement).value).toBe('1')
})

test('warns about matching trimmed receipt numbers but permits PDF generation', async () => {
  const request = {
    ...createOpenRequest(), applicantName: 'Erika Muster', billingOffice: 'GH AA', donationWaiver: true,
    receipts: ['1', '01', ' 1 '].map((number, index) => ({
      id: `receipt-${index}`, number, date: '21.12.2026', description: 'Material', amount: '1,00',
    })),
  }
  saveRequests([request])
  render(<App />)
  expect(screen.getByText(/Belegnummern.*mehrfach/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  fireEvent.click(screen.getByRole('button', { name: 'Beleg 3 löschen' }))
  expect(screen.queryByText(/Belegnummern.*mehrfach/)).toBeNull()
})

test('renumbers receipts only after confirmation and preserves data when cancelled', () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Belegnummer'), { target: { value: '20' } })
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Belege neu nummerieren' }))
  expect((screen.getByLabelText('Belegnummer') as HTMLInputElement).value).toBe('21')
  fireEvent.click(screen.getByRole('button', { name: 'Belege neu nummerieren' }))
  expect((screen.getByLabelText('Belegnummer') as HTMLInputElement).value).toBe('2')
  fireEvent.click(screen.getByRole('button', { name: /Beleg 1.*0,00/ }))
  expect((screen.getByLabelText('Belegnummer') as HTMLInputElement).value).toBe('1')
  expect(confirm).toHaveBeenCalledTimes(2)
})

test('requires closing the preview before renumbering receipts', async () => {
  const request = {
    ...createOpenRequest(), applicantName: 'Erika Muster', billingOffice: 'GH AA', donationWaiver: true,
    receipts: [{ id: 'receipt-1', number: '20', date: '21.12.2026', description: 'Material', amount: '1,00' }],
  }
  saveRequests([request])
  vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(screen.getByTitle('PDF-Vorschau')).toBeTruthy())
  fireEvent.click(screen.getByRole('button', { name: 'Vorschau schließen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Belege neu nummerieren' }))
  expect(screen.queryByTitle('PDF-Vorschau')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Belege neu nummerieren' }))
  expect(screen.queryByTitle('PDF-Vorschau')).toBeNull()
  expect(loadRequests()[0].receipts[0].number).toBe('1')
})

test('does not export stale automatic numbering settings changed in another tab', () => {
  render(<App />)
  navigate('Datensicherung')
  savePreferences({ ...createDefaultPreferences(), automaticReceiptNumbering: false })
  fireEvent.click(screen.getByRole('button', { name: 'Sicherung exportieren' }))
  expect(screen.getByRole('alert').textContent).toContain('zwischenzeitlich geändert')
  expect(URL.createObjectURL).not.toHaveBeenCalled()
})

test('offers an office already used by another open request', () => {
  cleanup()
  render(<App />)
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH FLB' } })
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  const officeSelect = screen.getByLabelText('Abrechnungsstelle') as HTMLSelectElement
  expect(Array.from(officeSelect.options).some((option) => option.value === 'GH FLB')).toBe(true)
  fireEvent.change(officeSelect, { target: { value: 'GH FLB' } })
  expect(loadRequests().map((request) => request.billingOffice)).toEqual(['GH FLB', 'GH FLB'])
})

test('asks for a free office when the default is occupied and permits cancellation', () => {
  savePreferences({
    ...createDefaultPreferences(),
    applicantName: 'Erika Muster', email: 'erika@example.test', iban: '',
    donationWaiver: true, billingOffice: 'GH AA',
  })
  render(<App />)
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
  expect((screen.getByLabelText('Abrechnungsstelle') as HTMLSelectElement).value).toBe('GH AA')

  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  let dialog = screen.getByRole('dialog', { name: 'Abrechnungsstelle wählen' })
  expect(loadRequests()).toHaveLength(1)
  expect(within(dialog).queryByRole('button', { name: 'Antrag erstellen' })).toBeNull()
  expect(within(dialog).queryByRole('button', { name: 'GH AA' })).toBeNull()
  expect(within(dialog).getByRole('button', { name: 'GH FLB' })).toBeTruthy()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Abbrechen' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(loadRequests()).toHaveLength(1)

  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  dialog = screen.getByRole('dialog', { name: 'Abrechnungsstelle wählen' })
  fireEvent.click(within(dialog).getByRole('button', { name: 'GH FLB' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  const office = screen.getByLabelText('Abrechnungsstelle') as HTMLSelectElement
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
  expect((screen.getByLabelText('E-Mail-Adresse') as HTMLInputElement).value).toBe('erika@example.test')
  expect((screen.getByRole('switch', { name: 'Spende - Verzicht auf Erstattung' }) as HTMLInputElement).checked).toBe(true)
  expect(office.value).toBe('GH FLB')
  expect(Array.from(office.options).some((option) => option.value === 'GH AA')).toBe(true)
  expect(screen.queryByRole('status')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'GH AA' }))
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH DON' } })
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  expect((screen.getByLabelText('Abrechnungsstelle') as HTMLSelectElement).value).toBe('GH AA')
  expect(screen.queryByRole('status')).toBeNull()
})

test.each(['GH AA', '', 'GH Zentrale'])(
  'automatically assigns the only remaining office when the default is %s', (defaultOffice) => {
    savePreferences({ ...createDefaultPreferences(), billingOffice: defaultOffice })
    saveRequests(billingOffices.slice(0, -1).map((billingOffice) => ({ ...createOpenRequest(), billingOffice })))
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(loadRequests()).toHaveLength(billingOffices.length)
    expect(loadRequests().at(-1)?.billingOffice).toBe('GH Zentrale')
  },
)

test('cancels the office selection with Escape without creating a request', () => {
  savePreferences({ ...createDefaultPreferences(), billingOffice: 'GH AA' })
  saveRequests([{ ...createOpenRequest(), billingOffice: 'GH AA' }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  const dialog = screen.getByRole('dialog', { name: 'Abrechnungsstelle wählen' })
  fireEvent.keyDown(within(dialog).getByRole('button', { name: 'GH DON' }), { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(loadRequests()).toHaveLength(1)
})

test('blocks creating requests while an open request is unassigned or all offices are occupied', () => {
  const requests = billingOffices.map((billingOffice) => ({ ...createOpenRequest(), billingOffice }))
  saveRequests(requests)
  render(<App />)
  const add = screen.getByRole('button', { name: 'Neuen Antrag erstellen' }) as HTMLButtonElement
  expect(add.disabled).toBe(true)
  expect(screen.getByText(/Alle Abrechnungsstellen haben bereits einen offenen Antrag/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: '' } })
  expect(add.disabled).toBe(true)
  expect(screen.getByText(/Weise zuerst.*eine Abrechnungsstelle zu/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH AA' } })
  expect(add.disabled).toBe(true)
})

test('allows another new request only after the previous unassigned request receives an office', () => {
  render(<App />)
  const add = screen.getByRole('button', { name: 'Neuen Antrag erstellen' }) as HTMLButtonElement
  expect(add.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH AA' } })
  expect(add.disabled).toBe(false)
  fireEvent.click(add)
  expect(loadRequests()).toHaveLength(2)
  expect((screen.getByLabelText('Abrechnungsstelle') as HTMLSelectElement).value).toBe('')
  expect(add.disabled).toBe(true)
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH DON' } })
  expect(add.disabled).toBe(false)
})

test('does not count submitted requests as occupied default offices', () => {
  savePreferences({ ...createDefaultPreferences(), billingOffice: 'GH AA' })
  saveRequests([
    { ...createOpenRequest(), status: 'submitted', billingOffice: 'GH AA' },
    { ...createOpenRequest(), billingOffice: 'GH DON' },
  ])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  expect((screen.getByLabelText('Abrechnungsstelle') as HTMLSelectElement).value).toBe('GH AA')
})

test('applies the same default office to an additional selected request', () => {
  render(<App />)
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH AA' } })
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH DON' } })
  navigate('Einstellungen')
  fireEvent.change(screen.getByLabelText('Vorgabe Name, Vorname'), { target: { value: 'Erika Muster' } })
  fireEvent.change(screen.getByLabelText('Vorgabe Abrechnungsstelle'), { target: { value: 'GH AA' } })
  fireEvent.click(screen.getAllByRole('checkbox', { name: 'Vorgabe übernehmen' })[1])
  fireEvent.click(screen.getByRole('button', { name: 'Vorgaben übernehmen' }))
  expect(screen.queryByRole('status')).toBeNull()
  navigate('Offene Anträge')
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
  expect((screen.getByLabelText('Abrechnungsstelle') as HTMLSelectElement).value).toBe('GH AA')
  expect(screen.getAllByRole('button', { name: /^GH AA/ })).toHaveLength(2)
})

test('distinguishes open requests with the same office when selecting preference adoption', () => {
  saveRequests([
    { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Erster' },
    { ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Zweiter' },
  ])
  render(<App />)
  navigate('Einstellungen')
  const choices = screen.getAllByRole('checkbox', { name: 'Vorgabe übernehmen' })
  expect(document.getElementById(choices[0].getAttribute('aria-describedby')!)?.textContent).toContain('Erster')
  expect(document.getElementById(choices[1].getAttribute('aria-describedby')!)?.textContent).toContain('Zweiter')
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
  navigate('Einstellungen')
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
  navigate('Offene Anträge')
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Erika Muster')
  expect((screen.getByLabelText('E-Mail-Adresse') as HTMLInputElement).value).toBe('erika@example.test')
})

test('enables preference adoption only while an open request is selected', () => {
  render(<App />)
  navigate('Einstellungen')
  const group = screen.getByRole('group', { name: 'Offene Anträge übernehmen' })
  const apply = within(group).getByRole('button', { name: 'Vorgaben übernehmen' }) as HTMLButtonElement
  const choice = within(group).getByRole('checkbox', { name: 'Vorgabe übernehmen' })
  expect(apply.disabled).toBe(true)
  fireEvent.click(choice)
  expect(apply.disabled).toBe(false)
  fireEvent.click(choice)
  expect(apply.disabled).toBe(true)
})

test('disables preference adoption when there are no open requests', () => {
  saveRequests([{ ...createOpenRequest(), status: 'submitted' }])
  render(<App />)
  navigate('Einstellungen')
  const group = screen.getByRole('group', { name: 'Offene Anträge übernehmen' })
  expect(within(group).queryByRole('checkbox')).toBeNull()
  expect((within(group).getByRole('button', { name: 'Vorgaben übernehmen' }) as HTMLButtonElement).disabled).toBe(true)
})

test('invalidates an existing PDF preview after applying preferences', async () => {
  render(<App />)
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Erika Muster' } })
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH FLB' } })
  fireEvent.click(screen.getByRole('switch', { name: 'Spende - Verzicht auf Erstattung' }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '21.12.2026' } })
  fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Testmaterial' } })
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(screen.getByTitle('PDF-Vorschau')).toBeTruthy())

  fireEvent.click(screen.getByRole('button', { name: 'Vorschau schließen' }))
  navigate('Einstellungen')
  fireEvent.change(screen.getByLabelText('Vorgabe Name, Vorname'), { target: { value: 'Max Muster' } })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Vorgabe übernehmen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Vorgaben übernehmen' }))
  navigate('Offene Anträge')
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
  fireEvent.click(screen.getByRole('switch', { name: 'Spende - Verzicht auf Erstattung' }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '21.12.2026' } })
  fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Testmaterial' } })
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())

  navigate('Einstellungen')
  fireEvent.change(screen.getByLabelText('Vorgabe Name, Vorname'), { target: { value: 'Max Muster' } })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Vorgabe übernehmen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Vorgaben übernehmen' }))
  navigate('Offene Anträge')
  await act(async () => resolvePdf(new Uint8Array([37, 80, 68, 70])))
  expect(screen.queryByTitle('PDF-Vorschau')).toBeNull()
  expect(URL.createObjectURL).not.toHaveBeenCalled()
})

test('discards a pending preview when submission settings change during generation', async () => {
  let resolvePdf: (pdf: Uint8Array) => void = () => {}
  vi.mocked(createReimbursementPdf).mockImplementationOnce(() => new Promise((resolve) => {
    resolvePdf = resolve
  }))
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  navigate('Einstellungen')
  fireEvent.click(screen.getByRole('switch', { name: 'Datum beim Einreichen automatisch einfügen' }))
  navigate('Offene Anträge')
  await act(async () => resolvePdf(new Uint8Array([37, 80, 68, 70])))
  expect(screen.queryByRole('dialog', { name: 'PDF-Vorschau' })).toBeNull()
  expect(URL.createObjectURL).not.toHaveBeenCalled()
})

test('does not open a pending preview after switching to another request', async () => {
  let resolvePdf: (pdf: Uint8Array) => void = () => {}
  vi.mocked(createReimbursementPdf).mockImplementationOnce(() => new Promise((resolve) => {
    resolvePdf = resolve
  }))
  const first = {
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Erster', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }
  const second = { ...createOpenRequest(), billingOffice: 'GH DON', applicantName: 'Zweiter' }
  saveRequests([first, second])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  fireEvent.click(screen.getByRole('button', { name: 'GH DON' }))
  await act(async () => resolvePdf(new Uint8Array([37, 80, 68, 70])))
  expect(screen.queryByRole('dialog', { name: 'PDF-Vorschau' })).toBeNull()
  expect((screen.getByLabelText('Name, Vorname') as HTMLInputElement).value).toBe('Zweiter')
})

test('reports settings changed in another tab while generating a preview', async () => {
  let resolvePdf: (pdf: Uint8Array) => void = () => {}
  vi.mocked(createReimbursementPdf).mockImplementationOnce(() => new Promise((resolve) => {
    resolvePdf = resolve
  }))
  saveRequests([{
    ...createOpenRequest(), billingOffice: 'GH AA', applicantName: 'Test', donationWaiver: true,
    receipts: [{ id: 'one', number: '1', date: '21.12.2026', description: 'Test', amount: '1,00' }],
  }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  savePreferences({ ...createDefaultPreferences(), automaticSignatureDate: false })
  await act(async () => resolvePdf(new Uint8Array([37, 80, 68, 70])))
  expect(screen.queryByRole('dialog', { name: 'PDF-Vorschau' })).toBeNull()
  expect(screen.getByRole('alert').textContent).toContain('Einstellungen')
})

test('opens configuration on a separate page and returns to the request', () => {
  cleanup()
  render(<App />)
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Erika Muster' } })
  navigate('Einstellungen')
  expect(screen.getByRole('heading', { name: 'Einstellungen' })).toBeTruthy()
  expect(screen.queryByLabelText('Name, Vorname')).toBeNull()
  navigate('Offene Anträge')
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
  navigate('Einstellungen')
  window.history.replaceState(null, '', window.location.pathname)
  fireEvent.popState(window)
  expect(screen.getByLabelText('Name, Vorname')).toBeTruthy()
  window.history.replaceState(null, '', '#konfiguration')
  fireEvent.popState(window)
  expect(screen.getByRole('heading', { name: 'Einstellungen' })).toBeTruthy()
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

test('collapses receipt controls independently while keeping the total and edits', async () => {
  render(<App />)
  fireEvent.change(screen.getByLabelText('Name, Vorname'), { target: { value: 'Erika Muster' } })
  fireEvent.change(screen.getByLabelText('Abrechnungsstelle'), { target: { value: 'GH AA' } })
  fireEvent.click(screen.getByRole('switch', { name: 'Spende - Verzicht auf Erstattung' }))
  fireEvent.click(screen.getByRole('button', { name: 'Beleg hinzufügen' }))
  fireEvent.change(screen.getByLabelText('Datum'), { target: { value: '22.12.2026' } })
  fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Testmaterial' } })
  fireEvent.change(screen.getByLabelText('Betrag'), { target: { value: '12,34' } })

  const receipts = screen.getByRole('button', { name: /Belege.*Gesamtbetrag: 12,34 €/ })
  expect(receipts.getAttribute('aria-expanded')).toBe('true')
  fireEvent.click(receipts)
  expect(receipts.getAttribute('aria-expanded')).toBe('false')
  expect(screen.getByRole('button', { name: 'Beleg hinzufügen' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Belege neu nummerieren' })).toBeNull()
  expect(screen.queryByLabelText('Beschreibung')).toBeNull()
  expect(screen.getByLabelText('Name, Vorname')).toBeTruthy()
  expect(receipts.textContent).toContain('Gesamtbetrag: 12,34 €')

  fireEvent.click(screen.getByRole('button', { name: 'PDF erzeugen' }))
  await waitFor(() => expect(createReimbursementPdf).toHaveBeenCalled())
  fireEvent.click(receipts)
  expect((screen.getByLabelText('Beschreibung') as HTMLInputElement).value).toBe('Testmaterial')
  expect(screen.getByRole('button', { name: 'Beleg hinzufügen' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Belege neu nummerieren' })).toBeTruthy()
})

test('keeps duplicate receipt warnings visible when the receipt section is collapsed', () => {
  const request = {
    ...createOpenRequest(),
    receipts: ['1', '1'].map((number, index) => ({
      id: `receipt-${index}`, number, date: '', description: '', amount: '1,00',
    })),
  }
  saveRequests([request])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /Belege.*Gesamtbetrag/ }))
  expect(screen.getByText(/Belegnummern sind mehrfach/)).toBeTruthy()
})

test('updates the collapsed receipt total when switching requests', () => {
  const first = {
    ...createOpenRequest(), billingOffice: 'GH AA',
    receipts: [{ id: 'first', number: '1', date: '', description: '', amount: '1,00' }],
  }
  const second = {
    ...createOpenRequest(), billingOffice: 'GH DON',
    receipts: [{ id: 'second', number: '1', date: '', description: '', amount: '2,50' }],
  }
  saveRequests([first, second])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /Belege.*Gesamtbetrag/ }))
  fireEvent.click(screen.getByRole('button', { name: 'GH DON' }))
  expect(screen.getByRole('button', { name: /Belege.*Gesamtbetrag: 2,50 €/ }).getAttribute('aria-expanded')).toBe('false')
})

test('closes the PDF preview before switching open requests', async () => {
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

  fireEvent.click(screen.getByRole('button', { name: 'Vorschau schließen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Neuen Antrag erstellen' }))
  expect(screen.queryByTitle('PDF-Vorschau')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'GH FLB' }))
  expect(screen.queryByTitle('PDF-Vorschau')).toBeNull()
})
