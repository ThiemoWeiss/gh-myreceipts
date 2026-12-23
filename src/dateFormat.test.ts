import { describe, expect, test } from 'vitest'
import { formatDate, formatDateInput, isValidDate } from './dateFormat'

describe('receipt date formats', () => {
  test('converts valid dates in either supported format without changing invalid text', () => {
    expect(formatDate('29.02.2024', 'iso')).toBe('2024-02-29')
    expect(formatDate('2026-12-21', 'german')).toBe('21.12.2026')
    expect(formatDate('31.02.2026', 'iso')).toBe('31.02.2026')
    expect(formatDate('02/03/2026', 'iso')).toBe('02/03/2026')
    expect(formatDate('unvollständig', 'iso')).toBe('unvollständig')
  })

  test('checks calendar boundaries and leap years', () => {
    for (const date of ['29.02.2000', '2024-02-29', '31.12.9999', '01.01.0001']) {
      expect(isValidDate(date)).toBe(true)
    }
    for (const date of ['29.02.1900', '2023-02-29', '31.04.2026', '00.01.2026', '01.01.0000', '1.1.2026']) {
      expect(isValidDate(date)).toBe(false)
    }
  })

  test('preserves nonstandard text and handles edits next to date separators', () => {
    expect(formatDateInput('1.2', '1.', 'german', 3, 'insertText').value).toBe('1.2')
    expect(formatDateInput('31.02.2026', '', 'german', 10, 'insertFromPaste').value).toBe('31.02.2026')
    expect(formatDateInput('2312.2026', '23.12.2026', 'german', 2, 'deleteContentForward'))
      .toEqual({ value: '23.22.026', cursor: 2 })
  })
})
