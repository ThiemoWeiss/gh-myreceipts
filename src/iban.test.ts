import { describe, expect, test } from 'vitest'
import { formatIbanInput, isValidIban } from './iban'

describe('IBAN input', () => {
  test('formats lowercase and pasted IBANs in blocks of four', () => {
    expect(formatIbanInput('de36000000000000000000', '', 22, 'insertText'))
      .toEqual({ value: 'DE36 0000 0000 0000 0000 00', cursor: 27 })
    expect(formatIbanInput('DE36 0000 0000 0000 0000 00', '', 27, 'insertFromPaste'))
      .toEqual({ value: 'DE36 0000 0000 0000 0000 00', cursor: 27 })
  })

  test('keeps cursor position when inserting or deleting near a separator', () => {
    expect(formatIbanInput('DE361 000', 'DE36 000', 5, 'insertText'))
      .toEqual({ value: 'DE36 1000', cursor: 6 })
    expect(formatIbanInput('DE360000', 'DE36 0000', 4, 'deleteContentBackward'))
      .toEqual({ value: 'DE30 000', cursor: 3 })
  })

  test('preserves invalid or too long input instead of silently losing data', () => {
    expect(formatIbanInput('DE36 A', '', 6, 'insertFromPaste').value).toBe('DE36 A')
    expect(formatIbanInput('DE360000000000000000000', '', 23, 'insertFromPaste').value)
      .toBe('DE360000000000000000000')
  })

  test.each([
    ['DE36 0000 0000 0000 0000 00', true],
    ['de36000000000000000000', true],
    ['DE37000000000000000000', false],
    ['DE98000000000000000048', true],
    ['DE01000000000000000048', false],
    ['DE3600000000000000000', false],
    ['D136000000000000000000', false],
    ['DE36A00000000000000000', false],
    ['DE36-000000000000000000', false],
  ])('validates structure and check digits for %s', (value, expected) => {
    expect(isValidIban(value)).toBe(expected)
  })
})
