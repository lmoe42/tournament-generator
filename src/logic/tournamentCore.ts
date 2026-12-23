import {
  AmericanoTournament,
  ChristmasTournament,
  ConsolationTournament,
  DoubleEliminationTournament,
  FreeForAllTournament,
  GauntletTournament,
  GenericTournament,
  KaiserTournament,
  KnockoutTournament,
  LadderTournament,
  Match,
  MatchResult,
  MatchStatus,
  Round,
  RoundRobinTournament,
  ScoringConfig,
  SwissTournament,
  Tournament,
  TournamentPhase,
  TournamentStatus,
  TournamentTypes,
} from 'types';

export const defaultScoring: ScoringConfig = {
  win: 3,
  draw: 1,
  loss: 0,
  bye: 3,
};

/** With one round less than participants, 4 or 8 participants play with everyone exactly once. */
export const getDefaultAmericanoSettings = (participantsCount: number): AmericanoTournament['settings'] => ({
  roundsCount: Math.min(Math.max(participantsCount, 4) - 1, 15),
  pointsPerMatch: 24,
});

export const DEFAULT_KAISER_ROUNDS = 5;

export const DEFAULT_LADDER_CHALLENGE_RANGE = 2;

export const DEFAULT_FREE_FOR_ALL_SETTINGS: FreeForAllTournament['settings'] = { lobbySize: 4, roundsCount: 3 };

type CompleteMatchOptions = {
  allowDraw: boolean;
};

export const createByeMatch = (
  id: string,
  roundId: string,
  roundNumber: number,
  phase: TournamentPhase,
  participant: string,
  groupId?: string,
): Match => ({
  id,
  roundId,
  roundNumber,
  phase,
  groupId,
  participantA: participant,
  participantB: undefined,
  winner: participant,
  loser: undefined,
  status: MatchStatus.BYE,
});

export const completeMatch = (match: Match, result: MatchResult, options: CompleteMatchOptions): Match => {
  if (!match.participantA || !match.participantB) {
    throw new Error('A match needs two participants before a result can be entered.');
  }

  if (result.scoreA < 0 || result.scoreB < 0) {
    throw new Error('Scores cannot be negative.');
  }

  if (result.scoreA === result.scoreB) {
    if (!options.allowDraw) {
      throw new Error('Draws are not allowed for this tournament type.');
    }

    return {
      ...match,
      result: { ...result, isDraw: true },
      winner: undefined,
      loser: undefined,
      status: MatchStatus.COMPLETED,
    };
  }

  const participantAWon = result.scoreA > result.scoreB;

  return {
    ...match,
    result: { ...result, isDraw: false },
    winner: participantAWon ? match.participantA : match.participantB,
    loser: participantAWon ? match.participantB : match.participantA,
    status: MatchStatus.COMPLETED,
  };
};

/** Fisher-Yates shuffle for a random seeding. */
export const shuffleParticipants = (participants: string[], random: () => number = Math.random): string[] => {
  const shuffled = [...participants];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const otherIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[otherIndex]] = [shuffled[otherIndex], shuffled[index]];
  }

  return shuffled;
};

export const validateScoring = ({ win, draw, loss, bye }: ScoringConfig): void => {
  if ([win, draw, loss, bye].some((points) => !Number.isFinite(points) || points < 0)) {
    throw new Error('Points must be zero or more.');
  }

  if (win <= loss || draw > win || draw < loss) {
    throw new Error('A win must give more points than a loss, and a draw must lie between them.');
  }
};

/** Removes all pairings and results. Participants and settings stay, so the tournament can be edited and restarted. */
export const resetToDraft = <T extends GenericTournament>(tournament: T): T => {
  const draft = {
    ...tournament,
    status: TournamentStatus.DRAFT,
    rounds: [],
    standings: [],
    placements: [],
    tieBreakOrder: undefined,
  };

  switch (draft.type) {
    case TournamentTypes.KNOCKOUT:
      return { ...draft, groups: {}, knockoutStarted: false };
    case TournamentTypes.SWISS:
      return { ...draft, generatedRounds: 0, byeParticipants: [] };
    case TournamentTypes.DOUBLE_ELIMINATION:
      return {
        ...draft,
        losses: Object.fromEntries(draft.participants.map((participant) => [participant, 0])),
        eliminated: [],
      };
    default:
      return draft;
  }
};

/** Counts the entered results of `before` that are gone in `after`, e.g. because a correction changed the pairings. */
export const countDiscardedResults = (before: { rounds: Round[] }, after: { rounds: Round[] }): number => {
  const getCompletedIds = (rounds: Round[]): string[] =>
    rounds
      .flatMap((round) => round.matches)
      .filter(
        (match) => match.status === MatchStatus.COMPLETED && (match.result !== undefined || match.places !== undefined),
      )
      .map((match) => match.id);
  const remainingIds = new Set(getCompletedIds(after.rounds));

  return getCompletedIds(before.rounds).filter((id) => !remainingIds.has(id)).length;
};

const normalizeRoundRobin = (tournament: Partial<RoundRobinTournament> & { name: string }): RoundRobinTournament => ({
  name: tournament.name,
  participants: tournament.participants ?? [],
  type: TournamentTypes.ROUND_ROBIN,
  status: tournament.status ?? TournamentStatus.DRAFT,
  rounds: tournament.rounds ?? [],
  standings: tournament.standings ?? [],
  placements: tournament.placements ?? [],
  tieBreakOrder: tournament.tieBreakOrder,
  settings: {
    doubleRound: tournament.settings?.doubleRound ?? false,
    scoring: tournament.settings?.scoring ?? defaultScoring,
  },
});

const normalizeKnockout = (tournament: Partial<KnockoutTournament> & { name: string }): KnockoutTournament => ({
  name: tournament.name,
  participants: tournament.participants ?? [],
  type: TournamentTypes.KNOCKOUT,
  status: tournament.status ?? TournamentStatus.DRAFT,
  rounds: tournament.rounds ?? [],
  standings: tournament.standings ?? [],
  placements: tournament.placements ?? [],
  tieBreakOrder: tournament.tieBreakOrder,
  settings: {
    useGroupStage: tournament.settings?.useGroupStage ?? false,
    groupCount: tournament.settings?.groupCount ?? 2,
    qualifiersPerGroup: tournament.settings?.qualifiersPerGroup ?? 1,
    thirdPlaceMatch: tournament.settings?.thirdPlaceMatch ?? false,
    scoring: tournament.settings?.scoring ?? defaultScoring,
  },
  groups: tournament.groups ?? {},
  knockoutStarted: tournament.knockoutStarted ?? false,
});

const normalizeSwiss = (tournament: Partial<SwissTournament> & { name: string }): SwissTournament => ({
  name: tournament.name,
  participants: tournament.participants ?? [],
  type: TournamentTypes.SWISS,
  status: tournament.status ?? TournamentStatus.DRAFT,
  rounds: tournament.rounds ?? [],
  standings: tournament.standings ?? [],
  placements: tournament.placements ?? [],
  tieBreakOrder: tournament.tieBreakOrder,
  settings: {
    roundsCount:
      tournament.settings?.roundsCount ?? Math.max(1, Math.ceil(Math.log2(tournament.participants?.length ?? 2))),
    scoring: tournament.settings?.scoring ?? defaultScoring,
  },
  generatedRounds: tournament.generatedRounds ?? tournament.rounds?.length ?? 0,
  byeParticipants: tournament.byeParticipants ?? [],
});

const normalizeDoubleElimination = (
  tournament: Partial<DoubleEliminationTournament> & { name: string },
): DoubleEliminationTournament => ({
  name: tournament.name,
  participants: tournament.participants ?? [],
  type: TournamentTypes.DOUBLE_ELIMINATION,
  status: tournament.status ?? TournamentStatus.DRAFT,
  rounds: tournament.rounds ?? [],
  standings: tournament.standings ?? [],
  placements: tournament.placements ?? [],
  settings: {
    bracketReset: tournament.settings?.bracketReset ?? true,
  },
  losses: tournament.losses ?? {},
  eliminated: tournament.eliminated ?? [],
});

const normalizeConsolation = (
  tournament: Partial<ConsolationTournament> & { name: string },
): ConsolationTournament => ({
  name: tournament.name,
  participants: tournament.participants ?? [],
  type: TournamentTypes.CONSOLATION,
  status: tournament.status ?? TournamentStatus.DRAFT,
  rounds: tournament.rounds ?? [],
  standings: tournament.standings ?? [],
  placements: tournament.placements ?? [],
});

const normalizeAmericano = (tournament: Partial<AmericanoTournament> & { name: string }): AmericanoTournament => ({
  name: tournament.name,
  participants: tournament.participants ?? [],
  type: TournamentTypes.AMERICANO,
  status: tournament.status ?? TournamentStatus.DRAFT,
  rounds: tournament.rounds ?? [],
  standings: tournament.standings ?? [],
  placements: tournament.placements ?? [],
  tieBreakOrder: tournament.tieBreakOrder,
  settings: { ...getDefaultAmericanoSettings(tournament.participants?.length ?? 0), ...tournament.settings },
});

const normalizeKaiser = (tournament: Partial<KaiserTournament> & { name: string }): KaiserTournament => ({
  name: tournament.name,
  participants: tournament.participants ?? [],
  type: TournamentTypes.KAISER,
  status: tournament.status ?? TournamentStatus.DRAFT,
  rounds: tournament.rounds ?? [],
  standings: tournament.standings ?? [],
  placements: tournament.placements ?? [],
  settings: { roundsCount: tournament.settings?.roundsCount ?? DEFAULT_KAISER_ROUNDS },
});

const normalizeLadder = (tournament: Partial<LadderTournament> & { name: string }): LadderTournament => ({
  name: tournament.name,
  participants: tournament.participants ?? [],
  type: TournamentTypes.LADDER,
  status: tournament.status ?? TournamentStatus.DRAFT,
  rounds: tournament.rounds ?? [],
  standings: tournament.standings ?? [],
  placements: tournament.placements ?? [],
  settings: { challengeRange: tournament.settings?.challengeRange ?? DEFAULT_LADDER_CHALLENGE_RANGE },
});

const normalizeGauntlet = (tournament: Partial<GauntletTournament> & { name: string }): GauntletTournament => ({
  name: tournament.name,
  participants: tournament.participants ?? [],
  type: TournamentTypes.GAUNTLET,
  status: tournament.status ?? TournamentStatus.DRAFT,
  rounds: tournament.rounds ?? [],
  standings: tournament.standings ?? [],
  placements: tournament.placements ?? [],
});

const normalizeFreeForAll = (tournament: Partial<FreeForAllTournament> & { name: string }): FreeForAllTournament => ({
  name: tournament.name,
  participants: tournament.participants ?? [],
  type: TournamentTypes.FREE_FOR_ALL,
  status: tournament.status ?? TournamentStatus.DRAFT,
  rounds: tournament.rounds ?? [],
  standings: tournament.standings ?? [],
  placements: tournament.placements ?? [],
  tieBreakOrder: tournament.tieBreakOrder,
  settings: { ...DEFAULT_FREE_FOR_ALL_SETTINGS, ...tournament.settings },
});

const normalizeChristmas = (tournament: Partial<ChristmasTournament> & { name: string }): ChristmasTournament => ({
  ...tournament,
  name: tournament.name,
  participants: tournament.participants ?? [],
  type: TournamentTypes.CHRISTMAS,
  status: tournament.status ?? TournamentStatus.DRAFT,
  settings: {
    thirdPlaceMatch: tournament.settings?.thirdPlaceMatch ?? false,
    knockoutSize: tournament.settings?.knockoutSize ?? 8,
    knockoutSizeChosen: tournament.settings?.knockoutSizeChosen ?? false,
  },
  pots: { A: tournament.pots?.A ?? [], B: tournament.pots?.B ?? [] },
  preliminaryRounds: tournament.preliminaryRounds ?? [],
  knockoutRounds: tournament.knockoutRounds ?? [],
  lots: tournament.lots ?? {},
  placements: tournament.placements ?? [],
});

export const normalizeTournament = (
  tournament: Tournament | (Partial<Tournament> & { name: string; type: TournamentTypes }),
): Tournament => {
  switch (tournament.type) {
    case TournamentTypes.ROUND_ROBIN:
      return normalizeRoundRobin(tournament as Partial<RoundRobinTournament> & { name: string });
    case TournamentTypes.KNOCKOUT:
      return normalizeKnockout(tournament as Partial<KnockoutTournament> & { name: string });
    case TournamentTypes.SWISS:
      return normalizeSwiss(tournament as Partial<SwissTournament> & { name: string });
    case TournamentTypes.DOUBLE_ELIMINATION:
      return normalizeDoubleElimination(tournament as Partial<DoubleEliminationTournament> & { name: string });
    case TournamentTypes.CONSOLATION:
      return normalizeConsolation(tournament as Partial<ConsolationTournament> & { name: string });
    case TournamentTypes.AMERICANO:
      return normalizeAmericano(tournament as Partial<AmericanoTournament> & { name: string });
    case TournamentTypes.KAISER:
      return normalizeKaiser(tournament as Partial<KaiserTournament> & { name: string });
    case TournamentTypes.LADDER:
      return normalizeLadder(tournament as Partial<LadderTournament> & { name: string });
    case TournamentTypes.GAUNTLET:
      return normalizeGauntlet(tournament as Partial<GauntletTournament> & { name: string });
    case TournamentTypes.FREE_FOR_ALL:
      return normalizeFreeForAll(tournament as Partial<FreeForAllTournament> & { name: string });
    case TournamentTypes.CHRISTMAS:
      return normalizeChristmas(tournament as Partial<ChristmasTournament> & { name: string });
    case TournamentTypes.STRONGMAN:
    default:
      return {
        ...tournament,
        participants: tournament.participants ?? [],
        type: TournamentTypes.STRONGMAN,
        status: tournament.status ?? TournamentStatus.DRAFT,
      } as Tournament;
  }
};
