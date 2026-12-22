# Allgemeiner Turniergenerator - Anforderungen und Umsetzungsstand

Stand: 2026-12-22, abgeglichen mit dem Code auf Branch `tournamentTypes`.

## Zielbild

Die App soll von einer Strongman-spezifischen Punkteverwaltung zu einem allgemeinen Turniergenerator erweitert werden. Nutzer sollen beim Erstellen eines Turniers eine Turnierart auswählen, Teilnehmer erfassen, Paarungen generieren, Ergebnisse eintragen und eine Rangliste bzw. einen Turnierbaum anzeigen können.

Die bestehende Strongman-Logik bleibt als eigener Turniertyp neben den generischen Turnierarten erhalten.

**Kurzfassung:** Alle vier generischen Turnierarten sind vorhanden und auswählbar. Offen sind vor allem Fehler bei Freilosen und Ergebniskorrekturen, die Baumdarstellung und mehrere Konfigurationsoptionen.

Das Weihnachtsturnier ist nicht Teil dieses Dokuments. Seine Anforderungen stehen unter `specs/`. Die Spec `2026-12-03-weihnachtsturnier-spielzettel` ist freigegeben, aber noch nicht umgesetzt.

Legende: `[x]` umgesetzt, `[ ]` offen. Bei teilweise umgesetzten Punkten steht der fehlende Teil dabei.

## Offene Punkte nach Priorität

### 1. Fehler: Turnier wird nicht fertig oder zeigt falsche Stände

- [ ] **Doppel-KO mit Freilosen bleibt hängen.** Mit 3, 5-7 und 9-15 Teilnehmern kann das Turnier nicht abgeschlossen werden. Nur Zweierpotenzen funktionieren. Freilose im Gewinnerbaum erzeugen leere Plätze im Verliererbaum, die nie als Freilos aufgelöst werden.
- [ ] **KO mit Spiel um Platz 3 bleibt bei 2 und 3 Teilnehmern hängen.** Es gibt keine zwei Halbfinal-Verlierer, das Spiel um Platz 3 wird aber trotzdem erwartet.
- [ ] **KO-Korrekturen machen Folgerunden inkonsistent.** Wird ein früheres Match nach dem Folgematch korrigiert, bleibt das Folgematch ohne Ergebnis auf "abgeschlossen". Spätere Runden, Platzierungen und Turnierstatus behalten den alten Stand.
- [ ] **Gruppenkorrektur nach KO-Start.** Die Gruppentabelle ändert sich, der KO-Baum behält die alten Qualifikanten.
- [ ] **Doppel-KO-Ergebnisse sind nicht korrigierbar.** Die Eingabe bleibt aktiv, das Speichern endet aber mit einer Fehlermeldung.
- [ ] **Schweizer System, Korrektur früherer Runden:**
  - Haben spätere Runden schon Ergebnisse, bleiben deren Paarungen trotz geänderten Stands bestehen.
  - Wird eine spätere offene Runde verworfen, bleibt ihr Freilos in `byeParticipants` vermerkt. Der Teilnehmer gilt dann zu Unrecht als bereits bedient.
- [ ] **Schweizer System wird bei vielen Teilnehmern sehr langsam.** Die Paarungssuche probiert alle Kombinationen: gemessen rund 50 ms bei 14 und 800 ms bei 16 Teilnehmern, danach wächst der Aufwand je zwei weitere Teilnehmer um mehr als das 15-Fache.

### 2. Fehlende Validierung

- [ ] Teilnehmerzahl beim Start prüfen. Sie wird nur beim Erstellen geprüft; danach lassen sich im Entwurf Teilnehmer entfernen und Rundenturnier und KO sogar mit einem Teilnehmer starten.
- [ ] Qualifikanten pro Gruppe gegen die Gruppengröße prüfen.
- [ ] Im Schweizer System warnen, wenn die Rundenzahl Wiederholungen unvermeidbar macht.

### 3. Fehlende Funktionen

- [ ] Grafischer Turnierbaum für KO und Doppel-KO. Aktuell werden die Runden als Listen von Match-Karten gezeigt.
- [ ] Vollständige Endplatzierungen im KO-Turnier. Die Siegerehrung zeigt nur Platz 1-2, mit Spiel um Platz 3 Platz 1-4.
- [ ] Punktwertung in der UI konfigurieren. Die Logik unterstützt sie bereits (`scoring`).
- [ ] Manuelle Entscheidung bei Gleichstand. Aktuell entscheidet zuletzt der Name alphabetisch.
- [ ] Hin- und Rückspiel in der UI kennzeichnen. Die Unterscheidung steckt nur in den IDs, die Runden heißen durchgehend "Runde N".
- [ ] Zufällige Setzung. Aktuell zählt immer die Eingabereihenfolge.
- [ ] Reset- und Korrekturaktionen für Teilnehmer nach dem Start.

### 4. Fehlende Tests

- [ ] Doppel-KO und KO mit Spiel um Platz 3 mit Freilosen bis zum Abschluss durchspielen.
- [ ] Ergebniskorrekturen im KO-Turnier und Doppel-KO.
- [ ] UI-Tests für die vier generischen Turnierarten.

## Gemeinsame Anforderungen

### Turniererstellung

- [x] Nutzer können einen Turniernamen, eine Turnierart und eine Teilnehmerliste erfassen.
- [x] Turniernamen müssen eindeutig sein.
- [x] Teilnehmernamen müssen innerhalb eines Turniers eindeutig und nicht leer sein.
- [ ] Die App muss vor Turnierstart prüfen, ob die Teilnehmeranzahl zur gewählten Turnierart passt. Teilweise: nur beim Erstellen.
- [x] Turniere können als Entwurf gespeichert werden, bevor Paarungen generiert wurden. Die Mindestteilnehmerzahl gilt bei den generischen Arten schon für den Entwurf.
- [ ] Nach dem Start sollen Änderungen an der Teilnehmerliste nur noch über explizite Korrektur-/Reset-Aktionen möglich sein. Teilweise: Die Liste ist nach dem Start gesperrt, die Aktionen fehlen.

### Gemeinsames Datenmodell

- [x] Generisches Modell für Turnierart, Teilnehmer, Runden, Matches, Ergebnisse, Tabellenstände bzw. Platzierungen und Status (Entwurf, läuft, abgeschlossen).
- [x] `Match` mit eindeutiger ID, Runde bzw. Phase, Teilnehmer A und B, Ergebnis, Gewinner und Status (offen, abgeschlossen, Freilos).
- [x] Freilose sind explizit modelliert.

### Ergebnisverwaltung

- [ ] Ergebnisse können pro Match eingetragen und nachträglich korrigiert werden. Teilweise: Das Eintragen funktioniert überall, das Korrigieren zuverlässig nur im Rundenturnier (siehe Fehler oben).
- [x] Ein Match kann nur mit gültigem Ergebnis abgeschlossen werden.
- [x] Gemeinsame Ergebnisvalidierung, z. B. keine negativen Scores und kein Gewinner ohne Teilnehmer.
- [x] Unentschieden sind je nach Turnierformat erlaubt oder verboten.

### Darstellung

- [ ] Turnierbaum für KO- und Doppel-KO-Turniere. Teilweise: nur Rundenlisten.
- [x] Tabelle und Spielplan für das Rundenturnier.
- [x] Rundenliste, Paarungen und Tabelle für das Schweizer System.
- [ ] Ergebnisseite mit Endplatzierungen für jede Turnierart. Teilweise: im KO-Turnier unvollständig.
- [x] URL-sichere Navigation mit kodierten Turniernamen.

### Persistenz

- [x] Alle Turnierarten werden über die Persistence-Schicht gespeichert und geladen.
- [x] Bestehende Strongman-Turniere bleiben lesbar.
- [x] Beim Laden alter Daten werden Defaults ergänzt.

### Tests

- [x] Tests für Paarungserzeugung, Ergebnisverarbeitung und Platzierungsberechnung je Turnierart.
- [ ] Edge Cases:
  - [ ] ungerade Teilnehmerzahlen. Teilweise: im Doppel-KO nur die Erzeugung, nicht der Abschluss.
  - [x] minimale Teilnehmeranzahl beim Erstellen
  - [x] ungültige Ergebnisse
  - [ ] Korrektur eines bereits eingetragenen Ergebnisses. Teilweise: KO und Doppel-KO fehlen.
  - [x] Abschluss des Turniers

## Turnierart: KO-Turnier

Ein KO-Turnier besteht aus direkten Ausscheidungsspielen. Der Gewinner eines Matches kommt in die nächste Runde, der Verlierer scheidet aus. Optional kann vor dem KO-Baum eine Gruppenphase gespielt werden.

### Anforderungen ohne Gruppenphase

- [x] Die Teilnehmer werden in einen Turnierbaum gesetzt.
- [x] Teilnehmeranzahlen, die keine Zweierpotenz sind, werden durch Freilose ausgeglichen.
- [x] Runden wie Achtelfinale, Viertelfinale, Halbfinale und Finale werden abhängig von der Teilnehmerzahl generiert.
- [x] Der Gewinner eines Matches wird automatisch in das nächste Match übernommen.
- [x] Das Finale bestimmt Platz 1 und Platz 2.
- [ ] Optionales Spiel um Platz 3. Teilweise: funktioniert erst ab 4 Teilnehmern.
- [x] Das Turnier ist abgeschlossen, wenn das Finale und alle aktivierten Platzierungsspiele beendet sind.

### Anforderungen mit Gruppenphase

- [x] Die Gruppenphase ist beim Erstellen optional aktivierbar.
- [x] Die Anzahl der Gruppen ist konfigurierbar.
- [x] Teilnehmer werden möglichst gleichmäßig auf Gruppen verteilt.
- [x] Innerhalb jeder Gruppe spielt jeder gegen jeden.
- [x] Gruppentabellen berechnen Punkte, Siege, Niederlagen, Unentschieden und Score-Differenz.
- [x] Die Anzahl der Qualifikanten pro Gruppe ist konfigurierbar.
- [ ] Tie-Breaker:
  - [x] Punkte
  - [x] Score-Differenz
  - [x] erzielte Scores
  - [x] direkter Vergleich bei genau zwei punktgleichen Teilnehmern
  - [ ] manuelle Entscheidung als letzter Ausweg
- [x] Nach Abschluss der Gruppenphase wird der KO-Baum aus den Qualifikanten erzeugt (per Button "KO-Phase starten").

### Validierung

- [ ] Ohne Gruppenphase sind mindestens 2 Teilnehmer erforderlich. Teilweise: nur beim Erstellen.
- [ ] Mit Gruppenphase sind mindestens 2 Gruppen mit je mindestens 2 Teilnehmern erforderlich. Teilweise: nur beim Erstellen.
- [ ] Die Anzahl der Qualifikanten muss in den KO-Baum passen. Teilweise: Freilose werden erzeugt, die Gruppengröße wird nicht geprüft.

## Turnierart: Rundenturnier

Im Rundenturnier spielt jeder Teilnehmer gegen jeden anderen Teilnehmer. Die Rangliste entsteht aus den gesammelten Ergebnissen.

### Anforderungen

- [x] Die App generiert automatisch alle Paarungen.
- [x] Jede Paarung kommt pro Durchgang genau einmal vor.
- [x] Optional wird eine Hin- und Rückrunde unterstützt.
- [x] Bei ungerader Teilnehmerzahl hat pro Runde ein Teilnehmer spielfrei.
- [x] Anzeige von Spielplan nach Runden, Tabelle sowie offenen und abgeschlossenen Matches.
- [x] Die Tabelle berechnet Spiele, Siege, Unentschieden, Niederlagen, Punkte, erzielte und erhaltene Scores sowie Score-Differenz.
- [ ] Die Standardwertung soll konfigurierbar sein. Teilweise: nur in der Logik, die UI nutzt immer 3/1/0.
- [x] Das Turnier ist abgeschlossen, wenn alle Paarungen abgeschlossen sind.

### Tie-Breaker

- [x] Punkte
- [x] Score-Differenz
- [x] erzielte Scores
- [x] direkter Vergleich, falls eindeutig (nur ohne Rückrunde)
- [ ] manuelle Entscheidung als letzter Ausweg

### Validierung

- [ ] Mindestens 2 Teilnehmer erforderlich. Teilweise: nur beim Erstellen.
- [ ] Hin- und Rückspiele müssen als solche gekennzeichnet sein. Teilweise: nur in den IDs.

## Turnierart: Schweizer System

Im Schweizer System spielen Teilnehmer eine feste Anzahl von Runden. Teilnehmer mit ähnlicher aktueller Punktzahl werden gegeneinander gepaart. Nicht jeder spielt gegen jeden.

### Anforderungen

- [x] Nutzer legen beim Erstellen die Anzahl der Runden fest.
- [x] Die App empfiehlt `ceil(log2(Teilnehmerzahl))` Runden, mindestens 2.
- [x] Runde 1 wird nach Setzliste (Eingabereihenfolge) gepaart.
- [x] Ab Runde 2 wird nach aktuellem Stand gegen möglichst gleich starke Gegner gepaart. Zur Laufzeit siehe Fehler oben.
- [x] Kein Paar kommt mehrfach vor, solange Alternativen möglich sind.
- [x] Bei ungerader Teilnehmerzahl erhält ein Teilnehmer ein Freilos.
- [ ] Ein Teilnehmer darf höchstens ein Freilos erhalten, solange vermeidbar. Teilweise: nach Korrekturen fehlerhaft.
- [x] Ein Freilos zählt als Sieg mit 3 Punkten; der Wert ist nur in der Logik konfigurierbar.
- [x] Nach jeder abgeschlossenen Runde kann die nächste Runde generiert werden.
- [ ] Generierte Runden dürfen nur zurückgesetzt werden, wenn keine späteren Ergebnisse inkonsistent bleiben. Teilweise: Offene Folgerunden werden bei Korrekturen verworfen, Folgerunden mit Ergebnissen bleiben unverändert.

### Tabelle

- [x] Punkte, Siege, Unentschieden, Niederlagen, Buchholz-Wertung und Score-Differenz.
- [ ] Tie-Breaker:
  - [x] Punkte
  - [x] Buchholz
  - [x] Score-Differenz
  - [x] erzielte Scores
  - [ ] manuelle Entscheidung

### Validierung

- [ ] Mindestens 4 Teilnehmer empfohlen, mindestens 2 technisch erlaubt. Teilweise: Das Minimum wird beim Erstellen geprüft, die Empfehlung wird nicht angezeigt.
- [x] Die Rundenzahl darf nicht negativ oder null sein. Umgesetzt ist ein strengeres Minimum von 2 Runden.
- [ ] Warnung, wenn die Rundenzahl Wiederholungen unvermeidbar macht.

## Turnierart: Doppel-KO-System

Im Doppel-KO-System scheidet ein Teilnehmer erst nach zwei Niederlagen aus. Es gibt einen Gewinnerbaum und einen Verliererbaum. Der Sieger des Verliererbaums spielt im Finale gegen den Sieger des Gewinnerbaums.

### Anforderungen

- [x] Die App erzeugt einen Gewinnerbaum.
- [x] Verlierer aus dem Gewinnerbaum werden automatisch in die passende Runde des Verliererbaums verschoben.
- [x] Verlierer im Verliererbaum scheiden aus.
- [x] Gewinner im Verliererbaum bleiben dort, bis sie das Loser-Bracket-Finale gewinnen.
- [x] Grand Final zwischen den Siegern beider Bäume, mit optionalem Bracket-Reset-Finale.
- [x] Anzeige von Gewinnerbaum, Verliererbaum, ausgeschiedenen Teilnehmern und Niederlagen je Teilnehmer (Bäume als Rundenlisten).
- [ ] Freilose im Gewinnerbaum. Teilweise: Sie werden erzeugt, das Turnier bleibt danach aber im Verliererbaum hängen.
- [x] Das Turnier ist abgeschlossen, wenn das Grand Final und ein möglicher Bracket Reset entschieden sind.

### Platzierungen

- [x] Platz 1 und 2 ergeben sich aus dem Grand Final.
- [x] Weitere Platzierungen ergeben sich aus dem Ausscheiden im Verliererbaum.
- [x] Teilnehmer, die in derselben Verliererbaumrunde ausscheiden, werden sortiert. Aktuelles Kriterium ist die Reihenfolge, in der die Ergebnisse eingetragen wurden.

### Validierung

- [ ] Mindestens 2 Teilnehmer erforderlich. Teilweise: nur beim Erstellen.
- [x] Ein Teilnehmer wird nach zwei Niederlagen nicht erneut in ein Match gesetzt.
- [ ] Ergebnisse im Gewinnerbaum müssen die Folgeplatzierung im Verliererbaum konsistent aktualisieren. Teilweise: nur beim ersten Eintragen, Korrekturen sind nicht möglich.

## Technische Umsetzung

- [x] Turnierlogik je Turnierart in eigenen Modulen: `knockoutTournament`, `roundRobinTournament`, `swissTournament` und `doubleEliminationTournament` in `src/logic/`.
- [x] Gemeinsame Match-, Round- und Standing-Typen in `src/types/tournament.ts`.
- [x] UI-Komponenten nach Turnierart getrennt, gemeinsame Komponenten für Match-Karten, Rundenlisten und Tabellen in `src/components/tournaments/`.
- [x] Persistence-Schicht beibehalten und um Defaults erweitert (`normalizeTournament`).
- [x] Strongman ist in die Turnierart-Auswahl integriert.

Änderungen an gespeicherten Typen oder an `src/logic/persistence.ts` brauchen laut `AGENTS.md` vorab eine Freigabe. Das betrifft voraussichtlich die manuelle Entscheidung bei Gleichstand.

## Nicht-Ziele für den ersten Ausbauschritt

- Keine Online-Synchronisation.
- Keine Benutzerkonten.
- Kein Import/Export.
- Keine komplexen Setzlisten-Algorithmen über einfache manuelle oder zufällige Setzung hinaus.
- Keine automatischen Zeitpläne mit Uhrzeiten oder Spielorten.
