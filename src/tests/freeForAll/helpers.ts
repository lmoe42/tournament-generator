// Shared helpers for the "Free-for-All" tests.
import {
  createFreeForAllTournament,
  enterFreeForAllResult,
  generateNextFreeForAllRound,
  getFreeForAllLobbies,
  getFreeForAllStandings,
  startFreeForAllTournament,
} from 'logic/freeForAllTournament';
import { FreeForAllTournament } from 'types';

export const NAME = 'Arena Cup';
export const SIX = ['Ada', 'Bert', 'Cyd', 'Dana', 'Eve', 'Finn'];
export const EIGHT = [...SIX, 'Gus', 'Hal'];

type Settings = { lobbySize?: number; roundsCount?: number };

export const draft = (participants: string[] = SIX, settings: Settings = {}): FreeForAllTournament =>
  createFreeForAllTournament({ name: NAME, participants, ...settings });

export const start = (participants: string[] = SIX, settings: Settings = {}): FreeForAllTournament =>
  startFreeForAllTournament(draft(participants, settings));

export const lobbiesOf = (tournament: FreeForAllTournament, roundNumber: number) =>
  getFreeForAllLobbies(tournament, roundNumber);

/** The members of every lobby of a round, independent of the order of the lobbies and within them. */
export const membersOf = (tournament: FreeForAllTournament, roundNumber: number): string[][] =>
  lobbiesOf(tournament, roundNumber)
    .map((lobby) => [...lobby.participants].sort())
    .sort((a, b) => a[0].localeCompare(b[0]));

/** `['Ada', 'Bert']` means Ada is first and Bert second. */
export const placesFor = (order: string[]): Record<string, number> =>
  Object.fromEntries(order.map((participant, index) => [participant, index + 1]));

export const lobbyWith = (tournament: FreeForAllTournament, roundNumber: number, participant: string) => {
  const lobby = lobbiesOf(tournament, roundNumber).find((candidate) => candidate.participants.includes(participant));

  if (!lobby) {
    throw new Error(`No lobby with ${participant} in round ${roundNumber}`);
  }

  return lobby;
};

/** Enters the result of the lobby made of exactly the participants in `order`, listed from first to last place. */
export const enter = (tournament: FreeForAllTournament, roundNumber: number, order: string[]): FreeForAllTournament =>
  enterFreeForAllResult(tournament, lobbyWith(tournament, roundNumber, order[0]).id, placesFor(order));

/** Enters every lobby of the round, placing the participants in the order the lobby lists them. */
export const playRound = (tournament: FreeForAllTournament, roundNumber: number): FreeForAllTournament =>
  lobbiesOf(tournament, roundNumber).reduce(
    (current, lobby) => enterFreeForAllResult(current, lobby.id, placesFor(lobby.participants)),
    tournament,
  );

export const nextRound = (tournament: FreeForAllTournament): FreeForAllTournament =>
  generateNextFreeForAllRound(tournament);

export const tableOrder = (tournament: FreeForAllTournament): string[] =>
  getFreeForAllStandings(tournament).map((standing) => standing.participant);

export const placementOrder = (tournament: FreeForAllTournament): string[] =>
  [...(tournament.placements ?? [])].sort((a, b) => a.place - b.place).map((placement) => placement.participant);

/**
 * Two rounds with SIX and lobbies of 3. Final table:
 * Bert 5 points (1 win, latest 1st), Ada 5 (1 win, latest 2nd), Cyd 4 (1 win, latest 1st),
 * Dana 4 (1 win, latest 3rd), Eve 4 (no win, latest 2nd), Finn 2.
 */
export const playDecidedTournament = (): FreeForAllTournament => {
  let tournament = start(SIX, { lobbySize: 3, roundsCount: 2 });
  tournament = enter(tournament, 1, ['Ada', 'Bert', 'Cyd']);
  tournament = enter(tournament, 1, ['Dana', 'Eve', 'Finn']);
  tournament = nextRound(tournament);
  tournament = enter(tournament, 2, ['Bert', 'Ada', 'Dana']);
  return enter(tournament, 2, ['Cyd', 'Eve', 'Finn']);
};
