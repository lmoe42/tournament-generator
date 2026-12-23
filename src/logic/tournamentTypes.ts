import { TournamentTypes } from 'types';

/** Short explanation of every tournament type. The order of the entries is the display order on the start page. */
export const TOURNAMENT_TYPE_EXPLANATIONS: Record<TournamentTypes, string> = {
  [TournamentTypes.ROUND_ROBIN]: 'Jeder spielt gegen jeden. Am Ende entscheidet die Tabelle.',
  [TournamentTypes.KNOCKOUT]: 'Wer verliert, ist raus. Auf Wunsch mit Gruppenphase davor.',
  [TournamentTypes.SWISS]: 'Feste Rundenzahl, niemand scheidet aus. Es spielen immer ähnlich Starke gegeneinander.',
  [TournamentTypes.DOUBLE_ELIMINATION]: 'Erst die zweite Niederlage bedeutet das Aus.',
  [TournamentTypes.CONSOLATION]: 'Wer sein erstes Spiel verliert, spielt in der Trostrunde weiter.',
  [TournamentTypes.AMERICANO]: 'Doppel mit wechselnden Partnern. Jeder sammelt Punkte für sich.',
  [TournamentTypes.KAISER]: 'Sieger rücken ein Feld auf, Verlierer ein Feld ab. Ziel ist das Kaiserfeld.',
  [TournamentTypes.LADDER]: 'Fordere Bessere heraus und übernimm bei einem Sieg ihren Platz.',
  [TournamentTypes.GAUNTLET]: 'Die Schwächsten beginnen. Der Sieger trifft auf den Nächststärkeren, bis zur Nummer 1.',
  [TournamentTypes.FREE_FOR_ALL]: 'Mehrere spielen gleichzeitig in einer Lobby und holen Punkte nach Platzierung.',
  [TournamentTypes.STRONGMAN]: 'Eigene Events mit Gewicht, Wiederholungen oder Zeit. Punkte gibt es je Platzierung.',
  [TournamentTypes.CHRISTMAS]: 'Geloste Teams aus zwei Töpfen: drei Vorrunden, danach eine KO-Phase.',
};

export const TOURNAMENT_TYPES_IN_DISPLAY_ORDER = Object.keys(TOURNAMENT_TYPE_EXPLANATIONS) as TournamentTypes[];
