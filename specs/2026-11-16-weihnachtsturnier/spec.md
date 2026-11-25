---
id: 2026-11-16-weihnachtsturnier
title: Weihnachtsturnier (A/B-Topf-Doppelturnier mit KO-Phase)
status: approved         # draft | approved (only after explicit user approval)
approved_at: 2026-11-25
---

# Weihnachtsturnier (A/B-Topf-Doppelturnier mit KO-Phase)

## Goal
Neuer Turniertyp "Weihnachtsturnier": Spieler werden manuell per Drag & Drop in Topf A und Topf B
sortiert. In drei Vorrunden wird je ein A- mit einem B-Spieler zu einem Team gelost; zwei Teams
spielen ein Duell aus drei Matches (A vs A, B vs B, Team vs Team). Spieler sammeln Einzelpunkte;
die besten 8/16 ziehen in eine KO-Phase mit neu gelosten Teams ein.

## Context
- Turniertypen sind ein String-Enum `TournamentTypes` und eine Union `Tournament` (source: `src/types/tournament.ts`, `src/types/index.ts`).
- Jeder Typ hat Logik in `src/logic/*Tournament.ts` (z. B. `swissTournament.ts`), eine Komponente in `src/components/*/` (z. B. `swiss/`), einen Fall in `normalizeTournament` (source: `src/logic/tournamentCore.ts`), in `createTournamentByType` (source: `src/components/tournaments/TournamentCreationModal.tsx`) und im Typ-Switch (source: `src/components/tournaments/Tournament.tsx`).
- `Match` modelliert genau zwei Teilnehmer A/B mit `MatchResult { scoreA, scoreB }` (source: `src/types/tournament.ts`).
- Persistenz ausschliesslich localStorage; Datenform-Änderungen brauchen Freigabe laut Working Agreement (source: `AGENTS.md`).
- Kein Drag-&-Drop-Paket installiert (source: `package.json`).

## Non-goals
- Andere Satzformate als Best of 5 oder konfigurierbare Punktwerte (4 / 5 Punkte sind fest).
- KO-Grössen ausser 2, 4, 8 und 16 Teams; Freilose in der KO-Phase.
- Rundenweises Auslosen der Vorrunde; mehr oder weniger als 3 Vorrunden.
- Ändern der Topf-Einteilung oder der Teilnehmerliste nach dem Start.
- Einzelsieger am Ende (es gewinnt immer ein Team).
- Export, Druckansicht oder Mehrgeräte-Synchronisation.

## Acceptance criteria
### Erstellung und Töpfe
- **AC1** Given das Erstellungs-Modal, when der Typ "Weihnachtsturnier" gewählt wird, then gibt es die Option "Spiel um Platz 3" (an/aus), und nach dem Erstellen öffnet sich die Turnierseite im Status DRAFT mit allen Spielern im Bereich "Nicht zugeordnet".
- **AC2** Given ein Turnier im Status DRAFT, when ein Spieler per Drag & Drop (Maus, Touch oder Tastatur via `@dnd-kit`) in Topf A, Topf B oder zurück nach "Nicht zugeordnet" gezogen wird, then ist die Zuordnung sofort sichtbar und nach einem Neuladen der Seite erhalten.
- **AC3** Given eine Topf-Einteilung, when nicht alle Spieler zugeordnet sind oder ein Topf weniger als 4 Spieler hat oder die Topfgrössen sich um mehr als 1 unterscheiden, then ist "Vorrunde starten" deaktiviert und eine Meldung nennt den Grund.
- **AC4** Given die Topf-Einteilung im Status DRAFT, when die Töpfe sich ändern, then bietet die KO-Grössen-Auswahl (in Teams) nur Werte T aus {2, 4, 8, 16} an, für die beide Töpfe mindestens T Spieler haben; vorausgewählt ist 8, sonst der grösste mögliche Wert (z. B. 6 + 6 Spieler → Auswahl 2 / 4, vorausgewählt 4; 9 + 9 → 2 / 4 / 8, vorausgewählt 8).

### Vorrunden-Auslosung
- **AC5** Given eine gültige Einteilung mit n Spielern (8 ≤ n ≤ 40), when die Vorrunde gestartet wird, then entstehen genau 3 Runden, jedes Team besteht aus genau einem A- und einem B-Spieler, und jeder Spieler kommt pro Runde genau einmal vor (in einem Duell, einem Team-Freilos oder einem Spieler-Freilos).
- **AC6** Given eine gültige Einteilung für jedes n von 8 bis 40 und mehrere Zufalls-Seeds, when die 3 Vorrunden ausgelost werden, then wiederholt sich keine Partnerschaft (A+B in einem gespielten Duell) und kein direkter Gegner (A vs A, B vs B).
- **AC7** Given 4 + 4 Spieler, when die Vorrunde ausgelost wird, then wiederholt sich auch kein indirekter Gegner (A vs B zwischen gegnerischen Teams).
- **AC8** Given n mit Freilosen (z. B. 9, 10, 11), when die Vorrunde ausgelost wird, then erhält kein Spieler ein zweites Freilos (Spieler- und Team-Freilose zusammen), solange ein Spieler noch keins hatte; pro Runde gibt es höchstens ein Spieler-Freilos und höchstens ein Team-Freilos.
- **AC9** Given eine Topf-Einteilung und ein fester Zufalls-Seed, when zweimal ausgelost wird, then sind die Ergebnisse identisch; und die Auslosung für n = 64 dauert unter 1 Sekunde.

### Ergebnisse und Punkte
- **AC10** Given ein offenes Match, when ein Ergebnis eingegeben wird, then werden genau 3:0, 3:1, 3:2, 0:3, 1:3, 2:3 akzeptiert und alle anderen (inkl. Unentschieden, negative Werte, 4:2) mit einer Fehlermeldung abgelehnt.
- **AC11** Given das Duell A1:A2 3:0, B1:B2 2:3, Team1(A1,B1):Team2(A2,B2) 1:3, when die Punkte berechnet werden, then hat A1 5, A2 4, B1 3 und B2 8 Punkte.
- **AC12** Given ein Spieler mit Spieler-Freilos oder in einem Team mit Team-Freilos, when die Runde gewertet wird, then erhält er 5 Punkte und keine Siege oder Sätze.
- **AC13** Given punktgleiche Spieler, when die Tabelle sortiert wird, then entscheiden nacheinander gewonnene Matches, Satzdifferenz (Einzel + Team-Match), dann ein gespeichertes Los; die Reihenfolge bleibt nach Neuladen gleich. Das Los wird für jeden Spieler einmalig beim Start der Vorrunde als Zufallszahl gezogen und im Turnier gespeichert; das kleinere Los rangiert höher.
- **AC14** Given die Vorrunde läuft, when ein bereits eingetragenes Ergebnis korrigiert wird, then werden Punkte und Tabelle neu berechnet; given die KO-Phase wurde gestartet, then sind Vorrunden-Ergebnisse nicht mehr änderbar.

### KO-Phase
- **AC15** Given nicht alle Vorrunden-Duelle sind vollständig, then ist "KO-Phase starten" deaktiviert; given alle sind vollständig, when gestartet wird, then qualifizieren sich bei KO-Grösse T die besten T aus Topf A und die besten T aus Topf B nach der Rangfolge aus AC13.
- **AC16** Given eine KO-Runde mit k Teams (k Spieler aus A, k aus B), when sie ausgelost wird, then entstehen k Teams und k/2 Duelle aus je 3 Matches; die Auslosung minimiert lexikografisch Partner-, dann direkte, dann indirekte Gegner-Wiederholungen über das ganze Turnier (testbar über einen Fall, in dem eine wiederholungsfreie Auslosung existiert und gewählt werden muss).
- **AC17** Given ein KO-Duell, when alle 3 Matches eingetragen sind, then kommt das Team mit 2 oder 3 gewonnenen Matches mit beiden Spielern weiter; die nächste KO-Runde wird per Button neu gelost; KO-Ergebnisse sind korrigierbar, bis die nächste Runde ausgelost ist, danach gesperrt.
- **AC18** Given "Spiel um Platz 3" aktiv und KO-Grösse ≥ 4 Teams, when beide Halbfinals entschieden sind, then werden die 4 Halbfinal-Verlierer zu 2 neuen Teams gelost und spielen ein Duell; Finale und Spiel um Platz 3 werden beide neu gelost.

### Platzierung und Anzeige
- **AC19** Given ein Turnier mit KO-Grösse 8 Teams und Spiel um Platz 3, when das letzte Ergebnis eingetragen ist, then teilen sich die 2 Sieger Platz 1, die Finalverlierer Platz 2, die Sieger des kleinen Finales Platz 3, dessen Verlierer Platz 4, die 8 Viertelfinal-Verlierer Platz 5, und die Nicht-Qualifizierten erhalten Platz 9, 10, … nach Vorrunden-Rangfolge.
- **AC20** Given ein Turnier ohne Spiel um Platz 3, when das letzte Ergebnis eingetragen ist, then teilen sich die 4 Halbfinal-Verlierer Platz 3; bei 16 Teams teilen sich die 16 Achtelfinal-Verlierer Platz 9 und Nicht-Qualifizierte beginnen bei Platz 17; bei 2 Teams (nur Finale) beginnen Nicht-Qualifizierte bei Platz 3, bei 4 Teams bei Platz 5.
- **AC24** Given KO-Grösse 2 Teams, when die KO-Phase startet, then gibt es genau ein Duell (Finale), und die Option "Spiel um Platz 3" hat keine Wirkung.
- **AC21** Given ein abgeschlossenes Weihnachtsturnier, when die Siegerehrung geöffnet wird, then zeigt das Podest auf jedem Platz alle Spieler dieses Platzes (z. B. 2 Namen auf Platz 1).
- **AC22** Given gespeicherte Turniere anderer Typen in localStorage, when die App mit dem neuen Typ geladen wird, then laden und funktionieren sie unverändert (bestehende Persistenz-Tests bleiben grün); ein Weihnachtsturnier überlebt Speichern und Laden ohne Datenverlust.
- **AC23** (manuell, nicht automatisierbar) Given ein Turnier im Status DRAFT auf einem Touch-Gerät oder in der Touch-Emulation des Browsers, when ein Spieler per Finger in einen Topf gezogen wird, then landet er in diesem Topf.

## Affected areas
- `src/types/tournament.ts`, `src/types/index.ts`: neuer Enum-Wert, Typ `ChristmasTournament` (Töpfe, Vorrunden, KO-Runden, Duelle mit 3 Matches, Freilose, Los-Werte, Settings), Union-Erweiterung.
- `src/logic/christmasTournament.ts` (neu): Erstellen, Töpfe validieren, Auslosung Vorrunde/KO, Ergebnisvalidierung, Punkte, Rangfolge, Platzierungen.
- `src/logic/tournamentCore.ts`: Fall in `normalizeTournament`.
- `src/logic/tournamentSummary.ts`: Übersicht/Fortschritt für den neuen Typ.
- `src/components/christmas/` (neu): Topf-Einteilung mit `@dnd-kit`, Duell-Ansicht, Tabelle, KO-Ansicht.
- `src/components/tournaments/TournamentCreationModal.tsx`, `Tournament.tsx`, `TrophyCeremony.tsx`: neuer Typ, Optionen, mehrere Namen pro Platz.
- `package.json` / `package-lock.json`: `@dnd-kit` (via npm).
- `src/tests/christmasTournament.test.ts` (neu), `src/tests/persistence.test.ts`.

## Constraints and decisions
- Mindestens 4 Spieler pro Topf (also n >= 8) — kleinere Töpfe können Wiederholungen in 3 Runden nicht vermeiden (decided by: user)
- Ungerade Spielerzahl und ungerade Teamzahl sind erlaubt und werden über Freilose gelöst; ein Freilos bringt 5 von 8 möglichen Punkten (decided by: user)
- Freilose werden gelost; niemand erhält ein zweites Freilos, solange ein anderer Spieler noch keins hatte. Spieler- und Team-Freilose zählen gemeinsam; jeder betroffene Spieler erhält 5 Punkte — Vorteil gleichmässig verteilen (decided by: user)
- Die Topfgrössen dürfen sich höchstens um 1 unterscheiden — sonst mehrere Spieler-Freilose pro Runde (decided by: agent recommendation)
- Jedes Match ist Best of 5: Sieger genau 3 Sätze, Verlierer 0–2, kein Unentschieden; andere Ergebnisse werden abgelehnt — garantiert Sieg (4) > Verliererpunkte (max 2) (decided by: user)
- Punkte pro Duell: eigenes Einzel (Sieg 4, sonst gewonnene Sätze) + Team-Match (Sieg 4, sonst gewonnene Sätze); max 8. Das Duell selbst hat in der Vorrunde keinen Sieger — folgt aus dem Beispiel des Users (decided by: user)
- Vorrunden-Auslosung, harte Regeln: kein Partner (A+B) wiederholt sich, kein direkter Gegner (A vs A, B vs B) wiederholt sich. Weiche Regel: indirekte Gegner (A vs B im Team-Match) wiederholen sich nur, wenn unvermeidbar — Auslosung mit minimaler Anzahl Wiederholungen. Früherer Partner als späterer Gegner (und umgekehrt) ist erlaubt (decided by: user)
- Machbarkeit 4+4 Spieler über 3 Runden mit 0 Wiederholungen jeder Art per Brute Force bestätigt (decided by: agent check)
- KO-Grösse wird in Teams gezählt: T aus {2, 4, 8, 16}; qualifiziert sind die besten T aus Topf A und die besten T aus Topf B (2T Spieler) — "KO 8" heisst 8 Teams (Viertelfinale), Teams brauchen je einen A- und einen B-Spieler (decided by: user)
- Kleine KO-Grössen 2 und 4 Teams erlaubt, damit jedes Turnier ab 8 Spielern zu Ende gespielt werden kann; nur Werte wählbar, für die beide Töpfe ≥ T Spieler haben; Vorauswahl 8, sonst grösster möglicher Wert (decided by: user)
- Die KO-Grösse wird auf der Turnierseite neben der Topf-Einteilung gewählt, nicht im Erstellungs-Modal — erst dort sind die Topfgrössen bekannt (decided by: agent recommendation)
- KO-Duell: das Team mit 2 von 3 gewonnenen Matches kommt mit beiden Spielern weiter; vor jeder KO-Runde werden die Teams neu gelost (decided by: user)
- Turnierende: Siegerteam teilt Platz 1, unterlegenes Finalteam teilt Platz 2. Wer in derselben KO-Runde ausscheidet, teilt sich einen Platz (z. B. Viertelfinal-Verlierer bei 8 Teams teilen Platz 5) — im KO gewinnt und verliert man gemeinsam (decided by: user)
- Spiel um Platz 3 ist bei der Erstellung wählbar; ohne es teilen sich alle Halbfinal-Verlierer Platz 3 (decided by: user)
- Nicht-Qualifizierte folgen nach Vorrunden-Rangfolge über beide Töpfe gemeinsam (decided by: agent recommendation)
- KO-Auslosung: alle Wiederholungsregeln sind weich; minimiert wird lexikografisch (Partner-Wiederholungen, dann direkte Gegner, dann indirekte Gegner) — "wenn möglich" laut User (decided by: agent recommendation)
- Rangfolge: (1) Punkte, (2) gewonnene Matches, (3) Satzdifferenz über eigene Matches (Einzel + Team-Match), (4) Los; Freilose zählen nur Punkte. Das Los wird gespeichert, damit die Reihenfolge stabil bleibt (decided by: user)
- Topf-Einteilung auf der Turnierseite im Status DRAFT: Spieler starten in "Nicht zugeordnet" und werden in Topf A/B gezogen; "Vorrunde starten" erst aktiv bei gültiger Einteilung; danach Töpfe fix (decided by: user)
- Drag & Drop mit `@dnd-kit` (neue Abhängigkeit) — Touch- und Tastaturbedienung ohne Zusatz-Buttons (decided by: user)
- Alle 3 Vorrunden werden beim Start gemeinsam ausgelost — globale Planung vermeidet Sackgassen beim rundenweisen Losen (decided by: user)
- Vorrunden-Ergebnisse korrigierbar bis zum KO-Start, danach gesperrt; KO-Ergebnisse korrigierbar, bis die nächste KO-Runde ausgelost ist. KO-Start und jede KO-Runde per Button, sobald alle Duelle der vorherigen Phase/Runde vollständig sind (decided by: user)
- Spiel um Platz 3 und Finale: Teams werden wie in jeder KO-Runde neu gelost; Sieger des Spiels um Platz 3 teilen Platz 3, Verlierer teilen Platz 4 (decided by: user)
- Platzvergabe in der KO-Phase pro Team: Platz 1, 2, 3 (ggf. 4); Verlierer einer Runde mit k ≥ 8 Teams teilen Platz k/2 + 1 (8 → 5, 16 → 9); Nicht-Qualifizierte erhalten fortlaufende Einzelplätze ab Platz T + 1 nach Vorrunden-Rangfolge (decided by: user)
- Ein Team-Freilos begründet keine Partnerschaft: die beiden Spieler dürfen später noch ein Team bilden (decided by: user)
- Zufall wird als Parameter `random: () => number` in die Auslosungsfunktionen injiziert (Default `Math.random`), damit Tests deterministisch sind (decided by: agent recommendation)
- Machbarkeit der harten Regeln inkl. Freilos-Fairness per Zufallssuche für n = 8..40 bestätigt; indirekte Wiederholungen nur bei n = 9 nötig (1 Wiederholung) (decided by: agent check)
- Neuer Enum-Wert `TournamentTypes.CHRISTMAS = 'Weihnachtsturnier'`, neuer Union-Member in `Tournament`; additive Änderung, bestehende gespeicherte Turniere bleiben unverändert. Diese Spec gilt als Freigabe der Datenform-Änderung laut Working Agreement (decided by: agent recommendation; Freigabe durch User bestätigt)

## Risks
- Auslosung findet bei ungünstigen n keine Lösung der harten Regeln — Zufallssuche mit Neustarts und Zeitlimit; AC6 testet n = 8..40; bei Fehlschlag klare Fehlermeldung statt Endlosschleife.
- `@dnd-kit` und React 19: Peer-Dependency beim Installieren prüfen; falls inkompatibel, vor der Umsetzung melden.
- `Match` kennt nur zwei Teilnehmer; Team-Matches brauchen ein erweitertes oder eigenes Duell-Modell — additive Typen, bestehende Typen nicht ändern.
- `TrophyCeremony` geht von einem Namen pro Platz aus — Anpassung darf andere Typen nicht verändern (Regressionstest/Sichtprüfung).

## Open questions
None.
