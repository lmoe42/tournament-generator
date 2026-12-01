---
id: 2026-11-30-weihnachtsturnier-rundensteuerung
title: Weihnachtsturnier – Rundensteuerung und Satzergebnisse
status: approved           # draft | approved (only after explicit user approval)
approved_at: 2026-11-30
---

# Weihnachtsturnier – Rundensteuerung und Satzergebnisse

## Goal
Die Turnierleitung eines Weihnachtsturniers bekommt mehr Kontrolle über den Ablauf: Sie kann vor
dem Abschluss der ersten Vorrunde zur Topf-Einteilung zurückkehren, einzelne Runden neu auslosen
und Runden explizit abschliessen. Ausserdem lassen sich die Ergebnisse der einzelnen Sätze
eintragen, statt nur das Satzergebnis (z. B. 3:2).

## Context
- Baut auf dem Weihnachtsturnier auf (source: `specs/2026-11-16-weihnachtsturnier/spec.md`, Umsetzung im Factory-Run `2026-11-16-weihnachtsturnier-2aba`, noch nicht nach `tournamentTypes` gemergt).
- Alle 3 Vorrunden werden beim Start gemeinsam ausgelost, unter harten Regeln (keine Partner- und keine direkte Gegner-Wiederholung) und fairer Freilos-Verteilung (source: `src/logic/christmasTournament.ts` `drawPreliminaryRounds`, `startChristmasPreliminary`).
- KO-Runden werden einzeln per Button ausgelost; die Auslosung minimiert Wiederholungen über das ganze Turnier (source: `drawKnockoutRound`, `drawNextChristmasKnockoutRound`).
- Ergebnisse sind heute bis zum KO-Start (Vorrunde) bzw. bis zur nächsten KO-Auslosung (KO) korrigierbar; einen Rundenabschluss gibt es nicht (source: `isChristmasDuelEditable`).
- Ein Match-Ergebnis ist `MatchResult { scoreA, scoreB }`, der gemeinsame Typ aller Turnierarten; gültig sind nur 3:0, 3:1, 3:2 und umgekehrt (source: `src/types/tournament.ts`, `isValidChristmasScore`).
- Datenform `ChristmasTournament` mit `pots`, `preliminaryRounds`, `knockoutRounds`, `lots` (source: `src/types/christmas.ts`). Änderungen an gespeicherten Typen brauchen Freigabe (source: `AGENTS.md`, Working Agreement).
- UI-Tests mit React Testing Library sind möglich und erwünscht (source: `AGENTS.md`, "Component (UI) Tests").

## Non-goals
- Sportartspezifische Satzregeln (z. B. 11 Punkte mit 2 Punkten Vorsprung).
- Satzpunkte als Kriterium in Punkten oder Rangfolge.
- Ändern der Teilnehmerliste nach dem Start.
- Neu-Auslosen des ganzen Turniers in einem Schritt (ausser über "Zurück zur Topf-Einteilung").
- Rückgängig-Funktion (Undo) über die beschriebenen Aktionen hinaus.
- Löschen eines einzelnen eingetragenen Ergebnisses (Korrigieren bleibt wie bisher möglich).

## Acceptance criteria
### Zurück zur Topf-Einteilung
- **AC1** Given ein laufendes Weihnachtsturnier, dessen Vorrunde 1 noch nicht abgeschlossen ist, when "Zurück zur Topf-Einteilung" gewählt und bestätigt wird, then ist das Turnier wieder im Status DRAFT mit unveränderter Topf-Einteilung und KO-Grösse, und alle Vorrunden, eingetragenen Ergebnisse und Lose sind verworfen.
- **AC2** Given Vorrunde 1 ist abgeschlossen, when die Turnierseite angezeigt wird, then ist "Zurück zur Topf-Einteilung" nicht verfügbar.
- **AC3** Given es sind bereits Ergebnisse eingetragen, when "Zurück zur Topf-Einteilung" gewählt wird, then fragt ein Bestätigungsdialog nach und nennt, dass die Ergebnisse verloren gehen; bei Abbruch bleibt alles unverändert.
- **AC4** Given das Turnier wurde zur Topf-Einteilung zurückgesetzt, when die Vorrunde erneut gestartet wird, then werden 3 Vorrunden und neue Lose gemäss der bestehenden Regeln ausgelost.

### Runde neu auslosen
- **AC5** Given eine nicht abgeschlossene Vorrunde, when sie neu ausgelost wird, then ändern sich nur Teams, Duelle und Freilose dieser Runde; die anderen Vorrunden bleiben unverändert.
- **AC6** Given eine Vorrunde, when sie neu ausgelost wird, then gelten die harten Regeln gegenüber allen anderen Vorrunden weiter (keine Partner-Wiederholung, keine direkte Gegner-Wiederholung, Freilos-Fairness), und indirekte Gegner-Wiederholungen werden minimiert; given es existiert keine gültige Auslosung, then bleibt die Runde unverändert und eine Meldung erklärt das.
- **AC7** Given die aktuelle, nicht abgeschlossene KO-Runde, when sie neu ausgelost wird, then werden ihre Teams und Duelle aus denselben Spielern nach den KO-Regeln neu gelost; bei Finale mit Spiel um Platz 3 werden beide gemeinsam neu gelost.
- **AC8** Given in der Runde ist mindestens ein Ergebnis eingetragen, when die Runde angezeigt wird, then ist "Runde neu auslosen" deaktiviert und ein Hinweis nennt den Grund.
- **AC9** Given eine abgeschlossene Runde, when sie angezeigt wird, then ist "Runde neu auslosen" für sie nicht verfügbar.
- **AC10** Given ein fester Zufalls-Seed, when eine Runde neu ausgelost wird, then ist das Ergebnis reproduzierbar.

### Runde abschliessen
- **AC11** Given eine Runde, in der nicht alle Duelle vollständig sind, then ist "Runde abschliessen" deaktiviert; given alle sind vollständig und die vorherige Runde ist abgeschlossen, when abgeschlossen wird, then ist die Runde als abgeschlossen markiert und ihre Ergebnisse sind gesperrt.
- **AC12** Given Vorrunde n ist noch offen und Vorrunde n + 1 ist vollständig, when Vorrunde n + 1 abgeschlossen werden soll, then kann Vorrunde n + 1 nicht abgeschlossen werden (Ergebnisse dürfen trotzdem in jeder Vorrunde eingetragen werden).
- **AC13** Given eine abgeschlossene Runde, when sie wieder geöffnet wird, then sind ihre Ergebnisse wieder änderbar; das ist nur möglich, solange die folgende Runde nicht abgeschlossen ist und (für die letzte Vorrunde) die KO-Phase nicht gestartet bzw. (für eine KO-Runde) die nächste KO-Runde nicht ausgelost ist.
- **AC14** Given nicht alle 3 Vorrunden sind abgeschlossen, when die Turnierseite angezeigt wird, then ist "KO-Phase starten" deaktiviert; given die aktuelle KO-Runde ist nicht abgeschlossen, when die Turnierseite angezeigt wird, then ist "Nächste KO-Runde auslosen" deaktiviert.
- **AC15** Given die letzte KO-Runde (Finale, ggf. mit Spiel um Platz 3) ist vollständig, when sie abgeschlossen wird, then ist das Turnier abgeschlossen und die Platzierungen sind gesetzt; vorher ist es nicht abgeschlossen, auch wenn alle Ergebnisse eingetragen sind.

### Satzergebnisse
- **AC16** Given ein offenes Match, when die Satzergebnisse eingetragen werden (z. B. 11:7, 9:11, 11:5, 11:8), then wird daraus das Satzergebnis abgeleitet (hier 3:1) und gespeichert, und die Satzergebnisse werden beim Match angezeigt.
- **AC17** Given Satzergebnisse, when ein Satz unentschieden ist, ein Wert negativ oder keine ganze Zahl ist, kein Spieler genau 3 Sätze gewinnt, oder nach dem 3. Satzgewinn weitere Sätze folgen, then wird die Eingabe mit einer Fehlermeldung abgelehnt.
- **AC18** Given ein Match, when nur das Satzergebnis (z. B. 3:2) ohne Satzpunkte eingetragen wird, then wird es wie bisher akzeptiert.
- **AC19** Given ein Match mit Satzergebnissen, when Punkte und Tabelle berechnet werden, then sind Punkte, Siege, Satzdifferenz und Rangfolge identisch zu einem Match mit demselben Satzergebnis ohne Satzpunkte.
- **AC20** Given ein Match mit Satzergebnissen, when Speichern und Laden, then bleiben alle Satzergebnisse erhalten; gespeicherte Weihnachtsturniere ohne Satzergebnisse und ohne Rundenstatus laden unverändert und funktionieren weiter.

## Affected areas
- `src/types/christmas.ts`: optionale Felder für Rundenabschluss (z. B. `closed?: boolean` an `ChristmasRound`) und Satzpunkte (z. B. `ChristmasMatchResult = MatchResult & { sets?: { scoreA: number; scoreB: number }[] }`).
- `src/logic/christmasTournament.ts`: Zurücksetzen auf DRAFT, Neu-Auslosen einer Vorrunde bzw. KO-Runde, Abschliessen/Wiedereröffnen, Satzvalidierung, angepasste Sperr- und Phasenregeln.
- `src/logic/tournamentCore.ts`: Normalisierung alter Turniere ohne die neuen Felder.
- `src/components/christmas/`: Buttons und Bestätigungsdialoge, Satz-Eingabe in `DuelCard.tsx`.
- `src/tests/`: Logik-, UI- und Persistenz-Tests.

## Constraints and decisions
- Eine abgeschlossene Runde kann wieder geöffnet werden, solange die folgende Runde nicht abgeschlossen bzw. die nächste Phase nicht gestartet ist — Tippfehler bleiben korrigierbar (decided by: user)
- Neu auslosen nur, solange in der Runde kein Ergebnis eingetragen ist — keine versehentlich verworfenen Ergebnisse (decided by: user)
- Satzpunkte sind optional; sie werden gespeichert und angezeigt, ändern aber Punkte, Siege, Satzdifferenz und Rangfolge nicht (decided by: user)
- Satzpunkte werden nur allgemein geprüft (kein Unentschieden pro Satz, ganze Zahlen ≥ 0, genau 3 gewonnene Sätze, keine Sätze nach dem 3. Satzgewinn), nicht nach Regeln einer Sportart — die Sportart ist nicht festgelegt (decided by: agent recommendation)
- Abschliessen geht in der Reihenfolge der Runden; Ergebnisse dürfen in jeder offenen Vorrunde eingetragen werden — so bleibt die heutige Eingabe-Freiheit erhalten (decided by: agent recommendation)
- Neu auslosen gilt für jede Vorrunde und für die aktuelle KO-Runde — "pro Runde" laut User (decided by: agent recommendation)
- Die neuen Felder sind optional und additiv; der gemeinsame Typ `MatchResult` wird nicht geändert, sondern nur im Weihnachtsturnier erweitert — bestehende gespeicherte Turniere aller Typen bleiben gültig (decided by: agent recommendation)
- Beim Zurücksetzen bleiben Topf-Einteilung, KO-Grösse und "Spiel um Platz 3" erhalten; Lose werden beim nächsten Start neu gezogen — die Einteilung ist die Arbeit, die man behalten will (decided by: agent recommendation)
- Bestätigungsdialog nur, wenn tatsächlich Ergebnisse verloren gehen — sonst unnötige Klicks (decided by: agent recommendation)
- Die 3 Vorrunden werden weiterhin beim Start gemeinsam ausgelost; Neu-Auslosen betrifft eine einzelne Runde unter Berücksichtigung aller anderen (decided by: agent recommendation)
- Spiel um Platz 3 und Finale bilden eine gemeinsame KO-Runde (gleiche Rundennummer) und werden gemeinsam abgeschlossen und neu ausgelost — so ist es heute schon modelliert (decided by: agent recommendation)
- Neu-Auslosen nutzt die injizierte Zufallsfunktion wie die bestehende Auslosung (decided by: agent recommendation)
- Diese Spec gilt nach Freigabe als Freigabe der Datenform-Änderung laut Working Agreement (decided by: user, mit der Freigabe der Spec)

## Risks
- Neu-Auslosen einer mittleren Vorrunde kann wegen der harten Regeln gegenüber zwei anderen Runden unlösbar sein — klare Meldung, Runde bleibt unverändert (AC6); Alternative ist "Zurück zur Topf-Einteilung".
- Die Feature-Basis ist noch nicht gemergt — dieser Factory-Run muss nach dem Merge des Weihnachtsturniers von `tournamentTypes` starten.
- Der Rundenabschluss ändert die Sperrregeln des ersten Specs (AC14, AC17 dort) — die eingefrorenen Tests des ersten Runs müssen angepasst werden, wo sie die alten Regeln prüfen.

## Open questions
None.
