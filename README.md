# Einkommensteuer-Vorschau

Zeigt vorab, ob bei der österreichischen Einkommensteuer eine Nachzahlung oder eine Gutschrift herauskommt. Deckt die Jahre 2024 bis 2027 ab und verbindet Lohn, Gewerbe (Einnahmen-Ausgaben-Rechnung, Kleinunternehmer), AMS-Leistungen und weitere Einkünfte.

**Unverbindliche Vorschau, keine Steuerberatung.**

## Verwenden

`npm install` und `npm run build` erzeugen `dist/index.html`. Diese eine Datei läuft per Doppelklick im Browser, ohne Server und ohne Internet.

- Lohnzettel (L 16 oder Beilage zum Bescheid) und AMS-Bestätigungen als PDF hochladen, Werte prüfen
- Übrige Beträge eintragen, Ergebnis und Rechenweg ablesen
- „Daten sichern“ schreibt alle Eingaben in eine Datei, „Daten laden“ holt sie zurück

## Webseite

Der Workflow `.github/workflows/pages.yml` veröffentlicht den Rechner unter https://alexanderachatz87.github.io/est-rechner/. Einmalig nötig: im Repository unter **Settings → Pages → Source** „GitHub Actions“ auswählen. Eingaben bleiben auch dort nur im jeweiligen Browser.

## Datenschutz

Alles bleibt im Browser (`localStorage`). Es gibt keine Netzwerkzugriffe. Dieses Repository ist öffentlich: keine Bescheide, Lohnzettel oder gesicherten Daten einchecken. `.gitignore` schließt PDFs und `est-daten*.json` aus, Tests verwenden nur erfundene Zahlen.

## Entwickeln

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver |
| `npm test` | Tests für Rechenkern und PDF-Erkennung |
| `npm run build` | Typprüfung und Einzeldatei |

- `src/steuer/parameter.ts`: gesetzliche Werte je Jahr
- `src/steuer/berechnung.ts`: Rechenkern
- `src/import/`: PDF-Text und Erkennung
- `src/ui/`: Oberfläche

## Grundlagen

EStG 1988 in der jeweiligen Fassung und GSVG (RIS), Lohnsteuerrichtlinien 2002 Rz 113–118a (Findok), Steuerbuch 2027 (BMF), SVS „Neuerungen zum 1. Jänner 2027“.

Ab 2027 entfallen das Telearbeitspauschale und das Arbeitsplatzpauschale für Selbständige (Budgetbegleitgesetz 2027-2028, BGBl. I Nr. 62/2026).

## Grenzen

- Lohnsteuer und Sozialversicherung eines geschätzten Dienstverhältnisses sind Näherungen. Die SV-Sätze sind editierbar.
- Die SVS-Schätzung umfasst nur Kranken- und Pensionsversicherung.
- Überschneidet sich ein Dienstverhältnis teilweise mit einem AMS-Bezug, wird der Lohn nach Tagen aufgeteilt.
- Nicht enthalten: Kinder und Alleinverdiener, Pensionen, Immobilienverkäufe, investitionsbedingter Gewinnfreibetrag.
