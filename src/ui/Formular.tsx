import { PARAMETER } from '../steuer/parameter'
import { anzahlTage, eur, mitKennzahlen, pendlereuro, pendlerpauschale, svsSchaetzung, type Ergebnis } from '../steuer/berechnung'
import { AMS_ARTEN, AUSGABEN, leererDienst, neueId, type Abzuege, type Ams, type Betrieb, type Dienst, type Jahresdaten } from '../steuer/typen'
import { Abschnitt, Haken, Text, Wahl, Zahl } from './felder'

interface Props { d: Jahresdaten; e: Ergebnis; setze: (f: (d: Jahresdaten) => Jahresdaten) => void }

export function Formular({ d, e, setze }: Props) {
  const p = PARAMETER[d.jahr]
  const b = d.betrieb
  const a = d.abzuege
  const setB = (x: Partial<Betrieb>) => setze((d) => ({ ...d, betrieb: { ...d.betrieb, ...x } }))
  const setA = (x: Partial<Abzuege>) => setze((d) => ({ ...d, abzuege: { ...d.abzuege, ...x } }))
  const setDienst = (id: string, x: Partial<Dienst>) => setze((d) => ({ ...d, dienste: d.dienste.map((y) => (y.id === id ? { ...y, ...x } : y)) }))
  const setAms = (id: string, x: Partial<Ams>) => setze((d) => ({ ...d, ams: d.ams.map((y) => (y.id === id ? { ...y, ...x } : y)) }))
  const grenzen = { min: `${d.jahr}-01-01`, max: `${d.jahr}-12-31` }
  const A = (k: { [K in keyof Abzuege]: Abzuege[K] extends number ? K : never }[keyof Abzuege], label: string, hilfe?: string, einheit?: string) => (
    <Zahl key={k} label={label} wert={a[k]} hilfe={hilfe} einheit={einheit} onWert={(n) => setA({ [k]: n })} />
  )
  const amsTage = d.ams.reduce((s, x) => s + anzahlTage(d.jahr, x.von, x.bis), 0)

  return (
    <>
      <Abschnitt titel="Dienstverhältnisse" offen stand={d.dienste.length ? `${d.dienste.length} erfasst` : 'noch leer'}>
        {d.dienste.map((x) => {
          const k = mitKennzahlen(x, a, d.jahr)
          const Z = (f: keyof Dienst & `kz${string}`, label: string) => <Zahl label={`${label} (${f.slice(2)})`} wert={x[f]} negativ={f === 'kz245' || f === 'kz260'} onWert={(n) => setDienst(x.id, { [f]: n })} />
          return (
            <fieldset key={x.id} className="karte">
              <legend>{x.name || (x.art === 'vorschau' ? 'Geschätztes Dienstverhältnis' : 'Lohnzettel')}</legend>
              {x.ausPdf && <p className="ausPdf">Aus dem PDF gelesen. Bitte vergleiche die Werte mit deinem Lohnzettel.</p>}
              <div className="raster drei">
                <Text label="Arbeitgeber" wert={x.name} onWert={(name) => setDienst(x.id, { name })} />
                <Text label="Von" typ="date" {...grenzen} wert={x.von} onWert={(von) => setDienst(x.id, { von })} />
                <Text label="Bis" typ="date" {...grenzen} wert={x.bis} onWert={(bis) => setDienst(x.id, { bis })} />
              </div>
              {x.art === 'lohnzettel' ? (
                <>
                  <div className="raster drei">
                    {Z('kz210', 'Bruttobezüge')}{Z('kz245', 'Steuerpflichtige Bezüge')}{Z('kz260', 'Anrechenbare Lohnsteuer')}
                    {Z('kz220', 'Urlaubs-/Weihnachtsgeld')}{Z('kz225', 'SV auf Sonderzahlungen')}{Z('kz230', 'SV auf laufende Bezüge')}
                  </div>
                  <details className="mehr">
                    <summary>Weitere Kennzahlen</summary>
                    <div className="raster drei">
                      {Z('kz215', 'Steuerfreie Bezüge § 68')}{Z('kz243', 'Übrige Abzüge')}
                      <Zahl label="Pendlerpauschale laut Lohnzettel" wert={x.pendlerLz} onWert={(n) => setDienst(x.id, { pendlerLz: n })} />
                      <Zahl label="Pendlereuro laut Lohnzettel" wert={x.pendlereuroLz} onWert={(n) => setDienst(x.id, { pendlereuroLz: n })} />
                    </div>
                  </details>
                </>
              ) : (
                <>
                  <div className="raster drei">
                    <Zahl label="Bruttogehalt pro Monat" wert={x.bruttoMonat} onWert={(n) => setDienst(x.id, { bruttoMonat: n })} />
                    <Zahl label="SV-Satz laufend" einheit="%" wert={x.svSatz} onWert={(n) => setDienst(x.id, { svSatz: n })} />
                    <Zahl label="SV-Satz Sonderzahlungen" einheit="%" wert={x.svSatzSonder} onWert={(n) => setDienst(x.id, { svSatzSonder: n })} />
                  </div>
                  <p className="notiz">Die SV-Sätze gelten für Angestellte (Stand 2026). Vergleiche sie mit deiner Gehaltsabrechnung.</p>
                  <Haken label="13. und 14. Gehalt (anteilig)" wert={x.sonderzahlungen} onWert={(v) => setDienst(x.id, { sonderzahlungen: v })} />
                  <Haken label="Arbeitgeber berücksichtigt das Pendlerpauschale bereits" wert={x.pendlerBeimArbeitgeber} onWert={(v) => setDienst(x.id, { pendlerBeimArbeitgeber: v })} />
                  {x.bruttoMonat > 0 && <p className="notiz">Geschätzt: steuerpflichtige Bezüge {eur(k.kz245)}, einbehaltene Lohnsteuer {eur(k.kz260)}.</p>}
                </>
              )}
              <button type="button" className="leise" onClick={() => setze((d) => ({ ...d, dienste: d.dienste.filter((y) => y.id !== x.id) }))}>Dienstverhältnis entfernen</button>
            </fieldset>
          )
        })}
        <div className="knoepfe">
          <button type="button" onClick={() => setze((d) => ({ ...d, dienste: [...d.dienste, leererDienst(d.jahr, 'vorschau')] }))}>Mit Monatsgehalt schätzen</button>
          <button type="button" onClick={() => setze((d) => ({ ...d, dienste: [...d.dienste, leererDienst(d.jahr, 'lohnzettel')] }))}>Lohnzettel eintippen</button>
        </div>
      </Abschnitt>

      <Abschnitt titel="Gewerbebetrieb" offen stand={eur(e.betrieb.ergebnis)}>
        <Wahl label="Erfassung" wert={b.modus} onWert={(modus) => setB({ modus })} optionen={[['kategorien', 'Einnahmen und Ausgaben je Kategorie'], ['direkt', 'Fertiges Ergebnis (z. B. aus dem Bescheid)']]} />
        {b.modus === 'direkt' ? (
          <Zahl label="Gewinn oder Verlust" negativ wert={b.gewinnDirekt} hilfe="Verlust mit Minus eingeben. Der Gewinnfreibetrag muss schon abgezogen sein." onWert={(gewinnDirekt) => setB({ gewinnDirekt })} />
        ) : (
          <>
            <div className="raster zwei">
              <Zahl label="Betriebseinnahmen" wert={b.einnahmen} onWert={(einnahmen) => setB({ einnahmen })} />
              <div>
                <Zahl label="Bezahlte SVS-Pflichtbeiträge" wert={b.svs} onWert={(svs) => setB({ svs })} />
                <button type="button" className="leise" onClick={() => setB({ svs: svsSchaetzung(d) })}>Grob schätzen (6,8 % + 18,5 %)</button>
              </div>
            </div>
            <h3>Betriebsausgaben</h3>
            <div className="raster zwei">
              {AUSGABEN.map(([k, t]) => <Zahl key={k} label={t} wert={b.ausgaben[k]} onWert={(n) => setB({ ausgaben: { ...b.ausgaben, [k]: n } })} />)}
            </div>
            {p.arbeitsplatzpauschale && <Haken label="Arbeitsplatzpauschale" hilfe="Kein anderer Raum für das Gewerbe vorhanden. 300 € neben einem Job mit Arbeitsplatz, sonst 1.200 €. Letztmals 2026." wert={b.arbeitsplatz} onWert={(arbeitsplatz) => setB({ arbeitsplatz })} />}
            <Haken label="Dienstleistungsbetrieb" hilfe="Nur für den Vergleich mit der Kleinunternehmerpauschalierung (20 % statt 45 %)." wert={b.dienstleister} onWert={(dienstleister) => setB({ dienstleister })} />
          </>
        )}
      </Abschnitt>

      <Abschnitt titel="AMS-Leistungen" offen={d.ams.length > 0} stand={amsTage ? `${amsTage} Tage` : 'keine'}>
        <p className="notiz">Arbeitslosengeld ist steuerfrei, erhöht aber den Steuersatz auf dein übriges Einkommen.</p>
        {d.ams.map((x) => (
          <fieldset key={x.id} className="karte">
            <legend>{AMS_ARTEN.find(([k]) => k === x.art)?.[1]}</legend>
            {x.ausPdf && <p className="ausPdf">Aus dem PDF gelesen. Bitte vergleiche die Werte mit deiner Bestätigung.</p>}
            <div className="raster drei">
              <Wahl label="Leistung" wert={x.art} optionen={AMS_ARTEN} onWert={(art) => setAms(x.id, { art })} />
              <Text label="Von" typ="date" {...grenzen} wert={x.von} onWert={(von) => setAms(x.id, { von })} />
              <Text label="Bis" typ="date" {...grenzen} wert={x.bis} onWert={(bis) => setAms(x.id, { bis })} />
              <Zahl label="Tagsatz" wert={x.tagsatz} onWert={(tagsatz) => setAms(x.id, { tagsatz })} />
              <Zahl label="Summe (falls bekannt)" wert={x.betrag} hilfe={x.betrag ? undefined : `Gerechnet: ${eur(x.tagsatz * anzahlTage(d.jahr, x.von, x.bis))}`} onWert={(betrag) => setAms(x.id, { betrag })} />
            </div>
            <button type="button" className="leise" onClick={() => setze((d) => ({ ...d, ams: d.ams.filter((y) => y.id !== x.id) }))}>Leistung entfernen</button>
          </fieldset>
        ))}
        <div className="knoepfe">
          <button type="button" onClick={() => setze((d) => ({ ...d, ams: [...d.ams, { id: neueId(), art: 'alg', von: grenzen.min, bis: grenzen.min, tagsatz: 0, betrag: 0 }] }))}>Leistung hinzufügen</button>
        </div>
        {d.ams.length > 0 && <Haken label="Mein Gewerbe lief während des AMS-Bezugs weiter" hilfe="Dann wird der Gewinn nicht auf das ganze Jahr hochgerechnet." wert={b.durchgehend} onWert={(durchgehend) => setB({ durchgehend })} />}
        {d.ams.length > 0 && d.jahr >= 2026 && <p className="notiz">Seit 2026 ist ein geringfügiger Zuverdienst neben Arbeitslosengeld nur noch in Ausnahmefällen erlaubt. Kläre das vorab mit dem AMS.</p>}
      </Abschnitt>

      <Abschnitt titel="Arbeitsweg" stand={a.pendlerArt === 'keines' ? 'kein Pendlerpauschale' : `${eur(pendlerpauschale(a).betrag)} + ${eur(pendlereuro(a, d.jahr))} Pendlereuro`}>
        <div className="raster zwei">
          <Wahl label="Pendlerpauschale" wert={a.pendlerArt} onWert={(pendlerArt) => setA({ pendlerArt })} optionen={[['keines', 'Keines, oder laut Lohnzettel richtig'], ['klein', 'Kleines (Öffis zumutbar, ab 20 km)'], ['gross', 'Großes (Öffis nicht zumutbar, ab 2 km)']]} />
          {a.pendlerArt !== 'keines' && <>
            {A('pendlerKm', 'Einfache Strecke', 'Laut Pendlerrechner des BMF', 'km')}
            <Wahl label="Fahrten pro Monat" wert={a.pendlerTage} onWert={(pendlerTage) => setA({ pendlerTage })} optionen={[['11', '11 Tage oder mehr (voll)'], ['8', '8 bis 10 Tage (zwei Drittel)'], ['4', '4 bis 7 Tage (ein Drittel)']]} />
            {A('pendlerMonate', 'Monate mit Arbeitsweg', undefined, 'Monate')}
            {A('pendlerTicket', 'Öffi-Ticket vom Arbeitgeber', 'Kürzt das Pendlerpauschale')}
          </>}
        </div>
      </Abschnitt>

      <Abschnitt titel="Werbungskosten" stand="ab 132 € wirksam">
        <div className="raster zwei">
          {A('fortbildung', 'Fortbildung')}
          {A('arbeitsmittel', 'Arbeitsmittel und Fachliteratur')}
          {A('digital', 'Computer, Internet (beruflicher Anteil)')}
          {A('gewerkschaft', 'Gewerkschaft (nicht im Lohnzettel)')}
          {A('wkSonstige', 'Sonstige Werbungskosten')}
          {A('mobiliar', 'Ergonomisches Mobiliar', 'Höchstens 300 € pro Jahr')}
          {p.telearbeitspauschale && A('telearbeitstage', 'Telearbeitstage', '3 € pro Tag, höchstens 100 Tage. Letztmals 2026.', 'Tage')}
          {p.telearbeitspauschale && A('telearbeitVomArbeitgeber', 'Telearbeitspauschale vom Arbeitgeber')}
        </div>
        {!p.telearbeitspauschale && <Haken label="Ich habe eine Telearbeitsvereinbarung mit meinem Arbeitgeber" hilfe="Voraussetzung für Mobiliar ab 2027. Das Telearbeitspauschale selbst ist ab 2027 abgeschafft." wert={a.mobiliarVereinbarung} onWert={(mobiliarVereinbarung) => setA({ mobiliarVereinbarung })} />}
      </Abschnitt>

      <Abschnitt titel="Sonderausgaben und Krankheitskosten">
        <div className="raster zwei">
          {A('spenden', 'Spenden', 'Höchstens 10 % der Einkünfte')}
          {A('kirche', 'Kirchenbeitrag', 'Höchstens 600 €')}
          {A('steuerberatung', 'Steuerberatung (privat)', 'Betriebliche Kosten gehören zum Gewerbe')}
          {A('weiterversicherung', 'Weiterversicherung, Nachkauf von Zeiten')}
          {A('oeko', 'Öko-Sonderausgabenpauschale', '800 € Sanierung, 400 € Heizkesseltausch')}
          {A('verlustvortrag', 'Verlustvortrag aus Vorjahren')}
          {A('krankheit', 'Krankheitskosten', 'Nach Abzug von Kostenersätzen; Selbstbehalt wird berechnet')}
          {A('agbOhneSelbstbehalt', 'Belastungen ohne Selbstbehalt')}
        </div>
      </Abschnitt>

      <Abschnitt titel="Weitere Einkünfte" stand="optional">
        <div className="raster zwei">
          {([
            ['selbstaendig', 'Selbständige Arbeit (Gewinn)', 'Nach Gewinnfreibetrag'],
            ['vermietung', 'Vermietung (Überschuss)', undefined],
            ['spekulation', 'Edelmetalle u. a. binnen eines Jahres', 'Bis 440 € steuerfrei'],
            ['kapital', 'Kapitalerträge und Krypto ohne KESt-Abzug', 'Werden mit 27,5 % besteuert'],
            ['ausland', 'Steuerfreie Auslandseinkünfte', 'Erhöhen nur den Steuersatz'],
          ] as const).map(([k, l, h]) => <Zahl key={k} label={l} hilfe={h} negativ={k === 'selbstaendig' || k === 'vermietung'} wert={d.weitere[k]} onWert={(n) => setze((d) => ({ ...d, weitere: { ...d.weitere, [k]: n } }))} />)}
          <Zahl label="Geleistete Vorauszahlungen" wert={d.vorauszahlungen} onWert={(vorauszahlungen) => setze((d) => ({ ...d, vorauszahlungen }))} />
        </div>
      </Abschnitt>
    </>
  )
}
