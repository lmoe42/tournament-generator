import { describe, expect, it } from 'vitest';

import { updateGauntletMatchResult } from 'logic/gauntletTournament';
import { getTournamentSummary } from 'logic/tournamentSummary';
import { draft, matchesOf, start } from './helpers';

describe('Gauntlet: edge cases', () => {
  it.each([
    [-1, 3],
    [NaN, 3],
  ])('rejects the score %s:%s', (scoreA, scoreB) => {
    const tournament = start();

    expect(() => updateGauntletMatchResult(tournament, matchesOf(tournament)[0].id, scoreA, scoreB)).toThrow('Punkte');
  });

  it('rejects a result for an unknown match', () => {
    expect(() => updateGauntletMatchResult(start(), 'unknown', 2, 1)).toThrow('nicht gefunden');
  });

  it('names the last round as the final', () => {
    expect(start().rounds.map((round) => round.name)).toEqual(['Runde 1', 'Runde 2', 'Runde 3', 'Finale']);
  });

  it('has no progress as a draft', () => {
    expect(getTournamentSummary(draft())).toMatchObject({ completedFields: 0, totalFields: 0, progress: 0 });
  });
});
