import { BaseTournament, MatchResult, Placement, TournamentStatus, TournamentTypes } from './tournament';

export type ChristmasPot = 'A' | 'B';

/** The three matches of a duel: A vs A, B vs B and team vs team. */
export type ChristmasMatchKind = 'A' | 'B' | 'team';

export type ChristmasTeam = {
  playerA: string;
  playerB: string;
};

export type ChristmasDuel = {
  id: string;
  team1: ChristmasTeam;
  team2: ChristmasTeam;
  /** scoreA is always the side of team1 (team1.playerA, team1.playerB or team1 as a whole). */
  results: Partial<Record<ChristmasMatchKind, MatchResult>>;
};

export type ChristmasRound = {
  id: string;
  roundNumber: number;
  duels: ChristmasDuel[];
  teamBye?: ChristmasTeam;
  playerBye?: string;
  /** Knockout only: the third-place duel, drawn in the same step (same roundNumber) as the final. */
  thirdPlace?: boolean;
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
