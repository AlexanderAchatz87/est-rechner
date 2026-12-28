import type { Jahr } from './parameter'

export const AUSGABEN = [
  ['waren', 'Waren und Material'],
  ['fremdleistungen', 'Fremdleistungen'],
  ['buero', 'Büro, Software, Lizenzen'],
  ['telefon', 'Telefon und Internet (betrieblicher Anteil)'],
  ['reise', 'Reise- und Fahrtkosten'],
  ['werbung', 'Werbung'],
  ['afa', 'Abschreibung und geringwertige Wirtschaftsgüter'],
  ['gebuehren', 'Kammerumlage, Versicherungen, Gebühren'],
  ['beratung', 'Steuerberatung und Fortbildung (betrieblich)'],
  ['sonstige', 'Sonstige Betriebsausgaben'],
] as const
export type AusgabeKey = (typeof AUSGABEN)[number][0]

export interface Betrieb {
  modus: 'kategorien' | 'direkt'
  /** Nur bei „direkt“: Gewinn (+) oder Verlust (−) laut Bescheid, nach allen Freibeträgen */
  gewinnDirekt: number
  einnahmen: number
  ausgaben: Record<AusgabeKey, number>
  /** Im Jahr bezahlte Pflichtbeiträge an die SVS */
  svs: number
  arbeitsplatz: boolean
  dienstleister: boolean
  /** Lief das Gewerbe auch während des AMS-Bezugs? */
  durchgehend: boolean
}

export interface Dienst {
  id: string
  art: 'lohnzettel' | 'vorschau'
  name: string
  von: string
  bis: string
  kz210: number
  kz215: number
  kz220: number
  kz225: number
  kz230: number
  kz243: number
  kz245: number
  kz260: number
  /** Vom Arbeitgeber bereits berücksichtigt */
  pendlerLz: number
  pendlereuroLz: number
  /** Nur für „vorschau“ */
  bruttoMonat: number
  sonderzahlungen: boolean
  pendlerBeimArbeitgeber: boolean
  svSatz: number
  svSatzSonder: number
  ausPdf?: boolean
}

export const AMS_ARTEN = [
  ['alg', 'Arbeitslosengeld'],
  ['nh', 'Notstandshilfe'],
  ['wb', 'Weiterbildungsgeld oder Bildungsteilzeitgeld'],
  ['sonst', 'Andere Leistung (ohne Hochrechnung)'],
] as const
export interface Ams {
  id: string
  art: (typeof AMS_ARTEN)[number][0]
  von: string
  bis: string
  tagsatz: number
  /** Ausbezahlte Summe; 0 bedeutet Tage × Tagsatz */
  betrag: number
  ausPdf?: boolean
}

export interface Abzuege {
  pendlerArt: 'keines' | 'klein' | 'gross'
  pendlerKm: number
  pendlerTage: '11' | '8' | '4'
  pendlerMonate: number
  pendlerTicket: number
  telearbeitstage: number
  telearbeitVomArbeitgeber: number
  mobiliar: number
  mobiliarVereinbarung: boolean
  gewerkschaft: number
  fortbildung: number
  arbeitsmittel: number
  digital: number
  wkSonstige: number
  spenden: number
  kirche: number
  steuerberatung: number
  weiterversicherung: number
  oeko: number
  verlustvortrag: number
  krankheit: number
  agbOhneSelbstbehalt: number
}

export interface Weitere {
  selbstaendig: number
  vermietung: number
  spekulation: number
  kapital: number
  ausland: number
}

export interface Jahresdaten {
  jahr: Jahr
  betrieb: Betrieb
  dienste: Dienst[]
  ams: Ams[]
  abzuege: Abzuege
  weitere: Weitere
  vorauszahlungen: number
}

export const neueId = () => Math.random().toString(36).slice(2, 10)

export function leererDienst(jahr: Jahr, art: Dienst['art']): Dienst {
  return {
    id: neueId(), art, name: '', von: `${jahr}-01-01`, bis: `${jahr}-12-31`,
    kz210: 0, kz215: 0, kz220: 0, kz225: 0, kz230: 0, kz243: 0, kz245: 0, kz260: 0,
    pendlerLz: 0, pendlereuroLz: 0, bruttoMonat: 0, sonderzahlungen: true,
    pendlerBeimArbeitgeber: false, svSatz: 18.07, svSatzSonder: 17.07,
  }
}

export function leeresJahr(jahr: Jahr): Jahresdaten {
  return {
    jahr,
    betrieb: {
      modus: 'kategorien', gewinnDirekt: 0, einnahmen: 0,
      ausgaben: Object.fromEntries(AUSGABEN.map(([k]) => [k, 0])) as Record<AusgabeKey, number>,
      svs: 0, arbeitsplatz: false, dienstleister: true, durchgehend: true,
    },
    dienste: [], ams: [],
    abzuege: {
      pendlerArt: 'keines', pendlerKm: 0, pendlerTage: '11', pendlerMonate: 12, pendlerTicket: 0,
      telearbeitstage: 0, telearbeitVomArbeitgeber: 0, mobiliar: 0, mobiliarVereinbarung: false,
      gewerkschaft: 0, fortbildung: 0, arbeitsmittel: 0, digital: 0, wkSonstige: 0,
      spenden: 0, kirche: 0, steuerberatung: 0, weiterversicherung: 0, oeko: 0, verlustvortrag: 0,
      krankheit: 0, agbOhneSelbstbehalt: 0,
    },
    weitere: { selbstaendig: 0, vermietung: 0, spekulation: 0, kapital: 0, ausland: 0 },
    vorauszahlungen: 0,
  }
}
