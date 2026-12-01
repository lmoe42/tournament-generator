import { BaseTournament, MatchResult, Placement, TournamentStatus, TournamentTypes } from './tournament';

export type ChristmasPot = 'A' | 'B';

/** The three matches of a duel: A vs A, B vs B and team vs team. */
export type ChristmasMatchKind = 'A' | 'B' | 'team';

export type ChristmasTeam = {
  playerA: string;
  playerB: string;
};

/** Points of one set; scoreA is the team1 side, like in the match result. */
export type ChristmasSetScore = {
  scoreA: number;
  scoreB: number;
};

/** Optional set points extend the shared MatchResult only here; they never affect points or ranking. */
export type ChristmasMatchResult = MatchResult & {
  sets?: ChristmasSetScore[];
};

export type ChristmasDuel = {
  id: string;
  team1: ChristmasTeam;
  team2: ChristmasTeam;
  /** scoreA is always the side of team1 (team1.playerA, team1.playerB or team1 as a whole). */
  results: Partial<Record<ChristmasMatchKind, ChristmasMatchResult>>;
};

export type ChristmasRound = {
  id: string;
  roundNumber: number;
  duels: ChristmasDuel[];
  teamBye?: ChristmasTeam;
  playerBye?: string;
  /** Knockout only: the third-place duel, drawn in the same step (same roundNumber) as the final. */
  thirdPlace?: boolean;
  /**
   * Set when the round is closed: its results are locked. Missing in data saved before round control;
   * earlier phases then count as closed once a later phase has started.
   */
  closed?: boolean;
};

export type ChristmasTournament = BaseTournament & {
  type: TournamentTypes.CHRISTMAS;
  status: TournamentStatus;
  settings: {
    thirdPlaceMatch: boolean;
    /** Knockout size in teams: 2, 4, 8 or 16. */
    knockoutSize: number;
    /** False while the size only follows the preselection for the current pots. */
    knockoutSizeChosen: boolean;
  };
  pots: Record<ChristmasPot, string[]>;
  preliminaryRounds: ChristmasRound[];
  knockoutRounds: ChristmasRound[];
  /** Tiebreaker lot per player, drawn once at the start of the preliminary round; smaller ranks higher. */
  lots: Record<string, number>;
  placements: Placement[];
};

/** Derived from the preliminary rounds, never stored. */
export type ChristmasStanding = {
  participant: string;
  pot?: ChristmasPot;
  played: number;
  byes: number;
  points: number;
  matchesWon: number;
  matchesLost: number;
  setsWon: number;
  setsLost: number;
  setDiff: number;
};
