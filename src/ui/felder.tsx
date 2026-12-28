import { useEffect, useId, useState, type ReactNode } from 'react'

export function parseZahl(s: string): number | null {
  const t = s.replace(/[\s€]/g, '')
  if (!t) return 0
  const n = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^-?\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t
  return /^-?\d*\.?\d+$|^-?\d+\.$/.test(n) ? Number(n) : null
}
const zeige = (n: number) => (n ? n.toLocaleString('de-DE', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }) : '')

export function Zahl(p: { label: string; wert: number; onWert: (n: number) => void; einheit?: string; hilfe?: string; negativ?: boolean }) {
  const id = useId()
  const [text, setText] = useState(zeige(p.wert))
  const [fokus, setFokus] = useState(false)
  useEffect(() => { if (!fokus) setText(zeige(p.wert)) }, [p.wert, fokus])
  const n = parseZahl(text)
  const fehler = n === null ? 'Bitte eine Zahl eingeben, zum Beispiel 1.234,56.' : n < 0 && !p.negativ ? 'Bitte ohne Minus eingeben.' : ''
  return (
    <div className="feld">
      <label htmlFor={id}>{p.label}</label>
      <div className="eingabe">
        <input
          id={id} inputMode={p.negativ ? 'text' : 'decimal'} autoComplete="off" value={text} placeholder="0"
          aria-invalid={!!fehler} aria-describedby={fehler || p.hilfe ? id + 'h' : undefined}
          onFocus={() => setFokus(true)}
          onBlur={() => setFokus(false)}
          onChange={(e) => {
            setText(e.target.value)
            const w = parseZahl(e.target.value)
            if (w !== null && (w >= 0 || p.negativ)) p.onWert(w)
          }}
        />
        <span>{p.einheit ?? '€'}</span>
      </div>
      {(fehler || p.hilfe) && <small id={id + 'h'} className={fehler ? 'fehler' : ''}>{fehler || p.hilfe}</small>}
    </div>
  )
}

export function Text(p: { label: string; wert: string; onWert: (s: string) => void; typ?: 'text' | 'date'; min?: string; max?: string }) {
  const id = useId()
  return (
    <div className="feld">
      <label htmlFor={id}>{p.label}</label>
      <input id={id} type={p.typ ?? 'text'} value={p.wert} min={p.min} max={p.max} onChange={(e) => p.onWert(e.target.value)} />
    </div>
  )
}

export function Wahl<T extends string>(p: { label: string; wert: T; optionen: readonly (readonly [T, string])[]; onWert: (t: T) => void }) {
  const id = useId()
  return (
    <div className="feld">
      <label htmlFor={id}>{p.label}</label>
      <select id={id} value={p.wert} onChange={(e) => p.onWert(e.target.value as T)}>
        {p.optionen.map(([w, t]) => <option key={w} value={w}>{t}</option>)}
      </select>
    </div>
  )
}

export function Haken(p: { label: string; wert: boolean; onWert: (b: boolean) => void; hilfe?: string }) {
  return (
    <label className="haken">
      <input type="checkbox" checked={p.wert} onChange={(e) => p.onWert(e.target.checked)} />
      <span>{p.label}{p.hilfe && <small>{p.hilfe}</small>}</span>
    </label>
  )
}

export function Abschnitt(p: { titel: string; stand?: string; offen?: boolean; children: ReactNode }) {
  return (
    <details className="abschnitt" open={p.offen}>
      <summary><h2>{p.titel}</h2>{p.stand && <span>{p.stand}</span>}</summary>
      <div className="inhalt">{p.children}</div>
    </details>
  )
}
