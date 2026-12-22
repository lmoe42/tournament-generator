import { Slot, resolveMatch } from 'logic/doubleEliminationTournament';
import {
  calculatePlacements,
  createKnockoutTournament,
  createPairingsInOrder,
  nextPowerOfTwo,
  roundNameForSlots,
  startKnockoutTournament,
  updateKnockoutMatchResult,
} from 'logic/knockoutTournament';
import { completeMatch } from 'logic/tournamentCore';
import {
  ConsolationTournament,
  KnockoutTournament,
  Match,
  MatchStatus,
  Round,
  TournamentStatus,
  TournamentTypes,
} from 'types';

type CreateConsolationTournamentInput = {
  name: string;
  participants: string[];
};

const MIN_PARTICIPANTS = 4;

const ensureEnoughParticipants = (participants: string[]): void => {
  if (participants.length < MIN_PARTICIPANTS) {
    throw new Error(`KO mit Trostrunde braucht mindestens ${MIN_PARTICIPANTS} Teilnehmer.`);
  }
};

const getMainRounds = (rounds: Round[]): Round[] => rounds.filter((round) => round.phase === 'knockout');
const getConsolationRounds = (rounds: Round[]): Round[] => rounds.filter((round) => round.phase === 'consolation');
const getMatches = (rounds: Round[]): Match[] => rounds.flatMap((round) => round.matches);

/** The main bracket is a plain knockout tournament, so the knockout logic can work on it. */
const toMainBracket = (tournament: ConsolationTournament): KnockoutTournament => ({
  ...createKnockoutTournament({ name: tournament.name, participants: tournament.participants }),
  status: TournamentStatus.RUNNING,
  rounds: getMainRounds(tournament.rounds),
  knockoutStarted: true,
});

/**
 * Ids of the main bracket matches whose loser can enter the consolation bracket. Only the first two rounds count,
 * because everybody has played by then. The order decides about consolation byes: they go to the front, to second
 * round losers, who join later anyway. The byes of the main bracket are neighbours, so at most one second round match
 * pairs a bye with a first round winner. Its loser may already have won, which leaves the slot empty. It comes last,
 * where it never meets another bye.
 */
const getEntrySources = ([firstRound, secondRound]: Round[]): string[] => {
  const countByes = (matchIndex: number): number =>
    firstRound.matches.slice(matchIndex * 2, matchIndex * 2 + 2).filter((match) => match.status === MatchStatus.BYE)
      .length;
  const secondRoundIds = (byes: number): string[] =>
    secondRound.matches.filter((_, matchIndex) => countByes(matchIndex) === byes).map((match) => match.id);
  const firstRoundIds = firstRound.matches.filter((match) => match.status !== MatchStatus.BYE).map((match) => match.id);

  return [...secondRoundIds(2), ...firstRoundIds, ...secondRoundIds(1)];
};

/** Derives the consolation bracket from the main bracket and the consolation results entered so far. */
const buildConsolationRounds = (mainRounds: Round[], previousMatches: Match[]): Round[] => {
  const mainMatches = getMatches(mainRounds);
  const mainById = new Map(mainMatches.map((match) => [match.id, match]));
  const previousById = new Map(previousMatches.map((match) => [match.id, match]));
  const mainWinners = new Set(
    mainRounds[0].matches.filter((match) => match.status === MatchStatus.COMPLETED).map((match) => match.winner),
  );

  const getEntrant = (sourceId: string | undefined): Slot => {
    if (sourceId === undefined) {
      return null;
    }

    const source = mainById.get(sourceId);
    return source?.roundNumber === 2 && source.loser && mainWinners.has(source.loser) ? null : source?.loser;
  };

  const sources = getEntrySources(mainRounds);
  const bracketSize = nextPowerOfTwo(sources.length);
  const rounds: Round[] = [];
  let slots: Slot[] = createPairingsInOrder(sources).flatMap(([sourceA, sourceB]) => [
    getEntrant(sourceA),
    getEntrant(sourceB),
  ]);

  for (let slotsInRound = bracketSize; slotsInRound > 1; slotsInRound /= 2) {
    const roundNumber = rounds.length + 1;
    const roundId = `consolation-round-${roundNumber}`;
    const matches: Match[] = [];

    for (let matchIndex = 0; matchIndex < slotsInRound / 2; matchIndex += 1) {
      const id = `consolation-r${roundNumber}-m${matchIndex + 1}`;
      matches.push(
        resolveMatch(
          { id, roundId, roundNumber, phase: 'consolation', status: MatchStatus.OPEN },
          [slots[matchIndex * 2], slots[matchIndex * 2 + 1]],
          previousById.get(id),
        ),
      );
    }

    rounds.push({
      id: roundId,
      name: roundNameForSlots(slotsInRound, roundNumber),
      roundNumber,
      phase: 'consolation',
      matches,
    });
    slots = matches.map((match) => match.winner);
  }

  return rounds;
};

const deriveTournament = (
  tournament: ConsolationTournament,
  mainBracket: KnockoutTournament,
  consolationMatches: Match[],
): ConsolationTournament => {
  const rounds = [...mainBracket.rounds, ...buildConsolationRounds(mainBracket.rounds, consolationMatches)];
  const isComplete = getMatches(rounds).every((match) => match.status !== MatchStatus.OPEN);

  return {
    ...tournament,
    rounds,
    standings: mainBracket.standings,
    placements: isComplete ? calculatePlacements(mainBracket) : [],
    status: isComplete ? TournamentStatus.COMPLETED : TournamentStatus.RUNNING,
  };
};

export const createConsolationTournament = ({
  name,
  participants,
}: CreateConsolationTournamentInput): ConsolationTournament => {
  ensureEnoughParticipants(participants);
  const mainBracket = createKnockoutTournament({ name, participants });

  return {
    name,
    participants: mainBracket.participants,
    type: TournamentTypes.CONSOLATION,
    status: TournamentStatus.DRAFT,
    rounds: [],
    standings: mainBracket.standings,
    placements: [],
  };
};

export const startConsolationTournament = (tournament: ConsolationTournament): ConsolationTournament => {
  ensureEnoughParticipants(tournament.participants);

  return deriveTournament(tournament, startKnockoutTournament(toMainBracket(tournament)), []);
};

export const updateConsolationMatchResult = (
  tournament: ConsolationTournament,
  matchId: string,
  scoreA: number,
  scoreB: number,
): ConsolationTournament => {
  const mainBracket = toMainBracket(tournament);
  const consolationMatches = getMatches(getConsolationRounds(tournament.rounds));
  const consolationMatch = consolationMatches.find((match) => match.id === matchId);

  if (!consolationMatch) {
    return deriveTournament(
      tournament,
      updateKnockoutMatchResult(mainBracket, matchId, scoreA, scoreB),
      consolationMatches,
    );
  }

  const completedMatch = completeMatch(consolationMatch, { scoreA, scoreB }, { allowDraw: false });

  return deriveTournament(
    tournament,
    mainBracket,
    consolationMatches.map((match) => (match.id === matchId ? completedMatch : match)),
  );
};

/** The winner of the last consolation match, once it is decided. */
export const getConsolationWinner = (tournament: ConsolationTournament): string | undefined =>
  getConsolationRounds(tournament.rounds).at(-1)?.matches[0]?.winner;
