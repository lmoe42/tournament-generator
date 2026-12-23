import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import {
  createKaiserTournament,
  generateNextKaiserRound,
  startKaiserTournament,
  updateKaiserMatchResult,
} from 'logic/kaiserTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { countDiscardedResults, resetToDraft } from 'logic/tournamentCore';
import { KaiserTournament, MatchStatus, TournamentStatus, TournamentTypes } from 'types';
import { installMemoryLocalStorage } from '../christmas/helpers';
import {
  NAME,
  allMatches,
  draft,
  fieldsOf,
  lineUp,
  makeParticipants,
  nextRound,
  placementOrder,
  playMixed,
  playRound,
  start,
  waitingIn,
  winFor,
} from './helpers';

const sorted = (fields: string[][]): string[][] => fields.map((field) => [...field].sort());

/** The line-up that must follow the completed latest round. */
const expectedNextLineUp = (tournament: KaiserTournament): string[][] => {
  const last = tournament.rounds.length - 1;
  const matches = fieldsOf(tournament, last);
  const winners = matches.map((match) => match.winner as string);
  const losers = matches.map((match) => match.loser as string);
  const [waiting] = waitingIn(tournament, last);

  return sorted(
    matches.map((_, field) => {
      const fromAbove = field === 0 ? winners[0] : losers[field - 1];
      const isLast = field === matches.length - 1;
      const fromBelow = isLast ? waiting ?? losers[field] : winners[field + 1];
      return [fromAbove, fromBelow];
    }),
  );
};

beforeEach(() => {
  installMemoryLocalStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Kaiserturnier: creating and starting', () => {
  it('AC1: creates a draft with 5 rounds by default', () => {
    expect(draft(makeParticipants(4))).toMatchObject({
      name: NAME,
      type: TournamentTypes.KAISER,
      status: TournamentStatus.DRAFT,
      participants: makeParticipants(4),
      rounds: [],
      settings: { roundsCount: 5 },
    });
    expect(TournamentTypes.KAISER).toBe('Kaiserturnier');
  });

  it('AC1: keeps the chosen number of rounds, at least 1', () => {
    expect(draft(makeParticipants(4), 1).settings.roundsCount).toBe(1);
    expect(draft(makeParticipants(4), 9).settings.roundsCount).toBe(9);
  });

  it.each([0, -1, 1.5])('AC1: rejects %s rounds', (roundsCount) => {
    expect(() => draft(makeParticipants(4), roundsCount)).toThrow();
  });

  it('AC1: rejects creating and starting with fewer than 4 participants', () => {
    expect(() => createKaiserTournament({ name: NAME, participants: makeParticipants(3) })).toThrow();
    expect(() => startKaiserTournament({ ...draft(makeParticipants(4)), participants: makeParticipants(3) })).toThrow();
  });
});

describe('Kaiserturnier: first round', () => {
  it('AC3: puts participants 1 and 2 on field 1, 3 and 4 on field 2 and so on', () => {
    const tournament = start(makeParticipants(6));

    expect(tournament.status).toBe(TournamentStatus.RUNNING);
    expect(tournament.rounds).toHaveLength(1);
    expect(lineUp(tournament, 0)).toEqual([
      ['P1', 'P2'],
      ['P3', 'P4'],
      ['P5', 'P6'],
    ]);
    expect(allMatches(tournament).every((match) => match.status === MatchStatus.OPEN)).toBe(true);
  });

  it('AC3: lets the last participant wait with an odd number', () => {
    const tournament = start(makeParticipants(7));

    expect(lineUp(tournament, 0)).toEqual([
      ['P1', 'P2'],
      ['P3', 'P4'],
      ['P5', 'P6'],
    ]);
    expect(waitingIn(tournament, 0)).toEqual(['P7']);
  });
});

describe('Kaiserturnier: next round', () => {
  it('AC4: moves winners up and losers down; top winner and bottom loser stay', () => {
    const tournament = nextRound(playRound(start(makeParticipants(8)), ['P2', 'P3', 'P6', 'P7']));

    expect(tournament.rounds).toHaveLength(2);
    expect(lineUp(tournament, 1)).toEqual(
      sorted([
        ['P2', 'P3'],
        ['P1', 'P6'],
        ['P4', 'P7'],
        ['P5', 'P8'],
      ]),
    );
    expect(fieldsOf(tournament, 1).every((match) => match.status === MatchStatus.OPEN)).toBe(true);
  });

  it('AC4: works with two fields', () => {
    const tournament = nextRound(playRound(start(makeParticipants(4)), ['P2', 'P3']));

    expect(lineUp(tournament, 1)).toEqual([
      ['P2', 'P3'],
      ['P1', 'P4'],
    ]);
  });

  it('AC5: lets the loser of the last field wait and the waiting participant enter there', () => {
    const tournament = nextRound(playRound(start(makeParticipants(7)), ['P1', 'P4', 'P6']));

    expect(lineUp(tournament, 1)).toEqual([
      ['P1', 'P4'],
      ['P2', 'P6'],
      ['P3', 'P7'],
    ]);
    expect(waitingIn(tournament, 1)).toEqual(['P5']);
  });

  it.each([4, 5, 8, 9])('AC4/AC5: follows the movement rule over all rounds with %s participants', (count) => {
    let tournament = start(makeParticipants(count), 5);

    for (let round = 1; round < 5; round += 1) {
      tournament = playMixed(tournament);
      const expected = expectedNextLineUp(tournament);
      tournament = nextRound(tournament);

      expect(tournament.rounds).toHaveLength(round + 1);
      expect(lineUp(tournament, round)).toEqual(expected);
      expect(waitingIn(tournament, round)).toHaveLength(count % 2);
    }

    const ids = allMatches(tournament).map((match) => match.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('AC4: does not generate a round while results are missing', () => {
    const tournament = start(makeParticipants(4));

    expect(() => generateNextKaiserRound(tournament)).toThrow();
  });
});

describe('Kaiserturnier: draws', () => {
  it.each([0, 7])('AC6: rejects a draw of %s:%s', (score) => {
    const tournament = start(makeParticipants(4));

    expect(() => updateKaiserMatchResult(tournament, allMatches(tournament)[0].id, score, score)).toThrow();
  });
});

describe('Kaiserturnier: completion', () => {
  it('AC7: is complete only after the configured number of rounds', () => {
    let tournament = start(makeParticipants(4), 3);

    for (let round = 1; round < 3; round += 1) {
      tournament = playMixed(tournament);
      expect(tournament.status).toBe(TournamentStatus.RUNNING);
      expect(tournament.placements ?? []).toEqual([]);
      tournament = nextRound(tournament);
    }
    tournament = playMixed(tournament);

    expect(tournament.status).toBe(TournamentStatus.COMPLETED);
    expect(tournament.rounds).toHaveLength(3);
  });

  it('AC7: takes the places from the last round only', () => {
    const second = nextRound(playRound(start(makeParticipants(4), 2), ['P1', 'P3']));
    // Field 1: P1 v P3, field 2: P2 v P4.
    const tournament = playRound(second, ['P3', 'P4']);

    expect(tournament.status).toBe(TournamentStatus.COMPLETED);
    expect(placementOrder(tournament)).toEqual(['P3', 'P1', 'P4', 'P2']);
    expect((tournament.placements ?? []).map((placement) => placement.place).sort()).toEqual([1, 2, 3, 4]);
  });

  it('AC7: places the waiting participant last', () => {
    const tournament = playRound(start(makeParticipants(5), 1), ['P2', 'P4']);

    expect(tournament.status).toBe(TournamentStatus.COMPLETED);
    expect(placementOrder(tournament)).toEqual(['P2', 'P1', 'P4', 'P3', 'P5']);
    expect((tournament.placements ?? []).map((placement) => placement.place).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('AC7: places whoever waits in the last round last', () => {
    const second = nextRound(playRound(start(makeParticipants(5), 2), ['P1', 'P3']));
    // Field 1: P1 v P3, field 2: P2 v P5; P4 waits.
    const tournament = playRound(second, ['P1', 'P5']);

    expect(placementOrder(tournament)).toEqual(['P1', 'P3', 'P5', 'P2', 'P4']);
  });
});

describe('Kaiserturnier: corrections', () => {
  const threeRounds = (): KaiserTournament =>
    playMixed(nextRound(playMixed(nextRound(playMixed(start(makeParticipants(4), 3))))));

  it('AC8: removes all later rounds when an earlier winner changes', () => {
    const before = threeRounds();
    const first = fieldsOf(before, 0)[0];

    const after = updateKaiserMatchResult(before, first.id, ...winFor(first, first.loser as string));

    expect(after.rounds).toHaveLength(1);
    expect(fieldsOf(after, 0)[0].winner).toBe(first.loser);
    expect(fieldsOf(after, 0)[1]).toEqual(fieldsOf(before, 0)[1]);
    expect(after.status).toBe(TournamentStatus.RUNNING);
    expect(after.placements ?? []).toEqual([]);
    // What the page uses to decide whether it has to ask first.
    expect(countDiscardedResults(before, after)).toBe(4);
  });

  it('AC8: keeps the corrected round and earlier ones and pairs again from the new result', () => {
    const before = threeRounds();
    const corrected = fieldsOf(before, 1)[0];

    const after = updateKaiserMatchResult(before, corrected.id, ...winFor(corrected, corrected.loser as string));

    expect(after.rounds).toHaveLength(2);
    expect(after.rounds[0]).toEqual(before.rounds[0]);
    const expected = expectedNextLineUp(after);
    expect(lineUp(nextRound(after), 2)).toEqual(expected);
  });

  it('AC8: keeps later rounds when the stored result is saved again unchanged', () => {
    const before = threeRounds();
    const first = fieldsOf(before, 0)[0];

    const after = updateKaiserMatchResult(before, first.id, first.result?.scoreA ?? 0, first.result?.scoreB ?? 0);

    expect(after.rounds).toEqual(before.rounds);
  });

  it('AC8: keeps later rounds when only the score of an earlier match changes and the winner stays', () => {
    const before = threeRounds();
    const first = fieldsOf(before, 0)[0];
    const [scoreA, scoreB] = winFor(first, first.winner as string).map((score) => score + 2);

    const after = updateKaiserMatchResult(before, first.id, scoreA, scoreB);

    expect(fieldsOf(after, 0)[0].result).toMatchObject({ scoreA, scoreB });
    expect(fieldsOf(after, 0)[0].winner).toBe(first.winner);
    expect(fieldsOf(after, 0)[1]).toEqual(fieldsOf(before, 0)[1]);
    expect(after.rounds.slice(1)).toEqual(before.rounds.slice(1));
    expect(after.status).toBe(before.status);
    expect(after.placements).toEqual(before.placements);
    expect(countDiscardedResults(before, after)).toBe(0);
  });

  it('AC7/AC8: recalculates the places when the last round is corrected', () => {
    const before = playRound(start(makeParticipants(4), 1), ['P1', 'P3']);

    const first = allMatches(before)[0];

    const after = updateKaiserMatchResult(before, first.id, ...winFor(first, 'P2'));

    expect(after.status).toBe(TournamentStatus.COMPLETED);
    expect(placementOrder(after)).toEqual(['P2', 'P1', 'P3', 'P4']);
  });
});

describe('Kaiserturnier: persistence and reset', () => {
  it('AC2: loads a started tournament unchanged and can be continued', () => {
    const tournament = playMixed(nextRound(playMixed(start(makeParticipants(5), 3))));

    saveTournament(tournament);
    const loaded = getTournament(NAME) as KaiserTournament;

    expect(loaded).toEqual(tournament);
    expect(lineUp(nextRound(loaded), 2)).toEqual(lineUp(nextRound(tournament), 2));
  });

  it('AC2: loads a completed tournament with its placements', () => {
    const tournament = playRound(start(makeParticipants(4), 1), ['P2', 'P4']);

    saveTournament(tournament);

    expect(getTournament(NAME)).toEqual(tournament);
  });

  it('AC2: resets to a draft that keeps participants and settings', () => {
    const reset = resetToDraft(playRound(start(makeParticipants(5), 1), ['P2', 'P4']));

    expect(reset).toMatchObject({
      status: TournamentStatus.DRAFT,
      rounds: [],
      placements: [],
      participants: makeParticipants(5),
      settings: { roundsCount: 1 },
    });
    expect(lineUp(startKaiserTournament(reset), 0)).toEqual([
      ['P1', 'P2'],
      ['P3', 'P4'],
    ]);
  });
});
