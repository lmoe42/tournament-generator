// Shared helpers for the "KO mit Trostrunde" (consolation bracket) tests.
import {
  createConsolationTournament,
  startConsolationTournament,
  updateConsolationMatchResult,
} from 'logic/consolationTournament';
import { seededRandom } from '../christmas/helpers';
import { ConsolationTournament, Match, MatchStatus, TournamentStatus } from 'types';

export type Phase = 'knockout' | 'consolation';

export const makeParticipants = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => `P${String(index + 1).padStart(2, '0')}`);

export const start = (count: number): ConsolationTournament =>
  startConsolationTournament(createConsolationTournament({ name: 'Trost', participants: makeParticipants(count) }));

export const allMatches = (tournament: ConsolationTournament): Match[] =>
  tournament.rounds.flatMap((round) => round.matches);

/** Matches of one bracket, ordered from the first to the last round. */
export const bracketMatches = (tournament: ConsolationTournament, phase: Phase): Match[] =>
  tournament.rounds
    .filter((round) => round.phase === phase)
    .sort((a, b) => a.roundNumber - b.roundNumber)
    .flatMap((round) => round.matches);

export const playedMatches = (tournament: ConsolationTournament, phase: Phase): Match[] =>
  bracketMatches(tournament, phase).filter((match) => match.status === MatchStatus.COMPLETED);

export const isPlayable = (match: Match): boolean =>
  match.status === MatchStatus.OPEN && Boolean(match.participantA) && Boolean(match.participantB);

export const involves = (match: Match, participant: string): boolean =>
  match.participantA === participant || match.participantB === participant;

export type Strategy = {
  label: string;
  aWins: () => (step: number) => boolean;
  /** Which of the currently playable matches is entered next. */
  pickLast: boolean;
};

const random = (seed: number) => () => {
  const next = seededRandom(seed);
  return () => next() < 0.5;
};

export const STRATEGIES: Strategy[] = [
  { label: 'first participant wins', aWins: () => () => true, pickLast: false },
  { label: 'second participant wins', aWins: () => () => false, pickLast: false },
  { label: 'alternating', aWins: () => (step) => step % 2 === 0, pickLast: true },
  { label: 'random 1', aWins: random(1), pickLast: false },
  { label: 'random 2', aWins: random(2), pickLast: true },
  { label: 'random 3', aWins: random(3), pickLast: true },
];

export const playAll = (tournament: ConsolationTournament, strategy = STRATEGIES[0]): ConsolationTournament => {
  const aWins = strategy.aWins();
  let current = tournament;

  for (let step = 0; step < 500; step += 1) {
    const playable = allMatches(current).filter(isPlayable);
    const next = strategy.pickLast ? playable.at(-1) : playable[0];

    if (!next) {
      return current;
    }
    if (current.status === TournamentStatus.COMPLETED) {
      throw new Error(`Tournament is completed although match ${next.id} is still open.`);
    }
    current = aWins(step)
      ? updateConsolationMatchResult(current, next.id, 2, 1)
      : updateConsolationMatchResult(current, next.id, 1, 2);
  }

  throw new Error('Tournament does not terminate.');
};

/** Everybody who lost their first played main bracket match. */
export const firstMatchLosers = (tournament: ConsolationTournament): string[] =>
  tournament.participants.filter((participant) => {
    const first = playedMatches(tournament, 'knockout').find((match) => involves(match, participant));
    return first?.loser === participant;
  });

/** The only consolation entrant who never lost there. */
export const consolationWinners = (tournament: ConsolationTournament): string[] => {
  const losers = new Set(playedMatches(tournament, 'consolation').map((match) => match.loser));
  return firstMatchLosers(tournament).filter((participant) => !losers.has(participant));
};
