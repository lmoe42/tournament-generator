import { describe, expect, it } from 'vitest';

import { finishLadderTournament, recordLadderChallenge, undoLadderChallenge } from 'logic/ladderTournament';
import { getTournamentSummary } from 'logic/tournamentSummary';
import { draft, FIVE, ranking, start, win } from './helpers';

describe('Leiterturnier: edge cases', () => {
  it.each([0, -1, 1.5, NaN])('rejects a challenge range of %s', (range) => {
    expect(() => draft(FIVE, range)).toThrow('Platzabstand');
  });

  it.each([
    [-1, 3],
    [NaN, 3],
  ])('rejects the score %s:%s', (challengerScore, opponentScore) => {
    expect(() => recordLadderChallenge(start(), 'Bert', 'Ada', challengerScore, opponentScore)).toThrow('Punkte');
  });

  it('cannot be finished or undone without a played challenge', () => {
    expect(() => finishLadderTournament(start())).toThrow();
    expect(() => undoLadderChallenge(start())).toThrow();
  });

  it('cannot be undone after completion', () => {
    expect(() => undoLadderChallenge(finishLadderTournament(win(start(), 'Bert', 'Ada')))).toThrow();
  });

  it('stays below 100 % while running, however many challenges were played', () => {
    let tournament = start(['Ada', 'Bert']);
    for (let index = 0; index < 250; index += 1) {
      const [top, bottom] = ranking(tournament);
      tournament = win(tournament, bottom, top);
    }

    expect(getTournamentSummary(tournament).progress).toBe(99);
    expect(getTournamentSummary(finishLadderTournament(tournament)).progress).toBe(100);
  });

  it('has no progress as a draft', () => {
    expect(getTournamentSummary(draft())).toMatchObject({ completedFields: 0, totalFields: 0, progress: 0 });
  });
});
