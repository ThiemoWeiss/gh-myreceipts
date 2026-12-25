import { useEffect, useId, useRef, useState } from 'react'
import type { ReceiptSuggestionMatch } from './preferencesStore'
import type { ReimbursementRequest } from './requestStore'

type Props = {
  value: string
  disabled: boolean
  enabled: boolean
  match: ReceiptSuggestionMatch
  requests: ReimbursementRequest[]
  onChange: (value: string) => void
}

function normalized(value: string): string {
  return value.normalize('NFC').toLocaleLowerCase('de-DE')
}

export function ReceiptDescriptionInput({ value, disabled, enabled, match, requests, onChange }: Props) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const seen = new Set<string>()
  const descriptions = requests
    .filter((request) => request.status === 'submitted')
    .flatMap((request) => request.receipts.map((receipt) => receipt.description))
    .filter((description) => {
      const key = normalized(description.trim())
      if (!key || seen.has(key)) return false
      seen.add(key)
      return true
    })
  const query = normalized(value)
  const matches = descriptions.filter((description) => {
    const text = normalized(description)
    return match === 'starts' ? text.startsWith(query) : text.includes(query)
  })
  const expanded = enabled && !disabled && open && matches.length > 0
  const active = expanded && activeIndex >= 0 && activeIndex < matches.length ? activeIndex : -1

  useEffect(() => {
    if (active < 0) return
    const option = listRef.current?.children.item(active)
    if (option instanceof HTMLElement && typeof option.scrollIntoView === 'function') {
      option.scrollIntoView({ block: 'nearest' })
    }
  }, [active])

  const select = (description: string) => {
    onChange(description)
    inputRef.current?.focus()
    setOpen(false)
    setActiveIndex(-1)
  }

  return (
    <div className="receipt-description-input">
      <label htmlFor={id}>Beschreibung</label>
      <input
        id={id}
        ref={inputRef}
        value={value}
        disabled={disabled}
        role={enabled && !disabled ? 'combobox' : undefined}
        aria-autocomplete={enabled && !disabled ? 'list' : undefined}
        aria-expanded={enabled && !disabled ? expanded : undefined}
        aria-controls={expanded ? `${id}-list` : undefined}
        aria-activedescendant={active >= 0 ? `${id}-option-${active}` : undefined}
        autoComplete="off"
        onFocus={() => { setOpen(true); setActiveIndex(-1) }}
        onClick={() => { setOpen(true); setActiveIndex(-1) }}
        onBlur={() => { setOpen(false); setActiveIndex(-1) }}
        onChange={(event) => {
          onChange(event.target.value)
          setOpen(true)
          setActiveIndex(-1)
        }}
        onKeyDown={(event) => {
          if (!enabled || disabled) return
          if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && matches.length > 0) {
            event.preventDefault()
            setOpen(true)
            setActiveIndex((current) => event.key === 'ArrowDown'
              ? (current + 1) % matches.length
              : current <= 0 ? matches.length - 1 : current - 1)
          } else if (event.key === 'Enter' && active >= 0) {
            event.preventDefault()
            select(matches[active])
          } else if (event.key === 'Escape' && expanded) {
            event.preventDefault()
            setOpen(false)
            setActiveIndex(-1)
          }
        }}
      />
      {expanded && (
        <ul ref={listRef} id={`${id}-list`} className="receipt-suggestions" role="listbox" aria-label="Belegtextvorschläge">
          {matches.map((description, index) => (
            <li
              id={`${id}-option-${index}`}
              key={normalized(description.trim())}
              role="option"
              aria-selected={index === active}
              onPointerDown={(event) => event.preventDefault()}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => select(description)}
            >
              {description}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
