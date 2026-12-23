# Tournament Generator

Web-App zum Erstellen und Durchführen von Turnieren: Teilnehmer erfassen, Paarungen generieren,
Ergebnisse eintragen, Tabelle und Siegerehrung anzeigen. Die App läuft vollständig im Browser, es gibt
kein Backend und keine Benutzerkonten.

## Turnierarten

Ein neues Turnier beginnt auf der Startseite mit der Wahl der Turnierart. Danach fragt ein Dialog Turniername,
Teilnehmer und die Optionen dieser Turnierart ab.

| Typ               | Ablauf                                                                                      | Optionen beim Erstellen                                    |
| ----------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Strongman         | Events (Gewicht, Wiederholungen, Zeit, eigene) mit Punkten je Platzierung                   | Events werden auf der Turnierseite angelegt                |
| Rundenturnier     | Jeder gegen jeden, Tabelle nach Punkten                                                     | Hin- und Rückrunde                                         |
| KO-Turnier        | Ausscheidungsrunden bis zum Finale; nach Gruppenphase Kreuzpaarungen, Freilose bei Bedarf   | Gruppenphase, Gruppenzahl, Qualifikanten, Spiel um Platz 3 |
| Schweizer System  | Feste Rundenzahl, Paarung nach aktuellem Stand, Buchholz-Wertung                            | Rundenzahl (Vorschlag nach Teilnehmerzahl)                 |
| Doppel-KO-System  | Winner und Loser Bracket, Ausscheiden nach zwei Niederlagen                                 | Bracket-Reset-Finale                                       |
| KO mit Trostrunde | KO-Baum; wer sein erstes gespieltes Match verliert, spielt in der Trostrunde weiter         | Keine                                                      |
| Americano         | Zwei gegen zwei mit wechselnden Partnern, Einzeltabelle nach Punkteschnitt pro Spiel        | Rundenzahl (Vorschlag), Punkte pro Spiel                   |
| Kaiserturnier     | Sieger rücken ein Feld auf, Verlierer ein Feld ab; die letzte Runde entscheidet die Plätze  | Rundenzahl (Vorgabe 5)                                     |
| Leiterturnier     | Herausforderungen nach oben, bei Sieg Platztausch; die Turnierleitung beendet das Turnier   | Maximaler Platzabstand (Vorgabe 2)                         |
| Gauntlet          | Die beiden Letzten der Setzliste beginnen, der Sieger trifft auf den nächsthöher Gesetzten  | Keine                                                      |
| Free-for-All      | Lobbys mit mehr als zwei Teilnehmern, Punkte nach Platz; neue Lobbys nach aktueller Tabelle | Lobbygröße (Vorgabe 4), Rundenzahl (Vorgabe 3)             |
| Weihnachtsturnier | Zwei Töpfe (A/B), drei Vorrunden mit gelosten Teams, danach KO-Phase mit neu gelosten Teams | Spiel um Platz 3; Töpfe und KO-Größe auf der Turnierseite  |

Rundenturnier, Schweizer System und Gruppenphase haben eine einstellbare Punktwertung. Die Setzung der zehn
generischen Turnierarten (alle außer Strongman und Weihnachtsturnier) lässt sich vor dem Start auslosen, und ein
gestartetes Turnier lässt sich zurücksetzen. Wie sich Korrekturen und Gleichstände auswirken, steht in
[toBeImplemented.md](toBeImplemented.md).

## Schnellstart

Voraussetzung ist Node.js 20.19+, 22.13+ oder 24+.

```bash
npm ci
npm start        # http://localhost:5173
```

`@rollup/rollup-darwin-arm64` ist als feste Dev-Abhängigkeit eingetragen und nur für macOS auf Apple
Silicon verfügbar. Auf anderen Plattformen kann die Installation deshalb fehlschlagen.

## Befehle

| Befehl                                            | Zweck                                         |
| ------------------------------------------------- | --------------------------------------------- |
| `npm start`                                       | Entwicklungsserver                            |
| `npm test`                                        | Tests im Watch-Modus                          |
| `npm test -- --run`                               | Tests einmalig ausführen                      |
| `npm test -- --run src/tests/persistence.test.ts` | Einzelne Testdatei ausführen                  |
| `npx eslint src/`                                 | Lint                                          |
| `npm run build`                                   | Typprüfung und Produktions-Build nach `dist/` |
| `npm run preview`                                 | Produktions-Build lokal ansehen               |

## Datenhaltung

Alle Turniere liegen im `localStorage` des Browsers unter dem Schlüssel `existingTournaments`. Sie sind
damit an Browser und Gerät gebunden und gehen beim Löschen der Browserdaten verloren. Export und
Synchronisation gibt es nicht. Der Turniername identifiziert ein Turnier und muss eindeutig sein.

Beim Laden ergänzt `normalizeTournament` fehlende Felder, damit ältere Speicherstände lesbar bleiben.

## Architektur

React 19, TypeScript, Vite, Material UI und React Router; Tests mit Vitest und React Testing Library.

```
src/
├── components/   UI, ein Ordner je Turnierart; gemeinsame Teile in tournaments/
├── logic/        Turnierlogik ohne UI, ein Modul je Turnierart
├── types/        Gemeinsame Typen und Enums
├── tests/        Logik-, Persistenz- und UI-Tests
└── Routes.tsx    Routen
specs/            Freigegebene Feature-Spezifikationen
```

| Route                       | Seite                    |
| --------------------------- | ------------------------ |
| `/`                         | Startseite               |
| `/tournaments`              | Übersicht aller Turniere |
| `/tournament/:name`         | Turnier durchführen      |
| `/tournament/:name/results` | Siegerehrung             |

### Neue Turnierart ergänzen

1. Enum-Wert und Typ in `src/types/` anlegen und in die Union `Tournament` aufnehmen.
2. Logik in `src/logic/` samt Tests schreiben.
3. Den Typ in `normalizeTournament` (`tournamentCore.ts`) und `getTournamentSummary`
   (`tournamentSummary.ts`) ergänzen.
4. Kurzerklärung in `src/logic/tournamentTypes.ts` ergänzen; die Reihenfolge dort ist die auf der Startseite.
5. Komponente anlegen und in `Tournament.tsx`, `TournamentCreationModal.tsx` und bei Bedarf in
   `TrophyCeremony.tsx` einbinden.

## Weitere Dokumente

- [AGENTS.md](AGENTS.md): Code-Stil, Arbeitsregeln und Definition of Done
- [toBeImplemented.md](toBeImplemented.md): Anforderungen mit Umsetzungsstand
- [specs/](specs/): Spezifikationen zum Weihnachtsturnier
