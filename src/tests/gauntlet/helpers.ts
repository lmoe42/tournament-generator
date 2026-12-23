// Shared helpers for the "Gauntlet" (stepladder) tests.
import { createGauntletTournament, startGauntletTournament, updateGauntletMatchResult } from 'logic/gauntletTournament';
import { GauntletTournament, Match } from 'types';

export const NAME = 'Gauntlet Cup';
/** Seeding order, strongest first. */
export const FIVE = ['Ada', 'Bert', 'Cyd', 'Dana', 'Eve'];

export const makeParticipants = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => `P${String(index + 1).padStart(2, '0')}`);

export const draft = (participants: string[] = FIVE): GauntletTournament =>
  createGauntletTournament({ name: NAME, participants });

export const start = (participants: string[] = FIVE): GauntletTournament =>
  startGauntletTournament(draft(participants));

/** All matches in the order they are played. */
export const matchesOf = (tournament: GauntletTournament): Match[] =>
  [...tournament.rounds].sort((a, b) => a.roundNumber - b.roundNumber).flatMap((round) => round.matches);

export const sidesOf = (match: Match): string[] =>
  [match.participantA, match.participantB].filter((participant): participant is string => Boolean(participant)).sort();

/** Enters a result for the match with the given position, no matter on which side the winner stands. */
export const win = (
  tournament: GauntletTournament,
  index: number,
  winner: string,
  winnerScore = 2,
  loserScore = 1,
): GauntletTournament => {
  const match = matchesOf(tournament)[index];

  if (match.participantA !== winner && match.participantB !== winner) {
    throw new Error(`${winner} does not play match ${index + 1}.`);
  }

  return match.participantA === winner
    ? updateGauntletMatchResult(tournament, match.id, winnerScore, loserScore)
    : updateGauntletMatchResult(tournament, match.id, loserScore, winnerScore);
};

export const placementOrder = (tournament: GauntletTournament): string[] =>
  [...(tournament.placements ?? [])].sort((a, b) => a.place - b.place).map((placement) => placement.participant);
