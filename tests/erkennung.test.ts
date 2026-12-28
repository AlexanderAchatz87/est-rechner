import { describe, expect, it } from 'vitest'
import { amsJeJahr, erkenneAms, erkenneLohnzettel, istAms } from '../src/import/erkennung'

// Alle Daten sind frei erfunden.
describe('Lohnzettel', () => {
  it('liest die Beilage eines Bescheids mit zwei Lohnzetteln', () => {
    const f = erkenneLohnzettel([
      'EINKOMMENSTEUERBESCHEID 2025', 'Muster GmbH ......   30.000,00 €',
      'Bezugsauszahlende Stelle:   Bezugszeitraum:', 'Muster GmbH   01.01. bis 30.06.2025', 'Beträge in   EUR',
      'Bruttobezüge (210)   24.500,00', 'Bezüge gem. § 67 Abs. 1 und 2 (220)   3.500,00',
      'SV-Beiträge für sonstige Bezüge (225)   597,45', 'SV-Beiträge für laufende Bezüge (230)   3.794,70',
      'Steuerpflichtige Bezüge (245)   17.205,30', 'Einbehaltene Lohnsteuer   2.500,00', 'Anrechenbare Lohnsteuer (260)   2.400,00',
      'Bezugsauszahlende Stelle:   Bezugszeitraum:', 'Beispiel AG   01.08. bis 31.12.2025',
      'Bruttobezüge (210)   10.000,00', 'Steuerpflichtige Bezüge (245)   8.193,00', 'Anrechenbare Lohnsteuer (260)   0,00',
    ])
    expect(f).toHaveLength(2)
    expect(f[0]).toMatchObject({ jahr: 2025, dienst: { name: 'Muster GmbH', von: '2025-01-01', bis: '2025-06-30', kz210: 24500, kz220: 3500, kz225: 597.45, kz230: 3794.7, kz245: 17205.3, kz260: 2400 } })
    expect(f[1].dienst).toMatchObject({ name: 'Beispiel AG', von: '2025-08-01', kz245: 8193, kz260: 0 })
  })
  it('liest Formularzeilen, in denen die Kennzahl vor dem Betrag steht', () => {
    const f = erkenneLohnzettel([
      'Lohnzettel und Beitragsgrundlagennachweis 2026', 'Arbeitgeber*in: Muster GmbH', 'Zeitraum 01.01.2026 - 31.12.2026',
      'Bruttobezüge gemäß § 25 (ohne § 26 und ohne Familienbeihilfe)   210   49.000,00',
      'Steuerfreie Bezüge gemäß § 68   215   0,00   Bezüge gemäß § 67 Abs. 1 und 2   220   7.000,00',
      'Pendlerpauschale gemäß § 16 Abs. 1 Z 6   1.476,00', 'Pendlereuro § 33 Abs. 5 Z 4   180,00',
      'Übrige Abzüge   243   1.476,00', 'SV   230   7.589,40', 'Steuerpflichtige Bezüge   245   32.934,60', 'Anrechenbare Lohnsteuer   260   4.000,10',
    ])
    expect(f[0]).toMatchObject({ jahr: 2026, dienst: { name: 'Muster GmbH', kz215: 0, kz220: 7000, kz243: 1476, kz245: 32934.6, kz260: 4000.1, pendlerLz: 1476, pendlereuroLz: 180 } })
  })
  it('liefert nichts bei fremden Dokumenten', () => expect(erkenneLohnzettel(['Rechnung 245', 'Summe 10,00'])).toEqual([]))
})

describe('AMS-Bestätigung', () => {
  it('liest Zeitraum, Tagsatz und Summe', () => {
    const z = ['Arbeitsmarktservice Musterstadt', 'Arbeitslosengeld   01.02.2026 - 31.03.2026   45,50   2.684,50', 'Notstandshilfe von 01.04.2026 bis 30.04.2026 Tagsatz 41,20 EUR']
    expect(istAms(z)).toBe(true)
    const f = erkenneAms(z)
    expect(f[0]).toMatchObject({ art: 'alg', von: '2026-02-01', bis: '2026-03-31', tagsatz: 45.5, betrag: 2684.5 })
    expect(f[1]).toMatchObject({ art: 'nh', tagsatz: 41.2, betrag: 0 })
  })
  it('übernimmt die Leistungsart aus der Überschrift', () => {
    const f = erkenneAms(['Mitteilung über den Bezug von Arbeitslosengeld', '01.05.2026 bis 10.05.2026   täglich 50,00'])
    expect(f[0]).toMatchObject({ art: 'alg', tagsatz: 50 })
  })
  it('teilt Bezüge über den Jahreswechsel auf', () => {
    const [a, b] = amsJeJahr({ id: 'x', art: 'alg', von: '2026-12-22', bis: '2027-01-10', tagsatz: 50, betrag: 1000 })
    expect([a.jahr, a.ams.bis, a.ams.betrag]).toEqual([2026, '2026-12-31', 500])
    expect([b.jahr, b.ams.von, b.ams.betrag]).toEqual([2027, '2027-01-01', 500])
  })
})
