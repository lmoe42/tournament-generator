// Acceptance tests for specs/2026-11-30-weihnachtsturnier-rundensteuerung (AC1-AC15, logic level).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  assignChristmasPlayer,
  canCloseChristmasRound,
  canDrawNextChristmasKnockoutRound,
  canRedrawChristmasRound,
  canReopenChristmasRound,
  canResetChristmasToPots,
  canStartChristmasKnockout,
  closeChristmasRound,
  drawNextChristmasKnockoutRound,
  getChristmasStandings,
  isChristmasDuelEditable,
  isChristmasRoundClosed,
  redrawChristmasRound,
  reopenChristmasRound,
  resetChristmasToPots,
  startChristmasKnockout,
  startChristmasPreliminary,
  updateChristmasResult,
} from 'logic/christmasTournament';
import { ChristmasDuel, ChristmasRound, ChristmasTournament, TournamentStatus } from 'types';
import {
  byePlayers,
  closeLatestKnockout,
  closePreliminary,
  completePreliminary,
  createWithPots,
  enterDuel,
  installMemoryLocalStorage,
  makePlayers,
  placementMap,
  roundPlayers,
  seededRandom,
  startWithPotSizes,
  TEAM1_SWEEP,
  teamPlayers,
} from './christmas/helpers';

beforeEach(() => {
  installMemoryLocalStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

const key = (...players: string[]): string => [...players].sort().join('|');

const relationsOf = (duels: ChristmasDuel[]) => {
  const partners: string[] = [];
  const direct: string[] = [];
  const indirect: string[] = [];
  for (const { team1, team2 } of duels) {
    partners.push(key(team1.playerA, team1.playerB), key(team2.playerA, team2.playerB));
    direct.push(key(team1.playerA, team2.playerA), key(team1.playerB, team2.playerB));
    indirect.push(key(team1.playerA, team2.playerB), key(team1.playerB, team2.playerA));
  }
  return { partners, direct, indirect };
};

const duplicates = (values: string[]): string[] => values.filter((value, index) => values.indexOf(value) !== index);

const prelim = (tournament: ChristmasTournament, roundNumber: number): ChristmasRound => {
  const round = tournament.preliminaryRounds.find((candidate) => candidate.roundNumber === roundNumber);
  if (!round) {
    throw new Error(`No Vorrunde ${roundNumber}`);
  }
  return round;
};

const knockoutRoundsOf = (tournament: ChristmasTournament, roundNumber: number): ChristmasRound[] =>
  tournament.knockoutRounds.filter((round) => round.roundNumber === roundNumber);

/** The draw of a round without ids or results: teams, duels and byes. */
const drawOf = (round: ChristmasRound) => ({
  duels: round.duels.map((duel) => ({ team1: duel.team1, team2: duel.team2 })),
  teamBye: round.teamBye,
  playerBye: round.playerBye,
  thirdPlace: Boolean(round.thirdPlace),
});

const completeRound = (tournament: ChristmasTournament, round: ChristmasRound): ChristmasTournament =>
  round.duels.reduce((updated, duel) => enterDuel(updated, duel, TEAM1_SWEEP), tournament);

const completeKnockoutRound = (tournament: ChristmasTournament, roundNumber: number): ChristmasTournament =>
  knockoutRoundsOf(tournament, roundNumber).reduce(completeRound, tournament);

/** Preliminary done and closed, knockout started (5 + 5 players, 4 teams => semifinal). */
const semifinalStage = (seed: number, thirdPlaceMatch = false): ChristmasTournament =>
  startChristmasKnockout(
    closePreliminary(completePreliminary(startWithPotSizes(5, 5, seed, { knockoutSize: 4, thirdPlaceMatch }))),
    seededRandom(seed * 3),
  );

/** Semifinal played and closed, final (and third-place duel) drawn. */
const finalStage = (seed: number, thirdPlaceMatch: boolean): ChristmasTournament =>
  drawNextChristmasKnockoutRound(
    closeLatestKnockout(completeKnockoutRound(semifinalStage(seed, thirdPlaceMatch), 1)),
    seededRandom(seed * 5),
  );

type RepeatCounts = [partners: number, direct: number, indirect: number];

const repeatCounts = (duels: ChristmasDuel[], history: ChristmasDuel[]): RepeatCounts => {
  const earlier = relationsOf(history);
  const now = relationsOf(duels);
  const count = (current: string[], previous: string[]) => {
    const previousSet = new Set(previous);
    return current.filter((relation) => previousSet.has(relation)).length;
  };
  return [
    count(now.partners, earlier.partners),
    count(now.direct, earlier.direct),
    count(now.indirect, earlier.indirect),
  ];
};

const compareCounts = (left: RepeatCounts, right: RepeatCounts): number =>
  left[0] - right[0] || left[1] - right[1] || left[2] - right[2];

/**
 * Every possible round of duels for equally many A and B players (no byes): duel (a1, b1) vs (a2, b2).
 * Team1/team2 orientation is irrelevant for relations, so each split is produced once per team assignment.
 */
const allRounds = (playersA: string[], playersB: string[]): ChristmasDuel[][] => {
  if (playersA.length === 0) {
    return [[]];
  }
  const [a1, ...restA] = playersA;
  const result: ChristmasDuel[][] = [];
  for (const a2 of restA) {
    const remainingA = restA.filter((player) => player !== a2);
    for (const b1 of playersB) {
      for (const b2 of playersB) {
        if (b2 === b1) {
          continue;
        }
        const remainingB = playersB.filter((player) => player !== b1 && player !== b2);
        const duel: ChristmasDuel = {
          id: 'candidate',
          team1: { playerA: a1, playerB: b1 },
          team2: { playerA: a2, playerB: b2 },
          results: {},
        };
        for (const rest of allRounds(remainingA, remainingB)) {
          result.push([duel, ...rest]);
        }
      }
    }
  }
  return result;
};

/** Lexicographically minimal repeat counts over all draws of a knockout round's players. */
const expectMinimalKnockoutDraw = (drawn: ChristmasDuel[], history: ChristmasDuel[], label: string) => {
  const playersA = drawn.flatMap((duel) => [duel.team1.playerA, duel.team2.playerA]);
  const playersB = drawn.flatMap((duel) => [duel.team1.playerB, duel.team2.playerB]);
  const minimum = allRounds(playersA, playersB)
    .map((draw) => repeatCounts(draw, history))
    .sort(compareCounts)[0];

  expect(repeatCounts(drawn, history), label).toEqual(minimum);
};

const teamsAreAB = (tournament: ChristmasTournament, round: ChristmasRound) => {
  const teams = [...round.duels.flatMap((duel) => [duel.team1, duel.team2]), ...(round.teamBye ? [round.teamBye] : [])];
  for (const team of teams) {
    expect(tournament.pots.A).toContain(team.playerA);
    expect(tournament.pots.B).toContain(team.playerB);
  }
};

// ---------------------------------------------------------------------------------------------
// Zurück zur Topf-Einteilung
// ---------------------------------------------------------------------------------------------

describe('christmas round control: back to the pot assignment', () => {
  it('AC1: resets a running tournament (Vorrunde 1 open) to DRAFT, keeps pots, KO size and third place, drops rounds, results and lots', () => {
    const draft = createWithPots(makePlayers('A', 9), makePlayers('B', 9), {
      name: 'Reset',
      knockoutSize: 4,
      thirdPlaceMatch: true,
    });
    const started = startChristmasPreliminary(draft, seededRandom(1));
    let running = enterDuel(started, prelim(started, 1).duels[0], TEAM1_SWEEP);
    running = enterDuel(running, prelim(started, 2).duels[0], TEAM1_SWEEP);

    expect(canResetChristmasToPots(running)).toBe(true);
    const reset = resetChristmasToPots(running);

    expect(reset.status).toBe(TournamentStatus.DRAFT);
    expect(reset.name).toBe('Reset');
    expect(reset.participants).toEqual(draft.participants);
    expect(reset.pots).toEqual(draft.pots);
    expect(reset.settings.knockoutSize).toBe(4);
    expect(reset.settings.thirdPlaceMatch).toBe(true);
    expect(reset.preliminaryRounds).toEqual([]);
    expect(reset.knockoutRounds).toEqual([]);
    expect(Object.keys(reset.lots ?? {})).toHaveLength(0);
    expect(reset.placements ?? []).toEqual([]);
    for (const standing of getChristmasStandings(reset)) {
      expect(standing).toMatchObject({ points: 0, played: 0, matchesWon: 0, setsWon: 0, setsLost: 0, byes: 0 });
    }
  });

  it('AC1: the pot assignment is editable again after the reset', () => {
    const started = startWithPotSizes(5, 5, 2);
    const reset = resetChristmasToPots(started);

    const moved = assignChristmasPlayer(reset, 'A05', null);
    expect(moved.pots.A).not.toContain('A05');
  });

  it('AC1: is allowed while Vorrunde 1 is open even if every preliminary result is entered', () => {
    const done = completePreliminary(startWithPotSizes(4, 4, 3));

    expect(canResetChristmasToPots(done)).toBe(true);
    expect(resetChristmasToPots(done).status).toBe(TournamentStatus.DRAFT);
  });

  it('AC2: is not available once Vorrunde 1 is closed', () => {
    const started = startWithPotSizes(4, 4, 4);
    const closed = closeChristmasRound(completeRound(started, prelim(started, 1)), 'preliminary', 1);

    expect(canResetChristmasToPots(closed)).toBe(false);
    expect(() => resetChristmasToPots(closed)).toThrowError(/\S/);
  });

  it('AC2: is not available in the knockout phase', () => {
    const knockout = semifinalStage(1);

    expect(canResetChristmasToPots(knockout)).toBe(false);
    expect(() => resetChristmasToPots(knockout)).toThrowError(/\S/);
  });

  it('AC4: starting again after the reset draws 3 new rounds and new lots under the existing rules', () => {
    const started = startWithPotSizes(9, 8, 5);
    const reset = resetChristmasToPots(enterDuel(started, prelim(started, 1).duels[0], TEAM1_SWEEP));

    const restarted = startChristmasPreliminary(reset, seededRandom(77));

    expect(restarted.status).toBe(TournamentStatus.RUNNING);
    expect(restarted.preliminaryRounds).toHaveLength(3);
    expect(Object.keys(restarted.lots).sort()).toEqual([...restarted.participants].sort());
    expect(restarted.lots).not.toEqual(started.lots);
    for (const round of restarted.preliminaryRounds) {
      expect([...roundPlayers(round)].sort()).toEqual([...restarted.participants].sort());
      teamsAreAB(restarted, round);
      for (const duel of round.duels) {
        expect(duel.results).toEqual({});
      }
    }
    const { partners, direct } = relationsOf(restarted.preliminaryRounds.flatMap((round) => round.duels));
    expect(duplicates(partners)).toEqual([]);
    expect(duplicates(direct)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// Runde neu auslosen
// ---------------------------------------------------------------------------------------------

describe('christmas round control: redraw a preliminary round', () => {
  it.each([
    [8, 8],
    [9, 8],
    [5, 5],
    [7, 6],
  ])('AC5: pots %i + %i: redrawing one Vorrunde changes only teams, duels and byes of that round', (sizeA, sizeB) => {
    for (const seed of [1, 2, 3]) {
      for (const roundNumber of [1, 2, 3]) {
        const started = startWithPotSizes(sizeA, sizeB, seed);
        // A result in another round must not block the redraw and must survive it.
        const otherNumber = roundNumber === 1 ? 2 : 1;
        const tournament = enterDuel(started, prelim(started, otherNumber).duels[0], TEAM1_SWEEP);
        const label = `pots ${sizeA}+${sizeB} seed=${seed} round=${roundNumber}`;

        expect(canRedrawChristmasRound(tournament, 'preliminary', roundNumber), label).toBe(true);
        const redrawn = redrawChristmasRound(
          tournament,
          'preliminary',
          roundNumber,
          seededRandom(seed * 31 + roundNumber),
        );

        for (const other of [1, 2, 3].filter((number) => number !== roundNumber)) {
          expect(prelim(redrawn, other), label).toEqual(prelim(tournament, other));
        }
        expect(redrawn.preliminaryRounds).toHaveLength(3);
        expect(redrawn.pots).toEqual(tournament.pots);
        expect(redrawn.lots).toEqual(tournament.lots);
        expect(redrawn.participants).toEqual(tournament.participants);
        expect(redrawn.settings).toEqual(tournament.settings);
        expect(redrawn.status).toBe(TournamentStatus.RUNNING);
        expect(redrawn.knockoutRounds).toEqual([]);

        const before = prelim(tournament, roundNumber);
        const after = prelim(redrawn, roundNumber);
        expect(after.id).toBe(before.id);
        expect(redrawn.preliminaryRounds.indexOf(after)).toBe(tournament.preliminaryRounds.indexOf(before));
        expect([...roundPlayers(after)].sort(), label).toEqual([...tournament.participants].sort());
        expect(after.duels).toHaveLength(before.duels.length);
        expect(Boolean(after.teamBye)).toBe(Boolean(before.teamBye));
        expect(Boolean(after.playerBye)).toBe(Boolean(before.playerBye));
        teamsAreAB(redrawn, after);
        for (const duel of after.duels) {
          expect(duel.results).toEqual({});
        }
      }
    }
  });

  it('AC5: the redraw actually draws anew (differs from the previous draw for some seeds)', () => {
    const changed = [1, 2, 3, 4, 5, 6].filter((seed) => {
      const tournament = startWithPotSizes(8, 8, seed);
      const redrawn = redrawChristmasRound(tournament, 'preliminary', 2, seededRandom(seed + 100));
      return JSON.stringify(drawOf(prelim(redrawn, 2))) !== JSON.stringify(drawOf(prelim(tournament, 2)));
    });

    expect(changed.length).toBeGreaterThan(0);
  });

  it.each([
    [8, 8],
    [9, 8],
    [5, 5],
    [6, 5],
    [5, 6],
    [7, 7],
    [12, 12],
    [13, 12],
  ])(
    'AC6: pots %i + %i: no partner or direct repeat against the other rounds and no second bye after redraws',
    (sizeA, sizeB) => {
      for (const seed of [1, 2, 3]) {
        let tournament = startWithPotSizes(sizeA, sizeB, seed);
        // Redraw every round, including the middle one, in a mixed order.
        for (const [step, roundNumber] of [2, 1, 3, 2].entries()) {
          tournament = redrawChristmasRound(tournament, 'preliminary', roundNumber, seededRandom(seed * 97 + step));
          const label = `pots ${sizeA}+${sizeB} seed=${seed} step=${step}`;
          const { partners, direct } = relationsOf(tournament.preliminaryRounds.flatMap((round) => round.duels));

          expect(duplicates(partners), `partners ${label}`).toEqual([]);
          expect(duplicates(direct), `direct ${label}`).toEqual([]);

          // With valid pots there are always enough players for distinct byes across 3 rounds.
          const byes = tournament.preliminaryRounds.flatMap(byePlayers);
          expect(duplicates(byes), `second bye ${label}`).toEqual([]);
        }
      }
    },
  );

  it.each([
    [4, 4],
    [6, 6],
  ])(
    'AC6: pots %i + %i: the redrawn round has the minimal number of indirect repeats among all valid draws',
    (sizeA, sizeB) => {
      for (const seed of [1, 2, 3, 4]) {
        for (const roundNumber of [1, 2, 3]) {
          const tournament = startWithPotSizes(sizeA, sizeB, seed);
          const redrawn = redrawChristmasRound(tournament, 'preliminary', roundNumber, seededRandom(seed * 13));
          const others = redrawn.preliminaryRounds
            .filter((round) => round.roundNumber !== roundNumber)
            .flatMap((round) => round.duels);
          const otherRelations = relationsOf(others);
          const partnerSet = new Set(otherRelations.partners);
          const directSet = new Set(otherRelations.direct);
          const indirectSet = new Set(otherRelations.indirect);
          const indirectRepeats = (duels: ChristmasDuel[]) =>
            relationsOf(duels).indirect.filter((relation) => indirectSet.has(relation)).length;
          const isValid = (duels: ChristmasDuel[]) => {
            const relations = relationsOf(duels);
            return (
              relations.partners.every((relation) => !partnerSet.has(relation)) &&
              relations.direct.every((relation) => !directSet.has(relation))
            );
          };

          const minimum = Math.min(...allRounds(redrawn.pots.A, redrawn.pots.B).filter(isValid).map(indirectRepeats));

          expect(
            indirectRepeats(prelim(redrawn, roundNumber).duels),
            `pots ${sizeA}+${sizeB} seed=${seed} round=${roundNumber}`,
          ).toBe(minimum);
        }
      }
    },
  );

  it('AC6: leaves the round unchanged and explains why when no valid draw exists', () => {
    // Stored data whose rounds 1 and 3 already use every A-A pairing as direct opponents, so every
    // possible Vorrunde 2 would repeat a direct opponent.
    const base = startWithPotSizes(4, 4, 1);
    const duel = (id: string, a1: string, b1: string, a2: string, b2: string): ChristmasDuel => ({
      id,
      team1: { playerA: a1, playerB: b1 },
      team2: { playerA: a2, playerB: b2 },
      results: {},
    });
    const blocked: ChristmasTournament = {
      ...base,
      preliminaryRounds: [
        {
          ...prelim(base, 1),
          duels: [duel('x-1-1', 'A01', 'B01', 'A02', 'B02'), duel('x-1-2', 'A03', 'B03', 'A04', 'B04')],
        },
        prelim(base, 2),
        {
          ...prelim(base, 3),
          duels: [
            duel('x-3-1', 'A01', 'B02', 'A03', 'B04'),
            duel('x-3-2', 'A02', 'B01', 'A04', 'B03'),
            duel('x-3-3', 'A01', 'B03', 'A04', 'B01'),
            duel('x-3-4', 'A02', 'B04', 'A03', 'B02'),
          ],
        },
      ],
    };
    const snapshot = JSON.parse(JSON.stringify(blocked));

    expect(() => redrawChristmasRound(blocked, 'preliminary', 2, seededRandom(5))).toThrowError(/\S/);
    expect(blocked).toEqual(snapshot);
  });

  it('AC8: cannot redraw a Vorrunde in which at least one result is entered', () => {
    const started = startWithPotSizes(8, 8, 1);
    const withResult = updateChristmasResult(started, prelim(started, 2).duels[1].id, 'B', 3, 1);

    expect(canRedrawChristmasRound(withResult, 'preliminary', 2)).toBe(false);
    expect(() => redrawChristmasRound(withResult, 'preliminary', 2, seededRandom(1))).toThrowError(/\S/);
    // The other rounds have no result and stay redrawable.
    expect(canRedrawChristmasRound(withResult, 'preliminary', 1)).toBe(true);
    expect(canRedrawChristmasRound(withResult, 'preliminary', 3)).toBe(true);
  });

  it('AC9: cannot redraw a closed Vorrunde', () => {
    const started = startWithPotSizes(4, 4, 2);
    const closed = closeChristmasRound(completeRound(started, prelim(started, 1)), 'preliminary', 1);

    expect(canRedrawChristmasRound(closed, 'preliminary', 1)).toBe(false);
    expect(() => redrawChristmasRound(closed, 'preliminary', 1, seededRandom(1))).toThrowError(/\S/);
  });

  it('AC9: cannot redraw a Vorrunde once the knockout has started', () => {
    const knockout = semifinalStage(2);

    for (const roundNumber of [1, 2, 3]) {
      expect(canRedrawChristmasRound(knockout, 'preliminary', roundNumber)).toBe(false);
    }
  });

  it('AC10: redrawing a Vorrunde with the same seed gives the same draw', () => {
    const tournament = startWithPotSizes(9, 8, 42);

    const first = redrawChristmasRound(tournament, 'preliminary', 2, seededRandom(7));
    const second = redrawChristmasRound(tournament, 'preliminary', 2, seededRandom(7));

    expect(drawOf(prelim(second, 2))).toEqual(drawOf(prelim(first, 2)));
  });
});

describe('christmas round control: redraw the current knockout round', () => {
  it('AC7: redraws the first knockout round from the same players under the knockout rules (8 teams)', () => {
    for (const seed of [1, 2]) {
      const knockout = startChristmasKnockout(
        closePreliminary(completePreliminary(startWithPotSizes(9, 9, seed, { knockoutSize: 8 }))),
        seededRandom(seed),
      );
      const before = knockoutRoundsOf(knockout, 1);
      expect(canRedrawChristmasRound(knockout, 'knockout', 1)).toBe(true);

      const redrawn = redrawChristmasRound(knockout, 'knockout', 1, seededRandom(seed + 50));
      const after = knockoutRoundsOf(redrawn, 1);
      const playersOf = (rounds: ChristmasRound[], side: 'playerA' | 'playerB') =>
        rounds
          .flatMap((round) => round.duels)
          .flatMap((duel) => [duel.team1[side], duel.team2[side]])
          .sort();

      expect(redrawn.knockoutRounds).toHaveLength(1);
      expect(after).toHaveLength(1);
      expect(after[0].duels).toHaveLength(4);
      expect(playersOf(after, 'playerA')).toEqual(playersOf(before, 'playerA'));
      expect(playersOf(after, 'playerB')).toEqual(playersOf(before, 'playerB'));
      teamsAreAB(redrawn, after[0]);
      for (const duel of after[0].duels) {
        expect(duel.results).toEqual({});
      }
      expect(redrawn.preliminaryRounds).toEqual(knockout.preliminaryRounds);
      expect(redrawn.lots).toEqual(knockout.lots);
    }
  });

  it('AC7: the redrawn semifinal is a lexicographically minimal draw (partner, direct, indirect repeats)', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const knockout = semifinalStage(seed);
      const redrawn = redrawChristmasRound(knockout, 'knockout', 1, seededRandom(seed * 11));
      const history = redrawn.preliminaryRounds.flatMap((round) => round.duels);

      expectMinimalKnockoutDraw(knockoutRoundsOf(redrawn, 1)[0].duels, history, `semifinal seed=${seed}`);
    }
  });

  it('AC7: final and third-place duel are redrawn together, each from its own players and minimal', () => {
    for (const seed of [1, 2, 3, 4]) {
      const tournament = finalStage(seed, true);
      const before = knockoutRoundsOf(tournament, 2);
      expect(before).toHaveLength(2);

      const redrawn = redrawChristmasRound(tournament, 'knockout', 2, seededRandom(seed * 17));
      const after = knockoutRoundsOf(redrawn, 2);
      const finalOf = (rounds: ChristmasRound[]) => rounds.find((round) => !round.thirdPlace) as ChristmasRound;
      const thirdOf = (rounds: ChristmasRound[]) => rounds.find((round) => round.thirdPlace) as ChristmasRound;
      const players = (round: ChristmasRound) => roundPlayers(round).sort();
      const history = [
        ...redrawn.preliminaryRounds.flatMap((round) => round.duels),
        ...knockoutRoundsOf(redrawn, 1).flatMap((round) => round.duels),
      ];

      expect(after).toHaveLength(2);
      expect(finalOf(after)).toBeDefined();
      expect(thirdOf(after)).toBeDefined();
      expect(finalOf(after).duels).toHaveLength(1);
      expect(thirdOf(after).duels).toHaveLength(1);
      expect(players(finalOf(after))).toEqual(players(finalOf(before)));
      expect(players(thirdOf(after))).toEqual(players(thirdOf(before)));
      expect(knockoutRoundsOf(redrawn, 1)).toEqual(knockoutRoundsOf(tournament, 1));
      teamsAreAB(redrawn, finalOf(after));
      teamsAreAB(redrawn, thirdOf(after));
      expectMinimalKnockoutDraw(finalOf(after).duels, history, `final seed=${seed}`);
      expectMinimalKnockoutDraw(thirdOf(after).duels, history, `third place seed=${seed}`);
      expect(redrawn.status).toBe(TournamentStatus.RUNNING);
    }
  });

  it('AC7: redrawing final and third-place duel draws anew for some seeds', () => {
    const changed = [1, 2, 3, 4, 5, 6, 7, 8].filter((seed) => {
      const tournament = finalStage(seed, true);
      const redrawn = redrawChristmasRound(tournament, 'knockout', 2, seededRandom(seed + 1000));
      return (
        JSON.stringify(knockoutRoundsOf(redrawn, 2).map(drawOf)) !==
        JSON.stringify(knockoutRoundsOf(tournament, 2).map(drawOf))
      );
    });

    expect(changed.length).toBeGreaterThan(0);
  });

  it('AC7: only the current knockout round can be redrawn', () => {
    const tournament = finalStage(1, false);

    expect(canRedrawChristmasRound(tournament, 'knockout', 1)).toBe(false);
    expect(() => redrawChristmasRound(tournament, 'knockout', 1, seededRandom(1))).toThrowError(/\S/);
    expect(canRedrawChristmasRound(tournament, 'knockout', 2)).toBe(true);
  });

  it('AC8: cannot redraw a knockout round in which at least one result is entered', () => {
    const knockout = semifinalStage(3);
    const withResult = updateChristmasResult(knockout, knockout.knockoutRounds[0].duels[0].id, 'team', 3, 2);

    expect(canRedrawChristmasRound(withResult, 'knockout', 1)).toBe(false);
    expect(() => redrawChristmasRound(withResult, 'knockout', 1, seededRandom(1))).toThrowError(/\S/);
  });

  it('AC8: a result in the third-place duel blocks redrawing the final step too', () => {
    const tournament = finalStage(2, true);
    const third = knockoutRoundsOf(tournament, 2).find((round) => round.thirdPlace) as ChristmasRound;
    const withResult = updateChristmasResult(tournament, third.duels[0].id, 'A', 3, 0);

    expect(canRedrawChristmasRound(withResult, 'knockout', 2)).toBe(false);
  });

  it('AC9: cannot redraw a closed knockout round', () => {
    const closed = closeLatestKnockout(completeKnockoutRound(semifinalStage(4), 1));

    expect(canRedrawChristmasRound(closed, 'knockout', 1)).toBe(false);
    expect(() => redrawChristmasRound(closed, 'knockout', 1, seededRandom(1))).toThrowError(/\S/);
  });

  it('AC10: redrawing a knockout round with the same seed gives the same draw', () => {
    const tournament = finalStage(5, true);

    const first = redrawChristmasRound(tournament, 'knockout', 2, seededRandom(9));
    const second = redrawChristmasRound(tournament, 'knockout', 2, seededRandom(9));

    expect(knockoutRoundsOf(second, 2).map(drawOf)).toEqual(knockoutRoundsOf(first, 2).map(drawOf));
  });
});

// ---------------------------------------------------------------------------------------------
// Runde abschliessen
// ---------------------------------------------------------------------------------------------

describe('christmas round control: close and reopen rounds', () => {
  it('AC11: a Vorrunde with an incomplete duel cannot be closed', () => {
    const started = startWithPotSizes(4, 4, 1);
    const [first, second] = prelim(started, 1).duels;
    let partial = enterDuel(started, first, TEAM1_SWEEP);
    partial = updateChristmasResult(partial, second.id, 'A', 3, 0);
    partial = updateChristmasResult(partial, second.id, 'B', 3, 0);

    expect(isChristmasRoundClosed(started, 'preliminary', 1)).toBe(false);
    expect(canCloseChristmasRound(started, 'preliminary', 1)).toBe(false);
    expect(canCloseChristmasRound(partial, 'preliminary', 1)).toBe(false);
    expect(() => closeChristmasRound(partial, 'preliminary', 1)).toThrowError(/\S/);
  });

  it('AC11: closing a complete Vorrunde marks it closed and locks its results', () => {
    const started = startWithPotSizes(4, 4, 2);
    const complete = completeRound(started, prelim(started, 1));
    expect(canCloseChristmasRound(complete, 'preliminary', 1)).toBe(true);

    const closed = closeChristmasRound(complete, 'preliminary', 1);
    const duel = prelim(closed, 1).duels[0];

    expect(isChristmasRoundClosed(closed, 'preliminary', 1)).toBe(true);
    expect(isChristmasRoundClosed(closed, 'preliminary', 2)).toBe(false);
    expect(isChristmasDuelEditable(closed, duel.id)).toBe(false);
    expect(() => updateChristmasResult(closed, duel.id, 'A', 0, 3)).toThrowError(/\S/);
    // Rounds that are not closed stay editable.
    const open = prelim(closed, 2).duels[0];
    expect(isChristmasDuelEditable(closed, open.id)).toBe(true);
    expect(() => updateChristmasResult(closed, open.id, 'A', 0, 3)).not.toThrow();
  });

  it('AC11: Vorrunde n + 1 can be closed once Vorrunde n is closed', () => {
    const done = completePreliminary(startWithPotSizes(5, 4, 3));
    const one = closeChristmasRound(done, 'preliminary', 1);

    expect(canCloseChristmasRound(one, 'preliminary', 2)).toBe(true);
    const two = closeChristmasRound(one, 'preliminary', 2);
    expect(isChristmasRoundClosed(two, 'preliminary', 2)).toBe(true);
    expect(canCloseChristmasRound(two, 'preliminary', 3)).toBe(true);
  });

  it('AC11: closing a complete knockout round marks it closed and locks its results', () => {
    const complete = completeKnockoutRound(semifinalStage(5), 1);
    expect(canCloseChristmasRound(complete, 'knockout', 1)).toBe(true);

    const closed = closeChristmasRound(complete, 'knockout', 1);
    const duel = knockoutRoundsOf(closed, 1)[0].duels[0];

    expect(isChristmasRoundClosed(closed, 'knockout', 1)).toBe(true);
    expect(isChristmasDuelEditable(closed, duel.id)).toBe(false);
    expect(() => updateChristmasResult(closed, duel.id, 'A', 0, 3)).toThrowError(/\S/);
  });

  it('AC12: Vorrunde n + 1 cannot be closed while Vorrunde n is open, but results can be entered in every Vorrunde', () => {
    const started = startWithPotSizes(4, 4, 6);
    // Vorrunde 2 and 3 complete, Vorrunde 1 has no result yet.
    let tournament = completeRound(started, prelim(started, 2));
    tournament = completeRound(tournament, prelim(started, 3));

    expect(canCloseChristmasRound(tournament, 'preliminary', 2)).toBe(false);
    expect(() => closeChristmasRound(tournament, 'preliminary', 2)).toThrowError(/\S/);
    expect(canCloseChristmasRound(tournament, 'preliminary', 3)).toBe(false);

    // Vorrunde 1 complete but still open: Vorrunde 2 still cannot be closed.
    tournament = completeRound(tournament, prelim(started, 1));
    expect(canCloseChristmasRound(tournament, 'preliminary', 2)).toBe(false);
    expect(prelim(tournament, 2).duels.every((duel) => isChristmasDuelEditable(tournament, duel.id))).toBe(true);
  });

  it('AC12: results can be entered in Vorrunde 3 while Vorrunde 1 and 2 are open', () => {
    const started = startWithPotSizes(5, 5, 7);
    const duel = prelim(started, 3).duels[0];

    expect(isChristmasDuelEditable(started, duel.id)).toBe(true);
    const updated = updateChristmasResult(started, duel.id, 'team', 3, 2);
    expect(prelim(updated, 3).duels[0].results.team).toMatchObject({ scoreA: 3, scoreB: 2 });
  });

  it('AC13: a reopened Vorrunde is editable again', () => {
    const done = completePreliminary(startWithPotSizes(4, 4, 8));
    const closed = closeChristmasRound(done, 'preliminary', 1);
    const duel = prelim(closed, 1).duels[0];

    expect(canReopenChristmasRound(closed, 'preliminary', 1)).toBe(true);
    const reopened = reopenChristmasRound(closed, 'preliminary', 1);

    expect(isChristmasRoundClosed(reopened, 'preliminary', 1)).toBe(false);
    expect(isChristmasDuelEditable(reopened, duel.id)).toBe(true);
    const corrected = updateChristmasResult(reopened, duel.id, 'A', 0, 3);
    expect(prelim(corrected, 1).duels[0].results.A).toMatchObject({ scoreA: 0, scoreB: 3 });
  });

  it('AC13: a Vorrunde cannot be reopened once the following Vorrunde is closed', () => {
    const done = completePreliminary(startWithPotSizes(4, 4, 9));
    const twoClosed = closeChristmasRound(closeChristmasRound(done, 'preliminary', 1), 'preliminary', 2);

    expect(canReopenChristmasRound(twoClosed, 'preliminary', 1)).toBe(false);
    expect(() => reopenChristmasRound(twoClosed, 'preliminary', 1)).toThrowError(/\S/);
    expect(canReopenChristmasRound(twoClosed, 'preliminary', 2)).toBe(true);

    const reopenedTwo = reopenChristmasRound(twoClosed, 'preliminary', 2);
    expect(canReopenChristmasRound(reopenedTwo, 'preliminary', 1)).toBe(true);
  });

  it('AC13: the last Vorrunde can be reopened until the knockout starts', () => {
    const closedAll = closePreliminary(completePreliminary(startWithPotSizes(5, 5, 10, { knockoutSize: 4 })));

    expect(canReopenChristmasRound(closedAll, 'preliminary', 3)).toBe(true);
    expect(isChristmasRoundClosed(reopenChristmasRound(closedAll, 'preliminary', 3), 'preliminary', 3)).toBe(false);

    const knockout = startChristmasKnockout(closedAll, seededRandom(10));
    expect(canReopenChristmasRound(knockout, 'preliminary', 3)).toBe(false);
    expect(() => reopenChristmasRound(knockout, 'preliminary', 3)).toThrowError(/\S/);
  });

  it('AC13: a knockout round can be reopened until the next knockout round is drawn', () => {
    const closed = closeLatestKnockout(completeKnockoutRound(semifinalStage(6), 1));
    const duel = knockoutRoundsOf(closed, 1)[0].duels[0];

    expect(canReopenChristmasRound(closed, 'knockout', 1)).toBe(true);
    const reopened = reopenChristmasRound(closed, 'knockout', 1);
    expect(isChristmasRoundClosed(reopened, 'knockout', 1)).toBe(false);
    expect(isChristmasDuelEditable(reopened, duel.id)).toBe(true);
    expect(() => updateChristmasResult(reopened, duel.id, 'A', 0, 3)).not.toThrow();

    const next = drawNextChristmasKnockoutRound(closed, seededRandom(6));
    expect(canReopenChristmasRound(next, 'knockout', 1)).toBe(false);
    expect(() => reopenChristmasRound(next, 'knockout', 1)).toThrowError(/\S/);
  });

  it('AC13: an open round cannot be reopened', () => {
    const started = startWithPotSizes(4, 4, 11);

    expect(canReopenChristmasRound(started, 'preliminary', 1)).toBe(false);
  });

  it('AC14: the knockout cannot start until all 3 Vorrunden are closed, even if every duel is complete', () => {
    const done = completePreliminary(startWithPotSizes(5, 5, 12, { knockoutSize: 4 }));

    expect(canStartChristmasKnockout(done)).toBe(false);
    expect(() => startChristmasKnockout(done, seededRandom(1))).toThrowError(/\S/);

    const twoClosed = closeChristmasRound(closeChristmasRound(done, 'preliminary', 1), 'preliminary', 2);
    expect(canStartChristmasKnockout(twoClosed)).toBe(false);

    const allClosed = closeChristmasRound(twoClosed, 'preliminary', 3);
    expect(canStartChristmasKnockout(allClosed)).toBe(true);
    expect(startChristmasKnockout(allClosed, seededRandom(1)).knockoutRounds).toHaveLength(1);
  });

  it('AC14: the next knockout round cannot be drawn until the current one is closed', () => {
    const complete = completeKnockoutRound(semifinalStage(7), 1);

    expect(canDrawNextChristmasKnockoutRound(complete)).toBe(false);
    expect(() => drawNextChristmasKnockoutRound(complete, seededRandom(1))).toThrowError(/\S/);

    const closed = closeLatestKnockout(complete);
    expect(canDrawNextChristmasKnockoutRound(closed)).toBe(true);
  });

  it('AC15: the tournament completes only when the final with third-place duel is closed', () => {
    const tournament = finalStage(8, true);
    const [finalRound, thirdRound] = [
      knockoutRoundsOf(tournament, 2).find((round) => !round.thirdPlace) as ChristmasRound,
      knockoutRoundsOf(tournament, 2).find((round) => round.thirdPlace) as ChristmasRound,
    ];

    // Final complete, third-place duel not yet: cannot close.
    const finalOnly = completeRound(tournament, finalRound);
    expect(canCloseChristmasRound(finalOnly, 'knockout', 2)).toBe(false);

    const allEntered = completeRound(finalOnly, thirdRound);
    expect(allEntered.status).toBe(TournamentStatus.RUNNING);
    expect(allEntered.placements ?? []).toEqual([]);
    expect(canCloseChristmasRound(allEntered, 'knockout', 2)).toBe(true);

    const closed = closeChristmasRound(allEntered, 'knockout', 2);
    const places = placementMap(closed);
    const finalDuel = finalRound.duels[0];
    const thirdDuel = thirdRound.duels[0];

    expect(isChristmasRoundClosed(closed, 'knockout', 2)).toBe(true);
    expect(closed.status).toBe(TournamentStatus.COMPLETED);
    expect(closed.placements).toHaveLength(closed.participants.length);
    for (const player of teamPlayers(finalDuel, 'team1')) expect(places[player]).toBe(1);
    for (const player of teamPlayers(finalDuel, 'team2')) expect(places[player]).toBe(2);
    for (const player of teamPlayers(thirdDuel, 'team1')) expect(places[player]).toBe(3);
    for (const player of teamPlayers(thirdDuel, 'team2')) expect(places[player]).toBe(4);
  });

  it('AC15: without third-place duel the tournament completes when the final is closed, not before', () => {
    const knockout = startChristmasKnockout(
      closePreliminary(completePreliminary(startWithPotSizes(4, 4, 9, { knockoutSize: 2 }))),
      seededRandom(9),
    );
    const finalDuel = knockout.knockoutRounds[0].duels[0];
    const entered = enterDuel(knockout, finalDuel, TEAM1_SWEEP);

    expect(entered.status).toBe(TournamentStatus.RUNNING);
    expect(entered.placements ?? []).toEqual([]);

    const closed = closeChristmasRound(entered, 'knockout', 1);
    const places = placementMap(closed);
    expect(closed.status).toBe(TournamentStatus.COMPLETED);
    for (const player of teamPlayers(finalDuel, 'team1')) expect(places[player]).toBe(1);
    for (const player of teamPlayers(finalDuel, 'team2')) expect(places[player]).toBe(2);
  });
});
