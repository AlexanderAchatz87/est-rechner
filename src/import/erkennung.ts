import { leererDienst, neueId, type Ams, type Dienst } from '../steuer/typen'
import { JAHRE, type Jahr } from '../steuer/parameter'

const BETRAG = /-?\s?(?:\d{1,3}(?:[.\s]\d{3})+|\d+),\d{2}(?!\d)/g
export const betrag = (s: string) => Number(s.replace(/[.\s]/g, '').replace(',', '.'))
const betraege = (s: string) => [...s.matchAll(BETRAG)].map((m) => ({ wert: betrag(m[0]), pos: m.index }))

const DATUM = String.raw`(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})?`
const ZEITRAUM = new RegExp(`${DATUM}\\s*(?:bis|–|-|—)\\s*(?:zum\\s*)?${DATUM}`, 'g')
const iso = (j: string, m: string, t: string) => `${j}-${m.padStart(2, '0')}-${t.padStart(2, '0')}`

function zeitraeume(s: string) {
  return [...s.matchAll(ZEITRAUM)].flatMap((m) => {
    const bisJahr = m[6] ?? m[3]
    if (!bisJahr) return []
    return [{ von: iso(m[3] ?? bisJahr, m[2], m[1]), bis: iso(bisJahr, m[5], m[4]), text: m[0], pos: m.index }]
  })
}

const KZ = ['210', '215', '220', '225', '226', '230', '243', '245', '260'] as const
type Kz = (typeof KZ)[number]
const LABEL: [RegExp, Kz][] = [
  [/bruttobez[üu]ge/i, '210'],
  [/steuerpflichtige bez[üu]ge/i, '245'],
  [/anrechenbare lohnsteuer/i, '260'],
  [/sv-beitr[äa]ge für laufende/i, '230'],
]

/** Kennzahl und Betrag einer Zeile; der Betrag kann hinter oder vor der Kennzahl stehen. */
function kennzahlen(zeile: string): [Kz, number][] {
  const werte = betraege(zeile)
  if (!werte.length) return []
  const treffer = [...zeile.matchAll(/(?<![\d.,])(210|215|220|225|226|230|243|245|260)(?![\d]|[.,]\d)/g)].map((m) => ({ kz: m[1] as Kz, pos: m.index }))
  if (!treffer.length) {
    const l = LABEL.find(([re]) => re.test(zeile))
    return l ? [[l[1], werte[werte.length - 1].wert]] : []
  }
  return treffer.flatMap(({ kz, pos }, i): [Kz, number][] => {
    const naechste = treffer[i + 1]?.pos ?? Infinity
    const danach = werte.find((w) => w.pos > pos && w.pos < naechste)
    if (danach) return [[kz, danach.wert]]
    const davor = werte.filter((w) => w.pos < pos && w.pos > (treffer[i - 1]?.pos ?? -1)).pop()
    return davor ? [[kz, davor.wert]] : []
  })
}

export interface LohnzettelFund { jahr: number; dienst: Dienst }

/** Erkennt L 16 und die Lohnzettel-Beilage eines Einkommensteuerbescheids. */
export function erkenneLohnzettel(zeilen: string[]): LohnzettelFund[] {
  const start = zeilen.flatMap((z, i) => (kennzahlen(z).some(([k]) => k === '210') ? [i] : []))
  return start.flatMap((s, n) => {
    const kopf = zeilen.slice(n ? start[n - 1] + 1 : 0, s)
    const rumpf = zeilen.slice(s, start[n + 1] ?? zeilen.length)
    const w: Partial<Record<Kz, number>> = {}
    for (const z of rumpf) for (const [k, v] of kennzahlen(z)) w[k] ??= v
    if (w['210'] === undefined || w['245'] === undefined) return []
    const nahe = [...kopf].reverse()
    const zeit = nahe.flatMap(zeitraeume)[0] ?? rumpf.flatMap(zeitraeume)[0]
    const jahr = zeit ? Number(zeit.bis.slice(0, 4)) : Number(/\b(20[2-3]\d)\b/.exec(kopf.join(' '))?.[1] ?? 0)
    const zeile = (re: RegExp) => {
      const z = rumpf.find((x) => re.test(x) && betraege(x).length)
      return z ? Math.abs(betraege(z).pop()!.wert) : 0
    }
    return [{
      jahr,
      dienst: {
        ...leererDienst(jahr as Jahr, 'lohnzettel'),
        name: arbeitgeber(kopf),
        ...(zeit ? { von: zeit.von, bis: zeit.bis } : {}),
        kz210: w['210'], kz215: w['215'] ?? 0, kz220: w['220'] ?? 0, kz225: w['225'] ?? 0,
        kz230: w['230'] ?? 0, kz243: w['243'] ?? 0, kz245: w['245'], kz260: w['260'] ?? 0,
        pendlerLz: zeile(/pendlerpauschale/i), pendlereuroLz: zeile(/pendlereuro/i), ausPdf: true,
      },
    }]
  })
}

function arbeitgeber(kopf: string[]) {
  const i = kopf.findLastIndex((z) => /bezugsauszahlende stelle|arbeitgeber/i.test(z))
  if (i < 0) return ''
  const sauber = (s: string) =>
    s.replace(ZEITRAUM, '').replace(/bezugsauszahlende stelle|bezugszeitraum|arbeitgeber(in)?|\*in|name/gi, '')
      .split(/\s{3,}/).map((t) => t.replace(/^[\s:/().,-]+|[\s:/(,-]+$/g, '')).find((t) => t.length > 2) ?? ''
  return (sauber(kopf[i]) || sauber(kopf[i + 1] ?? '')).slice(0, 60)
}

const AMS_TYP: [RegExp, Ams['art']][] = [
  [/notstandshilfe/i, 'nh'],
  [/weiterbildungsgeld|bildungsteilzeit/i, 'wb'],
  [/arbeitslosengeld|umschulungsgeld/i, 'alg'],
  [/krankengeld|beihilfe|kursnebenkosten|\bDLU\b/i, 'sonst'],
]
const typ = (z: string) => AMS_TYP.find(([re]) => re.test(z))?.[1]

export const istAms = (zeilen: string[]) => /arbeitsmarktservice|\bAMS\b|notstandshilfe|arbeitslosengeld/i.test(zeilen.join(' '))

/** Liest Zeiträume, Tagsätze und Summen aus einer AMS-Bestätigung. */
export function erkenneAms(zeilen: string[]): Ams[] {
  const funde: Ams[] = []
  let art: Ams['art'] | undefined
  zeilen.forEach((z, i) => {
    const eigene = typ(z)
    if (eigene) art = eigene
    const zeiten = zeitraeume(z)
    zeiten.forEach(({ von, bis, text, pos }, n) => {
      const abschnitt = z.slice(pos + text.length, zeiten[n + 1]?.pos)
      const ohne = betraege(abschnitt).length ? abschnitt : (zeilen[i + 1] && !zeitraeume(zeilen[i + 1]).length ? zeilen[i + 1] : '')
      const tage = Math.round((Date.parse(bis) - Date.parse(von)) / 86400000) + 1
      if (!(tage > 0) || !(art ?? eigene)) return
      const werte = betraege(ohne).map((b) => b.wert).filter((b) => b > 0)
      // Passt eine Summe zu Tage × Tagsatz, ist die Zuordnung sicher; sonst gelten kleine Beträge als Tagsatz.
      const tagsatz = werte.find((t) => werte.some((s) => s !== t && Math.abs(s - t * tage) < 0.02 * s)) ?? (tage > 1 ? werte.find((t) => t < 120) : undefined) ?? 0
      const summe = werte.find((s) => s !== tagsatz && s > tagsatz) ?? 0
      if (funde.some((f) => f.von === von && f.bis === bis && f.art === (eigene ?? art))) return
      funde.push({ id: neueId(), art: (eigene ?? art)!, von, bis, tagsatz, betrag: summe, ausPdf: true })
    })
  })
  return funde
}

export const istJahr = (j: number): j is Jahr => (JAHRE as readonly number[]).includes(j)

/** Teilt einen Bezug, der über den Jahreswechsel läuft, auf die Kalenderjahre auf. */
export function amsJeJahr(a: Ams): { jahr: number; ams: Ams }[] {
  const von = Number(a.von.slice(0, 4))
  const bis = Number(a.bis.slice(0, 4))
  if (von === bis) return [{ jahr: von, ams: a }]
  const t = (x: string, y: string) => Math.round((Date.parse(y) - Date.parse(x)) / 86400000) + 1
  const gesamt = t(a.von, a.bis)
  return Array.from({ length: bis - von + 1 }, (_, i) => {
    const jahr = von + i
    const s = i === 0 ? a.von : `${jahr}-01-01`
    const e = jahr === bis ? a.bis : `${jahr}-12-31`
    return { jahr, ams: { ...a, id: neueId(), von: s, bis: e, betrag: Math.round((a.betrag * t(s, e) * 100) / gesamt) / 100 } }
  })
}
