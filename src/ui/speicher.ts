import { JAHRE, type Jahr } from '../steuer/parameter'
import { leeresJahr, leererDienst, neueId, type Ams, type Dienst, type Jahresdaten } from '../steuer/typen'

export type Stand = Record<Jahr, Jahresdaten>
const KEY = 'est-rechner-v1'

export const leererStand = () => Object.fromEntries(JAHRE.map((j) => [j, leeresJahr(j)])) as Stand

const objekt = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** Übernimmt nur bekannte Felder mit passendem Typ, damit eine fremde Datei nichts kaputtmacht. */
function angleichen<T extends object>(vorlage: T, quelle: unknown): T {
  if (!objekt(quelle)) return vorlage
  const neu = { ...vorlage } as Record<string, unknown>
  for (const [k, v] of Object.entries(vorlage)) {
    const q = quelle[k]
    if (Array.isArray(v)) continue
    if (objekt(v)) neu[k] = angleichen(v, q)
    else if (typeof q === typeof v && (typeof q !== 'number' || Number.isFinite(q))) neu[k] = q
  }
  return neu as T
}

export function ausJson(text: string): Stand {
  const roh: unknown = JSON.parse(text)
  if (!objekt(roh) || !JAHRE.some((j) => objekt(roh[j]))) throw new Error('Das ist keine Datei aus diesem Rechner.')
  const stand = leererStand()
  for (const j of JAHRE) {
    const q = roh[j]
    if (!objekt(q)) continue
    const d = { ...angleichen(leeresJahr(j), q), jahr: j }
    d.dienste = (Array.isArray(q.dienste) ? q.dienste : []).map((x): Dienst => ({ ...angleichen(leererDienst(j, 'lohnzettel'), x), id: neueId() }))
    const amsLeer: Ams = { id: '', art: 'alg', von: `${j}-01-01`, bis: `${j}-01-01`, tagsatz: 0, betrag: 0 }
    d.ams = (Array.isArray(q.ams) ? q.ams : []).map((x): Ams => ({ ...angleichen(amsLeer, x), id: neueId() }))
    stand[j] = d
  }
  return stand
}

export function laden(): Stand {
  try {
    const t = localStorage.getItem(KEY)
    return t ? ausJson(t) : leererStand()
  } catch {
    return leererStand()
  }
}

export function sichern(s: Stand): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
    return true
  } catch {
    return false
  }
}
