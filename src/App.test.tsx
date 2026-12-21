import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import App from './App'

test('shows the reimbursement form', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'GH MyReceipts' })).toBeTruthy()
  expect(screen.getByLabelText('Name, Vorname')).toBeTruthy()
  expect(screen.getByLabelText('E-Mail-Adresse')).toBeTruthy()
  expect(screen.getByLabelText('IBAN')).toBeTruthy()
  expect(screen.getByLabelText('Abrechnungsstelle')).toBeTruthy()
  expect(screen.getByLabelText('Belegnummer')).toBeTruthy()
  expect(screen.getByLabelText('Datum')).toBeTruthy()
  expect(screen.getByLabelText('Beschreibung')).toBeTruthy()
  expect(screen.getByLabelText('Betrag')).toBeTruthy()
})
