import {
  Match,
  MatchStatus,
  Round,
  ScoringConfig,
  Standing,
  SwissTournament,
  TournamentStatus,
  TournamentTypes,
} from 'types';
import { Pairing, pairByStandings } from 'logic/swissPairing';
import { rankStandings } from 'logic/tieBreak';
import { completeMatch, createByeMatch, defaultScoring, validateScoring } from 'logic/tournamentCore';

type CreateSwissTournamentInput = {
  name: string;
  participants: string[];
  roundsCount?: number;
  scoring?: ScoringConfig;
};

const SWISS_PHASE = 'swiss';

export const recommendSwissRounds = (participantsCount: number): number => {
  if (!Number.isFinite(participantsCount) || participantsCount <= 0) {
    throw new Error('Participant count must be positive.');
  }

  return Math.max(2, Math.ceil(Math.log2(participantsCount)));
};

/** Hints for the organizer; none of them prevents the tournament from starting. */
export const getSwissWarnings = (participantsCount: number, roundsCount: number): string[] => {
  if (participantsCount < 2) {
    return [];
  }

  const warnings: string[] = [];
  // With an odd number, one participant sits out per round, so a full schedule takes one round more.
  const maxRoundsWithoutRepeats = participantsCount % 2 === 0 ? participantsCount - 1 : participantsCount;

  if (participantsCount < 4) {
    warnings.push('Für das Schweizer System werden mindestens 4 Teilnehmer empfohlen.');
  }

  if (roundsCount > maxRoundsWithoutRepeats) {
    warnings.push(
      `Bei ${participantsCount} Teilnehmern sind ab Runde ${
        maxRoundsWithoutRepeats + 1
      } wiederholte Paarungen unvermeidbar.`,
    );
  }

  return warnings;
};

const ensureEnoughParticipants = (participants: string[]): void => {
  if (participants.length < 2) {
    throw new Error('A Swiss tournament needs at least two participants.');
  }
};

export const createSwissTournament = (input: CreateSwissTournamentInput): SwissTournament => {
  ensureEnoughParticipants(input.participants);
  validateScoring(input.scoring ?? defaultScoring);

  const roundsCount =
    input.roundsCount === undefined ? recommendSwissRounds(input.participants.length) : input.roundsCount;

  if (!Number.isInteger(roundsCount) || roundsCount < 2) {
    throw new Error('A Swiss tournament needs at least two rounds.');
  }

  return withStandings({
    name: input.name,
    participants: [...input.participants],
    type: TournamentTypes.SWISS,
    status: TournamentStatus.DRAFT,
    rounds: [],
    standings: [],
    placements: [],
    settings: {
      roundsCount,
      scoring: input.scoring ?? defaultScoring,
    },
    generatedRounds: 0,
    byeParticipants: [],
  });
};

export const startSwissTournament = (tournament: SwissTournament): SwissTournament => {
  ensureEnoughParticipants(tournament.participants);

  if (tournament.rounds.length > 0) {
    return withStatus(withStandings({ ...tournament, status: TournamentStatus.RUNNING }));
  }

  return appendRound({
    ...tournament,
    status: TournamentStatus.RUNNING,
  });
};

export const generateNextSwissRound = (tournament: SwissTournament): SwissTournament => {
  if (tournament.generatedRounds >= tournament.settings.roundsCount) {
    return withStatus(withStandings(tournament));
  }

  if (tournament.rounds.length === 0) {
    return startSwissTournament(tournament);
  }

  const latestRound = tournament.rounds[tournament.rounds.length - 1];

  if (!isRoundComplete(latestRound)) {
    throw new Error('Current Swiss round must be completed before generating the next round.');
  }

  return appendRound(tournament);
};

export const updateSwissMatchResult = (
  tournament: SwissTournament,
  matchId: string,
  scoreA: number,
  scoreB: number,
): SwissTournament => {
  const matchToUpdate = tournament.rounds.flatMap((round) => round.matches).find((match) => match.id === matchId);

  if (!matchToUpdate) {
    throw new Error('Swiss match not found.');
  }

  if (matchToUpdate.status === MatchStatus.BYE) {
    throw new Error('A bye match cannot be updated.');
  }

  const updatedMatch = completeMatch(matchToUpdate, { scoreA, scoreB }, { allowDraw: true });
  const { result: previousResult } = matchToUpdate;

  if (previousResult?.scoreA === scoreA && previousResult.scoreB === scoreB) {
    return tournament;
  }

  // Later rounds were paired from the old standings, so they no longer fit once an earlier result changes.
  const updatedRounds = tournament.rounds
    .filter((round) => round.roundNumber <= matchToUpdate.roundNumber)
    .map((round) => ({
      ...round,
      matches: round.matches.map((match) => (match.id === matchId ? updatedMatch : match)),
    }));

  return withStatus(
    withStandings({
      ...tournament,
      rounds: updatedRounds,
      generatedRounds: updatedRounds.length,
      byeParticipants: getByeParticipants(updatedRounds),
    }),
  );
};

const getByeParticipants = (rounds: Round[]): string[] =>
  rounds
    .flatMap((round) => round.matches)
    .flatMap((match) => (match.status === MatchStatus.BYE && match.participantA ? [match.participantA] : []));

export const getSwissStandings = (tournament: SwissTournament): Standing[] => rankParticipants(tournament).standings;

/** Ties that need a manual decision. */
export const getSwissTies = (tournament: SwissTournament): string[][] => rankParticipants(tournament).ties;

const rankParticipants = (tournament: SwissTournament) => {
  const standingsByParticipant = new Map<string, Standing>(
    tournament.participants.map((participant) => [
      participant,
      {
        participant,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        points: 0,
        scoreFor: 0,
        scoreAgainst: 0,
        scoreDiff: 0,
        buchholz: 0,
      },
    ]),
  );

  for (const match of tournament.rounds.flatMap((round) => round.matches)) {
    if (match.status === MatchStatus.BYE && match.participantA) {
      const standing = standingsByParticipant.get(match.participantA);

      if (standing) {
        standing.played += 1;
        standing.wins += 1;
        standing.points += tournament.settings.scoring.bye;
      }
    }

    if (match.status !== MatchStatus.COMPLETED || !match.participantA || !match.participantB || !match.result) {
      continue;
    }

    const participantAStanding = standingsByParticipant.get(match.participantA);
    const participantBStanding = standingsByParticipant.get(match.participantB);

    if (!participantAStanding || !participantBStanding) {
      continue;
    }

    applyCompletedMatch(participantAStanding, match.result.scoreA, match.result.scoreB, tournament.settings.scoring);
    applyCompletedMatch(participantBStanding, match.result.scoreB, match.result.scoreA, tournament.settings.scoring);
  }

  for (const standing of standingsByParticipant.values()) {
    standing.scoreDiff = standing.scoreFor - standing.scoreAgainst;
  }

  for (const match of tournament.rounds.flatMap((round) => round.matches)) {
    if (match.status !== MatchStatus.COMPLETED || !match.participantA || !match.participantB) {
      continue;
    }

    const participantAStanding = standingsByParticipant.get(match.participantA);
    const participantBStanding = standingsByParticipant.get(match.participantB);

    if (!participantAStanding || !participantBStanding) {
      continue;
    }

    participantAStanding.buchholz = (participantAStanding.buchholz ?? 0) + participantBStanding.points;
    participantBStanding.buchholz = (participantBStanding.buchholz ?? 0) + participantAStanding.points;
  }

  return rankStandings(Array.from(standingsByParticipant.values()), {
    compare: compareSwissStandings,
    tieBreakOrder: tournament.tieBreakOrder,
  });
};

export const isSwissComplete = (tournament: SwissTournament): boolean =>
  tournament.generatedRounds >= tournament.settings.roundsCount &&
  tournament.rounds.length >= tournament.settings.roundsCount &&
  tournament.rounds
    .flatMap((round) => round.matches)
    .filter((match) => match.status !== MatchStatus.BYE)
    .every((match) => match.status === MatchStatus.COMPLETED);

const appendRound = (tournament: SwissTournament): SwissTournament => {
  const roundNumber = tournament.generatedRounds + 1;
  const round = createSwissRound(tournament, roundNumber);
  const rounds = [...tournament.rounds, round];

  return withStatus(
    withStandings({
      ...tournament,
      rounds,
      generatedRounds: roundNumber,
      byeParticipants: getByeParticipants(rounds),
    }),
  );
};

const createSwissRound = (tournament: SwissTournament, roundNumber: number): Round => {
  const roundId = `swiss-round-${roundNumber}`;
  const { participants, byeParticipant } = getParticipantsForPairing(tournament, roundNumber);
  const pairings =
    roundNumber === 1 ? createSeededPairings(participants) : createSwissPairings(tournament, participants);
  const matches = pairings.map(([participantA, participantB], index) =>
    createOpenMatch(`swiss-r${roundNumber}-m${index + 1}`, roundId, roundNumber, participantA, participantB),
  );

  if (byeParticipant) {
    matches.push(createByeMatch(`swiss-r${roundNumber}-bye`, roundId, roundNumber, SWISS_PHASE, byeParticipant));
  }

  return {
    id: roundId,
    name: `Runde ${roundNumber}`,
    roundNumber,
    phase: SWISS_PHASE,
    matches,
  };
};

const getParticipantsForPairing = (
  tournament: SwissTournament,
  roundNumber: number,
): { participants: string[]; byeParticipant?: string } => {
  if (tournament.participants.length % 2 === 0) {
    return {
      participants:
        roundNumber === 1
          ? [...tournament.participants]
          : getSwissStandings(tournament).map((standing) => standing.participant),
    };
  }

  if (roundNumber === 1) {
    const participants = [...tournament.participants];
    const byeParticipant = participants.pop();

    return { participants, byeParticipant };
  }

  const standings = getSwissStandings(tournament);
  // Read from the rounds, because older versions kept byes of discarded rounds in `byeParticipants`.
  const previousByes = getByeParticipants(tournament.rounds);
  const byeParticipant =
    [...standings].reverse().find((standing) => !previousByes.includes(standing.participant))?.participant ??
    standings[standings.length - 1]?.participant;

  return {
    participants: standings
      .map((standing) => standing.participant)
      .filter((participant) => participant !== byeParticipant),
    byeParticipant,
  };
};

const createSeededPairings = (participants: string[]): Pairing[] => {
  const pairings: Pairing[] = [];

  for (let index = 0; index < participants.length; index += 2) {
    const participantA = participants[index];
    const participantB = participants[index + 1];

    if (participantA && participantB) {
      pairings.push([participantA, participantB]);
    }
  }

  return pairings;
};

const createSwissPairings = (tournament: SwissTournament, participants: string[]): Pairing[] => {
  const existingPairKeys = new Set(
    tournament.rounds
      .flatMap((round) => round.matches)
      .filter((match) => match.participantA && match.participantB)
      .map(pairKey),
  );

  return pairByStandings(participants, (participantA, participantB) =>
    existingPairKeys.has(pairKeyFromParticipants(participantA, participantB)),
  );
};

const createOpenMatch = (
  id: string,
  roundId: string,
  roundNumber: number,
  participantA: string,
  participantB: string,
): Match => ({
  id,
  roundId,
  roundNumber,
  phase: SWISS_PHASE,
  participantA,
  participantB,
  status: MatchStatus.OPEN,
});

const applyCompletedMatch = (
  standing: Standing,
  ownScore: number,
  opponentScore: number,
  scoring: ScoringConfig,
): void => {
  standing.played += 1;
  standing.scoreFor += ownScore;
  standing.scoreAgainst += opponentScore;

  if (ownScore > opponentScore) {
    standing.wins += 1;
    standing.points += scoring.win;
    return;
  }

  if (ownScore < opponentScore) {
    standing.losses += 1;
    standing.points += scoring.loss;
    return;
  }

  standing.draws += 1;
  standing.points += scoring.draw;
};

const compareSwissStandings = (standingA: Standing, standingB: Standing): number =>
  standingB.points - standingA.points ||
  (standingB.buchholz ?? 0) - (standingA.buchholz ?? 0) ||
  standingB.scoreDiff - standingA.scoreDiff ||
  standingB.scoreFor - standingA.scoreFor;

const withStandings = (tournament: SwissTournament): SwissTournament => ({
  ...tournament,
  standings: getSwissStandings(tournament),
});

const withStatus = (tournament: SwissTournament): SwissTournament => ({
  ...tournament,
  status: isSwissComplete(tournament)
    ? TournamentStatus.COMPLETED
    : tournament.rounds.length > 0
    ? TournamentStatus.RUNNING
    : TournamentStatus.DRAFT,
});

const isRoundComplete = (round: Round): boolean =>
  round.matches
    .filter((match) => match.status !== MatchStatus.BYE)
    .every((match) => match.status === MatchStatus.COMPLETED);

const pairKey = (match: Match): string => pairKeyFromParticipants(match.participantA ?? '', match.participantB ?? '');

const pairKeyFromParticipants = (participantA: string, participantB: string): string =>
  [participantA, participantB].sort().join(' vs ');
