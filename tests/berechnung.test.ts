import { describe, expect, it } from 'vitest'
import { berechne, gewinnBisNachzahlung, mitKennzahlen, pendlerpauschale, steuerSonstige, tarif, tarifStufen } from '../src/steuer/berechnung'
import { leeresJahr, leererDienst, type Dienst, type Jahresdaten } from '../src/steuer/typen'
import type { Jahr } from '../src/steuer/parameter'

const lohn = (jahr: Jahr, x: Partial<Dienst>): Dienst => ({ ...leererDienst(jahr, 'lohnzettel'), ...x })
const fall = (jahr: Jahr, f: (d: Jahresdaten) => void) => { const d = leeresJahr(jahr); f(d); return d }
const zeile = (d: Jahresdaten, t: string) => berechne(d).zeilen.find((z) => z.text.startsWith(t))?.betrag

describe('Tarif', () => {
  it('rechnet die Stufen 2024 bis 2027', () => {
    expect(tarif(12816, 2024)).toBe(0)
    expect(tarif(40000, 2024)).toBe(1600.4 + 4108.5 + 2194.8)
    expect(tarif(40000, 2026)).toBeCloseTo(8453 * 0.2 + 14466 * 0.3 + 3542 * 0.4, 2)
    expect(tarif(40000, 2027)).toBeCloseTo(8645 * 0.2 + 14794 * 0.3 + 2715 * 0.4, 2)
    expect(tarifStufen(1_100_000, 2027).at(-1)).toEqual({ satz: 0.55, basis: 100000, steuer: 55000 })
    expect(tarif(-500, 2027)).toBe(0)
  })
})

describe('Sonstige Bezüge', () => {
  it('bleiben bis zur Freigrenze steuerfrei und schleifen sich ein', () => {
    expect(steuerSonstige(2675, 0, 2027)).toBe(0)
    expect(steuerSonstige(2700, 0, 2027)).toBe(45.9) // 30 % von 153
    expect(steuerSonstige(8000, 1365.6, 2027)).toBe(360.86) // 6 % von 6.014,40
  })
})

describe('Pendler', () => {
  it('berücksichtigt Entfernung, Tage und Monate', () => {
    const a = { ...leeresJahr(2026).abzuege, pendlerArt: 'gross' as const, pendlerKm: 30, pendlerTage: '8' as const }
    expect(pendlerpauschale(a).betrag).toBe(984) // Steuerbuch 2027, S. 51
    expect(pendlerpauschale({ ...a, pendlerArt: 'klein', pendlerKm: 19 }).betrag).toBe(0)
    expect(pendlerpauschale({ ...a, pendlerKm: 42, pendlerTage: '11', pendlerMonate: 6 }).betrag).toBe(1284)
  })
  it('zieht nur ab, was der Arbeitgeber noch nicht berücksichtigt hat', () => {
    const d = fall(2026, (d) => {
      d.dienste = [lohn(2026, { kz210: 40000, kz245: 38000, pendlerLz: 1476, pendlereuroLz: 180 })]
      Object.assign(d.abzuege, { pendlerArt: 'gross', pendlerKm: 42 })
    })
    expect(zeile(d, 'Pendlerpauschale')).toBe(-1092)
    expect(zeile(d, 'Pendlereuro')).toBe(-252)
  })
})

describe('Gewerbe neben Lohn', () => {
  const basis = (gewinn: number, jahr: Jahr = 2026) => fall(jahr, (d) => {
    d.dienste = [lohn(jahr, { kz210: 40000, kz245: 40000, kz260: 7000 })]
    d.betrieb.einnahmen = gewinn
  })
  it('verrechnet einen Verlust mit dem Lohn', () => {
    const d = basis(0)
    d.betrieb.ausgaben.buero = 3000
    expect(berechne(d).einkommen).toBe(40000 - 132 - 3000)
  })
  it('zieht Gewinnfreibetrag und Veranlagungsfreibetrag ab', () => {
    // 1.000 − 150 = 850; Freibetrag 730 − (850 − 730) = 610
    const d = basis(1000)
    expect(zeile(d, 'Veranlagungsfreibetrag')).toBe(-610)
    expect(berechne(d).einkommen).toBe(39868 + 240)
    expect(zeile(basis(5000), 'Veranlagungsfreibetrag')).toBeUndefined()
    expect(berechne(basis(800)).einkommen).toBe(39868) // 680 € bleiben steuerfrei
  })
  it('gewährt das Arbeitsplatzpauschale nur bis 2026', () => {
    const a = basis(5000); a.betrieb.arbeitsplatz = true
    const b = basis(5000, 2027); b.betrieb.arbeitsplatz = true
    expect(berechne(a).betrieb.arbeitsplatz).toBe(300)
    expect(berechne(b).betrieb.arbeitsplatz).toBe(0)
  })
  it('findet die Grenze zur Nachzahlung', () => {
    const d = basis(0)
    d.dienste[0].kz260 = 9000
    const g = gewinnBisNachzahlung(d)!
    expect(berechne(d, { gewinn: g }).saldo).toBeLessThanOrEqual(0)
    expect(berechne(d, { gewinn: g + 1 }).saldo).toBeGreaterThan(0)
  })
})

describe('Arbeitslosengeld (§ 3 Abs. 2, Zahlen nach LStR Rz 118a)', () => {
  const d = (betrag = 1807) => fall(2025, (d) => {
    d.dienste = [lohn(2025, { bis: '2025-11-21', kz210: 25220, kz245: 25220 })]
    d.ams = [{ id: 'a', art: 'alg', von: '2025-11-22', bis: '2025-12-31', tagsatz: 0, betrag }]
  })
  it('rechnet 25.220 € in 325 Tagen auf 28.324 € hoch', () => {
    // Das Sonderausgabenpauschale von 60 € aus dem Beispiel gibt es nicht mehr.
    expect(zeile(d(), 'Hochgerechnetes Einkommen')).toBeCloseTo(28324 - 132, 0)
  })
  it('nimmt die niedrigere der beiden Varianten', () => {
    const r = berechne(d())
    const v1 = zeile(d(), 'Variante 1')!, v2 = zeile(d(), 'Variante 2')!
    expect(zeile(d(), 'Steuer vor Absetzbeträgen')).toBe(Math.min(v1, v2))
    expect(v2).toBe(tarif(25220 - 132 + 1807, 2025))
    expect(r.hochrechnung).toBe(true)
    expect(berechne(d(100)).steuerGesamt).toBeLessThan(r.steuerGesamt)
  })
  it('rechnet durchgehende Einkünfte nicht hoch', () => {
    const x = d()
    x.dienste[0].bis = '2025-12-31'
    expect(berechne(x).hochrechnung).toBe(false)
  })
  it('rechnet Gewerbeeinkünfte nur hoch, wenn das Gewerbe pausierte', () => {
    const a = d(99999), b = d(99999)
    a.betrieb.einnahmen = b.betrieb.einnahmen = 10000
    b.betrieb.durchgehend = false
    expect(berechne(b).steuerGesamt).toBeGreaterThan(berechne(a).steuerGesamt)
  })
  it('zählt überlappende Bezüge nur einmal', () => {
    const x = d()
    x.ams.push({ ...x.ams[0], id: 'b', betrag: 0, tagsatz: 0 })
    expect(zeile(x, 'Hochgerechnetes Einkommen')).toBe(zeile(d(), 'Hochgerechnetes Einkommen'))
  })
})

describe('Kleine Einkommen', () => {
  it('erstattet SV-Beiträge bis zum Höchstbetrag', () => {
    const d = fall(2026, (d) => { d.dienste = [lohn(2026, { kz210: 12000, kz230: 1800, kz245: 10200 })] })
    expect(berechne(d).festgesetzt).toBe(-990) // 55 % von 1.800
  })
  it('schleift den Zuschlag zum Verkehrsabsetzbetrag ein', () => {
    const d = fall(2026, (d) => { d.dienste = [lohn(2026, { kz210: 25142, kz245: 25142 })] })
    expect(zeile(d, 'Zuschlag')).toBeCloseTo(-402, 0) // Einkommen 25.010 = Mitte der Zone
  })
})

describe('Abzüge', () => {
  it('begrenzt Spenden, Kirchenbeitrag, Mobiliar und Krankheitskosten', () => {
    const d = fall(2026, (d) => {
      d.dienste = [lohn(2026, { kz210: 30132, kz245: 30132 })]
      Object.assign(d.abzuege, { spenden: 9000, kirche: 900, krankheit: 4000 })
    })
    expect(zeile(d, 'Spenden')).toBe(-3000)
    expect(zeile(d, 'Kirchenbeitrag')).toBe(-600)
    expect(zeile(d, 'Krankheitskosten')).toBe(-(4000 - 2640)) // 10 % von 26.400
  })
  it('streicht das Telearbeitspauschale ab 2027', () => {
    const f = (jahr: Jahr) => fall(jahr, (d) => {
      d.dienste = [lohn(jahr, { kz210: 30000, kz245: 30000 })]
      Object.assign(d.abzuege, { telearbeitstage: 120, telearbeitVomArbeitgeber: 100 })
    })
    expect(zeile(f(2026), 'Telearbeitspauschale')).toBe(-200)
    expect(zeile(f(2027), 'Telearbeitspauschale')).toBeUndefined()
  })
})

describe('Lohnvorschau', () => {
  it('ergibt ohne weitere Einkünfte fast keinen Saldo', () => {
    for (const jahr of [2026, 2027] as const) {
      const d = fall(jahr, (d) => { d.dienste = [{ ...leererDienst(jahr, 'vorschau'), bruttoMonat: 3500 }] })
      expect(Math.abs(berechne(d).saldo)).toBeLessThanOrEqual(1)
      const k = mitKennzahlen(d.dienste[0], d.abzuege, jahr)
      expect(k.kz210).toBe(49000)
      expect(k.kz220).toBe(7000)
    }
  })
  it('zeigt beim unterjährigen Dienstverhältnis eine Gutschrift', () => {
    const d = fall(2027, (d) => { d.dienste = [{ ...leererDienst(2027, 'vorschau'), bruttoMonat: 3500, bis: '2027-06-30' }] })
    expect(berechne(d).saldo).toBeLessThan(-500)
  })
  it('meldet zwei gleichzeitige Dienstverhältnisse', () => {
    const d = fall(2027, (d) => { d.dienste = [1, 2].map(() => ({ ...leererDienst(2027, 'vorschau'), bruttoMonat: 2000 })) })
    const r = berechne(d)
    expect(r.saldo).toBeGreaterThan(1000)
    expect(r.pflichtveranlagung).toBe(true)
  })
})
