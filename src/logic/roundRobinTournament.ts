import {
  Match,
  MatchStatus,
  Round,
  RoundRobinTournament,
  ScoringConfig,
  Standing,
  TournamentStatus,
  TournamentTypes,
} from 'types';
import { rankStandings } from 'logic/tieBreak';
import { completeMatch, createByeMatch, defaultScoring, validateScoring } from 'logic/tournamentCore';

type CreateRoundRobinTournamentInput = {
  name: string;
  participants: string[];
  doubleRound?: boolean;
  scoring?: ScoringConfig;
};

const createEmptyStanding = (participant: string): Standing => ({
  participant,
  played: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  points: 0,
  scoreFor: 0,
  scoreAgainst: 0,
  scoreDiff: 0,
});

const makeRoundId = (leg: number, roundNumber: number): string => `round-robin-leg-${leg}-round-${roundNumber}`;

const makeMatchId = (leg: number, roundNumber: number, matchNumber: number): string =>
  `round-robin-leg-${leg}-round-${roundNumber}-match-${matchNumber}`;

const rotateParticipants = (participants: Array<string | undefined>): Array<string | undefined> => {
  const [fixedParticipant, ...rotatingParticipants] = participants;
  const lastParticipant = rotatingParticipants[rotatingParticipants.length - 1];
  const remainingParticipants = rotatingParticipants.slice(0, -1);

  return [fixedParticipant, lastParticipant, ...remainingParticipants];
};

const createRound = (
  roundParticipants: Array<string | undefined>,
  roundNumber: number,
  leg: number,
  legLabel: string | undefined,
): Round => {
  const roundId = makeRoundId(leg, roundNumber);
  const reverseHomeAway = leg === 2;
  const matches: Match[] = [];

  for (let index = 0; index < roundParticipants.length / 2; index += 1) {
    const participantA = roundParticipants[index];
    const participantB = roundParticipants[roundParticipants.length - 1 - index];
    const matchNumber = index + 1;

    if (!participantA && !participantB) {
      continue;
    }

    if (!participantA || !participantB) {
      matches.push(
        createByeMatch(
          makeMatchId(leg, roundNumber, matchNumber),
          roundId,
          roundNumber,
          'round-robin',
          participantA ?? participantB ?? '',
        ),
      );
      continue;
    }

    matches.push({
      id: makeMatchId(leg, roundNumber, matchNumber),
      roundId,
      roundNumber,
      phase: 'round-robin',
      participantA: reverseHomeAway ? participantB : participantA,
      participantB: reverseHomeAway ? participantA : participantB,
      status: MatchStatus.OPEN,
    });
  }

  return {
    id: roundId,
    name: legLabel ? `Runde ${roundNumber} (${legLabel})` : `Runde ${roundNumber}`,
    roundNumber,
    phase: 'round-robin',
    matches,
  };
};

const createSchedule = (participants: string[], doubleRound: boolean): Round[] => {
  const participantsWithBye = participants.length % 2 === 0 ? [...participants] : [...participants, undefined];
  const roundsPerLeg = participantsWithBye.length - 1;
  const legs = doubleRound ? 2 : 1;
  const rounds: Round[] = [];
  let roundParticipants = participantsWithBye;

  for (let leg = 1; leg <= legs; leg += 1) {
    const legLabel = doubleRound ? (leg === 1 ? 'Hinrunde' : 'Rückrunde') : undefined;

    for (let roundIndex = 0; roundIndex < roundsPerLeg; roundIndex += 1) {
      const roundNumber = (leg - 1) * roundsPerLeg + roundIndex + 1;

      rounds.push(createRound(roundParticipants, roundNumber, leg, legLabel));
      roundParticipants = rotateParticipants(roundParticipants);
    }
  }

  return rounds;
};

const applyResultToStandings = (
  standingsByParticipant: Map<string, Standing>,
  match: Match,
  scoring: ScoringConfig,
) => {
  if (match.status !== MatchStatus.COMPLETED || !match.result || !match.participantA || !match.participantB) {
    return;
  }

  const standingA = standingsByParticipant.get(match.participantA);
  const standingB = standingsByParticipant.get(match.participantB);

  if (!standingA || !standingB) {
    return;
  }

  standingA.played += 1;
  standingB.played += 1;
  standingA.scoreFor += match.result.scoreA;
  standingA.scoreAgainst += match.result.scoreB;
  standingB.scoreFor += match.result.scoreB;
  standingB.scoreAgainst += match.result.scoreA;

  if (match.result.scoreA === match.result.scoreB) {
    standingA.draws += 1;
    standingB.draws += 1;
    standingA.points += scoring.draw;
    standingB.points += scoring.draw;
  } else if (match.result.scoreA > match.result.scoreB) {
    standingA.wins += 1;
    standingB.losses += 1;
    standingA.points += scoring.win;
    standingB.points += scoring.loss;
  } else {
    standingB.wins += 1;
    standingA.losses += 1;
    standingB.points += scoring.win;
    standingA.points += scoring.loss;
  }

  standingA.scoreDiff = standingA.scoreFor - standingA.scoreAgainst;
  standingB.scoreDiff = standingB.scoreFor - standingB.scoreAgainst;
};

const getHeadToHeadWinner = (participantA: string, participantB: string, matches: Match[]): string | undefined => {
  const directMatches = matches.filter(
    (match) =>
      match.status === MatchStatus.COMPLETED &&
      ((match.participantA === participantA && match.participantB === participantB) ||
        (match.participantA === participantB && match.participantB === participantA)),
  );

  return directMatches.length === 1 ? directMatches[0].winner : undefined;
};

/** Conclusive only if the direct wins among the tied participants give everyone a different rank. */
const resolveByHeadToHead = (participants: string[], matches: Match[]): string[] | undefined => {
  const directWins = (participant: string): number =>
    participants.filter((opponent) => getHeadToHeadWinner(participant, opponent, matches) === participant).length;
  const ordered = [...participants].sort((a, b) => directWins(b) - directWins(a));

  return ordered.every((participant, index) => directWins(participant) === participants.length - 1 - index)
    ? ordered
    : undefined;
};

const rankParticipants = (tournament: RoundRobinTournament) => {
  const standingsByParticipant = new Map(
    tournament.participants.map((participant) => [participant, createEmptyStanding(participant)]),
  );
  const matches = tournament.rounds.flatMap((round) => round.matches);

  matches.forEach((match) => applyResultToStandings(standingsByParticipant, match, tournament.settings.scoring));

  return rankStandings(Array.from(standingsByParticipant.values()), {
    compare: (standingA, standingB) =>
      standingB.points - standingA.points ||
      standingB.scoreDiff - standingA.scoreDiff ||
      standingB.scoreFor - standingA.scoreFor,
    resolveDirectly: (participants) => resolveByHeadToHead(participants, matches),
    tieBreakOrder: tournament.tieBreakOrder,
  });
};

const calculateStandings = (tournament: RoundRobinTournament): Standing[] => rankParticipants(tournament).standings;

const ensureEnoughParticipants = (participants: string[]): void => {
  if (participants.length < 2) {
    throw new Error('A round robin tournament needs at least two participants.');
  }
};

export const createRoundRobinTournament = (input: CreateRoundRobinTournamentInput): RoundRobinTournament => {
  ensureEnoughParticipants(input.participants);
  validateScoring(input.scoring ?? defaultScoring);

  const tournament: RoundRobinTournament = {
    name: input.name,
    participants: [...input.participants],
    type: TournamentTypes.ROUND_ROBIN,
    status: TournamentStatus.DRAFT,
    rounds: [],
    standings: input.participants.map(createEmptyStanding),
    placements: [],
    settings: {
      doubleRound: input.doubleRound ?? false,
      scoring: input.scoring ?? defaultScoring,
    },
  };

  return {
    ...tournament,
    standings: calculateStandings(tournament),
  };
};

export const isRoundRobinComplete = (tournament: RoundRobinTournament): boolean => {
  const realMatches = tournament.rounds
    .flatMap((round) => round.matches)
    .filter((match) => match.status !== MatchStatus.BYE);

  return realMatches.length > 0 && realMatches.every((match) => match.status === MatchStatus.COMPLETED);
};

export const startRoundRobinTournament = (tournament: RoundRobinTournament): RoundRobinTournament => {
  ensureEnoughParticipants(tournament.participants);

  const rounds =
    tournament.rounds.length > 0
      ? tournament.rounds
      : createSchedule(tournament.participants, tournament.settings.doubleRound);
  const nextTournament = {
    ...tournament,
    status: TournamentStatus.RUNNING,
    rounds,
  };

  return {
    ...nextTournament,
    standings: calculateStandings(nextTournament),
    status: isRoundRobinComplete(nextTournament) ? TournamentStatus.COMPLETED : TournamentStatus.RUNNING,
  };
};

export const updateRoundRobinMatchResult = (
  tournament: RoundRobinTournament,
  matchId: string,
  scoreA: number,
  scoreB: number,
): RoundRobinTournament => {
  let foundMatch = false;
  const rounds = tournament.rounds.map((round) => ({
    ...round,
    matches: round.matches.map((match) => {
      if (match.id !== matchId) {
        return match;
      }

      if (match.status === MatchStatus.BYE) {
        throw new Error('Bye matches cannot receive a result.');
      }

      foundMatch = true;
      return completeMatch(match, { scoreA, scoreB }, { allowDraw: true });
    }),
  }));

  if (!foundMatch) {
    throw new Error(`Match "${matchId}" was not found.`);
  }

  const nextTournament = {
    ...tournament,
    rounds,
  };

  return {
    ...nextTournament,
    standings: calculateStandings(nextTournament),
    status: isRoundRobinComplete(nextTournament) ? TournamentStatus.COMPLETED : TournamentStatus.RUNNING,
  };
};

export const getRoundRobinStandings = (tournament: RoundRobinTournament): Standing[] => calculateStandings(tournament);

/** Ties that need a manual decision; the direct comparison did not settle them. */
export const getRoundRobinTies = (tournament: RoundRobinTournament): string[][] => rankParticipants(tournament).ties;
