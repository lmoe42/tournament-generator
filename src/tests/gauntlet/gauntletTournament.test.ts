import { beforeEach, describe, expect, it } from 'vitest';

import { startGauntletTournament, updateGauntletMatchResult } from 'logic/gauntletTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { countDiscardedResults, resetToDraft } from 'logic/tournamentCore';
import { getTournamentSummary } from 'logic/tournamentSummary';
import { GauntletTournament, MatchStatus, TournamentStatus, TournamentTypes } from 'types';
import { installMemoryLocalStorage, seededRandom } from '../christmas/helpers';
import { FIVE, NAME, draft, makeParticipants, matchesOf, placementOrder, sidesOf, start, win } from './helpers';

/** Plays all matches. `challengerWins` decides whether the one coming from below beats the next higher seed. */
const playAll = (participants: string[], challengerWins: (index: number) => boolean) => {
  let tournament = start(participants);
  let holder = participants[participants.length - 1];
  const losers: string[] = [];

  for (let index = 0; index < participants.length - 1; index += 1) {
    // "Each winner plays the next higher seed."
    const seed = participants[participants.length - 2 - index];
    expect(sidesOf(matchesOf(tournament)[index])).toEqual([holder, seed].sort());
    expect(tournament.status).toBe(TournamentStatus.RUNNING);

    const winner = challengerWins(index) ? holder : seed;
    losers.push(winner === holder ? seed : holder);
    tournament = win(tournament, index, winner);
    holder = winner;
  }

  return { tournament, champion: holder, losers };
};

const strategies: [string, () => (index: number) => boolean][] = [
  ['the lower seed always wins', () => () => true],
  ['the higher seed always wins', () => () => false],
  ['alternating winners', () => (index) => index % 2 === 0],
  [
    'random winners',
    () => {
      const random = seededRandom(7);
      return () => random() < 0.5;
    },
  ],
];

beforeEach(() => {
  installMemoryLocalStorage();
});

describe('Gauntlet: creation', () => {
  it('AC1: creates a draft with 3 participants', () => {
    expect(draft(['Ada', 'Bert', 'Cyd'])).toMatchObject({
      name: NAME,
      type: TournamentTypes.GAUNTLET,
      status: TournamentStatus.DRAFT,
      participants: ['Ada', 'Bert', 'Cyd'],
      rounds: [],
    });
    expect(TournamentTypes.GAUNTLET).toBe('Gauntlet');
  });

  it.each([[[]], [['Ada']], [['Ada', 'Bert']], [['Ada', 'Bert', 'Ada']]])(
    'AC1: rejects creating with fewer than 3 unique participants: %j',
    (participants) => {
      expect(() => draft(participants)).toThrow();
    },
  );

  it.each([[['Ada', 'Bert']], [['Ada', 'Bert', 'Ada']]])(
    'AC1: rejects starting with fewer than 3 unique participants: %j',
    (participants) => {
      expect(() => startGauntletTournament({ ...draft(), participants })).toThrow();
    },
  );
});

describe('Gauntlet: pairings', () => {
  it('AC3: the two lowest seeds play the first match and seed 1 waits in the final', () => {
    const matches = matchesOf(start(FIVE));

    expect(sidesOf(matches[0])).toEqual(['Dana', 'Eve']);
    expect(sidesOf(matches[matches.length - 1])).toEqual(['Ada']);
  });

  it.each([3, 4, 5, 8])('AC4: shows all %i - 1 matches from the start with the known participants', (count) => {
    const participants = makeParticipants(count);
    const matches = matchesOf(start(participants));

    expect(matches).toHaveLength(count - 1);
    expect(new Set(matches.map((match) => match.id)).size).toBe(count - 1);
    expect(matches.every((match) => match.status === MatchStatus.OPEN)).toBe(true);
    expect(sidesOf(matches[0])).toEqual([participants[count - 2], participants[count - 1]]);
    matches.slice(1).forEach((match, index) => {
      expect(sidesOf(match)).toEqual([participants[count - 3 - index]]);
    });
  });

  it('AC4: rejects a result while one participant is still unknown', () => {
    const tournament = start();
    const final = matchesOf(tournament)[3];

    expect(() => updateGauntletMatchResult(tournament, final.id, 2, 1)).toThrow();
  });

  it.each(strategies)('AC3/AC4: plays n - 1 matches up the seeding when %s', (_, strategy) => {
    [3, 4, 7, 10].forEach((count) => {
      const participants = makeParticipants(count);
      const { tournament } = playAll(participants, strategy());
      const matches = matchesOf(tournament);

      expect(matches).toHaveLength(count - 1);
      expect(matches.every((match) => match.status === MatchStatus.COMPLETED)).toBe(true);
      expect(sidesOf(matches[count - 2])).toContain(participants[0]);
    });
  });
});

describe('Gauntlet: results', () => {
  it('AC5: rejects a draw', () => {
    const tournament = start();
    const before = structuredClone(tournament);

    expect(() => updateGauntletMatchResult(tournament, matchesOf(tournament)[0].id, 1, 1)).toThrow();
    expect(tournament).toEqual(before);
  });

  it.each(strategies)('AC6: places everyone uniquely by how late they lost when %s', (_, strategy) => {
    [3, 5, 8].forEach((count) => {
      const { tournament, champion, losers } = playAll(makeParticipants(count), strategy());

      expect(tournament.status).toBe(TournamentStatus.COMPLETED);
      expect(placementOrder(tournament)).toEqual([champion, ...[...losers].reverse()]);
      expect((tournament.placements ?? []).map((entry) => entry.place).sort((a, b) => a - b)).toEqual(
        Array.from({ length: count }, (_, index) => index + 1),
      );
    });
  });
});

describe('Gauntlet: corrections', () => {
  const finished = () => playAll(FIVE, () => true).tournament; // Eve beats everyone.

  it('AC7: keeps all later results when the winner stays the same', () => {
    const before = finished();
    const after = win(before, 0, 'Eve', 11, 3);

    expect(countDiscardedResults(before, after)).toBe(0);
    expect(matchesOf(after).slice(1)).toEqual(matchesOf(before).slice(1));
    expect(matchesOf(after)[0].winner).toBe('Eve');
    expect(after.status).toBe(TournamentStatus.COMPLETED);
    expect(placementOrder(after)).toEqual(placementOrder(before));
  });

  it('AC7: discards all dependent results when the winner changes', () => {
    const before = finished();
    const after = win(before, 1, 'Cyd');
    const matches = matchesOf(after);

    expect(countDiscardedResults(before, after)).toBe(2);
    expect(matches[0]).toEqual(matchesOf(before)[0]);
    expect(matches[1].winner).toBe('Cyd');
    expect(sidesOf(matches[2])).toEqual(['Bert', 'Cyd']);
    expect(sidesOf(matches[3])).toEqual(['Ada']);
    matches.slice(2).forEach((match) => {
      expect(match.status).toBe(MatchStatus.OPEN);
      expect(match.result).toBeUndefined();
      expect(match.winner).toBeUndefined();
    });
    expect(after.status).toBe(TournamentStatus.RUNNING);
    expect(after.placements ?? []).toEqual([]);
  });

  it('AC6/AC7: updates the placements when the winner of the final is corrected', () => {
    const before = finished();
    const after = win(before, 3, 'Ada');

    expect(countDiscardedResults(before, after)).toBe(0);
    expect(after.status).toBe(TournamentStatus.COMPLETED);
    expect(placementOrder(after)).toEqual(['Ada', 'Eve', 'Bert', 'Cyd', 'Dana']);
  });
});

describe('Gauntlet: saving and overview data', () => {
  const inState: [string, () => GauntletTournament][] = [
    ['a draft', () => draft()],
    ['a running tournament', () => win(start(), 0, 'Eve')],
    ['a completed tournament', () => playAll(FIVE, () => false).tournament],
  ];

  it.each(inState)('AC2: saves and loads %s unchanged', (_, create) => {
    const tournament = create();
    saveTournament(tournament);

    expect(getTournament(NAME)).toEqual(tournament);
  });

  it('AC2: can be continued after loading', () => {
    saveTournament(win(start(), 0, 'Dana'));
    const continued = win(getTournament(NAME) as GauntletTournament, 1, 'Cyd');

    expect(sidesOf(matchesOf(continued)[2])).toEqual(['Bert', 'Cyd']);
  });

  it('AC2: summarizes the progress over all n - 1 matches', () => {
    expect(getTournamentSummary(win(start(), 0, 'Eve'))).toMatchObject({
      type: TournamentTypes.GAUNTLET,
      participantsCount: 5,
      completedFields: 1,
      totalFields: 4,
      progress: 25,
    });
  });

  it('AC2: a reset returns to a draft without matches and placements', () => {
    const reset = resetToDraft(playAll(FIVE, () => true).tournament);

    expect(reset).toMatchObject({
      type: TournamentTypes.GAUNTLET,
      status: TournamentStatus.DRAFT,
      participants: FIVE,
      rounds: [],
      placements: [],
    });
  });
});
