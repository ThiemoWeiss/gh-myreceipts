function formatCharacters(characters: string): string {
  return characters.match(/.{1,4}/g)?.join(' ') ?? ''
}

export function formatIbanInput(
  value: string,
  previous: string,
  cursor: number,
  inputType: string,
): { value: string; cursor: number } {
  let characters = value.replace(/\s/g, '').toUpperCase()
  if (!/^[a-zA-Z0-9\s]*$/.test(value) || characters.length > 22
    || !/^(?:[A-Z]{0,2}|[A-Z]{2}\d*)$/.test(characters)) {
    return { value, cursor }
  }

  let characterCursor = value.slice(0, cursor).replace(/\s/g, '').length
  if ((inputType === 'deleteContentBackward' || inputType === 'deleteContentForward')
    && previous[cursor] === ' '
    && previous.slice(0, cursor) + previous.slice(cursor + 1) === value) {
    const index = inputType === 'deleteContentBackward' ? characterCursor - 1 : characterCursor
    if (index >= 0 && index < characters.length) {
      characters = characters.slice(0, index) + characters.slice(index + 1)
      if (inputType === 'deleteContentBackward') characterCursor -= 1
    }
  }

  const formatted = formatCharacters(characters)
  let position = 0
  let seen = 0
  while (position < formatted.length && seen < characterCursor) {
    if (formatted[position] !== ' ') seen += 1
    position += 1
  }
  return { value: formatted, cursor: position }
}

export function displayIban(value: string): string {
  return formatIbanInput(value, '', value.length, '').value
}

export function isValidIban(value: string): boolean {
  if (!/^[a-zA-Z0-9\s]*$/.test(value)) return false
  const characters = value.replace(/\s/g, '').toUpperCase()
  if (!/^[A-Z]{2}\d{20}$/.test(characters)) return false
  const checkDigits = Number(characters.slice(2, 4))
  if (checkDigits < 2 || checkDigits > 98) return false
  const rearranged = characters.slice(4) + characters.slice(0, 4)
  let remainder = 0
  for (const character of rearranged) {
    const digits = /[A-Z]/.test(character) ? String(character.charCodeAt(0) - 55) : character
    for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97
  }
  return remainder === 1
}
