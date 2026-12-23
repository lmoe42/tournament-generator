export enum TournamentTypes {
  STRONGMAN = 'Strongman',
  ROUND_ROBIN = 'Rundenturnier',
  KNOCKOUT = 'KO-Turnier',
  SWISS = 'Schweizer System',
  DOUBLE_ELIMINATION = 'Doppel-KO-System',
  CHRISTMAS = 'Weihnachtsturnier',
  CONSOLATION = 'KO mit Trostrunde',
  AMERICANO = 'Americano',
  KAISER = 'Kaiserturnier',
  LADDER = 'Leiterturnier',
  GAUNTLET = 'Gauntlet',
  FREE_FOR_ALL = 'Free-for-All',
}

export enum TournamentStatus {
  DRAFT = 'draft',
  RUNNING = 'running',
  COMPLETED = 'completed',
}

export enum MatchStatus {
  OPEN = 'open',
  COMPLETED = 'completed',
  BYE = 'bye',
}

export type BaseTournament = {
  name: string;
  participants: string[];
  type: TournamentTypes;
  status?: TournamentStatus;
};

export type TournamentPhase =
  | 'round-robin'
  | 'group'
  | 'knockout'
  | 'third-place'
  | 'swiss'
  | 'winner-bracket'
  | 'loser-bracket'
  | 'grand-final'
  | 'consolation'
  | 'americano'
  | 'kaiser'
  | 'ladder'
  | 'gauntlet'
  | 'free-for-all';

export type MatchResult = {
  scoreA: number;
  scoreB: number;
  isDraw?: boolean;
};

export type Match = {
  id: string;
  roundId: string;
  roundNumber: number;
  phase: TournamentPhase;
  participantA?: string;
  participantB?: string;
  /** Players of both sides when teams change per match; participantA and participantB then hold the team labels. */
  teamA?: [string, string];
  teamB?: [string, string];
  /** Everyone in a lobby of more than two participants; participantA and participantB are then unused. */
  lobbyParticipants?: string[];
  /** Result of a lobby: the place of every participant, used instead of `result`. */
  places?: Record<string, number>;
  groupId?: string;
  status: MatchStatus;
  result?: MatchResult;
  winner?: string;
  loser?: string;
  targetMatchId?: string;
  targetSlot?: 'A' | 'B';
  loserTargetMatchId?: string;
  loserTargetSlot?: 'A' | 'B';
  sourceMatchA?: string;
  sourceMatchB?: string;
};

export type Round = {
  id: string;
  name: string;
  roundNumber: number;
  phase: TournamentPhase;
  groupId?: string;
  matches: Match[];
};

export type Standing = {
  participant: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  scoreFor: number;
  scoreAgainst: number;
  scoreDiff: number;
  buchholz?: number;
  lossesCount?: number;
  place?: number;
};

export type Placement = {
  participant: string;
  place: number;
  points?: number;
};

export type ScoringConfig = {
  win: number;
  draw: number;
  loss: number;
  bye: number;
};

export type GenericTournamentBase = BaseTournament & {
  status: TournamentStatus;
  rounds: Round[];
  standings: Standing[];
  placements?: Placement[];
  /** Manually chosen order for participants who are tied in every criterion. Missing in older data. */
  tieBreakOrder?: string[];
};

export type RoundRobinTournament = GenericTournamentBase & {
  type: TournamentTypes.ROUND_ROBIN;
  settings: {
    doubleRound: boolean;
    scoring: ScoringConfig;
  };
};

export type KnockoutTournament = GenericTournamentBase & {
  type: TournamentTypes.KNOCKOUT;
  settings: {
    useGroupStage: boolean;
    groupCount: number;
    qualifiersPerGroup: number;
    thirdPlaceMatch: boolean;
    scoring: ScoringConfig;
  };
  groups?: Record<string, string[]>;
  knockoutStarted?: boolean;
};

export type SwissTournament = GenericTournamentBase & {
  type: TournamentTypes.SWISS;
  settings: {
    roundsCount: number;
    scoring: ScoringConfig;
  };
  generatedRounds: number;
  byeParticipants: string[];
};

export type DoubleEliminationTournament = GenericTournamentBase & {
  type: TournamentTypes.DOUBLE_ELIMINATION;
  settings: {
    bracketReset: boolean;
  };
  losses: Record<string, number>;
  eliminated: string[];
};

/** Knockout tournament in which everyone who loses their first played match continues in a consolation bracket. */
export type ConsolationTournament = GenericTournamentBase & {
  type: TournamentTypes.CONSOLATION;
};

/** Two against two with changing partners; everyone collects the points of their teams for themselves. */
export type AmericanoTournament = GenericTournamentBase & {
  type: TournamentTypes.AMERICANO;
  settings: {
    roundsCount: number;
    /** Points shared out in every match; both scores add up to it. */
    pointsPerMatch: number;
  };
};

/** King of the court: winners move up one field, losers move down one; the last round decides the places. */
export type KaiserTournament = GenericTournamentBase & {
  type: TournamentTypes.KAISER;
  settings: {
    roundsCount: number;
  };
};

/** Ladder: participants challenge others above them and swap places when they win; the organizer ends it. */
export type LadderTournament = GenericTournamentBase & {
  type: TournamentTypes.LADDER;
  settings: {
    /** How many places above the challenger an opponent may be. */
    challengeRange: number;
  };
};

/** Gauntlet (stepladder): the lowest seeds start, and every winner plays the next higher seed up to seed 1. */
export type GauntletTournament = GenericTournamentBase & {
  type: TournamentTypes.GAUNTLET;
};

/** Free-for-All: lobbies of several participants play for places, which give points for a common table. */
export type FreeForAllTournament = GenericTournamentBase & {
  type: TournamentTypes.FREE_FOR_ALL;
  settings: {
    /** Largest number of participants per lobby; it is also the number of points for a first place. */
    lobbySize: number;
    roundsCount: number;
  };
};

export type GenericTournament =
  | RoundRobinTournament
  | KnockoutTournament
  | SwissTournament
  | DoubleEliminationTournament
  | ConsolationTournament
  | AmericanoTournament
  | KaiserTournament
  | LadderTournament
  | GauntletTournament
  | FreeForAllTournament;

export type TournamentSummary = {
  name: string;
  type: TournamentTypes;
  participantsCount: number;
  primaryCount: {
    label: string;
    value: number;
  };
  completedFields: number;
  totalFields: number;
  progress: number;
};
