import {
  GRUNDFREIBETRAG_GRENZE, KIRCHENBEITRAG_MAX, KLEINUNTERNEHMERGRENZE, PARAMETER, SAETZE,
  SPEKULATION_FREIGRENZE, VERANLAGUNGSFREIBETRAG, VORAUSZAHLUNG_GRENZE, WERBUNGSKOSTENPAUSCHALE,
  type Jahr,
} from './parameter'
import type { Abzuege, Betrieb, Dienst, Jahresdaten } from './typen'

export const r2 = (n: number) => (Math.sign(n) * Math.round((Math.abs(n) + 1e-9) * 100)) / 100 || 0
const summe = <T>(liste: T[], f: (t: T) => number) => r2(liste.reduce((s, t) => s + f(t), 0))
const nn = (n: number) => Math.max(0, n)

// ---------- Datum ----------
const TAG = 86400000
const zahl = (iso: string) => Date.parse(iso + 'T00:00:00Z') / TAG
export const tageImJahr = (jahr: number) => zahl(`${jahr + 1}-01-01`) - zahl(`${jahr}-01-01`)

/** Zeitraum als Menge von Tagen (0 = 1. Jänner), auf das Jahr begrenzt. */
function tage(jahr: number, von: string, bis: string): Set<number> {
  const start = zahl(`${jahr}-01-01`)
  const a = Math.max(0, zahl(von) - start)
  const b = Math.min(tageImJahr(jahr) - 1, zahl(bis) - start)
  const s = new Set<number>()
  if (Number.isFinite(a) && Number.isFinite(b)) for (let i = a; i <= b; i++) s.add(i)
  return s
}
export const anzahlTage = (jahr: number, von: string, bis: string) => tage(jahr, von, bis).size

// ---------- Tarif ----------
export interface Stufe { satz: number; basis: number; steuer: number }
export function tarifStufen(einkommen: number, jahr: Jahr): Stufe[] {
  const g = [0, ...PARAMETER[jahr].tarif, 1_000_000, Infinity]
  const s = [...SAETZE, 0.55]
  return s
    .map((satz, i) => {
      const basis = r2(nn(Math.min(einkommen, g[i + 1]) - g[i]))
      return { satz, basis, steuer: r2(basis * satz) }
    })
    .filter((x) => x.basis > 0)
}
export const tarif = (einkommen: number, jahr: Jahr) => summe(tarifStufen(einkommen, jahr), (s) => s.steuer)

export function grenzsteuersatz(einkommen: number, jahr: Jahr) {
  const i = PARAMETER[jahr].tarif.findIndex((g) => einkommen < g)
  return einkommen >= 1_000_000 ? 0.55 : SAETZE[i === -1 ? 5 : i]
}

/** Steuer auf Urlaubs- und Weihnachtsgeld, § 41 Abs. 4 und § 67 Abs. 1 */
export function steuerSonstige(brutto: number, sv: number, jahr: Jahr) {
  const p = PARAMETER[jahr]
  if (brutto <= p.sonstigeFreigrenze) return 0
  const b = nn(brutto - sv)
  const fest =
    nn(Math.min(b, 25000) - 620) * 0.06 +
    nn(Math.min(b, 50000) - 25000) * 0.27 +
    nn(Math.min(b, 83333) - 50000) * 0.3575 +
    nn(b - 83333) * 0.5
  return r2(Math.min(fest, nn(b - p.sonstigeEinschleifAb) * (b <= 25000 ? 0.3 : Infinity)))
}

// ---------- Pendler ----------
export function pendlerpauschale(a: Abzuege) {
  const { pendlerArt: art, pendlerKm: km } = a
  let jahr = 0
  if (art === 'klein') jahr = km > 60 ? 2016 : km > 40 ? 1356 : km >= 20 ? 696 : 0
  if (art === 'gross') jahr = km > 60 ? 3672 : km > 40 ? 2568 : km > 20 ? 1476 : km >= 2 ? 372 : 0
  const anteil = { '11': 1, '8': 2 / 3, '4': 1 / 3 }[a.pendlerTage]
  const monate = Math.min(12, nn(a.pendlerMonate)) / 12
  return { voll: jahr, anteil: jahr ? anteil * monate : 0, betrag: r2(nn(jahr * anteil * monate - a.pendlerTicket)) }
}
export const pendlereuro = (a: Abzuege, jahr: Jahr) =>
  r2(a.pendlerKm * PARAMETER[jahr].pendlereuroJeKm * pendlerpauschale(a).anteil)

// ---------- Dienstverhältnis ----------
/** Ergänzt ein vorausgeschätztes Dienstverhältnis um die Kennzahlen eines Lohnzettels. */
export function mitKennzahlen(d: Dienst, a: Abzuege, jahr: Jahr): Dienst {
  if (d.art === 'lohnzettel') return d
  const p = PARAMETER[jahr]
  const monate = (anzahlTage(jahr, d.von, d.bis) / tageImJahr(jahr)) * 12
  const brutto = d.bruttoMonat
  const svFrei = brutto <= p.geringfuegig
  const svMonat = svFrei ? 0 : r2((Math.min(brutto, p.hbgAsvg) * d.svSatz) / 100)
  const laufend = r2(brutto * monate)
  const sv = r2(svMonat * monate)
  const sonder = d.sonderzahlungen ? r2((brutto * 2 * monate) / 12) : 0
  const svSonder = svFrei ? 0 : r2((Math.min(sonder, p.hbgAsvg * 2) * d.svSatzSonder) / 100)
  // Das Monatsausmaß im Lohnkonto entspricht einem Zwölftel der Jahreswerte.
  const ppJahr = d.pendlerBeimArbeitgeber && a.pendlerArt !== 'keines' ? pendlerpauschale({ ...a, pendlerMonate: 12 }).betrag : 0
  const peJahr = ppJahr ? pendlereuro({ ...a, pendlerMonate: 12 }, jahr) : 0
  const jahresbasis = (brutto - svMonat) * 12 - ppJahr - WERBUNGSKOSTENPAUSCHALE
  const lstMonat = r2(nn(tarif(r2(nn(jahresbasis)), jahr) - p.vab - peJahr) / 12)
  const pp = r2((ppJahr * monate) / 12)
  return {
    ...d,
    kz210: r2(laufend + sonder), kz215: 0, kz220: sonder, kz225: svSonder, kz230: sv, kz243: pp,
    kz245: r2(laufend - sv - pp),
    kz260: r2(lstMonat * monate + steuerSonstige(sonder, svSonder, jahr)),
    pendlerLz: pp, pendlereuroLz: r2((peJahr * monate) / 12),
  }
}

// ---------- Gewerbe ----------
export interface BetriebErgebnis {
  einnahmen: number; ausgaben: number; svs: number; arbeitsplatz: number; vorFreibetrag: number
  freibetrag: number; ergebnis: number
}
const grundfreibetrag = (gewinn: number) => r2(Math.min(nn(gewinn), GRUNDFREIBETRAG_GRENZE) * 0.15)

function arbeitsplatzpauschale(b: Betrieb, jahr: Jahr, aktiveEinkuenfte: number) {
  const p = PARAMETER[jahr]
  if (!p.arbeitsplatzpauschale || !b.arbeitsplatz) return 0
  return aktiveEinkuenfte > p.tarif[0] ? 300 : 1200
}

export function betriebErgebnis(b: Betrieb, jahr: Jahr, aktiveEinkuenfte: number, zusatzgewinn = 0): BetriebErgebnis {
  if (b.modus === 'direkt') {
    // Der direkt erfasste Wert enthält den Freibetrag schon, ein Zusatzgewinn aus dem Regler noch nicht.
    const fb = grundfreibetrag(zusatzgewinn)
    return {
      einnahmen: 0, ausgaben: 0, svs: 0, arbeitsplatz: 0, vorFreibetrag: r2(b.gewinnDirekt + zusatzgewinn),
      freibetrag: fb, ergebnis: r2(b.gewinnDirekt + zusatzgewinn - fb),
    }
  }
  const ausgaben = r2(Object.values(b.ausgaben).reduce((s, x) => s + x, 0))
  const arbeitsplatz = arbeitsplatzpauschale(b, jahr, aktiveEinkuenfte)
  const vor = r2(b.einnahmen + zusatzgewinn - ausgaben - b.svs - arbeitsplatz)
  const fb = grundfreibetrag(vor)
  return { einnahmen: r2(b.einnahmen + zusatzgewinn), ausgaben, svs: b.svs, arbeitsplatz, vorFreibetrag: vor, freibetrag: fb, ergebnis: r2(vor - fb) }
}

/** Kleinunternehmerpauschalierung nach § 17 Abs. 3a zum Vergleich */
export function pauschalErgebnis(b: Betrieb, jahr: Jahr, aktiveEinkuenfte: number) {
  const pausch = b.dienstleister ? Math.min(b.einnahmen * 0.2, 11000) : Math.min(b.einnahmen * 0.45, 24750)
  const vor = r2(b.einnahmen - pausch - b.svs - arbeitsplatzpauschale(b, jahr, aktiveEinkuenfte))
  return r2(vor - grundfreibetrag(vor))
}

/** Grobe Schätzung der Pflichtbeiträge zur Kranken- und Pensionsversicherung, §§ 25 und 27 GSVG */
export function svsSchaetzung(d: Jahresdaten) {
  const p = PARAMETER[d.jahr]
  const { einnahmen, ausgaben } = d.betrieb
  const gewinn = nn(einnahmen - Object.values(ausgaben).reduce((s, x) => s + x, 0))
  const asvg = summe(d.dienste.map((x) => mitKennzahlen(x, d.abzuege, d.jahr)), (x) => x.kz210 - x.kz220)
  const frei = nn(p.hbgGsvg * 12 - asvg)
  const grundlage = Math.min(Math.max(gewinn, asvg > 0 ? 0 : p.geringfuegig * 12), frei)
  return r2(grundlage * (0.068 + 0.185))
}

// ---------- Gesamtrechnung ----------
export interface Zeile {
  text: string
  betrag?: number
  art?: 'titel' | 'summe' | 'ergebnis' | 'info'
  quelle?: string
}
export interface Hinweis { stufe: 'info' | 'achtung'; text: string }
export interface Szenario { gewinn?: number; werbungskosten?: number; spenden?: number }
export interface Ergebnis {
  zeilen: Zeile[]
  hinweise: Hinweis[]
  einkommen: number
  /** Festgesetzte Einkommensteuer; negativ = Gutschrift */
  festgesetzt: number
  /** Nach Abzug allfälliger Vorauszahlungen; positiv = Nachzahlung */
  saldo: number
  lohnsteuer: number
  steuerGesamt: number
  grenzsatz: number
  hochrechnung: boolean
  mehrsteuerAms: number
  pflichtveranlagung: boolean
  vorauszahlungFolgejahr: number
  betrieb: BetriebErgebnis
  leer: boolean
}

export function berechne(d: Jahresdaten, sz: Szenario = {}): Ergebnis {
  const { jahr, weitere: w } = d
  const p = PARAMETER[jahr]
  const a: Abzuege = {
    ...d.abzuege,
    wkSonstige: d.abzuege.wkSonstige + (sz.werbungskosten ?? 0),
    spenden: d.abzuege.spenden + (sz.spenden ?? 0),
  }
  const Z: Zeile[] = []
  const H: Hinweis[] = []
  const dienste = d.dienste.map((x) => mitKennzahlen(x, a, jahr))
  const hatLohn = dienste.some((x) => x.kz245 !== 0 || x.kz210 !== 0)
  const lohn = summe(dienste, (x) => x.kz245)

  // --- Werbungskosten ---
  const ppLz = summe(dienste, (x) => x.pendlerLz)
  const eigenerPendler = hatLohn && a.pendlerArt !== 'keines'
  const pp = eigenerPendler ? pendlerpauschale(a).betrag : ppLz
  const pe = !hatLohn ? 0 : eigenerPendler ? pendlereuro(a, jahr) : summe(dienste, (x) => x.pendlereuroLz)
  const ppDiff = r2(pp - ppLz)
  const teleGesamt = p.telearbeitspauschale ? Math.min(nn(a.telearbeitstage), 100) * 3 : 0
  const tele = nn(teleGesamt - a.telearbeitVomArbeitgeber)
  const mobiliarOk = p.telearbeitspauschale ? a.telearbeitstage >= 26 : a.mobiliarVereinbarung
  const mobiliar = mobiliarOk ? Math.min(a.mobiliar, 300) : 0
  const wkAnrechenbar = hatLohn ? r2(a.fortbildung + a.arbeitsmittel + nn(a.digital - teleGesamt) + a.wkSonstige) : 0
  const wkZusaetzlich = hatLohn ? r2(tele + mobiliar + a.gewerkschaft) : 0
  const wkTatsaechlich = r2(wkAnrechenbar + wkZusaetzlich)
  const wkPauschale = hatLohn ? r2(Math.min(nn(WERBUNGSKOSTENPAUSCHALE - wkAnrechenbar), nn(lohn - ppDiff - wkTatsaechlich))) : 0
  const eLohn = r2(lohn - ppDiff - wkTatsaechlich - wkPauschale)

  // --- Betriebliche und weitere Einkünfte ---
  const betrieb = betriebErgebnis(d.betrieb, jahr, nn(eLohn), sz.gewinn)
  const spekulation = w.spekulation > SPEKULATION_FREIGRENZE ? w.spekulation : 0
  const andere = r2(betrieb.ergebnis + w.selbstaendig + w.vermietung + spekulation)
  const vfb = hatLohn && andere > 0 ? r2(Math.min(andere, nn(VERANLAGUNGSFREIBETRAG - nn(andere - VERANLAGUNGSFREIBETRAG)))) : 0
  const gde = r2(eLohn + andere - vfb)

  Z.push({ text: 'Einkünfte', art: 'titel' })
  if (d.betrieb.modus === 'kategorien' && (betrieb.einnahmen || betrieb.ausgaben || betrieb.svs)) {
    Z.push({ text: 'Betriebseinnahmen', betrag: betrieb.einnahmen, art: 'info' })
    Z.push({ text: 'Betriebsausgaben', betrag: -betrieb.ausgaben, art: 'info' })
    if (betrieb.svs) Z.push({ text: 'Pflichtbeiträge SVS', betrag: -betrieb.svs, art: 'info', quelle: '§ 4 Abs. 4 Z 1 EStG' })
    if (betrieb.arbeitsplatz) Z.push({ text: 'Arbeitsplatzpauschale', betrag: -betrieb.arbeitsplatz, art: 'info', quelle: '§ 4 Abs. 4 Z 8 EStG (bis 2026)' })
    if (betrieb.freibetrag) Z.push({ text: 'Gewinnfreibetrag (15 %)', betrag: -betrieb.freibetrag, art: 'info', quelle: '§ 10 EStG' })
  }
  Z.push({ text: 'Einkünfte aus Gewerbebetrieb', betrag: betrieb.ergebnis, quelle: '§ 23 EStG' })
  if (w.selbstaendig) Z.push({ text: 'Einkünfte aus selbständiger Arbeit', betrag: r2(w.selbstaendig), quelle: '§ 22 EStG' })
  if (w.vermietung) Z.push({ text: 'Einkünfte aus Vermietung', betrag: r2(w.vermietung), quelle: '§ 28 EStG' })
  if (spekulation) Z.push({ text: 'Spekulationseinkünfte', betrag: r2(spekulation), quelle: '§ 31 EStG' })
  if (vfb) Z.push({ text: 'Veranlagungsfreibetrag', betrag: -vfb, quelle: '§ 39 Abs. 5 EStG' })
  if (hatLohn) {
    for (const x of dienste)
      Z.push({ text: `Lohn ${x.name || 'Dienstverhältnis'} (KZ 245)${x.art === 'vorschau' ? ', geschätzt' : ''}`, betrag: x.kz245 })
    if (ppDiff) Z.push({ text: ppLz ? 'Pendlerpauschale, Korrektur zum Lohnzettel' : 'Pendlerpauschale', betrag: -ppDiff, quelle: '§ 16 Abs. 1 Z 6 EStG' })
    if (tele) Z.push({ text: 'Telearbeitspauschale', betrag: -tele, quelle: '§ 16 Abs. 1 Z 7a EStG (bis 2026)' })
    if (mobiliar) Z.push({ text: 'Ergonomisches Mobiliar', betrag: -mobiliar, quelle: '§ 16 Abs. 1 Z 7a EStG' })
    if (a.gewerkschaft) Z.push({ text: 'Gewerkschaftsbeiträge', betrag: -r2(a.gewerkschaft), quelle: '§ 16 Abs. 1 Z 3 EStG' })
    if (wkAnrechenbar) Z.push({ text: 'Weitere Werbungskosten', betrag: -wkAnrechenbar, quelle: '§ 16 EStG' })
    if (wkPauschale) Z.push({ text: 'Werbungskostenpauschale', betrag: -wkPauschale, quelle: '§ 16 Abs. 3 EStG' })
    Z.push({ text: 'Einkünfte aus nichtselbständiger Arbeit', betrag: eLohn, art: 'summe' })
  }
  Z.push({ text: 'Gesamtbetrag der Einkünfte', betrag: gde, art: 'summe' })

  // --- Sonderausgaben und außergewöhnliche Belastungen ---
  const kirche = Math.min(a.kirche, KIRCHENBEITRAG_MAX)
  const spenden = r2(Math.min(a.spenden, nn(gde) * 0.1))
  const saOhneVerlust = r2(kirche + spenden + a.steuerberatung + a.weiterversicherung + a.oeko)
  const verlust = r2(Math.min(a.verlustvortrag, nn(gde - saOhneVerlust)))
  const nachSa = r2(gde - saOhneVerlust - verlust)
  const s220 = summe(dienste, (x) => x.kz220)
  const s225 = summe(dienste, (x) => x.kz225)
  const basisSb = nn(nachSa - a.agbOhneSelbstbehalt + s220 - s225)
  const satzSb = basisSb > 36400 ? 0.12 : basisSb > 14600 ? 0.1 : basisSb > 7300 ? 0.08 : 0.06
  const selbstbehalt = r2(basisSb * satzSb)
  const krankheit = r2(nn(a.krankheit - selbstbehalt))
  const agb = r2(krankheit + a.agbOhneSelbstbehalt)
  const E = r2(nachSa - agb)
  if (saOhneVerlust || verlust) {
    Z.push({ text: 'Sonderausgaben', art: 'titel' })
    if (spenden) Z.push({ text: 'Spenden', betrag: -spenden, quelle: '§ 18 Abs. 1 Z 7 EStG' })
    if (kirche) Z.push({ text: 'Kirchenbeitrag', betrag: -kirche, quelle: '§ 18 Abs. 1 Z 5 EStG' })
    if (a.steuerberatung) Z.push({ text: 'Steuerberatung (privat)', betrag: -a.steuerberatung, quelle: '§ 18 Abs. 1 Z 6 EStG' })
    if (a.weiterversicherung) Z.push({ text: 'Freiwillige Weiterversicherung, Nachkauf', betrag: -a.weiterversicherung, quelle: '§ 18 Abs. 1 Z 1a EStG' })
    if (a.oeko) Z.push({ text: 'Öko-Sonderausgabenpauschale', betrag: -a.oeko, quelle: '§ 18 Abs. 1 Z 10 EStG' })
    if (verlust) Z.push({ text: 'Verlustabzug aus Vorjahren', betrag: -verlust, quelle: '§ 18 Abs. 6 EStG' })
  }
  if (a.krankheit || a.agbOhneSelbstbehalt) {
    Z.push({ text: 'Außergewöhnliche Belastungen', art: 'titel' })
    if (a.krankheit) {
      Z.push({ text: `Krankheitskosten ${eur(a.krankheit)}, Selbstbehalt ${satzSb * 100} % = ${eur(selbstbehalt)}`, betrag: -krankheit, quelle: '§ 34 Abs. 4 EStG' })
      if (!krankheit) H.push({ stufe: 'info', text: `Deine Krankheitskosten liegen unter dem Selbstbehalt von ${eur(selbstbehalt)} und wirken sich daher nicht aus.` })
    }
    if (a.agbOhneSelbstbehalt) Z.push({ text: 'Ohne Selbstbehalt', betrag: -a.agbOhneSelbstbehalt, quelle: '§ 34 Abs. 6 EStG' })
  }
  Z.push({ text: 'Einkommen', betrag: E, art: 'summe' })

  // --- Tarif, Arbeitslosengeld und Progressionsvorbehalt ---
  Z.push({ text: 'Steuerberechnung', art: 'titel' })
  const T = tageImJahr(jahr)
  const amsZeiten = d.ams.filter((x) => x.art !== 'sonst')
  const amsTage = new Set<number>()
  for (const x of amsZeiten) for (const t of tage(jahr, x.von, x.bis)) amsTage.add(t)
  const amsBetrag = summe(amsZeiten, (x) => x.betrag || x.tagsatz * anzahlTage(jahr, x.von, x.bis))
  const steuerNormal = tarif(E, jahr)
  let steuer = steuerNormal
  let hochrechnung = false
  const ausland = nn(w.ausland)
  const eNn = nn(E)

  /** Anteil des Lohns, der außerhalb des AMS-Bezugs verdient wurde (LStR Rz 114). */
  const anteilAusserhalb = (x: Dienst) => {
    const t = tage(jahr, x.von, x.bis)
    if (!t.size) return 1
    let parallel = 0
    for (const i of t) if (amsTage.has(i)) parallel++
    // Wer durchgehend parallel verdient hat, bezog diese Einkünfte ganzjährig: keine Hochrechnung.
    return parallel === amsTage.size && parallel > 0 ? 0 : 1 - parallel / t.size
  }

  if (amsTage.size > 0 && amsTage.size < T) {
    const lohnHoch = summe(dienste, (x) => x.kz245 * anteilAusserhalb(x))
    const wkAnteil = lohn > 0 ? lohnHoch / lohn : 0
    const betrieblichHoch = d.betrieb.durchgehend ? 0 : betrieb.ergebnis + w.selbstaendig
    const hoch = r2(lohnHoch - (ppDiff + wkTatsaechlich) * wkAnteil + betrieblichHoch)
    if (hoch > 0 && eNn > 0) {
      hochrechnung = true
      const fiktiv = r2(E + (hoch * T) / (T - amsTage.size) - hoch)
      const basis = r2(fiktiv + ausland)
      const satz = Math.round((tarif(basis, jahr) / basis) * 10000) / 10000
      const variante1 = Math.max(r2(eNn * satz), steuerNormal)
      const variante2 = Math.max(auslandssteuer(r2(eNn + amsBetrag), ausland, jahr), steuerNormal)
      const kontrolle = amsBetrag > 0
      steuer = kontrolle ? Math.min(variante1, variante2) : variante1
      Z.push({ text: `AMS-Bezug an ${amsTage.size} Tagen, steuerfrei`, betrag: amsBetrag, art: 'info', quelle: '§ 3 Abs. 1 Z 5 EStG' })
      Z.push({ text: `Hochgerechnetes Einkommen (${eur(hoch)} × ${T} / ${T - amsTage.size})`, betrag: fiktiv, art: 'info', quelle: '§ 3 Abs. 2 EStG, LStR Rz 113–118a' })
      Z.push({ text: `Variante 1: Durchschnittssteuersatz ${(satz * 100).toFixed(2).replace('.', ',')} %`, betrag: variante1, art: 'info' })
      if (kontrolle) Z.push({ text: 'Variante 2: AMS-Bezug wie Lohn besteuert (Obergrenze)', betrag: variante2, art: 'info' })
      else H.push({ stufe: 'achtung', text: 'Beim AMS-Bezug fehlt der Betrag oder Tagsatz. Ohne ihn entfällt die günstigere Kontrollrechnung, das Ergebnis kann zu hoch sein.' })
    }
  }
  if (!hochrechnung && ausland > 0 && eNn > 0) {
    steuer = auslandssteuer(eNn, ausland, jahr)
    Z.push({ text: 'Progressionsvorbehalt für Auslandseinkünfte', betrag: ausland, art: 'info', quelle: '§ 33 Abs. 10 EStG' })
  }
  if (steuer === steuerNormal)
    for (const s of tarifStufen(E, jahr)) Z.push({ text: `${Math.round(s.satz * 100)} % für ${eur(s.basis)}`, betrag: s.steuer, art: 'info', quelle: '§ 33 Abs. 1 EStG' })
  Z.push({ text: 'Steuer vor Absetzbeträgen', betrag: steuer, art: 'summe' })

  // --- Absetzbeträge ---
  let nachAb = steuer
  let zuschlag = 0
  if (hatLohn) {
    let vab = p.vab
    if (pp > 0 && E < p.vabErhoehtBis)
      vab = E <= p.vabErhoehtVon ? p.vabErhoeht : r2(p.vab + ((p.vabErhoeht - p.vab) * (p.vabErhoehtBis - E)) / (p.vabErhoehtBis - p.vabErhoehtVon))
    if (E < p.zuschlagBis) zuschlag = E <= p.zuschlagVon ? p.zuschlag : r2((p.zuschlag * (p.zuschlagBis - E)) / (p.zuschlagBis - p.zuschlagVon))
    Z.push({ text: vab > p.vab ? 'Erhöhter Verkehrsabsetzbetrag' : 'Verkehrsabsetzbetrag', betrag: -vab, quelle: '§ 33 Abs. 5 EStG' })
    if (zuschlag) Z.push({ text: 'Zuschlag zum Verkehrsabsetzbetrag', betrag: -zuschlag, quelle: '§ 33 Abs. 5 Z 3 EStG' })
    if (pe) Z.push({ text: 'Pendlereuro', betrag: -pe, quelle: '§ 33 Abs. 5 Z 4 EStG' })
    nachAb = r2(steuer - vab - zuschlag - pe)
  }
  if (nachAb < 0) {
    const sv = summe(dienste, (x) => x.kz230 + x.kz225)
    const max = (pp > 0 ? p.svRueckMaxPendler : p.svRueckMax) + (zuschlag > 0 ? p.zuschlag : 0)
    const rueck = r2(Math.min(-nachAb, max, sv * 0.55))
    if (rueck) Z.push({ text: 'SV-Rückerstattung (Negativsteuer)', betrag: -rueck, art: 'info', quelle: '§ 33 Abs. 8 EStG' })
    nachAb = r2(-rueck)
  }
  Z.push({ text: 'Steuer nach Absetzbeträgen', betrag: nachAb, art: 'summe' })

  const fix = steuerSonstige(s220, s225, jahr)
  if (s220) Z.push({ text: 'Steuer auf Urlaubs- und Weihnachtsgeld', betrag: fix, quelle: '§ 41 Abs. 4 EStG' })
  const kapital = r2(nn(w.kapital) * 0.275)
  if (kapital) Z.push({ text: 'Kapitalerträge ohne KESt-Abzug (27,5 %)', betrag: kapital, quelle: '§ 27a EStG' })
  const steuerGesamt = r2(nachAb + fix + kapital)
  const lohnsteuer = summe(dienste, (x) => x.kz260)
  Z.push({ text: 'Einkommensteuer', betrag: steuerGesamt, art: 'summe' })
  if (hatLohn) Z.push({ text: 'Anrechenbare Lohnsteuer (KZ 260)', betrag: -lohnsteuer, quelle: '§ 46 EStG' })
  const festgesetzt = Math.round(r2(steuerGesamt - lohnsteuer)) || 0
  Z.push({ text: 'Festgesetzte Einkommensteuer (gerundet)', betrag: festgesetzt, art: 'summe', quelle: '§ 39 Abs. 3 EStG' })
  if (d.vorauszahlungen) Z.push({ text: 'Bereits geleistete Vorauszahlungen', betrag: -d.vorauszahlungen, quelle: '§ 45 EStG' })
  const saldo = r2(festgesetzt - d.vorauszahlungen)
  Z.push({ text: saldo > 0 ? 'Nachzahlung' : 'Gutschrift', betrag: Math.abs(saldo), art: 'ergebnis' })

  // --- Einordnung ---
  const gleichzeitig = dienste.some((x, i) => dienste.slice(i + 1).some((y) => x.von <= y.bis && y.von <= x.bis))
  const pflicht = !hatLohn || andere > VERANLAGUNGSFREIBETRAG || gleichzeitig || kapital > 0
  const vzBasis = pflicht ? Math.floor(festgesetzt * 1.04) : 0
  const vorauszahlung = vzBasis > VORAUSZAHLUNG_GRENZE ? vzBasis : 0

  if (hochrechnung) H.push({ stufe: 'info', text: `Der AMS-Bezug erhöht deinen Steuersatz. Das kostet dich ${eur(r2(steuer - steuerNormal))} zusätzliche Steuer.` })
  if (gleichzeitig) H.push({ stufe: 'achtung', text: 'Mehrere Dienstverhältnisse liefen gleichzeitig. Jeder Arbeitgeber rechnet nur mit seinem Lohn, daher kommt es oft zu einer Nachzahlung.' })
  if (saldo > 0 && !pflicht) H.push({ stufe: 'info', text: 'Nach diesen Angaben besteht keine Pflicht zur Veranlagung. Einen freiwilligen Antrag kannst du bei einer Nachforderung per Beschwerde zurückziehen.' })
  if (vorauszahlung) H.push({ stufe: 'achtung', text: `Das Finanzamt kann für das Folgejahr Vorauszahlungen von rund ${eur(vorauszahlung)} vorschreiben, in vier Teilen am 15. Februar, Mai, August und November.` })
  if (d.betrieb.modus === 'kategorien') {
    if (betrieb.einnahmen > KLEINUNTERNEHMERGRENZE) H.push({ stufe: 'achtung', text: 'Deine Einnahmen liegen über 55.000 €. Damit ist die Kleinunternehmerbefreiung bei der Umsatzsteuer gefährdet.' })
    if (betrieb.einnahmen > 0 && !sz.gewinn) {
      const alt = pauschalErgebnis(d.betrieb, jahr, nn(eLohn))
      if (alt < betrieb.ergebnis - 1) H.push({ stufe: 'info', text: `Mit der Kleinunternehmerpauschalierung (${d.betrieb.dienstleister ? '20' : '45'} % pauschale Ausgaben) läge dein Gewerbeergebnis bei ${eur(alt)} statt ${eur(betrieb.ergebnis)}. Verlässt du sie später wieder, ist sie drei Jahre lang gesperrt.` })
    }
    if (betrieb.vorFreibetrag > p.geringfuegig * 12) H.push({ stufe: 'info', text: `Dein Gewinn liegt über der SVS-Einkommensgrenze von ${eur(p.geringfuegig * 12)}. Eine Kleinunternehmer-Ausnahme von der Pflichtversicherung ist dann nicht möglich.` })
    if (betrieb.vorFreibetrag > GRUNDFREIBETRAG_GRENZE) H.push({ stufe: 'info', text: 'Über 33.000 € Gewinn gibt es zusätzlich einen investitionsbedingten Gewinnfreibetrag. Er ist hier nicht berücksichtigt.' })
  }
  if (!p.telearbeitspauschale && a.telearbeitstage > 0) H.push({ stufe: 'info', text: 'Das Telearbeitspauschale gibt es ab 2027 nicht mehr. Deine Telearbeitstage wirken sich daher nicht aus.' })
  if (!p.arbeitsplatzpauschale && d.betrieb.arbeitsplatz) H.push({ stufe: 'info', text: 'Das Arbeitsplatzpauschale für Selbständige gibt es ab 2027 nicht mehr.' })
  if (a.mobiliar > 0 && !mobiliarOk) H.push({ stufe: 'info', text: p.telearbeitspauschale ? 'Mobiliar zählt erst ab 26 Telearbeitstagen.' : 'Mobiliar zählt ab 2027 nur mit einer Telearbeitsvereinbarung mit deinem Arbeitgeber.' })
  if (a.mobiliar > 300 && mobiliarOk) H.push({ stufe: 'info', text: `Vom Mobiliar zählen heuer 300 €. Die übrigen ${eur(a.mobiliar - 300)} kannst du ab dem Folgejahr geltend machen.` })
  if (a.spenden > spenden) H.push({ stufe: 'info', text: 'Spenden sind mit 10 % der Einkünfte begrenzt. Der Rest wirkt sich nicht aus.' })
  if (a.kirche > KIRCHENBEITRAG_MAX) H.push({ stufe: 'info', text: 'Beim Kirchenbeitrag zählen höchstens 600 €.' })
  if (a.pendlerArt === 'klein' && a.pendlerKm > 0 && a.pendlerKm < 20) H.push({ stufe: 'info', text: 'Das kleine Pendlerpauschale steht erst ab 20 km zu.' })
  if (E < 0) H.push({ stufe: 'info', text: 'Dein Einkommen ist negativ. Der betriebliche Verlust kann als Verlustvortrag in spätere Jahre mitgenommen werden.' })
  for (const x of dienste) {
    if (x.art !== 'lohnzettel' || !x.kz210) continue
    const soll = r2(x.kz210 - x.kz215 - x.kz220 - x.kz230 - x.kz243)
    if (Math.abs(soll - x.kz245) > 1) H.push({ stufe: 'achtung', text: `Lohnzettel ${x.name || ''}: Die Kennzahlen ergeben ${eur(soll)}, bei KZ 245 steht ${eur(x.kz245)}. Bitte prüfe die Werte.` })
  }

  return {
    zeilen: Z, hinweise: H, einkommen: E, festgesetzt, saldo, lohnsteuer, steuerGesamt,
    grenzsatz: grenzsteuersatz(E, jahr), hochrechnung, mehrsteuerAms: hochrechnung ? r2(steuer - steuerNormal) : 0,
    pflichtveranlagung: pflicht, vorauszahlungFolgejahr: vorauszahlung, betrieb,
    leer: !hatLohn && !andere && !kapital,
  }
}

function auslandssteuer(e: number, ausland: number, jahr: Jahr) {
  if (!ausland) return tarif(e, jahr)
  const satz = Math.round((tarif(e + ausland, jahr) / (e + ausland)) * 10000) / 10000
  return r2(e * satz)
}

/** Zusätzlicher Gewinn, ab dem eine Nachzahlung entsteht; null, wenn sie bereits besteht oder nie eintritt. */
export function gewinnBisNachzahlung(d: Jahresdaten): number | null {
  if (berechne(d).saldo > 0 || berechne(d, { gewinn: 200000 }).saldo <= 0) return null
  let lo = 0
  let hi = 200000
  while (hi - lo > 1) {
    const m = Math.floor((lo + hi) / 2)
    if (berechne(d, { gewinn: m }).saldo > 0) hi = m
    else lo = m
  }
  return lo
}

export const eur = (n: number, stellen = 2) =>
  new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: stellen, maximumFractionDigits: stellen })
    .format(n)
