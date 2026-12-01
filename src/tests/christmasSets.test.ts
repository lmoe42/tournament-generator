// Acceptance tests for specs/2026-11-30-weihnachtsturnier-rundensteuerung (AC16-AC20: set scores, persistence).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  canCloseChristmasRound,
  canDrawNextChristmasKnockoutRound,
  canStartChristmasKnockout,
  closeChristmasRound,
  drawNextChristmasKnockoutRound,
  getChristmasStandings,
  isChristmasRoundClosed,
  startChristmasKnockout,
  updateChristmasResult,
  updateChristmasSetResults,
} from 'logic/christmasTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { ChristmasMatchKind, ChristmasTournament, TournamentStatus } from 'types';
import {
  closePreliminary,
  completePreliminary,
  enterDuel,
  installMemoryLocalStorage,
  playWholeTournament,
  seededRandom,
  startWithPotSizes,
  TEAM1_SWEEP,
} from './christmas/helpers';

let storage: Map<string, string>;

beforeEach(() => {
  storage = installMemoryLocalStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

type SetScore = { scoreA: number; scoreB: number };

const sets = (...scores: Array<[number, number]>): SetScore[] => scores.map(([scoreA, scoreB]) => ({ scoreA, scoreB }));

const EXAMPLE_SETS = sets([11, 7], [9, 11], [11, 5], [11, 8]);

/** Recursively removes the fields this spec adds (round `closed`, match `sets`), giving the old data shape. */
const stripNewFields = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(stripNewFields);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([field]) => field !== 'closed' && field !== 'sets')
        .map(([field, inner]) => [field, stripNewFields(inner)]),
    );
  }
  return value;
};

describe('christmas set scores', () => {
  it('AC16: derives 3:1 from the sets 11:7, 9:11, 11:5, 11:8 and stores the sets', () => {
    const started = startWithPotSizes(4, 4, 1);
    const duel = started.preliminaryRounds[0].duels[0];

    const updated = updateChristmasSetResults(started, duel.id, 'A', EXAMPLE_SETS);
    const result = updated.preliminaryRounds[0].duels[0].results.A;

    expect(result).toMatchObject({ scoreA: 3, scoreB: 1 });
    expect((result as { sets?: SetScore[] }).sets).toEqual(EXAMPLE_SETS);
  });

  it.each<[string, SetScore[], number, number]>([
    ['3:0', sets([11, 3], [11, 4], [11, 9]), 3, 0],
    ['2:3', sets([11, 3], [4, 11], [11, 9], [7, 11], [9, 11]), 2, 3],
    ['0:3 with high scores', sets([20, 22], [0, 11], [13, 15]), 0, 3],
  ])('AC16: derives %s from the set points (scoreA is the team1 side)', (_, setScores, scoreA, scoreB) => {
    const started = startWithPotSizes(4, 4, 2);
    const duel = started.preliminaryRounds[1].duels[1];

    for (const kind of ['A', 'B', 'team'] as ChristmasMatchKind[]) {
      const updated = updateChristmasSetResults(started, duel.id, kind, setScores);
      expect(updated.preliminaryRounds[1].duels[1].results[kind]).toMatchObject({ scoreA, scoreB, sets: setScores });
    }
  });

  it('AC16: set results work in the knockout phase too', () => {
    const knockout = startChristmasKnockout(
      closePreliminary(completePreliminary(startWithPotSizes(5, 5, 3, { knockoutSize: 4 }))),
      () => 0.5,
    );
    const duel = knockout.knockoutRounds[0].duels[0];

    const updated = updateChristmasSetResults(knockout, duel.id, 'team', EXAMPLE_SETS);
    expect(updated.knockoutRounds[0].duels[0].results.team).toMatchObject({ scoreA: 3, scoreB: 1, sets: EXAMPLE_SETS });
  });

  it.each<[string, SetScore[]]>([
    ['a tied set', sets([11, 7], [10, 10], [11, 5], [11, 8])],
    ['a negative value', sets([11, 7], [-1, 11], [11, 5], [11, 8])],
    ['a non-integer value', sets([11, 7], [9.5, 11], [11, 5], [11, 8])],
    ['a non-numeric value', sets([11, 7], [Number.NaN, 11], [11, 5], [11, 8])],
    ['only 2 sets won by anyone (2:0)', sets([11, 7], [11, 5])],
    ['2:2 without a deciding set', sets([11, 7], [5, 11], [11, 5], [8, 11])],
    ['4 sets won by one player', sets([11, 7], [11, 5], [5, 11], [11, 8], [11, 2])],
    ['a set after the 3rd set win', sets([11, 7], [11, 5], [11, 8], [5, 11])],
    ['two sets after the 3rd set win', sets([11, 7], [5, 11], [11, 5], [11, 8], [3, 11], [4, 11])],
    ['no sets at all', []],
  ])('AC17: rejects set points with %s with an error message', (_, setScores) => {
    const started = startWithPotSizes(4, 4, 4);
    const duel = started.preliminaryRounds[0].duels[0];
    const snapshot = JSON.parse(JSON.stringify(started));

    expect(() => updateChristmasSetResults(started, duel.id, 'A', setScores)).toThrowError(/\S/);
    expect(started).toEqual(snapshot);
  });

  it('AC18: a plain set score without set points is still accepted', () => {
    const started = startWithPotSizes(4, 4, 5);
    const duel = started.preliminaryRounds[0].duels[0];

    const updated = updateChristmasResult(started, duel.id, 'B', 3, 2);
    const result = updated.preliminaryRounds[0].duels[0].results.B;

    expect(result).toMatchObject({ scoreA: 3, scoreB: 2 });
    expect((result as { sets?: SetScore[] }).sets ?? []).toEqual([]);
  });

  it('AC18: set points and plain scores can be mixed within one duel and complete it', () => {
    const started = startWithPotSizes(4, 4, 6);
    const duel = started.preliminaryRounds[0].duels[0];

    let updated = updateChristmasSetResults(started, duel.id, 'A', EXAMPLE_SETS);
    updated = updateChristmasResult(updated, duel.id, 'B', 3, 2);
    updated = updateChristmasResult(updated, duel.id, 'team', 0, 3);

    expect(Object.keys(updated.preliminaryRounds[0].duels[0].results).sort()).toEqual(['A', 'B', 'team']);
  });

  it('AC19: points, wins, set difference and ranking are identical with and without set points', () => {
    const started = startWithPotSizes(5, 5, 7);
    const setsFor: Record<ChristmasMatchKind, SetScore[]> = {
      A: EXAMPLE_SETS, // 3:1
      B: sets([11, 9], [3, 11], [11, 13], [11, 6], [9, 11]), // 2:3
      team: sets([2, 11], [0, 11], [12, 14]), // 0:3
    };
    const plain: Record<ChristmasMatchKind, [number, number]> = { A: [3, 1], B: [2, 3], team: [0, 3] };

    let withSets: ChristmasTournament = started;
    let withoutSets: ChristmasTournament = started;
    for (const round of started.preliminaryRounds) {
      for (const duel of round.duels) {
        for (const kind of ['A', 'B', 'team'] as ChristmasMatchKind[]) {
          withSets = updateChristmasSetResults(withSets, duel.id, kind, setsFor[kind]);
          withoutSets = updateChristmasResult(withoutSets, duel.id, kind, plain[kind][0], plain[kind][1]);
        }
      }
    }

    const standingsWith = getChristmasStandings(withSets);
    expect(standingsWith).toEqual(getChristmasStandings(withoutSets));
    // Sanity: the set points (e.g. 11 per set) did not leak into the set counts.
    expect(Math.max(...standingsWith.map((standing) => standing.setsWon))).toBeLessThanOrEqual(3 * 3 * 2);
    expect(canStartChristmasKnockout(closePreliminary(withSets))).toBe(true);
  });
});

describe('christmas persistence with round status and set scores', () => {
  it('AC20: keeps all set points and the round status after saving and loading', () => {
    const started = startWithPotSizes(4, 4, 8);
    const [duelOne, duelTwo] = started.preliminaryRounds[0].duels;
    let tournament = updateChristmasSetResults(started, duelOne.id, 'A', EXAMPLE_SETS);
    tournament = updateChristmasSetResults(
      tournament,
      duelOne.id,
      'B',
      sets([11, 3], [4, 11], [11, 9], [7, 11], [9, 11]),
    );
    tournament = updateChristmasResult(tournament, duelOne.id, 'team', 3, 0);
    tournament = enterDuel(tournament, duelTwo, TEAM1_SWEEP);
    tournament = closeChristmasRound(tournament, 'preliminary', 1);
    saveTournament(tournament);

    const loaded = getTournament(tournament.name) as ChristmasTournament;

    expect(stripNewFields(loaded)).toEqual(stripNewFields(tournament));
    const results = loaded.preliminaryRounds[0].duels[0].results;
    expect(results.A).toMatchObject({ scoreA: 3, scoreB: 1, sets: EXAMPLE_SETS });
    expect(results.B).toMatchObject({ scoreA: 2, scoreB: 3, sets: sets([11, 3], [4, 11], [11, 9], [7, 11], [9, 11]) });
    expect((results.team as { sets?: SetScore[] }).sets ?? []).toEqual([]);
    expect(isChristmasRoundClosed(loaded, 'preliminary', 1)).toBe(true);
    expect(isChristmasRoundClosed(loaded, 'preliminary', 2)).toBe(false);
  });

  it('AC20: a stored running tournament without set points and round status loads unchanged and keeps working', () => {
    const started = startWithPotSizes(5, 5, 9, { knockoutSize: 4 });
    const running = enterDuel(started, started.preliminaryRounds[0].duels[0], TEAM1_SWEEP);
    const legacy = stripNewFields(
      JSON.parse(JSON.stringify({ ...running, name: 'Legacy running' })),
    ) as ChristmasTournament;
    storage.set('existingTournaments', JSON.stringify([legacy]));

    const loaded = getTournament('Legacy running') as ChristmasTournament;

    expect(stripNewFields(loaded)).toEqual(legacy);
    expect(loaded.status).toBe(TournamentStatus.RUNNING);
    for (const roundNumber of [1, 2, 3]) {
      expect(isChristmasRoundClosed(loaded, 'preliminary', roundNumber)).toBe(false);
    }

    // It keeps working: results, closing all rounds and starting the knockout.
    const done = completePreliminary(loaded);
    const closed = closePreliminary(done);
    expect(canStartChristmasKnockout(closed)).toBe(true);
    expect(startChristmasKnockout(closed, () => 0.3).knockoutRounds).toHaveLength(1);
  });

  it('AC20: a stored tournament in the knockout phase without round status loads unchanged and can be played to the end', () => {
    // Semifinal drawn and fully entered; no round carries a round status (old data).
    const knockout = startChristmasKnockout(
      closePreliminary(completePreliminary(startWithPotSizes(5, 5, 10, { knockoutSize: 4, thirdPlaceMatch: true }))),
      seededRandom(10),
    );
    const semifinalDone = knockout.knockoutRounds[0].duels.reduce(
      (updated, duel) => enterDuel(updated, duel, TEAM1_SWEEP),
      knockout,
    );
    const legacy = stripNewFields(
      JSON.parse(JSON.stringify({ ...semifinalDone, name: 'Legacy knockout' })),
    ) as ChristmasTournament;
    storage.set('existingTournaments', JSON.stringify([legacy]));

    const loaded = getTournament('Legacy knockout') as ChristmasTournament;

    expect(stripNewFields(loaded)).toEqual(legacy);
    expect(loaded.status).toBe(TournamentStatus.RUNNING);

    // The current knockout round can be closed although the old Vorrunden carry no round status.
    expect(canCloseChristmasRound(loaded, 'knockout', 1)).toBe(true);
    const semifinalClosed = closeChristmasRound(loaded, 'knockout', 1);
    expect(canDrawNextChristmasKnockoutRound(semifinalClosed)).toBe(true);

    const finals = drawNextChristmasKnockoutRound(semifinalClosed, seededRandom(11));
    const finalRounds = finals.knockoutRounds.filter((round) => round.roundNumber === 2);
    expect(finalRounds).toHaveLength(2);
    const entered = finalRounds
      .flatMap((round) => round.duels)
      .reduce((updated, duel) => enterDuel(updated, duel, TEAM1_SWEEP), finals);
    expect(entered.status).toBe(TournamentStatus.RUNNING);

    const completed = closeChristmasRound(entered, 'knockout', 2);
    expect(completed.status).toBe(TournamentStatus.COMPLETED);
    expect(completed.placements).toHaveLength(completed.participants.length);
  });

  it('AC20: a stored completed tournament without round status stays completed with its placements', () => {
    const { final } = playWholeTournament(5, 5, 4, true, 2);
    const legacy = stripNewFields(JSON.parse(JSON.stringify({ ...final, name: 'Legacy done' }))) as ChristmasTournament;
    storage.set('existingTournaments', JSON.stringify([legacy]));

    const loaded = getTournament('Legacy done') as ChristmasTournament;

    expect(stripNewFields(loaded)).toEqual(legacy);
    expect(loaded.status).toBe(TournamentStatus.COMPLETED);
    expect(loaded.placements).toEqual(legacy.placements);
    expect(getChristmasStandings(loaded)).toEqual(getChristmasStandings(legacy));
  });
});
