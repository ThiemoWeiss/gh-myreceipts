import { useState } from 'react'
import type { ReactNode } from 'react'
import { formatDate, isValidDate } from './dateFormat'
import type { DateFormat } from './dateFormat'
import type { ReimbursementRequest } from './requestStore'

type Grouping = 'office' | 'submissionDate' | 'receiptDate'
type Direction = 'asc' | 'desc'

type Props = {
  requests: ReimbursementRequest[]
  activeRequestId: string
  dateFormat: DateFormat
  disabled: boolean
  expandedOccurrence: string | null
  autoOpenOffice: string | null
  details: ReactNode
  onToggle: (id: string, occurrence: string) => void
  onDelete: (request: ReimbursementRequest) => void
  onGroupingChange: () => void
}

export function SubmittedRequestList({ requests, activeRequestId, dateFormat, disabled, expandedOccurrence, autoOpenOffice, details, onToggle, onDelete, onGroupingChange }: Props) {
  const [grouping, setGrouping] = useState<Grouping>('office')
  const [direction, setDirection] = useState<Direction>('asc')
  const groups = new Map<string, ReimbursementRequest[]>()

  for (const request of requests) {
    const keys = grouping === 'office' ? [request.billingOffice]
      : grouping === 'submissionDate' ? [request.submittedDate ?? '']
        : request.receipts.length === 0 ? [''] : request.receipts.map((receipt) =>
          isValidDate(receipt.date) ? formatDate(receipt.date, 'iso') : '')
    for (const key of new Set(keys)) {
      const group = groups.get(key) ?? []
      group.push(request)
      groups.set(key, group)
    }
  }

  const sortedGroups = Array.from(groups.entries()).sort(([left], [right]) => {
    if (!left) return right ? 1 : 0
    if (!right) return -1
    const order = left.localeCompare(right, 'de')
    return direction === 'asc' ? order : -order
  })

  return (
    <div className="submitted-groups">
      <div className="submitted-group-controls">
        <label>
          Gruppieren nach
          <select value={grouping} disabled={disabled} onChange={(event) => {
            const value = event.target.value
            if (value !== 'office' && value !== 'submissionDate' && value !== 'receiptDate') return
            setGrouping(value)
            setDirection(value === 'office' ? 'asc' : 'desc')
            onGroupingChange()
          }}>
            <option value="office">Abrechnungsstelle</option>
            <option value="submissionDate">Einreichungsdatum</option>
            <option value="receiptDate">Belegdatum</option>
          </select>
        </label>
        <label>
          Sortierung der Gruppen
          <select value={direction} disabled={disabled} onChange={(event) => {
            if (event.target.value === 'asc' || event.target.value === 'desc') setDirection(event.target.value)
          }}>
            <option value="asc">Aufsteigend</option>
            <option value="desc">Absteigend</option>
          </select>
        </label>
      </div>
      {sortedGroups.map(([key, group]) => {
        const label = key
          ? grouping === 'office' ? key : formatDate(key, dateFormat)
          : grouping === 'office' ? 'Abrechnungsstelle unbekannt'
            : grouping === 'submissionDate' ? 'Einreichungsdatum unbekannt' : 'Belegdatum unbekannt oder ungültig'
        return (
          <details key={`${grouping}:${key}`} className="submitted-group"
            open={grouping === 'office' && key === autoOpenOffice ? true : undefined}>
            <summary>{label} ({group.length})</summary>
            <div className="submitted-group-requests">
              {[...group].sort((left, right) =>
                (right.submittedDate ?? '').localeCompare(left.submittedDate ?? '')).map((request, index) => {
                const occurrence = JSON.stringify([grouping, key, request.id])
                const expanded = occurrence === expandedOccurrence && request.id === activeRequestId
                const duplicates = group.filter((item) => item.applicantName === request.applicantName
                  && (grouping === 'office' || item.billingOffice === request.billingOffice)).length > 1
                const label = [
                  grouping === 'office' ? '' : request.billingOffice || 'Keine Abrechnungsstelle',
                  request.applicantName || 'ohne Namen',
                  duplicates && grouping !== 'submissionDate' && !(grouping === 'receiptDate' && request.submittedDate === key)
                    ? request.submittedDate ? formatDate(request.submittedDate, dateFormat) : 'Datum unbekannt' : '',
                  duplicates ? `Antrag ${index + 1}` : '',
                ].filter(Boolean).join(' · ')
                return (
                  <article key={request.id} className="submitted-request">
                    <div className="submitted-request-row">
                      <button type="button" disabled={disabled} aria-expanded={expanded}
                        className={expanded ? 'active-request submitted-request-toggle' : 'submitted-request-toggle'}
                        onClick={() => onToggle(request.id, occurrence)}>
                        <span aria-hidden="true">{expanded ? '▾' : '▸'}</span>
                        <span className="submitted-request-label">{label}</span>
                      </button>
                      <button type="button" className="delete-receipt" disabled={disabled}
                        aria-label={`Antrag ${label} löschen`} onClick={() => onDelete(request)}>
                        <svg aria-hidden="true" fill="none" height="20" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="20">
                          <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7" />
                        </svg>
                      </button>
                    </div>
                    {expanded && <div className="submitted-request-details">{details}</div>}
                  </article>
                )
              })}
            </div>
          </details>
        )
      })}
    </div>
  )
}
