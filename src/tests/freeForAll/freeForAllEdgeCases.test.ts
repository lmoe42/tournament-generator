import { describe, expect, it } from 'vitest';

import { decideFreeForAllTie } from 'logic/freeForAllTournament';
import { countDiscardedResults } from 'logic/tournamentCore';
import { getTournamentSummary } from 'logic/tournamentSummary';
import {
  SIX,
  draft,
  enter,
  nextRound,
  placementOrder,
  playDecidedTournament,
  playRound,
  start,
  tableOrder,
} from './helpers';

describe('Free-for-All: edge cases', () => {
  it('has no progress as a draft', () => {
    expect(getTournamentSummary(draft())).toMatchObject({ completedFields: 0, totalFields: 0, progress: 0 });
  });

  it('counts the rounds still to come as open progress', () => {
    const firstRoundPlayed = playRound(start(SIX, { lobbySize: 3, roundsCount: 2 }), 1);

    expect(getTournamentSummary(firstRoundPlayed)).toMatchObject({ completedFields: 2, totalFields: 4, progress: 50 });
  });

  it('keeps the table when the next round is generated', () => {
    let tournament = start(SIX, { lobbySize: 3, roundsCount: 3 });
    tournament = enter(tournament, 1, ['Ada', 'Bert', 'Cyd']);
    tournament = enter(tournament, 1, ['Dana', 'Eve', 'Finn']);
    tournament = nextRound(tournament);
    tournament = enter(tournament, 2, ['Bert', 'Ada', 'Dana']);
    tournament = enter(tournament, 2, ['Cyd', 'Eve', 'Finn']);

    expect(tableOrder(nextRound(tournament))).toEqual(tableOrder(tournament));
  });

  it('counts the lobby results a correction discards', () => {
    const tournament = playDecidedTournament();

    expect(countDiscardedResults(tournament, enter(tournament, 1, ['Cyd', 'Bert', 'Ada']))).toBe(2);
    expect(countDiscardedResults(tournament, enter(tournament, 2, ['Ada', 'Bert', 'Dana']))).toBe(0);
  });

  it('takes a manual tie decision over into the placements', () => {
    const tied = playRound(start(SIX, { lobbySize: 3, roundsCount: 1 }), 1);

    expect(placementOrder(decideFreeForAllTie(tied, ['Dana', 'Ada'])).slice(0, 2)).toEqual(['Dana', 'Ada']);
  });
});
