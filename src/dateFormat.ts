export type DateFormat = 'german' | 'iso'

export function isDateFormat(value: unknown): value is DateFormat {
  return value === 'german' || value === 'iso'
}

function dateParts(value: string): { year: number; month: number; day: number } | null {
  const german = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value)
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!german && !iso) return null
  const year = Number(german ? german[3] : iso![1])
  const month = Number(german ? german[2] : iso![2])
  const day = Number(german ? german[1] : iso![3])
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth[month - 1]) return null
  return { year, month, day }
}

export function isValidDate(value: string): boolean {
  return dateParts(value) !== null
}

export function formatDate(value: string, format: DateFormat): string {
  const date = dateParts(value)
  if (!date) return value
  const year = String(date.year).padStart(4, '0')
  const month = String(date.month).padStart(2, '0')
  const day = String(date.day).padStart(2, '0')
  return format === 'german' ? `${day}.${month}.${year}` : `${year}-${month}-${day}`
}

export function formatDateInput(
  value: string,
  previous: string,
  format: DateFormat,
  cursor: number,
  inputType: string,
): { value: string; cursor: number } {
  const separator = format === 'german' ? '.' : '-'
  const allowed = format === 'german' ? /^[\d.]*$/ : /^[\d-]*$/
  const first = format === 'german' ? 2 : 4
  const second = first + 2
  const formatDigits = (digits: string) => digits.slice(0, first)
    + (digits.length > first ? separator + digits.slice(first, second) : '')
    + (digits.length > second ? separator + digits.slice(second) : '')
  const isCanonical = (text: string) => {
    const digits = text.replace(/\D/g, '')
    const formatted = formatDigits(digits)
    return text === formatted || ((digits.length === first || digits.length === second)
      && text === formatted + separator)
  }
  let digits = value.replace(/\D/g, '')
  const editingCanonicalDate = previous.includes(separator) && isCanonical(previous)
    && (inputType === 'insertText' || inputType === 'deleteContentBackward' || inputType === 'deleteContentForward')
  if (!allowed.test(value) || digits.length > 8
    || (!/^\d*$/.test(value) && !isCanonical(value) && !editingCanonicalDate)) {
    return { value, cursor }
  }

  let digitCursor = value.slice(0, cursor).replace(/\D/g, '').length
  if ((inputType === 'deleteContentBackward' || inputType === 'deleteContentForward')
    && previous[cursor] === separator
    && previous.slice(0, cursor) + previous.slice(cursor + 1) === value) {
    const index = inputType === 'deleteContentBackward' ? digitCursor - 1 : digitCursor
    if (index >= 0 && index < digits.length) {
      digits = digits.slice(0, index) + digits.slice(index + 1)
      if (inputType === 'deleteContentBackward') digitCursor -= 1
    }
  }

  const formatted = formatDigits(digits)
  if (isCanonical(value) && value.endsWith(separator)) {
    return { value, cursor }
  }

  let position = 0
  let seen = 0
  while (position < formatted.length && seen < digitCursor) {
    if (/\d/.test(formatted[position])) seen += 1
    position += 1
  }
  return { value: formatted, cursor: position }
}

export function currentDateExample(format: DateFormat): string {
  const today = new Date()
  const date = `${String(today.getFullYear()).padStart(4, '0')}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  return formatDate(date, format)
}
