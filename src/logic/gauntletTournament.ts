import { completeMatch } from 'logic/tournamentCore';
import { GauntletTournament, Match, MatchStatus, Placement, Round, TournamentStatus, TournamentTypes } from 'types';

type CreateGauntletTournamentInput = {
  name: string;
  participants: string[];
};

const PHASE = 'gauntlet';
const MIN_PARTICIPANTS = 3;

const ensureEnoughParticipants = (participants: string[]): void => {
  if (new Set(participants).size < MIN_PARTICIPANTS) {
    throw new Error(`Ein Gauntlet braucht mindestens ${MIN_PARTICIPANTS} Teilnehmer.`);
  }
};

/** One match per round: side A is the seed waiting there, side B comes up from the match before. */
const createRounds = (participants: string[]): Round[] => {
  const [lowestSeed, ...waitingSeeds] = [...participants].reverse();

  return waitingSeeds.map((seed, index) => {
    const roundNumber = index + 1;
    const roundId = `gauntlet-round-${roundNumber}`;
    const match: Match = {
      id: `${roundId}-match-1`,
      roundId,
      roundNumber,
      phase: PHASE,
      participantA: seed,
      participantB: index === 0 ? lowestSeed : undefined,
      status: MatchStatus.OPEN,
    };

    return {
      id: roundId,
      name: roundNumber === waitingSeeds.length ? 'Finale' : `Runde ${roundNumber}`,
      roundNumber,
      phase: PHASE,
      matches: [match],
    };
  });
};

/** The winner of the final, followed by the losers from the last match back to the first. */
const getPlacements = (matches: Match[]): Placement[] => {
  const losersFromTheTop = matches.map((match) => match.loser).reverse();

  return [matches[matches.length - 1].winner, ...losersFromTheTop]
    .filter((participant): participant is string => participant !== undefined)
    .map((participant, index) => ({ participant, place: index + 1 }));
};

const withStatus = (tournament: GauntletTournament): GauntletTournament => {
  const matches = tournament.rounds.flatMap((round) => round.matches);
  const isComplete = matches.every((match) => match.status === MatchStatus.COMPLETED);

  return {
    ...tournament,
    placements: isComplete ? getPlacements(matches) : [],
    status: isComplete ? TournamentStatus.COMPLETED : TournamentStatus.RUNNING,
  };
};

export const createGauntletTournament = ({ name, participants }: CreateGauntletTournamentInput): GauntletTournament => {
  ensureEnoughParticipants(participants);

  return {
    name,
    participants: [...participants],
    type: TournamentTypes.GAUNTLET,
    status: TournamentStatus.DRAFT,
    rounds: [],
    standings: [],
    placements: [],
  };
};

export const startGauntletTournament = (tournament: GauntletTournament): GauntletTournament => {
  ensureEnoughParticipants(tournament.participants);

  return withStatus({ ...tournament, rounds: createRounds(tournament.participants) });
};

export const updateGauntletMatchResult = (
  tournament: GauntletTournament,
  matchId: string,
  scoreA: number,
  scoreB: number,
): GauntletTournament => {
  const matchToUpdate = tournament.rounds.flatMap((round) => round.matches).find((match) => match.id === matchId);

  if (!matchToUpdate) {
    throw new Error('Das Match wurde nicht gefunden.');
  }

  if (!matchToUpdate.participantA || !matchToUpdate.participantB) {
    throw new Error('Für dieses Match stehen noch nicht beide Teilnehmer fest.');
  }

  if (![scoreA, scoreB].every((score) => Number.isFinite(score) && score >= 0)) {
    throw new Error('Punkte dürfen nicht negativ sein.');
  }

  if (scoreA === scoreB) {
    throw new Error('Ein Unentschieden ist im Gauntlet nicht möglich.');
  }

  const completedMatch = completeMatch(matchToUpdate, { scoreA, scoreB }, { allowDraw: false });
  // Only the winner moves on, so later matches stay valid when just the score is corrected.
  const keepsLaterMatches = completedMatch.winner === matchToUpdate.winner;

  const updateMatch = (match: Match): Match => {
    if (match.id === matchId) {
      return completedMatch;
    }

    if (keepsLaterMatches || match.roundNumber < completedMatch.roundNumber) {
      return match;
    }

    return {
      ...match,
      participantB: match.roundNumber === completedMatch.roundNumber + 1 ? completedMatch.winner : undefined,
      result: undefined,
      winner: undefined,
      loser: undefined,
      status: MatchStatus.OPEN,
    };
  };

  return withStatus({
    ...tournament,
    rounds: tournament.rounds.map((round) => ({ ...round, matches: round.matches.map(updateMatch) })),
  });
};
