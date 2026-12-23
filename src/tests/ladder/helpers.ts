// Shared helpers for the "Leiterturnier" (ladder) tests.
import {
  createLadderTournament,
  getLadderRanking,
  recordLadderChallenge,
  startLadderTournament,
} from 'logic/ladderTournament';
import { LadderTournament } from 'types';

export const NAME = 'Ladder Cup';
export const FIVE = ['Ada', 'Bert', 'Cyd', 'Dana', 'Eve'];

export const draft = (participants: string[] = FIVE, challengeRange?: number): LadderTournament =>
  createLadderTournament({ name: NAME, participants, challengeRange });

export const start = (participants: string[] = FIVE, challengeRange?: number): LadderTournament =>
  startLadderTournament(draft(participants, challengeRange));

export const win = (tournament: LadderTournament, challenger: string, opponent: string): LadderTournament =>
  recordLadderChallenge(tournament, challenger, opponent, 11, 5);

export const lose = (tournament: LadderTournament, challenger: string, opponent: string): LadderTournament =>
  recordLadderChallenge(tournament, challenger, opponent, 5, 11);

export const ranking = (tournament: LadderTournament): string[] => getLadderRanking(tournament);

export const placementOrder = (tournament: LadderTournament): string[] =>
  [...(tournament.placements ?? [])].sort((a, b) => a.place - b.place).map((placement) => placement.participant);
