// Shared helpers for the "Americano" tests.
import {
  createAmericanoTournament,
  startAmericanoTournament,
  updateAmericanoMatchResult,
} from 'logic/americanoTournament';
import { AmericanoTournament, Match, MatchStatus, Round } from 'types';

export type Team = [string, string];
/** Points of the two teams of a match, in the order teamA, teamB. */
export type Score = [number, number];

export const makeParticipants = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => `P${String(index + 1).padStart(2, '0')}`);

type Options = {
  roundsCount?: number;
  pointsPerMatch?: number;
};

export const draft = (participants: string[], options: Options = {}): AmericanoTournament =>
  createAmericanoTournament({ name: 'Americano Cup', participants, ...options });

export const start = (participants: string[], options: Options = {}): AmericanoTournament =>
  startAmericanoTournament(draft(participants, options));

export const allMatches = (tournament: AmericanoTournament): Match[] =>
  tournament.rounds.flatMap((round) => round.matches);

export const teamsOf = (match: Match): [string[], string[]] => [
  [...(match.teamA as string[])],
  [...(match.teamB as string[])],
];

export const playersOf = (match: Match): string[] => teamsOf(match).flat();

export const sittingOut = (tournament: AmericanoTournament, round: Round): string[] => {
  const playing = new Set(round.matches.flatMap(playersOf));
  return tournament.participants.filter((participant) => !playing.has(participant));
};

export const pairKey = (team: string[]): string => [...team].sort().join('+');

export const partnerKeys = (rounds: Round[]): string[] =>
  rounds.flatMap((round) => round.matches).flatMap((match) => teamsOf(match).map(pairKey));

export const playAll = (
  tournament: AmericanoTournament,
  score: (match: Match, index: number) => Score = () => [13, 11],
): AmericanoTournament =>
  allMatches(tournament).reduce(
    (current, match, index) => updateAmericanoMatchResult(current, match.id, ...score(match, index)),
    tournament,
  );

/**
 * For 4 participants: every team of two meets its counterpart exactly once, so these scores rank
 * Ada (45 points), Bert (35), Cyd (33), Dana (31), whatever order the rounds are in.
 */
export const distinctScore = (match: Match): Score => {
  const points: Record<string, number> = { 'Ada+Bert': 16, 'Ada+Cyd': 15, 'Ada+Dana': 14 };
  const [teamA, teamB] = teamsOf(match).map(pairKey);
  return points[teamA] !== undefined ? [points[teamA], 24 - points[teamA]] : [24 - points[teamB], points[teamB]];
};

/** Replaces the generated pairings by a fixed schedule (one array of matches per round), to test the ranking. */
export const withSchedule = (tournament: AmericanoTournament, schedule: [Team, Team][][]): AmericanoTournament => ({
  ...tournament,
  rounds: schedule.map((matches, roundIndex) => ({
    ...tournament.rounds[roundIndex],
    matches: matches.map(([teamA, teamB], matchIndex) => ({
      ...tournament.rounds[roundIndex].matches[matchIndex],
      teamA,
      teamB,
      participantA: teamA.join(' & '),
      participantB: teamB.join(' & '),
      status: MatchStatus.OPEN,
    })),
  })),
});
