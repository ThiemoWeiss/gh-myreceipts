import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ChangeEvent, PointerEvent } from 'react'
import { signatureDataUrl } from './requestStore'
import type { Signature } from './requestStore'

type Props = {
  signature: Signature | null
  disabled: boolean
  dateExample: string
  onChange: (signature: Signature | null) => void
}

export function SignatureSettings({ signature, disabled, dateExample, onChange }: Props) {
  const [error, setError] = useState('')
  const generation = useRef(0)
  const disabledRef = useRef(disabled)
  useLayoutEffect(() => { disabledRef.current = disabled }, [disabled])
  const drag = useRef<{ x: number; y: number; offsetX: number; offsetY: number } | null>(null)
  useEffect(() => () => { generation.current += 1 }, [])

  const selectImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || disabled) return
    const current = ++generation.current
    setError('')
    if (file.type && file.type !== 'image/jpeg' && file.type !== 'image/png'
      && file.type !== 'application/octet-stream') {
      setError('Bitte eine JPG- oder PNG-Datei auswählen.')
      return
    }
    const reader = new FileReader()
    reader.onerror = () => {
      if (current === generation.current) setError('Die Bilddatei konnte nicht gelesen werden.')
    }
    reader.onload = () => {
      if (current !== generation.current) return
      if (disabledRef.current) {
        setError('Die Unterschrift wurde nicht übernommen, weil die Einstellungen gesperrt sind.')
        return
      }
      const source = reader.result
      const encoded = typeof source === 'string' ? source.split(',')[1] : undefined
      const format = encoded?.startsWith('/9j/') ? 'jpeg' : encoded?.startsWith('iVBORw0KGgo') ? 'png' : null
      if (!format || (file.type && file.type !== 'application/octet-stream' && file.type !== `image/${format}`)) {
        setError('Die ausgewählte Datei ist kein lesbares JPG oder PNG.')
        return
      }
      const image = new Image()
      image.onerror = () => {
        if (current === generation.current) setError('Die Bilddatei konnte nicht angezeigt werden.')
      }
      image.onload = () => {
        if (current !== generation.current) return
        if (disabledRef.current) {
          setError('Die Unterschrift wurde nicht übernommen, weil die Einstellungen gesperrt sind.')
          return
        }
        try {
          const canvas = document.createElement('canvas')
          canvas.width = image.naturalWidth
          canvas.height = image.naturalHeight
          const context = canvas.getContext('2d')
          if (!context || !canvas.width || !canvas.height) throw new Error('Invalid image')
          context.drawImage(image, 0, 0)
          const mime = `image/${format}`
          const normalized = canvas.toDataURL(mime, 0.95)
          const prefix = `data:${mime};base64,`
          if (!normalized.startsWith(prefix)) throw new Error('Invalid image')
          onChange({
            ...(format === 'png'
              ? { png: normalized.slice(prefix.length) }
              : { jpeg: normalized.slice(prefix.length) }),
            offsetX: signature?.offsetX ?? 0,
            offsetY: signature?.offsetY ?? 0,
            scale: signature?.scale ?? 100,
          })
        } catch {
          setError('Die Bilddatei konnte nicht verarbeitet werden. Die bisherige Unterschrift bleibt erhalten.')
        }
      }
      image.src = `data:image/${format};base64,${encoded}`
    }
    try {
      reader.readAsDataURL(file)
    } catch {
      setError('Die Bilddatei konnte nicht gelesen werden.')
    }
  }

  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (disabled) {
      drag.current = null
      return
    }
    if (!signature || !drag.current) return
    const bounds = event.currentTarget.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const pointsToMm = 25.4 / 72
    const offsetX = drag.current.offsetX + (event.clientX - drag.current.x) * 500 / bounds.width * pointsToMm
    const offsetY = drag.current.offsetY - (event.clientY - drag.current.y) * 65 / bounds.height * pointsToMm
    onChange({ ...signature, offsetX: Math.round(offsetX * 10) / 10, offsetY: Math.round(offsetY * 10) / 10 })
  }

  return (
    <div className="signature-settings" aria-disabled={disabled}>
      <label>
        JPG- oder PNG-Unterschrift auswählen
        <input type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" disabled={disabled} onChange={selectImage} />
      </label>
      <p>Die Grafik wird lokal kopiert. Bereits übernommene Anträge und eingereichte PDFs behalten ihre Kopien, auch wenn die Vorgabe entfernt wird.</p>
      <p>JPGs werden überblendet; bei PNGs bleibt vorhandene Transparenz erhalten. Ein weißer PNG-Hintergrund wird nicht automatisch entfernt.</p>
      {error && <p role="alert">{error}</p>}
      {signature && (
        <>
          <p>Unterschrift im Formularausschnitt verschieben oder die Werte darunter ändern.</p>
          <svg className="signature-placement" viewBox="55 560 500 65" role="img" aria-label="Vorschau der Unterschriftsposition"
            onPointerMove={move}
            onPointerUp={() => { drag.current = null }}
            onPointerCancel={() => { drag.current = null }}>
            <rect x="55" y="560" width="500" height="65" fill="white" />
            <text x="68" y="583" fontSize="11" fill="black">Bestätigung der Richtigkeit durch den Antragsteller:</text>
            <rect x="66" y="587" width="487" height="20" fill="#ccc" />
            {dateExample && <text x="72" y="600" fontSize="12" fontWeight="bold" fill="#003366">{dateExample}</text>}
            <text x="68" y="617" fontSize="11" fill="black">Datum, Unterschrift (Antragsteller)</text>
            <image href={signatureDataUrl(signature)}
              x={180 + signature.offsetX * 72 / 25.4}
              y={842 - 234 - 20 * signature.scale / 100 - signature.offsetY * 72 / 25.4}
              width={90 * signature.scale / 100}
              height={20 * signature.scale / 100}
              preserveAspectRatio="xMinYMax meet"
              style={'jpeg' in signature ? { mixBlendMode: 'multiply' } : undefined}
              onError={() => setError('Die gespeicherte Unterschrift kann nicht angezeigt werden.')}
              onPointerDown={(event) => {
                event.preventDefault()
                if (disabled) return
                drag.current = { x: event.clientX, y: event.clientY, offsetX: signature.offsetX, offsetY: signature.offsetY }
                event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId)
              }} />
          </svg>
          <label>
            Horizontaler Versatz (mm)
            <input key={signature.offsetX} type="number" step="0.1" defaultValue={signature.offsetX} disabled={disabled}
              onBlur={(event) => {
                if (!Number.isFinite(event.target.valueAsNumber)) {
                  setError('Bitte einen gültigen horizontalen Versatz eingeben.')
                  event.target.value = String(signature.offsetX)
                } else {
                  setError('')
                  onChange({ ...signature, offsetX: event.target.valueAsNumber })
                }
              }} />
          </label>
          <label>
            Vertikaler Versatz (mm)
            <input key={signature.offsetY} type="number" step="0.1" defaultValue={signature.offsetY} disabled={disabled}
              onBlur={(event) => {
                if (!Number.isFinite(event.target.valueAsNumber)) {
                  setError('Bitte einen gültigen vertikalen Versatz eingeben.')
                  event.target.value = String(signature.offsetY)
                } else {
                  setError('')
                  onChange({ ...signature, offsetY: event.target.valueAsNumber })
                }
              }} />
          </label>
          <label>
            Größe (%)
            <input key={signature.scale} type="number" min="1" step="1" defaultValue={signature.scale} disabled={disabled}
              onBlur={(event) => {
                if (!Number.isFinite(event.target.valueAsNumber) || event.target.valueAsNumber <= 0) {
                  setError('Bitte eine Größe größer als null eingeben.')
                  event.target.value = String(signature.scale)
                } else {
                  setError('')
                  onChange({ ...signature, scale: event.target.valueAsNumber })
                }
              }} />
          </label>
          <label>
            Größe mit Regler (%)
            <input type="range" min="10" max="300" step="1" disabled={disabled}
              value={Math.min(300, Math.max(10, signature.scale))}
              onChange={(event) => onChange({ ...signature, scale: event.target.valueAsNumber })} />
          </label>
          <button type="button" disabled={disabled} onClick={() => { generation.current += 1; onChange(null) }}>Unterschriftsvorgabe entfernen</button>
        </>
      )}
    </div>
  )
}
