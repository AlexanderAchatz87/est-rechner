import { useEffect, useMemo, useRef, useState } from 'react'
import { amsJeJahr, erkenneAms, erkenneLohnzettel, istAms, istJahr } from '../import/erkennung'
import { JAHRE, VORAUSZAHLUNG_GRENZE, type Jahr } from '../steuer/parameter'
import { berechne, eur, gewinnBisNachzahlung, r2, tageImJahr, anzahlTage, type Ergebnis, type Szenario } from '../steuer/berechnung'
import { leererDienst, type Jahresdaten } from '../steuer/typen'
import { Formular } from './Formular'
import { ausJson, laden, leererStand, sichern, type Stand } from './speicher'

const ampel = (e: Ergebnis) => (e.leer ? 'leer' : e.saldo <= 0 ? 'gruen' : e.saldo <= VORAUSZAHLUNG_GRENZE ? 'gelb' : 'rot')
const wort = (e: Ergebnis) => (e.leer ? 'Noch keine Angaben' : e.saldo > 0 ? 'Nachzahlung' : e.saldo < 0 ? 'Gutschrift' : 'Ausgeglichen')
const ROLLE: Record<Jahr, string> = { 2024: 'Kontrolle', 2025: 'Rückblick', 2026: 'Nächster Bescheid', 2027: 'Vorschau' }

export function App() {
  const [stand, setStand] = useState<Stand>(laden)
  const [jahr, setJahr] = useState<Jahr>(2026)
  const [meldung, setMeldung] = useState<{ text: string; fehler?: boolean } | null>(null)
  const [gesichert, setGesichert] = useState(true)
  const [sz, setSz] = useState<Required<Szenario>>({ gewinn: 0, werbungskosten: 0, spenden: 0 })
  const [laedt, setLaedt] = useState(false)
  const [ziehen, setZiehen] = useState(false)
  const pdfRef = useRef<HTMLInputElement>(null)
  const jsonRef = useRef<HTMLInputElement>(null)

  useEffect(() => { setGesichert(sichern(stand)) }, [stand])

  const d = stand[jahr]
  const alle = useMemo(() => Object.fromEntries(JAHRE.map((j) => [j, berechne(stand[j])])) as Record<Jahr, Ergebnis>, [stand])
  const e = alle[jahr]
  const was = useMemo(() => berechne(d, sz), [d, sz])
  const grenze = useMemo(() => (e.leer ? null : gewinnBisNachzahlung(d)), [d, e.leer])
  const setze = (f: (d: Jahresdaten) => Jahresdaten) => setStand((s) => ({ ...s, [jahr]: f(s[jahr]) }))
  const wechsle = (j: Jahr) => { setJahr(j); setSz({ gewinn: 0, werbungskosten: 0, spenden: 0 }) }

  async function pdfsLesen(dateien: File[]) {
    setLaedt(true)
    setMeldung(null)
    const texte: string[] = []
    let fehler = false
    let ziel: Jahr | null = null
    try {
      const { pdfZeilen } = await import('../import/pdf')
      for (const f of dateien) {
        try {
          const zeilen = await pdfZeilen(await f.arrayBuffer())
          if (!zeilen.length) throw new Error('enthält keinen lesbaren Text, vermutlich ist es ein Scan. Bitte tippe die Werte ein.')
          const lz = erkenneLohnzettel(zeilen)
          const ams = !lz.length && istAms(zeilen) ? erkenneAms(zeilen).flatMap(amsJeJahr) : []
          if (!lz.length && !ams.length) throw new Error('wurde nicht als Lohnzettel oder AMS-Bestätigung erkannt. Bitte tippe die Werte ein.')
          const jahre = [...lz, ...ams].map((x) => x.jahr)
          const passend = jahre.filter(istJahr)
          if (!passend.length) throw new Error('betrifft kein Jahr zwischen 2024 und 2027, oder das Jahr war nicht lesbar.')
          setStand((s) => {
            const neu = { ...s }
            for (const x of lz) if (istJahr(x.jahr) && !neu[x.jahr].dienste.some((y) => y.kz210 === x.dienst.kz210 && y.von === x.dienst.von && y.kz260 === x.dienst.kz260))
              neu[x.jahr] = { ...neu[x.jahr], dienste: [...neu[x.jahr].dienste, x.dienst] }
            for (const x of ams) if (istJahr(x.jahr) && !neu[x.jahr].ams.some((y) => y.von === x.ams.von && y.bis === x.ams.bis && y.art === x.ams.art))
              neu[x.jahr] = { ...neu[x.jahr], ams: [...neu[x.jahr].ams, x.ams] }
            return neu
          })
          ziel = passend[0]
          texte.push(`${f.name}: ${lz.length ? `${lz.length} Lohnzettel` : `${ams.length} ${ams.length === 1 ? 'AMS-Bezug' : 'AMS-Bezüge'}`} für ${[...new Set(passend)].join(', ')} gelesen.`)
        } catch (x) {
          fehler = true
          texte.push(`${f.name} ${x instanceof Error && /^(enthält|wurde|betrifft)/.test(x.message) ? x.message : 'konnte nicht geöffnet werden. Ist das PDF passwortgeschützt?'}`)
        }
      }
    } finally {
      setLaedt(false)
    }
    if (ziel) wechsle(ziel)
    setMeldung({ text: texte.join(' '), fehler })
  }

  function exportieren() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(stand, null, 2)], { type: 'application/json' }))
    const l = Object.assign(document.createElement('a'), { href: url, download: 'est-daten.json' })
    l.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function importieren(f: File) {
    try {
      const neu = ausJson(await f.text())
      if (!confirm('Die Datei ersetzt alle aktuellen Eingaben. Fortfahren?')) return
      setStand(neu)
      setMeldung({ text: 'Daten geladen.' })
    } catch {
      setMeldung({ text: `${f.name} ist keine gültige Datei aus diesem Rechner.`, fehler: true })
    }
  }

  /** Übernimmt das Vorjahr als Schätzung: Lohnzettel werden zu Monatsgehältern, AMS-Zeiten entfallen. */
  function vorjahrUebernehmen() {
    const vj = (jahr - 1) as Jahr
    if (!alle[jahr].leer && !confirm(`Das ersetzt deine Eingaben für ${jahr}. Fortfahren?`)) return
    const q = structuredClone(stand[vj])
    setze(() => ({
      ...q, jahr, ams: [], vorauszahlungen: 0,
      abzuege: { ...q.abzuege, verlustvortrag: 0 },
      dienste: q.dienste.map((x) => {
        const monate = (anzahlTage(vj, x.von, x.bis) / tageImJahr(vj)) * 12
        const brutto = x.art === 'vorschau' ? x.bruttoMonat : r2((x.kz210 - x.kz220) / (monate || 12))
        return {
          ...leererDienst(jahr, 'vorschau'), name: x.name, bruttoMonat: brutto,
          von: `${jahr}-01-01`, bis: `${jahr}-12-31`,
          sonderzahlungen: x.art === 'vorschau' ? x.sonderzahlungen : x.kz220 > 0,
          pendlerBeimArbeitgeber: x.art === 'vorschau' ? x.pendlerBeimArbeitgeber : x.pendlerLz > 0,
        }
      }),
    }))
    setMeldung({ text: `Angaben aus ${vj} übernommen, Dienstverhältnisse laufen über das ganze Jahr ${jahr}. Bitte passe Zeitraum und Gehalt an.` })
  }

  const farbe = ampel(e)
  const szAktiv = sz.gewinn || sz.werbungskosten || sz.spenden

  return (
    <div className="seite">
      <header>
        <h1>Einkommensteuer-Vorschau</h1>
        <div className="knoepfe nurBildschirm">
          <button type="button" onClick={() => window.print()}>Als PDF speichern</button>
          <button type="button" onClick={exportieren}>Daten sichern</button>
          <button type="button" onClick={() => jsonRef.current?.click()}>Daten laden</button>
          <input ref={jsonRef} type="file" accept=".json,application/json" hidden onChange={(x) => { const f = x.target.files?.[0]; if (f) void importieren(f); x.target.value = '' }} />
        </div>
      </header>

      <nav className="jahre nurBildschirm" aria-label="Steuerjahr">
        {JAHRE.map((j) => (
          <button key={j} type="button" aria-current={j === jahr ? 'page' : undefined} onClick={() => wechsle(j)}>
            <small>{ROLLE[j]}</small>
            <strong>{j}</strong>
            <span className={`punkt ${ampel(alle[j])}`}>{alle[j].leer ? 'leer' : `${wort(alle[j])} ${eur(Math.abs(alle[j].saldo), 0)}`}</span>
          </button>
        ))}
      </nav>

      <main>
        <section className="formular nurBildschirm" aria-label={`Angaben ${jahr}`}>
          <div
            className={`ablage${ziehen ? ' aktiv' : ''}`}
            onDragOver={(x) => { x.preventDefault(); setZiehen(true) }}
            onDragLeave={() => setZiehen(false)}
            onDrop={(x) => { x.preventDefault(); setZiehen(false); const f = [...x.dataTransfer.files]; if (f.length) void pdfsLesen(f) }}
          >
            <div>
              <strong>Lohnzettel oder AMS-Bestätigung als PDF</strong>
              <p>Hierher ziehen oder auswählen. Die Dateien bleiben auf deinem Gerät.</p>
            </div>
            <button type="button" className="haupt" disabled={laedt} onClick={() => pdfRef.current?.click()}>{laedt ? 'Wird gelesen …' : 'PDF auswählen'}</button>
            <input ref={pdfRef} type="file" accept="application/pdf,.pdf" multiple hidden onChange={(x) => { const f = [...(x.target.files ?? [])]; if (f.length) void pdfsLesen(f); x.target.value = '' }} />
          </div>
          <div role="status">{meldung && <p className={`meldung${meldung.fehler ? ' fehler' : ''}`}>{meldung.text}</p>}</div>
          {!gesichert && <p className="meldung fehler">Dein Browser speichert die Eingaben nicht. Nutze „Daten sichern“, bevor du die Seite schließt.</p>}
          {jahr > 2024 && !alle[(jahr - 1) as Jahr].leer && <button type="button" className="leise" onClick={vorjahrUebernehmen}>Angaben aus {jahr - 1} als Schätzung übernehmen</button>}
          <Formular key={jahr} d={d} e={e} setze={setze} />
          <button type="button" className="leise" onClick={() => { if (confirm(`Alle Eingaben für ${jahr} löschen?`)) setze(() => leererStand()[jahr]) }}>Eingaben für {jahr} löschen</button>
        </section>

        <aside>
          <section className={`ampel ${farbe}`} aria-live="polite">
            <div className="lichter" aria-hidden="true"><i /><i /><i /></div>
            <div>
              <p>{e.leer ? `Steuerjahr ${jahr}` : `Voraussichtliche ${wort(e)} ${jahr}`}</p>
              <strong className="gross">{e.leer ? 'Noch keine Angaben' : eur(Math.abs(e.saldo), 0)}</strong>
              {e.leer && <p>Lade einen Lohnzettel hoch oder trage dein Monatsgehalt ein.</p>}
              {e.saldo > 0 && <p>Lege dafür {eur(Math.ceil(e.saldo / 12), 0)} pro Monat zurück.</p>}
            </div>
          </section>

          {!e.leer && (
            <>
              <dl className="werte">
                <div><dt>Einkommen</dt><dd>{eur(e.einkommen)}</dd></div>
                <div><dt>Einkommensteuer</dt><dd>{eur(e.steuerGesamt)}</dd></div>
                <div><dt>Bereits bezahlte Lohnsteuer</dt><dd>{eur(e.lohnsteuer)}</dd></div>
                <div><dt>Steuersatz auf zusätzliche Einkünfte</dt><dd>{Math.round(e.grenzsatz * 100)} %</dd></div>
              </dl>
              {grenze !== null && <p className="grenze">Bis zu <strong>{eur(grenze, 0)}</strong> zusätzlicher Gewinn sind möglich, bevor eine Nachzahlung entsteht.</p>}

              <section className="wasWaere nurBildschirm">
                <h2>Was wäre, wenn …</h2>
                {([['gewinn', 'Gewinn aus dem Gewerbe', -10000, 30000, 250], ['werbungskosten', 'Mehr Werbungskosten', 0, 5000, 50], ['spenden', 'Mehr Spenden', 0, 3000, 50]] as const).map(([k, t, min, max, step]) => (
                  <label key={k}>
                    <span>{t}<output>{sz[k] > 0 ? '+' : ''}{eur(sz[k], 0)}</output></span>
                    <input type="range" min={min} max={max} step={step} value={sz[k]} onChange={(x) => setSz({ ...sz, [k]: Number(x.target.value) })} />
                  </label>
                ))}
                {szAktiv ? (
                  <div className="szErgebnis">
                    <p>{wort(was)} <strong>{eur(Math.abs(was.saldo), 0)}</strong><br /><small>{was.saldo === e.saldo ? 'keine Änderung' : `${eur(Math.abs(was.saldo - e.saldo), 0)} ${was.saldo > e.saldo ? 'schlechter' : 'besser'} als jetzt`}</small></p>
                    <button type="button" onClick={() => setSz({ gewinn: 0, werbungskosten: 0, spenden: 0 })}>Zurücksetzen</button>
                  </div>
                ) : <p className="notiz">Bewege einen Regler. Deine Eingaben bleiben unverändert.</p>}
              </section>
            </>
          )}

          {!e.leer && e.hinweise.length > 0 && (
            <section className="hinweise">
              <h2>Hinweise</h2>
              <ul>{e.hinweise.map((h) => <li key={h.text} className={h.stufe}>{h.text}</li>)}</ul>
            </section>
          )}
        </aside>
      </main>

      {!e.leer && (
        <section className="rechenweg">
          <h2>Rechenweg {jahr}</h2>
          <table>
            <thead><tr><th>Position</th><th className="quelle">Grundlage</th><th className="zahl">Betrag</th></tr></thead>
            <tbody>
              {e.zeilen.map((z, i) => z.art === 'titel'
                ? <tr key={i} className="titel"><th colSpan={3} scope="rowgroup">{z.text}</th></tr>
                : <tr key={i} className={z.art}><td>{z.text}</td><td className="quelle">{z.quelle}</td><td className="zahl">{z.betrag !== undefined && eur(z.betrag)}</td></tr>)}
            </tbody>
          </table>
        </section>
      )}

      <footer>
        <p>Unverbindliche Vorschau, keine Steuerberatung. Maßgeblich ist der Bescheid des Finanzamts. Grundlagen: EStG 1988 und GSVG (RIS), Lohnsteuerrichtlinien 2002 und Steuerbuch 2027 (BMF), SVS.</p>
      </footer>
    </div>
  )
}
