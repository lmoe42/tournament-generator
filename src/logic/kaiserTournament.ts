import { DEFAULT_KAISER_ROUNDS, completeMatch } from 'logic/tournamentCore';
import { KaiserTournament, Match, MatchStatus, Placement, Round, TournamentStatus, TournamentTypes } from 'types';

type CreateKaiserTournamentInput = {
  name: string;
  participants: string[];
  roundsCount?: number;
};

const PHASE = 'kaiser';
const MIN_PARTICIPANTS = 4;

const ensureEnoughParticipants = (participants: string[]): void => {
  if (new Set(participants).size < MIN_PARTICIPANTS) {
    throw new Error(`Ein Kaiserturnier braucht mindestens ${MIN_PARTICIPANTS} Teilnehmer.`);
  }
};

const isRoundComplete = (round: Round): boolean =>
  round.matches.every((match) => match.status === MatchStatus.COMPLETED);

/** Pairs neighbours of the line-up: the first two play on field 1, the next two on field 2 and so on. */
const createRound = (lineUp: string[], roundNumber: number): Round => {
  const roundId = `kaiser-round-${roundNumber}`;

  return {
    id: roundId,
    name: `Runde ${roundNumber}`,
    roundNumber,
    phase: PHASE,
    matches: Array.from(
      { length: Math.floor(lineUp.length / 2) },
      (_, index): Match => ({
        id: `${roundId}-match-${index + 1}`,
        roundId,
        roundNumber,
        phase: PHASE,
        participantA: lineUp[index * 2],
        participantB: lineUp[index * 2 + 1],
        status: MatchStatus.OPEN,
      }),
    ),
  };
};

/** With an odd number of participants, one of them has no match in the round. */
export const getKaiserWaitingParticipant = (tournament: KaiserTournament, round: Round): string | undefined => {
  const playing = new Set(round.matches.flatMap((match) => [match.participantA, match.participantB]));

  return tournament.participants.find((participant) => !playing.has(participant));
};

/** Winner and loser of every field from the top down, followed by the waiting participant. */
const getRanking = (tournament: KaiserTournament, round: Round): string[] =>
  [
    ...round.matches.flatMap((match) => [match.winner, match.loser]),
    getKaiserWaitingParticipant(tournament, round),
  ].filter((participant): participant is string => participant !== undefined);

const withStatus = (tournament: KaiserTournament): KaiserTournament => {
  const { rounds, settings } = tournament;
  const lastRound = rounds[rounds.length - 1];
  const isComplete = rounds.length >= settings.roundsCount && isRoundComplete(lastRound);
  const placements: Placement[] = isComplete
    ? getRanking(tournament, lastRound).map((participant, index) => ({ participant, place: index + 1 }))
    : [];

  return {
    ...tournament,
    placements,
    status: isComplete ? TournamentStatus.COMPLETED : TournamentStatus.RUNNING,
  };
};

export const createKaiserTournament = ({
  name,
  participants,
  roundsCount = DEFAULT_KAISER_ROUNDS,
}: CreateKaiserTournamentInput): KaiserTournament => {
  ensureEnoughParticipants(participants);

  if (!Number.isInteger(roundsCount) || roundsCount < 1) {
    throw new Error('Die Rundenzahl muss eine ganze Zahl ab 1 sein.');
  }

  return {
    name,
    participants: [...participants],
    type: TournamentTypes.KAISER,
    status: TournamentStatus.DRAFT,
    rounds: [],
    standings: [],
    placements: [],
    settings: { roundsCount },
  };
};

export const startKaiserTournament = (tournament: KaiserTournament): KaiserTournament => {
  ensureEnoughParticipants(tournament.participants);

  return withStatus({ ...tournament, rounds: [createRound(tournament.participants, 1)] });
};

export const canGenerateNextKaiserRound = ({ rounds, settings }: KaiserTournament): boolean =>
  rounds.length > 0 && rounds.length < settings.roundsCount && isRoundComplete(rounds[rounds.length - 1]);

export const generateNextKaiserRound = (tournament: KaiserTournament): KaiserTournament => {
  if (!canGenerateNextKaiserRound(tournament)) {
    throw new Error(
      'Die nächste Runde ist erst möglich, wenn die aktuelle Runde vollständig und nicht die letzte ist.',
    );
  }

  const { rounds } = tournament;
  const [topWinner, ...others] = getRanking(tournament, rounds[rounds.length - 1]);
  // From the second place on, the ranking alternates between a loser and the winner of the field below. Swapping each
  // of these pairs moves the winner up and the loser down; at the bottom it swaps the last loser with the waiting one.
  const lineUp = [topWinner];
  for (let index = 0; index < others.length; index += 2) {
    lineUp.push(...others.slice(index, index + 2).reverse());
  }

  return withStatus({ ...tournament, rounds: [...rounds, createRound(lineUp, rounds.length + 1)] });
};

export const updateKaiserMatchResult = (
  tournament: KaiserTournament,
  matchId: string,
  scoreA: number,
  scoreB: number,
): KaiserTournament => {
  const matchToUpdate = tournament.rounds.flatMap((round) => round.matches).find((match) => match.id === matchId);

  if (!matchToUpdate) {
    throw new Error('Das Match wurde nicht gefunden.');
  }

  if (![scoreA, scoreB].every((score) => Number.isFinite(score) && score >= 0)) {
    throw new Error('Punkte dürfen nicht negativ sein.');
  }

  if (scoreA === scoreB) {
    throw new Error('Ein Unentschieden ist im Kaiserturnier nicht möglich.');
  }

  const completedMatch = completeMatch(matchToUpdate, { scoreA, scoreB }, { allowDraw: false });
  // Only the winner decides who moves where, so later rounds stay valid when just the score is corrected.
  const keepsLaterRounds = completedMatch.winner === matchToUpdate.winner;
  const rounds = tournament.rounds
    .filter((round) => keepsLaterRounds || round.roundNumber <= matchToUpdate.roundNumber)
    .map((round) => ({
      ...round,
      matches: round.matches.map((match) => (match.id === matchId ? completedMatch : match)),
    }));

  return withStatus({ ...tournament, rounds });
};
