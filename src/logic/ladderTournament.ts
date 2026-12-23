import { DEFAULT_LADDER_CHALLENGE_RANGE, completeMatch } from 'logic/tournamentCore';
import { LadderTournament, Match, MatchStatus, TournamentStatus, TournamentTypes } from 'types';

type CreateLadderTournamentInput = {
  name: string;
  participants: string[];
  challengeRange?: number;
};

export type LadderChallenge = {
  challenger: string;
  opponent: string;
  challengerScore: number;
  opponentScore: number;
};

const PHASE = 'ladder';
const ROUND_ID = 'ladder-challenges';
const MIN_PARTICIPANTS = 2;

const ensureEnoughParticipants = (participants: string[]): void => {
  if (new Set(participants).size < MIN_PARTICIPANTS) {
    throw new Error(`Ein Leiterturnier braucht mindestens ${MIN_PARTICIPANTS} Teilnehmer.`);
  }
};

const ensureRunning = (tournament: LadderTournament): void => {
  if (tournament.status !== TournamentStatus.RUNNING) {
    throw new Error('Das Leiterturnier läuft nicht.');
  }
};

const getMatches = (tournament: LadderTournament): Match[] => tournament.rounds.flatMap((round) => round.matches);

/** All challenges are kept in a single round, in the order played. */
const withMatches = (tournament: LadderTournament, matches: Match[]): LadderTournament => ({
  ...tournament,
  rounds: [{ id: ROUND_ID, name: 'Herausforderungen', roundNumber: 1, phase: PHASE, matches }],
});

export const createLadderTournament = ({
  name,
  participants,
  challengeRange = DEFAULT_LADDER_CHALLENGE_RANGE,
}: CreateLadderTournamentInput): LadderTournament => {
  ensureEnoughParticipants(participants);

  if (!Number.isInteger(challengeRange) || challengeRange < 1) {
    throw new Error('Der maximale Platzabstand muss eine ganze Zahl ab 1 sein.');
  }

  return {
    name,
    participants: [...participants],
    type: TournamentTypes.LADDER,
    status: TournamentStatus.DRAFT,
    rounds: [],
    standings: [],
    placements: [],
    settings: { challengeRange },
  };
};

export const startLadderTournament = (tournament: LadderTournament): LadderTournament => {
  ensureEnoughParticipants(tournament.participants);

  return withMatches({ ...tournament, placements: [], status: TournamentStatus.RUNNING }, []);
};

/** Current ranking, top first. It is derived from the seeding and the challenges, so undoing needs no stored history. */
export const getLadderRanking = (tournament: LadderTournament): string[] =>
  getMatches(tournament).reduce(
    (ranking, { participantA: challenger, participantB: opponent, winner }) => {
      if (challenger === undefined || opponent === undefined || winner !== challenger) {
        return ranking;
      }

      const challengerIndex = ranking.indexOf(challenger);
      const opponentIndex = ranking.indexOf(opponent);
      ranking[challengerIndex] = opponent;
      ranking[opponentIndex] = challenger;
      return ranking;
    },
    [...tournament.participants],
  );

/** Everyone the challenger may challenge now, top first. */
export const getLadderOpponents = (tournament: LadderTournament, challenger: string): string[] => {
  const ranking = getLadderRanking(tournament);
  const index = ranking.indexOf(challenger);

  return index < 0 ? [] : ranking.slice(Math.max(index - tournament.settings.challengeRange, 0), index);
};

export const getLadderChallenges = (tournament: LadderTournament): LadderChallenge[] =>
  getMatches(tournament).map(({ participantA, participantB, result }) => ({
    challenger: participantA ?? '',
    opponent: participantB ?? '',
    challengerScore: result?.scoreA ?? 0,
    opponentScore: result?.scoreB ?? 0,
  }));

export const recordLadderChallenge = (
  tournament: LadderTournament,
  challenger: string,
  opponent: string,
  challengerScore: number,
  opponentScore: number,
): LadderTournament => {
  ensureRunning(tournament);

  if (!getLadderOpponents(tournament, challenger).includes(opponent)) {
    throw new Error(
      `Herausgefordert werden darf nur, wer höchstens ${tournament.settings.challengeRange} Plätze weiter oben steht.`,
    );
  }

  if (![challengerScore, opponentScore].every((score) => Number.isFinite(score) && score >= 0)) {
    throw new Error('Punkte dürfen nicht negativ sein.');
  }

  if (challengerScore === opponentScore) {
    throw new Error('Ein Unentschieden ist im Leiterturnier nicht möglich.');
  }

  const matches = getMatches(tournament);
  const match = completeMatch(
    {
      id: `ladder-challenge-${matches.length + 1}`,
      roundId: ROUND_ID,
      roundNumber: 1,
      phase: PHASE,
      participantA: challenger,
      participantB: opponent,
      status: MatchStatus.OPEN,
    },
    { scoreA: challengerScore, scoreB: opponentScore },
    { allowDraw: false },
  );

  return withMatches(tournament, [...matches, match]);
};

/** Only the latest challenge can be undone, because later ones depend on the ranking it created. */
export const undoLadderChallenge = (tournament: LadderTournament): LadderTournament => {
  ensureRunning(tournament);
  const matches = getMatches(tournament);

  if (matches.length === 0) {
    throw new Error('Es gibt keine Herausforderung, die rückgängig gemacht werden kann.');
  }

  return withMatches(tournament, matches.slice(0, -1));
};

export const finishLadderTournament = (tournament: LadderTournament): LadderTournament => {
  ensureRunning(tournament);

  if (getMatches(tournament).length === 0) {
    throw new Error('Das Turnier kann erst nach der ersten Herausforderung beendet werden.');
  }

  return {
    ...tournament,
    placements: getLadderRanking(tournament).map((participant, index) => ({ participant, place: index + 1 })),
    status: TournamentStatus.COMPLETED,
  };
};
