---
id: 2026-12-03-weihnachtsturnier-spielzettel
title: Weihnachtsturnier – Spielzettel drucken
status: approved           # draft | approved (only after explicit user approval)
approved_at: 2026-12-03
---

# Weihnachtsturnier – Spielzettel drucken

## Goal
Die Turnierleitung eines Weihnachtsturniers kann Spielzettel drucken oder als PDF speichern, auf
denen die Spieler die Ergebnisse eines Duells von Hand eintragen. Es gibt einen Druck-Button pro
Duell und einen pro Runde, der die Zettel aller Duelle dieser Runde druckt. Ein Zettel enthält alle
drei Matches eines Duells (Einzel A, Einzel B, Team-Match), sodass alle Teamergebnisse auf einem
Blatt stehen.

## Context
- Ein Duell besteht aus drei Matches: "Einzel A" (team1.playerA vs team2.playerA), "Einzel B" (team1.playerB vs team2.playerB) und "Team-Match" (team1 vs team2) (source: `src/types/christmas.ts`, `kindLabel` in `src/components/christmas/DuelCard.tsx`).
- Jedes Match ist Best of 5, gewonnen mit 3 Sätzen; Satzpunkte sind optional erfassbar (source: `SETS_TO_WIN` in `src/logic/christmasTournament.ts`, `specs/2026-11-30-weihnachtsturnier-rundensteuerung/spec.md`).
- Runden werden in `renderRound` als Abschnitt mit Titel (z. B. "Vorrunde 1", KO-Rundenname aus `getChristmasKnockoutRoundName`), Rundensteuerung, Duell-Karten und Freilos-Zeile angezeigt (source: `src/components/christmas/TournamentChristmas.tsx`).
- Es gibt bisher keine Druck- oder PDF-Funktion und keine PDF-Bibliothek in der App (source: Suche nach `print`/`pdf` in `src/`, `package.json`).
- UI-Verhalten wird mit React Testing Library unter jsdom getestet; jsdom kann `window.print` nicht ausführen, aber einen Aufruf prüfen (source: `AGENTS.md`, "Component (UI) Tests").

## Non-goals
- Spielzettel für andere Turniertypen.
- Ein vorab ausgefüllter Zettel mit bereits eingetragenen Ergebnissen.
- Einlesen (Scannen, OCR) ausgefüllter Zettel.
- Eine Gesamtübersicht oder Tabelle als Druck.
- Druck der Topf-Einteilung oder der Platzierungen.

## Acceptance criteria
### Inhalt eines Spielzettels
- **AC1** Given ein Duell, when sein Spielzettel erzeugt wird, then zeigt er den Turniernamen, den Rundentitel (z. B. "Vorrunde 2" oder "Halbfinale") und die Duellnummer innerhalb der Runde.
- **AC2** Given ein Duell mit Team 1 (A1 / B1) und Team 2 (A2 / B2), when sein Spielzettel erzeugt wird, then enthält er die drei Zeilen "Einzel A" mit A1 und A2, "Einzel B" mit B1 und B2 und "Team-Match" mit A1 / B1 und A2 / B2, jeweils mit den Spielernamen untereinander und ohne das Wort "gegen".
- **AC3** Given ein Spielzettel, when er angezeigt wird, then hat jede der drei Zeilen 5 leere Felder für die Satzpunkte (Satz 1 bis 5) und ein leeres Feld für das Satzergebnis (z. B. 3:1).
- **AC4** Given ein Spielzettel, when er angezeigt wird, then gibt es ein leeres Feld für das Gesamtergebnis des Duells (gewonnene Matches je Team) und keine Unterschriftsfelder.
- **AC5** Given ein Duell mit bereits eingetragenen Ergebnissen, when sein Spielzettel erzeugt wird, then sind alle Ergebnisfelder trotzdem leer.

### Drucken
- **AC6** Given eine Duell-Karte einer Vor- oder KO-Runde, when "Spielzettel drucken" an dieser Karte gewählt wird, then wird der Druckdialog des Browsers geöffnet, und der Druck enthält genau den Spielzettel dieses Duells.
- **AC7** Given eine Runde mit n Duellen, when "Spielzettel der Runde drucken" gewählt wird, then wird der Druckdialog geöffnet, und der Druck enthält die n Spielzettel dieser Runde in der Reihenfolge der Duelle.
- **AC8** Given eine Runde mit Freilos, when ihre Spielzettel gedruckt werden, then nennt der Druck die Spieler bzw. das Team mit Freilos, ohne dafür einen Spielzettel zu erzeugen.
- **AC9** Given der Druck von Spielzetteln, when gedruckt wird, then enthält der Druck nur die Spielzettel und nicht die übrige Seite (Navigation, Buttons, Tabelle, andere Runden).
- **AC10** Given eine abgeschlossene Runde oder ein abgeschlossenes Turnier, when die Runde angezeigt wird, then sind die Druck-Buttons trotzdem verfügbar.
- **AC11** (manuell) Given die Spielzettel einer Runde mit 5 Duellen, when sie im Browser gedruckt bzw. als PDF gespeichert werden, then passt ein Spielzettel vollständig auf eine halbe A4-Seite, zwei Spielzettel stehen untereinander auf einer A4-Seite im Hochformat mit einer Schnittlinie dazwischen, und kein Spielzettel wird über einen Seitenumbruch geteilt.

## Affected areas
- `src/components/christmas/` (neu, z. B. `ScoreSheet.tsx`): Darstellung eines Spielzettels und eines Rundendrucks.
- `src/components/christmas/DuelCard.tsx`: Button "Spielzettel drucken".
- `src/components/christmas/TournamentChristmas.tsx`: Button "Spielzettel der Runde drucken" je Runde, Druckbereich.
- `src/tests/`: UI-Tests für Inhalt und Druck-Auslösung.

## Constraints and decisions
- Nur für das Weihnachtsturnier — dort gibt es Duelle mit Teamergebnissen; andere Typen sind nicht angefragt (decided by: agent recommendation)
- Drucken über den Druckdialog des Browsers (`window.print`) mit Druck-CSS; "Als PDF sichern" bietet der Druckdialog jedes gängigen Browsers. Keine PDF-Bibliothek, keine neue Abhängigkeit (decided by: user)
- Zwei Spielzettel pro A4-Seite im Hochformat, je eine halbe Seite, mit Schnittlinie dazwischen; jedes Duell füllt seinen eigenen Zettel am Tisch aus (decided by: user)
- Der Zettel ist immer leer, auch wenn schon Ergebnisse eingetragen sind — er ist zum Eintragen gedacht (decided by: agent recommendation)
- Fünf Satzfelder pro Match, weil Best of 5 bis zu 5 Sätze hat (decided by: agent recommendation)
- Freilose stehen als Hinweis im Rundendruck, damit die Turnierleitung sie beim Austeilen sieht (decided by: agent recommendation)
- Druck-Buttons gibt es für jede Runde und jedes Duell, unabhängig vom Status — ein Nachdruck kann jederzeit nötig sein (decided by: agent recommendation)
- Keine Änderung an gespeicherten Daten (decided by: agent recommendation)

## Risks
- Das Druck-Layout lässt sich in jsdom nicht prüfen — AC11 ist manuell; die Inhalte (AC1–AC9) werden per UI-Test geprüft.
- Browser drucken unterschiedlich (Ränder, Kopf- und Fusszeilen) — feste Höhe eines halben A4-Blatts mit Rand und `page-break-inside: avoid`; manuell in Chrome und Safari prüfen.

## Open questions
None.
