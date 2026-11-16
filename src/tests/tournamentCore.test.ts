import { describe, expect, it } from 'vitest';

import { completeMatch, createByeMatch, normalizeTournament } from 'logic/tournamentCore';
import {
  Match,
  MatchStatus,
  RoundRobinTournament,
  StrongmanEventTypes,
  StrongmanTournament,
  TournamentStatus,
  TournamentTypes,
} from 'types';

const makeOpenMatch = (): Match => ({
  id: 'match-1',
  roundId: 'round-1',
  roundNumber: 1,
  phase: 'round-robin',
  participantA: 'Ada',
  participantB: 'Grace',
  status: MatchStatus.OPEN,
});

describe('tournamentCore', () => {
  it('adds safe defaults when loading a persisted generic tournament', () => {
    const tournament = normalizeTournament({
      name: 'League',
      participants: ['Ada', 'Grace'],
      type: TournamentTypes.ROUND_ROBIN,
    }) as RoundRobinTournament;

    expect(tournament.status).toBe(TournamentStatus.DRAFT);
    expect(tournament.rounds).toEqual([]);
    expect(tournament.standings).toEqual([]);
  });

  it('preserves existing strongman data while adding a status default', () => {
    const tournament = normalizeTournament({
      name: 'Strongman Classic',
      participants: ['Ada'],
      type: TournamentTypes.STRONGMAN,
      events: [{ name: 'Deadlift', type: StrongmanEventTypes.REPS }],
    }) as StrongmanTournament;

    expect(tournament.status).toBe(TournamentStatus.DRAFT);
    expect(tournament.events).toEqual([{ name: 'Deadlift', type: StrongmanEventTypes.REPS }]);
  });

  it('creates an explicit completed bye match with the present participant as winner', () => {
    expect(createByeMatch('bye-1', 'round-1', 1, 'knockout', 'Ada')).toEqual({
      id: 'bye-1',
      roundId: 'round-1',
      roundNumber: 1,
      phase: 'knockout',
      participantA: 'Ada',
      participantB: undefined,
      winner: 'Ada',
      loser: undefined,
      status: MatchStatus.BYE,
    });
  });

  it('rejects negative scores', () => {
    expect(() => completeMatch(makeOpenMatch(), { scoreA: -1, scoreB: 0 }, { allowDraw: false })).toThrow(
      'Scores cannot be negative.',
    );
  });

  it('rejects draws when the format does not allow them', () => {
    expect(() => completeMatch(makeOpenMatch(), { scoreA: 2, scoreB: 2 }, { allowDraw: false })).toThrow(
      'Draws are not allowed for this tournament type.',
    );
  });

  it('completes a valid match and derives winner and loser', () => {
    expect(completeMatch(makeOpenMatch(), { scoreA: 5, scoreB: 3 }, { allowDraw: false })).toMatchObject({
      result: { scoreA: 5, scoreB: 3 },
      winner: 'Ada',
      loser: 'Grace',
      status: MatchStatus.COMPLETED,
    });
  });
});
