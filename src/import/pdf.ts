import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&inline'

let bereit = false

/** Liest den Text eines PDFs zeilenweise aus. Alles bleibt im Browser. */
export async function pdfZeilen(datei: ArrayBuffer): Promise<string[]> {
  if (!bereit) {
    pdfjs.GlobalWorkerOptions.workerPort = new PdfWorker()
    bereit = true
  }
  const pdf = await pdfjs.getDocument({ data: datei }).promise
  const zeilen: string[] = []
  for (let n = 1; n <= pdf.numPages; n++) {
    const inhalt = await (await pdf.getPage(n)).getTextContent()
    const teile = inhalt.items
      .flatMap((i) => ('str' in i && i.str.trim() ? [{ x: i.transform[4], y: i.transform[5], b: i.width, t: i.str }] : []))
      .sort((a, b) => b.y - a.y || a.x - b.x)
    let zeile: typeof teile = []
    const fertig = () => {
      if (!zeile.length) return
      zeile.sort((a, b) => a.x - b.x)
      let s = ''
      let ende = 0
      for (const w of zeile) {
        const abstand = w.x - ende
        s += !s ? w.t : abstand > 12 ? '   ' + w.t : abstand > 1 ? ' ' + w.t : w.t
        ende = w.x + w.b
      }
      zeilen.push(s)
      zeile = []
    }
    for (const w of teile) {
      if (zeile.length && Math.abs(zeile[0].y - w.y) > 3) fertig()
      zeile.push(w)
    }
    fertig()
  }
  return zeilen
}
