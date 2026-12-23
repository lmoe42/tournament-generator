# Allgemeiner Turniergenerator - Anforderungen und Umsetzungsstand

Stand: 2026-12-22, abgeglichen mit dem Code auf Branch `feat/generic-tournaments-completion`.

## Zielbild

Die App soll von einer Strongman-spezifischen Punkteverwaltung zu einem allgemeinen Turniergenerator erweitert werden. Nutzer sollen beim Erstellen eines Turniers eine Turnierart auswählen, Teilnehmer erfassen, Paarungen generieren, Ergebnisse eintragen und eine Rangliste bzw. einen Turnierbaum anzeigen können.

Die bestehende Strongman-Logik bleibt als eigener Turniertyp neben den generischen Turnierarten erhalten.

**Kurzfassung:** Alle Anforderungen an die zehn generischen Turnierarten sind umgesetzt.

Das Weihnachtsturnier ist nicht Teil dieses Dokuments. Seine Anforderungen stehen unter `specs/`. Die Spec `2026-12-03-weihnachtsturnier-spielzettel` ist freigegeben, aber noch nicht umgesetzt.

Legende: `[x]` umgesetzt, `[ ]` offen.

## Verhalten bei Korrekturen und Gleichstand

- **Korrekturen:** Ändert eine Korrektur spätere Paarungen, löscht die App die betroffenen Ergebnisse nach einer Rückfrage. Im KO-Turnier, Doppel-KO und KO mit Trostrunde betrifft das nur die abhängigen Matches, im Schweizer System alle späteren Runden. Im Kaiserturnier entfallen alle späteren Runden nur, wenn sich der Sieger ändert; eine reine Punktekorrektur lässt sie stehen. Im Americano steht der Spielplan ab dem Start fest, daher geht dort nichts verloren. Im Leiterturnier lässt sich nur die letzte Herausforderung rückgängig machen, weil spätere von der Rangliste davor abhängen. Im Gauntlet entfallen alle späteren Ergebnisse nur, wenn sich der Sieger ändert. Im Free-for-All entfallen alle späteren Runden, sobald sich ein Platz ändert. Eine Gruppenkorrektur verwirft die KO-Phase, wenn sich die Qualifikanten oder ihre Gruppenplätze ändern.
- **Zurücksetzen:** "Zurücksetzen" löscht nach einer Rückfrage alle Paarungen und Ergebnisse. Teilnehmer und Einstellungen bleiben und sind danach wieder änderbar.
- **Gleichstand:** Sind Teilnehmer in allen Kriterien gleich, kann die Turnierleitung die Reihenfolge festlegen: im Rundenturnier, Schweizer System, Americano und Free-for-All nach dem letzten Match, in Gruppen vor dem Start der KO-Phase. Ohne Entscheidung gilt die alphabetische Reihenfolge. Gespeichert wird sie im optionalen Feld `tieBreakOrder`.
- **Ältere Speicherstände:** Laufende KO- und Doppel-KO-Turniere, die wegen früherer Fehler hängen, werden beim Öffnen repariert. Eine KO-Phase, die noch ohne Kreuzpaarungen gestartet wurde, behält ihren Turnierbaum und ihre Ergebnisse.

## Gemeinsame Anforderungen

### Turniererstellung

- [x] Nutzer können einen Turniernamen, eine Turnierart und eine Teilnehmerliste erfassen.
- [x] Turniernamen müssen eindeutig sein.
- [x] Teilnehmernamen müssen innerhalb eines Turniers eindeutig und nicht leer sein.
- [x] Die App muss vor Turnierstart prüfen, ob die Teilnehmeranzahl zur gewählten Turnierart passt. Geprüft wird beim Erstellen und beim Start.
- [x] Turniere können als Entwurf gespeichert werden, bevor Paarungen generiert wurden. Die Mindestteilnehmerzahl gilt bei den generischen Arten schon für den Entwurf.
- [x] Nach dem Start sollen Änderungen an der Teilnehmerliste nur noch über explizite Korrektur-/Reset-Aktionen möglich sein. Die Liste ist nach dem Start gesperrt, bis das Turnier zurückgesetzt wird.

### Gemeinsames Datenmodell

- [x] Generisches Modell für Turnierart, Teilnehmer, Runden, Matches, Ergebnisse, Tabellenstände bzw. Platzierungen und Status (Entwurf, läuft, abgeschlossen).
- [x] `Match` mit eindeutiger ID, Runde bzw. Phase, Teilnehmer A und B, Ergebnis, Gewinner und Status (offen, abgeschlossen, Freilos).
- [x] Freilose sind explizit modelliert.

### Ergebnisverwaltung

- [x] Ergebnisse können pro Match eingetragen und nachträglich korrigiert werden.
- [x] Ein Match kann nur mit gültigem Ergebnis abgeschlossen werden.
- [x] Gemeinsame Ergebnisvalidierung, z. B. keine negativen Scores und kein Gewinner ohne Teilnehmer.
- [x] Unentschieden sind je nach Turnierformat erlaubt oder verboten.

### Darstellung

- [x] Grafischer Turnierbaum für KO- und Doppel-KO-Turniere sowie KO mit Trostrunde (Hauptbaum und Trostrunde).
- [x] Tabelle und Spielplan für das Rundenturnier.
- [x] Rundenliste, Paarungen und Tabelle für das Schweizer System.
- [x] Rundenliste mit pausierenden Teilnehmern und Einzeltabelle für das Americano.
- [x] Rundenliste mit Feldern, pausierendem Teilnehmer und Platzierungen für das Kaiserturnier.
- [x] Rangliste, Eingabe und Verlauf der Herausforderungen für das Leiterturnier.
- [x] Rundenliste mit allen Matches und Platzierungen für das Gauntlet.
- [x] Lobbys je Runde mit Platzeingabe und Tabelle für das Free-for-All.
- [x] Ergebnisseite mit Endplatzierungen für jede Turnierart. Wer im KO-Turnier oder im Hauptbaum von KO mit Trostrunde in derselben Runde ausscheidet, teilt sich den Platz.
- [x] URL-sichere Navigation mit kodierten Turniernamen.

### Persistenz

- [x] Alle Turnierarten werden über die Persistence-Schicht gespeichert und geladen.
- [x] Bestehende Strongman-Turniere bleiben lesbar.
- [x] Beim Laden alter Daten werden Defaults ergänzt.

### Tests

- [x] Tests für Paarungserzeugung, Ergebnisverarbeitung und Platzierungsberechnung je Turnierart.
- [x] Edge Cases:
  - [x] ungerade Teilnehmerzahlen.
  - [x] minimale Teilnehmeranzahl beim Erstellen
  - [x] ungültige Ergebnisse
  - [x] Korrektur eines bereits eingetragenen Ergebnisses.
  - [x] Abschluss des Turniers

## Turnierart: KO-Turnier

Ein KO-Turnier besteht aus direkten Ausscheidungsspielen. Der Gewinner eines Matches kommt in die nächste Runde, der Verlierer scheidet aus. Optional kann vor dem KO-Baum eine Gruppenphase gespielt werden.

### Anforderungen ohne Gruppenphase

- [x] Die Teilnehmer werden in einen Turnierbaum gesetzt.
- [x] Teilnehmeranzahlen, die keine Zweierpotenz sind, werden durch Freilose ausgeglichen.
- [x] Runden wie Achtelfinale, Viertelfinale, Halbfinale und Finale werden abhängig von der Teilnehmerzahl generiert.
- [x] Der Gewinner eines Matches wird automatisch in das nächste Match übernommen.
- [x] Das Finale bestimmt Platz 1 und Platz 2.
- [x] Optionales Spiel um Platz 3. Unter 4 Teilnehmern entfällt es, weil es keine zwei Halbfinal-Verlierer gibt.
- [x] Das Turnier ist abgeschlossen, wenn das Finale und alle aktivierten Platzierungsspiele beendet sind.

### Anforderungen mit Gruppenphase

- [x] Die Gruppenphase ist beim Erstellen optional aktivierbar.
- [x] Die Anzahl der Gruppen ist konfigurierbar.
- [x] Teilnehmer werden möglichst gleichmäßig auf Gruppen verteilt.
- [x] Innerhalb jeder Gruppe spielt jeder gegen jeden.
- [x] Gruppentabellen berechnen Punkte, Siege, Niederlagen, Unentschieden und Score-Differenz.
- [x] Die Anzahl der Qualifikanten pro Gruppe ist konfigurierbar.
- [x] Tie-Breaker:
  - [x] Punkte
  - [x] Score-Differenz
  - [x] erzielte Scores
  - [x] direkter Vergleich bei genau zwei punktgleichen Teilnehmern
  - [x] manuelle Entscheidung als letzter Ausweg
- [x] Nach Abschluss der Gruppenphase wird der KO-Baum aus den Qualifikanten erzeugt (per Button "KO-Phase starten").
- [x] Die erste KO-Runde wird über Kreuz gepaart: Bei 2 Gruppen mit je 2 Qualifikanten spielt jeder Gruppensieger gegen den Zweiten der anderen Gruppe. Teilnehmer derselben Gruppe treffen in der ersten KO-Runde nie und danach möglichst spät aufeinander, bei 2, 4 oder 8 Gruppen mit je 2 Qualifikanten frühestens im Finale.
- [x] Freilose gehen zuerst an die besseren Gruppenplätze.

### Validierung

- [x] Ohne Gruppenphase sind mindestens 2 Teilnehmer erforderlich.
- [x] Mit Gruppenphase sind mindestens 2 Gruppen mit je mindestens 2 Teilnehmern erforderlich.
- [x] Die Anzahl der Qualifikanten muss in den KO-Baum passen. Freilose füllen den Baum auf; mehr Qualifikanten als Mitglieder der kleinsten Gruppe werden abgelehnt.

## Turnierart: Rundenturnier

Im Rundenturnier spielt jeder Teilnehmer gegen jeden anderen Teilnehmer. Die Rangliste entsteht aus den gesammelten Ergebnissen.

### Anforderungen

- [x] Die App generiert automatisch alle Paarungen.
- [x] Jede Paarung kommt pro Durchgang genau einmal vor.
- [x] Optional wird eine Hin- und Rückrunde unterstützt.
- [x] Bei ungerader Teilnehmerzahl hat pro Runde ein Teilnehmer spielfrei.
- [x] Anzeige von Spielplan nach Runden, Tabelle sowie offenen und abgeschlossenen Matches.
- [x] Die Tabelle berechnet Spiele, Siege, Unentschieden, Niederlagen, Punkte, erzielte und erhaltene Scores sowie Score-Differenz.
- [x] Die Standardwertung soll konfigurierbar sein. Sie wird beim Erstellen festgelegt, Vorgabe ist 3/1/0.
- [x] Das Turnier ist abgeschlossen, wenn alle Paarungen abgeschlossen sind.

### Tie-Breaker

- [x] Punkte
- [x] Score-Differenz
- [x] erzielte Scores
- [x] direkter Vergleich, falls eindeutig (nur ohne Rückrunde)
- [x] manuelle Entscheidung als letzter Ausweg

### Validierung

- [x] Mindestens 2 Teilnehmer erforderlich.
- [x] Hin- und Rückspiele müssen als solche gekennzeichnet sein. Die Runden heißen "Runde N (Hinrunde)" bzw. "(Rückrunde)".

## Turnierart: Schweizer System

Im Schweizer System spielen Teilnehmer eine feste Anzahl von Runden. Teilnehmer mit ähnlicher aktueller Punktzahl werden gegeneinander gepaart. Nicht jeder spielt gegen jeden.

### Anforderungen

- [x] Nutzer legen beim Erstellen die Anzahl der Runden fest.
- [x] Die App empfiehlt `ceil(log2(Teilnehmerzahl))` Runden, mindestens 2.
- [x] Runde 1 wird nach Setzliste (Eingabereihenfolge) gepaart.
- [x] Ab Runde 2 wird nach aktuellem Stand gegen möglichst gleich starke Gegner gepaart. Es wird von oben nach unten gepaart, mit möglichst wenigen Wiederholungen.
- [x] Kein Paar kommt mehrfach vor, solange Alternativen möglich sind.
- [x] Bei ungerader Teilnehmerzahl erhält ein Teilnehmer ein Freilos.
- [x] Ein Teilnehmer darf höchstens ein Freilos erhalten, solange vermeidbar.
- [x] Ein Freilos zählt als Sieg mit 3 Punkten als Vorgabe; der Wert ist beim Erstellen konfigurierbar.
- [x] Nach jeder abgeschlossenen Runde kann die nächste Runde generiert werden.
- [x] Generierte Runden dürfen nur zurückgesetzt werden, wenn keine späteren Ergebnisse inkonsistent bleiben. Eine Korrektur verwirft deshalb alle späteren Runden.

### Tabelle

- [x] Punkte, Siege, Unentschieden, Niederlagen, Buchholz-Wertung und Score-Differenz.
- [x] Tie-Breaker:
  - [x] Punkte
  - [x] Buchholz
  - [x] Score-Differenz
  - [x] erzielte Scores
  - [x] manuelle Entscheidung

### Validierung

- [x] Mindestens 4 Teilnehmer empfohlen, mindestens 2 technisch erlaubt. Bei weniger als 4 erscheint ein Hinweis.
- [x] Die Rundenzahl darf nicht negativ oder null sein. Umgesetzt ist ein strengeres Minimum von 2 Runden.
- [x] Warnung, wenn die Rundenzahl Wiederholungen unvermeidbar macht.

## Turnierart: Doppel-KO-System

Im Doppel-KO-System scheidet ein Teilnehmer erst nach zwei Niederlagen aus. Es gibt einen Gewinnerbaum und einen Verliererbaum. Der Sieger des Verliererbaums spielt im Finale gegen den Sieger des Gewinnerbaums.

### Anforderungen

- [x] Die App erzeugt einen Gewinnerbaum.
- [x] Verlierer aus dem Gewinnerbaum werden automatisch in die passende Runde des Verliererbaums verschoben.
- [x] Verlierer im Verliererbaum scheiden aus.
- [x] Gewinner im Verliererbaum bleiben dort, bis sie das Loser-Bracket-Finale gewinnen.
- [x] Grand Final zwischen den Siegern beider Bäume, mit optionalem Bracket-Reset-Finale.
- [x] Anzeige von Gewinnerbaum, Verliererbaum, ausgeschiedenen Teilnehmern und Niederlagen je Teilnehmer.
- [x] Freilose im Gewinnerbaum. Daraus entstehende leere Plätze im Verliererbaum werden ebenfalls als Freilos aufgelöst.
- [x] Das Turnier ist abgeschlossen, wenn das Grand Final und ein möglicher Bracket Reset entschieden sind.

### Platzierungen

- [x] Platz 1 und 2 ergeben sich aus dem Grand Final.
- [x] Weitere Platzierungen ergeben sich aus dem Ausscheiden im Verliererbaum.
- [x] Teilnehmer, die in derselben Verliererbaumrunde ausscheiden, werden sortiert. Aktuelles Kriterium ist die Reihenfolge, in der die Ergebnisse eingetragen wurden.

### Validierung

- [x] Mindestens 2 Teilnehmer erforderlich.
- [x] Ein Teilnehmer wird nach zwei Niederlagen nicht erneut in ein Match gesetzt.
- [x] Ergebnisse im Gewinnerbaum müssen die Folgeplatzierung im Verliererbaum konsistent aktualisieren.

## Turnierart: KO mit Trostrunde

Der Hauptbaum läuft wie ein KO-Turnier ohne Gruppenphase. Wer sein erstes gespieltes Match verliert, spielt in einem zweiten KO-Baum, der Trostrunde, weiter.

### Anforderungen

- [x] Verlierer ihres ersten gespielten Matches wechseln automatisch in die Trostrunde, auch wenn sie vorher ein Freilos hatten.
- [x] Wer nach einem Sieg im Hauptbaum oder in der Trostrunde verliert, scheidet aus.
- [x] Das letzte Match der Trostrunde bestimmt den "Sieger der Trostrunde". Er wird auf der Turnierseite angezeigt.
- [x] Freilose werden in beiden Bäumen automatisch aufgelöst. In der Trostrunde gehen sie zuerst an Verlierer der zweiten Hauptrunde, weil diese später dazukommen.
- [x] Das Turnier ist abgeschlossen, wenn alle Matches beider Bäume entschieden sind.

### Platzierungen

- [x] Die Plätze richten sich nur nach dem Hauptbaum. Wer dort in derselben Runde ausscheidet, teilt sich den Platz.

### Validierung

- [x] Mindestens 4 Teilnehmer erforderlich.

## Turnierart: Americano

Im Americano spielen zwei gegen zwei mit wechselnden Partnern. Gewertet wird jeder für sich: Alle erhalten die Punkte ihres Teams.

### Anforderungen

- [x] Beim Erstellen werden die Rundenzahl (Vorschlag: Teilnehmerzahl - 1, höchstens 15) und die Punkte pro Spiel (Vorgabe 24) festgelegt.
- [x] Der Spielplan wird beim Start vollständig erzeugt. Pro Runde gibt es so viele Matches wie möglich, die Zahl der Plätze ist nicht begrenzt.
- [x] Wer pausiert, wird je Runde genannt. Die Zahl der Pausen unterscheidet sich höchstens um 1.
- [x] Partner wiederholen sich möglichst selten. Bei 4 oder 8 Teilnehmern spielt in der vorgeschlagenen Rundenzahl jeder genau einmal mit jedem.
- [x] Das Turnier ist abgeschlossen, wenn alle Matches ein Ergebnis haben.

### Tabelle

- [x] Punkteschnitt pro gespieltem Match, damit Pausen kein Nachteil sind
- [x] Punktedifferenz pro Match
- [x] Siege
- [x] manuelle Entscheidung als letzter Ausweg

### Validierung

- [x] Mindestens 4 Teilnehmer erforderlich.
- [x] Die Punkte beider Teams müssen zusammen die Punkte pro Spiel ergeben.

## Turnierart: Kaiserturnier

Im Kaiserturnier sind die Felder geordnet, Feld 1 ist das "Kaiserfeld". Nach jeder Runde rücken Sieger ein Feld auf und Verlierer ein Feld ab.

### Anforderungen

- [x] Beim Erstellen wird die Rundenzahl festgelegt (Vorgabe 5).
- [x] Runde 1 folgt der Setzliste: 1 und 2 spielen auf dem Kaiserfeld, 3 und 4 auf Feld 2 und so weiter.
- [x] Nach jeder vollständigen Runde kann die nächste Runde generiert werden. Der Sieger auf dem Kaiserfeld und bei gerader Teilnehmerzahl der Verlierer auf dem letzten Feld bleiben stehen.
- [x] Bei ungerader Teilnehmerzahl pausiert zuerst der letzte Teilnehmer, danach jeweils der Verlierer des letzten Feldes. Wer pausiert hat, steigt auf dem letzten Feld ein.
- [x] Das Turnier ist abgeschlossen, wenn die festgelegte Rundenzahl gespielt ist.

### Platzierungen

- [x] Nur die letzte Runde zählt: Sieger Feld 1, Verlierer Feld 1, Sieger Feld 2 und so weiter. Wer pausiert, wird Letzter.

### Validierung

- [x] Mindestens 4 Teilnehmer und mindestens 1 Runde erforderlich.
- [x] Unentschieden werden abgelehnt.

## Turnierart: Leiterturnier

Im Leiterturnier fordern Teilnehmer andere heraus, die in der Rangliste über ihnen stehen.

### Anforderungen

- [x] Beim Erstellen wird der maximale Platzabstand zwischen Herausforderer und Gegner festgelegt (Vorgabe 2).
- [x] Die Setzliste ist die erste Rangliste.
- [x] Gewinnt der Herausforderer, tauschen beide die Plätze. Sonst bleibt die Rangliste gleich.
- [x] Alle Herausforderungen werden in der gespielten Reihenfolge angezeigt. Die letzte kann rückgängig gemacht werden, solange das Turnier läuft.
- [x] Das Turnier hat kein natürliches Ende. Die Turnierleitung beendet es nach mindestens einer Herausforderung mit "Turnier beenden".
- [x] In der Übersicht zählt das Beenden als offener Schritt, daher bleibt der Fortschritt bis dahin unter 100 %.

### Platzierungen

- [x] Die Rangliste beim Beenden ergibt die Plätze.

### Validierung

- [x] Mindestens 2 Teilnehmer und ein Platzabstand von mindestens 1 erforderlich.
- [x] Unentschieden und Herausforderungen außerhalb des Platzabstands werden abgelehnt.

## Turnierart: Gauntlet

Im Gauntlet (Stepladder) arbeitet sich der Sieger jedes Matches in der Setzliste nach oben.

### Anforderungen

- [x] Die Setzliste beginnt mit dem stärksten Teilnehmer.
- [x] Die beiden Letzten der Setzliste spielen das erste Match. Der Sieger trifft jeweils auf den nächsthöher Gesetzten, Platz 1 der Setzliste steigt erst im Finale ein.
- [x] Bei n Teilnehmern gibt es n - 1 Matches. Alle sind ab dem Start mit den bekannten Teilnehmern sichtbar.
- [x] Das Turnier ist abgeschlossen, wenn das Finale gespielt ist.

### Platzierungen

- [x] Der Sieger des Finales wird Erster. Alle anderen sind umso besser platziert, je später sie verloren haben, daher ist jeder Platz eindeutig.

### Validierung

- [x] Mindestens 3 Teilnehmer erforderlich.
- [x] Unentschieden werden abgelehnt.

## Turnierart: Free-for-All

Im Free-for-All spielen mehr als zwei Teilnehmer gleichzeitig in einer Lobby. Eingetragen werden Plätze statt Scores.

### Anforderungen

- [x] Beim Erstellen werden die Lobbygröße (Vorgabe 4) und die Rundenzahl (Vorgabe 3) festgelegt.
- [x] Jeder spielt pro Runde genau einmal. Es gibt so wenige Lobbys wie möglich, ihre Größen unterscheiden sich höchstens um 1. Dadurch kann eine Lobby auch nur zwei Teilnehmer haben, z. B. bei 5 Teilnehmern und Lobbygröße 4.
- [x] Runde 1 folgt der Setzliste, jede weitere der aktuellen Tabelle: Wer dort nebeneinander steht, spielt in derselben Lobby.
- [x] Nach jeder vollständigen Runde kann die nächste Runde generiert werden.
- [x] Das Turnier ist abgeschlossen, wenn die festgelegte Rundenzahl gespielt ist.
- [x] In der Übersicht zählt der Fortschritt über alle festgelegten Runden, auch über noch nicht generierte.

### Tabelle

- [x] Punkte: Platz p gibt (Lobbygröße - p + 1) Punkte, auch in kleineren Lobbys
- [x] Anzahl der ersten Plätze
- [x] Platz in der zuletzt gespielten Runde
- [x] manuelle Entscheidung als letzter Ausweg

### Validierung

- [x] Mindestens 3 Teilnehmer, Lobbygröße 3 und 1 Runde erforderlich.
- [x] Jeder Teilnehmer einer Lobby braucht einen eigenen Platz von 1 bis zur Zahl ihrer Teilnehmer.

## Technische Umsetzung

- [x] Turnierlogik je Turnierart in eigenen Modulen: `knockoutTournament`, `roundRobinTournament`, `swissTournament`, `doubleEliminationTournament`, `consolationTournament`, `americanoTournament`, `kaiserTournament`, `ladderTournament`, `gauntletTournament` und `freeForAllTournament` in `src/logic/`.
- [x] Gemeinsame Match-, Round- und Standing-Typen in `src/types/tournament.ts`.
- [x] UI-Komponenten nach Turnierart getrennt, gemeinsame Komponenten für Match-Karten, Rundenlisten und Tabellen in `src/components/tournaments/`.
- [x] Persistence-Schicht beibehalten und um Defaults erweitert (`normalizeTournament`).
- [x] Strongman ist in die Turnierart-Auswahl integriert.

Änderungen an gespeicherten Typen oder an `src/logic/persistence.ts` brauchen laut `AGENTS.md` vorab eine Freigabe.

## Nicht-Ziele für den ersten Ausbauschritt

- Keine Online-Synchronisation.
- Keine Benutzerkonten.
- Kein Import/Export.
- Keine komplexen Setzlisten-Algorithmen über einfache manuelle oder zufällige Setzung hinaus.
- Keine automatischen Zeitpläne mit Uhrzeiten oder Spielorten.
