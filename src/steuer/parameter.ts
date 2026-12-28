/**
 * Gesetzliche Werte je Veranlagungsjahr.
 * Quellen: EStG 1988 in der jeweils geltenden Fassung (RIS), Steuerbuch 2027 (BMF),
 * GSVG (RIS), SVS „Neuerungen zum 1. Jänner 2027“.
 */
export const JAHRE = [2024, 2025, 2026, 2027] as const
export type Jahr = (typeof JAHRE)[number]

export interface Parameter {
  /** Obergrenzen der Stufen 0/20/30/40/48 %, § 33 Abs. 1 */
  tarif: [number, number, number, number, number]
  /** § 33 Abs. 5 Z 1–3 */
  vab: number
  vabErhoeht: number
  vabErhoehtVon: number
  vabErhoehtBis: number
  zuschlag: number
  zuschlagVon: number
  zuschlagBis: number
  /** § 33 Abs. 5 Z 4, Euro je Kilometer und Jahr */
  pendlereuroJeKm: number
  /** § 33 Abs. 8 Z 2 */
  svRueckMax: number
  svRueckMaxPendler: number
  /** § 41 Abs. 4 und § 67 Abs. 1 */
  sonstigeFreigrenze: number
  sonstigeEinschleifAb: number
  /** § 16 Abs. 1 Z 7a: gibt es nur bis 2026 */
  telearbeitspauschale: boolean
  /** § 4 Abs. 4 Z 8: gibt es nur bis 2026 */
  arbeitsplatzpauschale: boolean
  /** Höchstbeitragsgrundlage ASVG und GSVG je Monat; nur für Schätzungen */
  hbgAsvg: number
  hbgGsvg: number
  geringfuegig: number
}

export const PARAMETER: Record<Jahr, Parameter> = {
  2024: {
    tarif: [12816, 20818, 34513, 66612, 99266],
    vab: 463, vabErhoeht: 798, vabErhoehtVon: 14106, vabErhoehtBis: 15030,
    zuschlag: 752, zuschlagVon: 18499, zuschlagBis: 28326,
    pendlereuroJeKm: 2, svRueckMax: 463, svRueckMaxPendler: 579,
    sonstigeFreigrenze: 2100, sonstigeEinschleifAb: 2000,
    telearbeitspauschale: true, arbeitsplatzpauschale: true,
    hbgAsvg: 6060, hbgGsvg: 7070, geringfuegig: 518.44,
  },
  2025: {
    tarif: [13308, 21617, 35836, 69166, 103072],
    vab: 487, vabErhoeht: 838, vabErhoehtVon: 14812, vabErhoehtBis: 15782,
    zuschlag: 790, zuschlagVon: 19424, zuschlagBis: 29743,
    pendlereuroJeKm: 6, svRueckMax: 487, svRueckMaxPendler: 737,
    sonstigeFreigrenze: 2570, sonstigeEinschleifAb: 2447,
    telearbeitspauschale: true, arbeitsplatzpauschale: true,
    hbgAsvg: 6450, hbgGsvg: 7525, geringfuegig: 551.1,
  },
  2026: {
    tarif: [13539, 21992, 36458, 70365, 104859],
    vab: 496, vabErhoeht: 853, vabErhoehtVon: 15069, vabErhoehtBis: 16056,
    zuschlag: 804, zuschlagVon: 19761, zuschlagBis: 30259,
    pendlereuroJeKm: 6, svRueckMax: 496, svRueckMaxPendler: 750,
    sonstigeFreigrenze: 2615, sonstigeEinschleifAb: 2490,
    telearbeitspauschale: true, arbeitsplatzpauschale: true,
    hbgAsvg: 6930, hbgGsvg: 8085, geringfuegig: 551.1,
  },
  2027: {
    tarif: [13846, 22491, 37285, 71960, 107236],
    vab: 508, vabErhoeht: 873, vabErhoehtVon: 15411, vabErhoehtBis: 16420,
    zuschlag: 823, zuschlagVon: 20209, zuschlagBis: 30945,
    pendlereuroJeKm: 6, svRueckMax: 508, svRueckMaxPendler: 767,
    sonstigeFreigrenze: 2675, sonstigeEinschleifAb: 2547,
    telearbeitspauschale: false, arbeitsplatzpauschale: false,
    hbgAsvg: 7410, hbgGsvg: 8645, geringfuegig: 551.1,
  },
}

export const SAETZE = [0, 0.2, 0.3, 0.4, 0.48, 0.5] as const
export const WERBUNGSKOSTENPAUSCHALE = 132
export const VERANLAGUNGSFREIBETRAG = 730
export const KIRCHENBEITRAG_MAX = 600
export const GRUNDFREIBETRAG_GRENZE = 33000
export const KLEINUNTERNEHMERGRENZE = 55000
export const SPEKULATION_FREIGRENZE = 440
export const VORAUSZAHLUNG_GRENZE = 300
