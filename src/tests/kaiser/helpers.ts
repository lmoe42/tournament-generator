// Shared helpers for the "Kaiserturnier" tests.
import {
  createKaiserTournament,
  generateNextKaiserRound,
  startKaiserTournament,
  updateKaiserMatchResult,
} from 'logic/kaiserTournament';
import { KaiserTournament, Match } from 'types';

export type Score = [number, number];

export const NAME = 'Kaiser Cup';

export const makeParticipants = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => `P${index + 1}`);

export const draft = (participants: string[], roundsCount?: number): KaiserTournament =>
  createKaiserTournament({ name: NAME, participants, roundsCount });

export const start = (participants: string[], roundsCount?: number): KaiserTournament =>
  startKaiserTournament(draft(participants, roundsCount));

export const allMatches = (tournament: KaiserTournament): Match[] =>
  tournament.rounds.flatMap((round) => round.matches);

/** The matches of a round in field order: index 0 is the "Kaiserfeld". */
export const fieldsOf = (tournament: KaiserTournament, roundIndex: number): Match[] =>
  tournament.rounds[roundIndex].matches;

/** Who plays on which field, ignoring which side of the match a participant is on. */
export const lineUp = (tournament: KaiserTournament, roundIndex: number): string[][] =>
  fieldsOf(tournament, roundIndex).map((match) => [match.participantA as string, match.participantB as string].sort());

export const waitingIn = (tournament: KaiserTournament, roundIndex: number): string[] => {
  const playing = new Set(lineUp(tournament, roundIndex).flat());
  return tournament.participants.filter((participant) => !playing.has(participant));
};

/** A score with which `winner` wins this match. */
export const winFor = (match: Match, winner: string): Score => {
  if (winner !== match.participantA && winner !== match.participantB) {
    throw new Error(`${winner} does not play in match ${match.id}`);
  }
  return winner === match.participantA ? [11, 5] : [5, 11];
};

/** Enters the results of the latest round; `winners` names the winner of every field, in field order. */
export const playRound = (tournament: KaiserTournament, winners: string[]): KaiserTournament =>
  fieldsOf(tournament, tournament.rounds.length - 1).reduce(
    (current, match, field) => updateKaiserMatchResult(current, match.id, ...winFor(match, winners[field])),
    tournament,
  );

/** Enters the results of the latest round so that the sides A and B win alternately, field by field. */
export const playMixed = (tournament: KaiserTournament): KaiserTournament =>
  playRound(
    tournament,
    fieldsOf(tournament, tournament.rounds.length - 1).map(
      (match, field) => (field % 2 === 0 ? match.participantB : match.participantA) as string,
    ),
  );

export const nextRound = (tournament: KaiserTournament): KaiserTournament => generateNextKaiserRound(tournament);

export const placementOrder = (tournament: KaiserTournament): string[] =>
  [...(tournament.placements ?? [])].sort((a, b) => a.place - b.place).map((placement) => placement.participant);
