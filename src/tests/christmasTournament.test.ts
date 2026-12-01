import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  assignChristmasPlayer,
  canStartChristmasKnockout,
  createChristmasTournament,
  drawNextChristmasKnockoutRound,
  getChristmasKnockoutSizeOptions,
  getChristmasPotError,
  getChristmasStandings,
  getDefaultChristmasKnockoutSize,
  startChristmasKnockout,
  startChristmasPreliminary,
  updateChristmasResult,
} from 'logic/christmasTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { ChristmasDuel, ChristmasTournament, TournamentStatus, TournamentTypes } from 'types';
import {
  byePlayers,
  closeLatestKnockout,
  closePreliminary,
  completePreliminary,
  createWithPots,
  DuelScores,
  duelPlayers,
  enterDuel,
  installMemoryLocalStorage,
  makePlayers,
  placementMap,
  playWholeTournament,
  roundPlayers,
  seededRandom,
  startWithPotSizes,
  TEAM1_SWEEP,
  teamPlayers,
  VALID_SCORES,
} from './christmas/helpers';

const SEEDS = [1, 2, 3];

beforeEach(() => {
  installMemoryLocalStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const unassigned = (tournament: ChristmasTournament): string[] =>
  tournament.participants.filter(
    (player) => !tournament.pots.A.includes(player) && !tournament.pots.B.includes(player),
  );

const standingOf = (tournament: ChristmasTournament, player: string) => {
  const standing = getChristmasStandings(tournament).find((candidate) => candidate.participant === player);
  if (!standing) {
    throw new Error(`No standing for ${player}`);
  }
  return standing;
};

const key = (...players: string[]): string => [...players].sort().join('|');

/** Partnerships (A+B in a played duel), direct (A-A, B-B) and indirect (A-B across teams) opponents. */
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

const potSplits = (n: number, seedIndex: number): [number, number] => {
  const larger = Math.ceil(n / 2);
  const smaller = Math.floor(n / 2);
  // Alternate which pot is the larger one for odd n.
  return seedIndex % 2 === 0 ? [larger, smaller] : [smaller, larger];
};

describe('christmasTournament', () => {
  describe('creation and pots', () => {
    it('AC1: creates a DRAFT tournament with every player unassigned and the third-place option stored', () => {
      const participants = makePlayers('P', 8);
      const withThird = createChristmasTournament({ name: 'X', participants, thirdPlaceMatch: true });
      const withoutThird = createChristmasTournament({ name: 'Y', participants, thirdPlaceMatch: false });

      expect(withThird.type).toBe(TournamentTypes.CHRISTMAS);
      expect(TournamentTypes.CHRISTMAS).toBe('Weihnachtsturnier');
      expect(withThird.status).toBe(TournamentStatus.DRAFT);
      expect(withThird.pots).toEqual({ A: [], B: [] });
      expect(unassigned(withThird)).toEqual(participants);
      expect(withThird.settings.thirdPlaceMatch).toBe(true);
      expect(withoutThird.settings.thirdPlaceMatch).toBe(false);
    });

    it('AC2: moves a player into pot A, pot B and back to unassigned', () => {
      const participants = makePlayers('P', 8);
      let tournament = createChristmasTournament({ name: 'X', participants, thirdPlaceMatch: false });

      tournament = assignChristmasPlayer(tournament, 'P01', 'A');
      expect(tournament.pots.A).toContain('P01');
      expect(tournament.pots.B).not.toContain('P01');
      expect(unassigned(tournament)).not.toContain('P01');

      tournament = assignChristmasPlayer(tournament, 'P01', 'B');
      expect(tournament.pots.A).not.toContain('P01');
      expect(tournament.pots.B).toContain('P01');

      tournament = assignChristmasPlayer(tournament, 'P01', null);
      expect(tournament.pots.A).not.toContain('P01');
      expect(tournament.pots.B).not.toContain('P01');
      expect(unassigned(tournament)).toContain('P01');
      expect(tournament.status).toBe(TournamentStatus.DRAFT);
    });

    it('AC2: keeps the pot assignment after saving and reloading', () => {
      let tournament = createChristmasTournament({
        name: 'Reload pots',
        participants: makePlayers('P', 8),
        thirdPlaceMatch: false,
      });
      tournament = assignChristmasPlayer(tournament, 'P01', 'A');
      tournament = assignChristmasPlayer(tournament, 'P02', 'B');
      tournament = assignChristmasPlayer(tournament, 'P03', 'A');
      saveTournament(tournament);

      const reloaded = getTournament('Reload pots') as ChristmasTournament;

      expect(reloaded.pots.A).toEqual(['P01', 'P03']);
      expect(reloaded.pots.B).toEqual(['P02']);
      expect(unassigned(reloaded)).toEqual(['P04', 'P05', 'P06', 'P07', 'P08']);
    });

    it('AC3: reports no error for valid pots (4+4, 5+4, 4+5)', () => {
      expect(getChristmasPotError(createWithPots(makePlayers('A', 4), makePlayers('B', 4)))).toBeUndefined();
      expect(getChristmasPotError(createWithPots(makePlayers('A', 5), makePlayers('B', 4)))).toBeUndefined();
      expect(getChristmasPotError(createWithPots(makePlayers('A', 4), makePlayers('B', 5)))).toBeUndefined();
    });

    it('AC3: names a distinct reason for unassigned players, a pot below 4 and a size difference above 1', () => {
      const withUnassigned = assignChristmasPlayer(
        createWithPots(makePlayers('A', 4), makePlayers('B', 5)),
        'B05',
        null,
      );
      const tooSmall = createWithPots(makePlayers('A', 4), makePlayers('B', 3));
      const unbalanced = createWithPots(makePlayers('A', 6), makePlayers('B', 4));

      const messages = [withUnassigned, tooSmall, unbalanced].map(getChristmasPotError);

      for (const message of messages) {
        expect(typeof message).toBe('string');
        expect((message ?? '').trim().length).toBeGreaterThan(0);
      }
      expect(new Set(messages).size).toBe(3);
      // Both pots too small: any non-empty reason that is not the unassigned / size-difference one.
      const bothTooSmall = getChristmasPotError(createWithPots(makePlayers('A', 3), makePlayers('B', 3)));
      expect(typeof bothTooSmall).toBe('string');
      expect((bothTooSmall ?? '').trim().length).toBeGreaterThan(0);
      expect(bothTooSmall).not.toBe(messages[0]);
      expect(bothTooSmall).not.toBe(messages[2]);
    });

    it('AC3: refuses to start the preliminary round with invalid pots', () => {
      const tooSmall = createWithPots(makePlayers('A', 3), makePlayers('B', 3));
      const unbalanced = createWithPots(makePlayers('A', 6), makePlayers('B', 4));

      expect(() => startChristmasPreliminary(tooSmall, seededRandom(1))).toThrow();
      expect(() => startChristmasPreliminary(unbalanced, seededRandom(1))).toThrow();
    });

    it.each([
      [4, 4, [2, 4], 4],
      [6, 6, [2, 4], 4],
      [8, 7, [2, 4], 4],
      [8, 8, [2, 4, 8], 8],
      [9, 9, [2, 4, 8], 8],
      [16, 16, [2, 4, 8, 16], 8],
      [17, 16, [2, 4, 8, 16], 8],
    ])('AC4: pots %i + %i offer knockout sizes %j with %i preselected', (sizeA, sizeB, options, preselected) => {
      expect(getChristmasKnockoutSizeOptions(sizeA, sizeB)).toEqual(options);
      expect(getDefaultChristmasKnockoutSize(sizeA, sizeB)).toBe(preselected);
    });
  });

  describe('AC4: stored knockout size follows the preselection while the user has not chosen one', () => {
    it.each([
      [6, 6, 4],
      [9, 9, 8],
      [17, 16, 8],
    ])('pots %i + %i assigned without choosing a size store knockoutSize %i', (sizeA, sizeB, expected) => {
      const tournament = createWithPots(makePlayers('A', sizeA), makePlayers('B', sizeB));

      expect(tournament.settings.knockoutSize).toBe(expected);
    });
  });

  describe('preliminary draw', () => {
    it('AC5: draws exactly 3 rounds with A+B teams and every player once per round (n = 8..40)', () => {
      for (let n = 8; n <= 40; n += 1) {
        SEEDS.forEach((seed, seedIndex) => {
          const [sizeA, sizeB] = potSplits(n, seedIndex);
          const tournament = startWithPotSizes(sizeA, sizeB, seed);

          expect(tournament.status).toBe(TournamentStatus.RUNNING);
          expect(tournament.preliminaryRounds).toHaveLength(3);

          for (const round of tournament.preliminaryRounds) {
            expect([...roundPlayers(round)].sort()).toEqual([...tournament.participants].sort());

            const teams = [
              ...round.duels.flatMap((duel) => [duel.team1, duel.team2]),
              ...(round.teamBye ? [round.teamBye] : []),
            ];
            for (const team of teams) {
              expect(tournament.pots.A).toContain(team.playerA);
              expect(tournament.pots.B).toContain(team.playerB);
            }
          }
        });
      }
    }, 120_000);

    it('AC6: never repeats a partnership or a direct opponent (n = 8..40, several seeds)', () => {
      for (let n = 8; n <= 40; n += 1) {
        SEEDS.forEach((seed, seedIndex) => {
          const [sizeA, sizeB] = potSplits(n, seedIndex);
          const tournament = startWithPotSizes(sizeA, sizeB, seed);
          const { partners, direct } = relationsOf(tournament.preliminaryRounds.flatMap((round) => round.duels));

          expect(duplicates(partners), `partners n=${n} seed=${seed}`).toEqual([]);
          expect(duplicates(direct), `direct opponents n=${n} seed=${seed}`).toEqual([]);
        });
      }
    }, 120_000);

    it('AC7: with 4 + 4 players no indirect opponent repeats either', () => {
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const tournament = startWithPotSizes(4, 4, seed);
        const { partners, direct, indirect } = relationsOf(
          tournament.preliminaryRounds.flatMap((round) => round.duels),
        );

        expect(duplicates(partners)).toEqual([]);
        expect(duplicates(direct)).toEqual([]);
        expect(duplicates(indirect), `indirect seed=${seed}`).toEqual([]);
      }
    });

    it.each([
      [5, 4],
      [4, 5],
      [5, 5],
      [6, 5],
      [5, 6],
      [7, 6],
      [7, 7],
    ])(
      'AC8: pots %i + %i give at most one player bye and one team bye per round, and no second bye',
      (sizeA, sizeB) => {
        for (const seed of SEEDS) {
          const tournament = startWithPotSizes(sizeA, sizeB, seed);
          const byeCount = new Map<string, number>(tournament.participants.map((player) => [player, 0]));

          for (const round of tournament.preliminaryRounds) {
            // At most one player bye and one team bye per round: the round shape holds a single
            // optional `playerBye` and a single optional `teamBye`.
            for (const player of byePlayers(round)) {
              byeCount.set(player, (byeCount.get(player) ?? 0) + 1);
            }
          }

          const counts = [...byeCount.values()];
          const someoneWithoutBye = counts.some((count) => count === 0);
          if (someoneWithoutBye) {
            expect(Math.max(...counts), `second bye with pots ${sizeA}+${sizeB} seed=${seed}`).toBeLessThanOrEqual(1);
          }
        }
      },
    );

    it('AC8: uses a player bye exactly when the pots differ and a team bye exactly when the team count is odd', () => {
      const cases: Array<[number, number, boolean, boolean]> = [
        [5, 4, true, false],
        [5, 5, false, true],
        [6, 5, true, true],
        [6, 6, false, false],
      ];

      for (const [sizeA, sizeB, playerBye, teamBye] of cases) {
        const tournament = startWithPotSizes(sizeA, sizeB, 1);
        for (const round of tournament.preliminaryRounds) {
          expect(Boolean(round.playerBye), `player bye ${sizeA}+${sizeB}`).toBe(playerBye);
          expect(Boolean(round.teamBye), `team bye ${sizeA}+${sizeB}`).toBe(teamBye);
        }
      }
    });

    it('AC9: draws identically for the same seed', () => {
      const first = startWithPotSizes(9, 8, 42);
      const second = startWithPotSizes(9, 8, 42);

      // Only the draw itself is compared; ids need not be deterministic.
      const drawOf = (tournament: ChristmasTournament) =>
        tournament.preliminaryRounds.map((round) => ({
          duels: round.duels.map((duel) => ({ team1: duel.team1, team2: duel.team2 })),
          teamBye: round.teamBye,
          playerBye: round.playerBye,
        }));

      expect(drawOf(second)).toEqual(drawOf(first));
      expect(second.lots).toEqual(first.lots);
    });

    it('AC9: draws n = 64 in under one second', () => {
      const tournament = createWithPots(makePlayers('A', 32), makePlayers('B', 32));
      const startedAt = performance.now();

      const started = startChristmasPreliminary(tournament, seededRandom(64));

      expect(performance.now() - startedAt).toBeLessThan(1000);
      expect(started.preliminaryRounds).toHaveLength(3);
    });
  });

  describe('results and points', () => {
    it('AC10: accepts exactly 3:0, 3:1, 3:2, 0:3, 1:3, 2:3', () => {
      const tournament = startWithPotSizes(4, 4, 1);
      const duel = tournament.preliminaryRounds[0].duels[0];

      for (const [scoreA, scoreB] of VALID_SCORES) {
        for (const kind of ['A', 'B', 'team'] as const) {
          expect(() => updateChristmasResult(tournament, duel.id, kind, scoreA, scoreB)).not.toThrow();
        }
      }
    });

    it.each([
      [3, 3],
      [0, 0],
      [2, 2],
      [-1, 3],
      [3, -1],
      [4, 2],
      [2, 4],
      [4, 3],
      [5, 0],
      [1, 2],
      [0, 1],
      [2.5, 3],
    ])('AC10: rejects %i:%i with an error message', (scoreA, scoreB) => {
      const tournament = startWithPotSizes(4, 4, 1);
      const duel = tournament.preliminaryRounds[0].duels[0];

      for (const kind of ['A', 'B', 'team'] as const) {
        expect(() => updateChristmasResult(tournament, duel.id, kind, scoreA, scoreB)).toThrowError(/\S/);
      }
    });

    it('AC11: A1:A2 3:0, B1:B2 2:3, team 1:3 gives A1 5, A2 4, B1 3, B2 8 points', () => {
      const started = startWithPotSizes(4, 4, 1);
      const duel = started.preliminaryRounds[0].duels[0];
      const tournament = enterDuel(started, duel, { A: [3, 0], B: [2, 3], team: [1, 3] });

      expect(standingOf(tournament, duel.team1.playerA).points).toBe(5);
      expect(standingOf(tournament, duel.team2.playerA).points).toBe(4);
      expect(standingOf(tournament, duel.team1.playerB).points).toBe(3);
      expect(standingOf(tournament, duel.team2.playerB).points).toBe(8);
    });

    it('AC11/AC13: counts won matches and set difference over single and team match', () => {
      const started = startWithPotSizes(4, 4, 1);
      const duel = started.preliminaryRounds[0].duels[0];
      const tournament = enterDuel(started, duel, { A: [3, 0], B: [2, 3], team: [1, 3] });

      expect(standingOf(tournament, duel.team1.playerA)).toMatchObject({ matchesWon: 1, setDiff: 1 });
      expect(standingOf(tournament, duel.team2.playerA)).toMatchObject({ matchesWon: 1, setDiff: -1 });
      expect(standingOf(tournament, duel.team1.playerB)).toMatchObject({ matchesWon: 0, setDiff: -3 });
      expect(standingOf(tournament, duel.team2.playerB)).toMatchObject({ matchesWon: 2, setDiff: 3 });
    });

    it.each([
      [5, 4],
      [5, 5],
      [6, 5],
    ])('AC12: with pots %i + %i every bye is worth 5 points and no wins or sets', (sizeA, sizeB) => {
      const started = startWithPotSizes(sizeA, sizeB, 3);
      const tournament = completePreliminary(started, () => TEAM1_SWEEP);
      const byes = new Map<string, number>();
      const team1Duels = new Map<string, number>();
      const team2Duels = new Map<string, number>();

      for (const round of tournament.preliminaryRounds) {
        byePlayers(round).forEach((player) => byes.set(player, (byes.get(player) ?? 0) + 1));
        for (const duel of round.duels) {
          teamPlayers(duel, 'team1').forEach((player) => team1Duels.set(player, (team1Duels.get(player) ?? 0) + 1));
          teamPlayers(duel, 'team2').forEach((player) => team2Duels.set(player, (team2Duels.get(player) ?? 0) + 1));
        }
      }
      expect(byes.size).toBeGreaterThan(0);

      for (const standing of getChristmasStandings(tournament)) {
        const asTeam1 = team1Duels.get(standing.participant) ?? 0;
        const asTeam2 = team2Duels.get(standing.participant) ?? 0;
        const byeCount = byes.get(standing.participant) ?? 0;

        expect(standing.points, standing.participant).toBe(8 * asTeam1 + 5 * byeCount);
        expect(standing.matchesWon, standing.participant).toBe(2 * asTeam1);
        expect(standing.setsWon, standing.participant).toBe(6 * asTeam1);
        expect(standing.setsLost, standing.participant).toBe(6 * asTeam2);
      }
    });

    it('AC12: a bye player has exactly 5 points, 0 wins and 0 sets after the first round is evaluated', () => {
      const started = startWithPotSizes(6, 5, 2);
      const [firstRound] = started.preliminaryRounds;
      const tournament = firstRound.duels.reduce(
        (updated, duel, index) =>
          enterDuel(updated, duel, index % 2 === 0 ? TEAM1_SWEEP : { A: [2, 3], B: [3, 1], team: [1, 3] }),
        started,
      );

      for (const player of byePlayers(firstRound)) {
        expect(standingOf(tournament, player)).toMatchObject({ points: 5, matchesWon: 0, setsWon: 0, setsLost: 0 });
      }
    });

    describe('AC13: ranking', () => {
      // Round 1 of a 4+4 tournament has exactly two duels and no byes.
      const duelOneScores: DuelScores = { A: [3, 0], B: [3, 2], team: [2, 3] };
      const duelTwoScores: DuelScores = { A: [3, 0], B: [2, 3], team: [2, 3] };

      const setup = () => {
        const started = startWithPotSizes(4, 4, 5);
        const [duelOne, duelTwo] = started.preliminaryRounds[0].duels;
        let tournament = enterDuel(started, duelOne, duelOneScores);
        tournament = enterDuel(tournament, duelTwo, duelTwoScores);

        // [points, matchesWon, setDiff] derived by hand from the scores above.
        const expected: Record<string, [number, number, number]> = {
          [duelOne.team1.playerA]: [6, 1, 2],
          [duelOne.team1.playerB]: [6, 1, 0],
          [duelOne.team2.playerA]: [4, 1, -2],
          [duelOne.team2.playerB]: [6, 1, 0],
          [duelTwo.team1.playerA]: [6, 1, 2],
          [duelTwo.team1.playerB]: [4, 0, -2],
          [duelTwo.team2.playerA]: [4, 1, -2],
          [duelTwo.team2.playerB]: [8, 2, 2],
        };

        return { tournament, expected, duelOne, duelTwo };
      };

      const expectedOrder = (tournament: ChristmasTournament, expected: Record<string, [number, number, number]>) =>
        Object.keys(expected).sort(
          (left, right) =>
            expected[right][0] - expected[left][0] ||
            expected[right][1] - expected[left][1] ||
            expected[right][2] - expected[left][2] ||
            tournament.lots[left] - tournament.lots[right],
        );

      it('draws and stores one numeric lot per player at the start of the preliminary round', () => {
        const draft = createWithPots(makePlayers('A', 4), makePlayers('B', 4));
        const started = startChristmasPreliminary(draft, seededRandom(9));

        expect(Object.keys(draft.lots ?? {})).toHaveLength(0);
        expect(Object.keys(started.lots).sort()).toEqual([...started.participants].sort());
        for (const player of started.participants) {
          expect(Number.isFinite(started.lots[player])).toBe(true);
        }
      });

      it('keeps the lots unchanged when results are entered', () => {
        const started = startWithPotSizes(4, 4, 5);
        const updated = enterDuel(started, started.preliminaryRounds[0].duels[0], TEAM1_SWEEP);

        expect(updated.lots).toEqual(started.lots);
      });

      it('sorts by points, then won matches, then set difference, then smaller lot', () => {
        const { tournament, expected } = setup();
        const standings = getChristmasStandings(tournament);
        const played = standings.filter((standing) => standing.participant in expected);

        for (const standing of played) {
          const [points, matchesWon, setDiff] = expected[standing.participant];
          expect(standing, standing.participant).toMatchObject({ points, matchesWon, setDiff });
        }
        expect(played.map((standing) => standing.participant)).toEqual(expectedOrder(tournament, expected));
      });

      it('lets the lot decide full ties, smaller lot ranking higher', () => {
        const { tournament, expected, duelOne, duelTwo } = setup();
        const fullyTied = [duelOne.team1.playerA, duelTwo.team1.playerA]; // both [6, 1, 2]

        const lotsFirst = { ...tournament.lots, [fullyTied[0]]: 0.1, [fullyTied[1]]: 0.9 };
        const lotsSecond = { ...tournament.lots, [fullyTied[0]]: 0.9, [fullyTied[1]]: 0.1 };
        const orderFirst = getChristmasStandings({ ...tournament, lots: lotsFirst }).map((s) => s.participant);
        const orderSecond = getChristmasStandings({ ...tournament, lots: lotsSecond }).map((s) => s.participant);

        expect(orderFirst.indexOf(fullyTied[0])).toBeLessThan(orderFirst.indexOf(fullyTied[1]));
        expect(orderSecond.indexOf(fullyTied[1])).toBeLessThan(orderSecond.indexOf(fullyTied[0]));
        expect(expected[fullyTied[0]]).toEqual(expected[fullyTied[1]]);
      });

      it('orders players without any result by their lot', () => {
        const started = startWithPotSizes(4, 4, 11);
        const order = getChristmasStandings(started).map((standing) => standing.participant);
        const byLot = [...started.participants].sort((left, right) => started.lots[left] - started.lots[right]);

        expect(order).toEqual(byLot);
      });

      it('keeps the same order after saving and reloading', () => {
        const { tournament } = setup();
        saveTournament(tournament);

        const reloaded = getTournament(tournament.name) as ChristmasTournament;

        expect(getChristmasStandings(reloaded).map((s) => s.participant)).toEqual(
          getChristmasStandings(tournament).map((s) => s.participant),
        );
      });
    });

    it('AC14: recalculates points when a result is corrected during the preliminary round', () => {
      const started = startWithPotSizes(4, 4, 1);
      const duel = started.preliminaryRounds[0].duels[0];
      const first = enterDuel(started, duel, TEAM1_SWEEP);
      expect(standingOf(first, duel.team1.playerA).points).toBe(8);

      const corrected = updateChristmasResult(first, duel.id, 'A', 1, 3);

      expect(standingOf(corrected, duel.team1.playerA).points).toBe(5);
      expect(standingOf(corrected, duel.team2.playerA).points).toBe(4);
      expect(getChristmasStandings(corrected)[0].participant).toBe(duel.team1.playerB);
    });

    it('AC14: locks preliminary results once the knockout phase has started', () => {
      const done = completePreliminary(startWithPotSizes(4, 4, 1, { knockoutSize: 4 }));
      const knockout = startChristmasKnockout(closePreliminary(done), seededRandom(1));
      const duel = knockout.preliminaryRounds[0].duels[0];

      expect(() => updateChristmasResult(knockout, duel.id, 'A', 0, 3)).toThrowError(/\S/);
    });
  });

  describe('knockout phase', () => {
    it('AC15: cannot start the knockout while a preliminary duel is incomplete', () => {
      const started = startWithPotSizes(4, 4, 1, { knockoutSize: 4 });
      const complete = completePreliminary(started);
      const lastDuel = started.preliminaryRounds[2].duels[1];

      expect(canStartChristmasKnockout(started)).toBe(false);
      expect(() => startChristmasKnockout(started, seededRandom(1))).toThrow();
      expect(canStartChristmasKnockout(closePreliminary(complete))).toBe(true);

      // Only two of three matches of one duel entered:
      const partial = started.preliminaryRounds
        .flatMap((round) => round.duels)
        .reduce(
          (updated, duel) =>
            duel.id === lastDuel.id
              ? updateChristmasResult(updateChristmasResult(updated, duel.id, 'A', 3, 0), duel.id, 'B', 3, 0)
              : enterDuel(updated, duel, TEAM1_SWEEP),
          started,
        );
      expect(canStartChristmasKnockout(partial)).toBe(false);
      expect(() => startChristmasKnockout(partial, seededRandom(1))).toThrow();
    });

    it.each([
      [9, 9, 8],
      [9, 8, 4],
      [5, 5, 2],
    ])('AC15: pots %i + %i with knockout size %i qualify the best T of each pot', (sizeA, sizeB, size) => {
      const done = completePreliminary(startWithPotSizes(sizeA, sizeB, 4, { knockoutSize: size }));
      const ranking = getChristmasStandings(done).map((standing) => standing.participant);
      const bestA = ranking.filter((player) => done.pots.A.includes(player)).slice(0, size);
      const bestB = ranking.filter((player) => done.pots.B.includes(player)).slice(0, size);

      const knockout = startChristmasKnockout(closePreliminary(done), seededRandom(4));
      const firstRound = knockout.knockoutRounds[0];

      expect(knockout.knockoutRounds).toHaveLength(1);
      expect(firstRound.duels.flatMap((duel) => [duel.team1.playerA, duel.team2.playerA]).sort()).toEqual(
        [...bestA].sort(),
      );
      expect(firstRound.duels.flatMap((duel) => [duel.team1.playerB, duel.team2.playerB]).sort()).toEqual(
        [...bestB].sort(),
      );
    });

    it.each([
      [4, 4, 4],
      [8, 8, 8],
      [17, 16, 16],
    ])('AC16: pots %i + %i, %i teams: k teams of one A and one B in k/2 duels', (sizeA, sizeB, size) => {
      const done = completePreliminary(startWithPotSizes(sizeA, sizeB, 2, { knockoutSize: size }));
      const knockout = startChristmasKnockout(closePreliminary(done), seededRandom(2));
      const [round] = knockout.knockoutRounds;

      expect(round.duels).toHaveLength(size / 2);
      expect(round.teamBye).toBeUndefined();
      expect(round.playerBye).toBeUndefined();
      for (const duel of round.duels) {
        for (const team of [duel.team1, duel.team2]) {
          expect(knockout.pots.A).toContain(team.playerA);
          expect(knockout.pots.B).toContain(team.playerB);
        }
      }
      expect(new Set(round.duels.flatMap(duelPlayers)).size).toBe(size * 2);

      // Each duel consists of three playable matches.
      const played = enterDuel(knockout, round.duels[0], TEAM1_SWEEP);
      expect(played).toBeDefined();
    });

    it.each([
      [4, 4, 4],
      [8, 8, 8],
    ])('AC16: pots %i + %i, %i teams: picks a draw without partner repeats when one exists', (sizeA, sizeB, size) => {
      // In 3 preliminary rounds every A had 3 different partners, so with >= 4 B players a
      // partner-repeat-free knockout team draw always exists (for 4+4 it is unique).
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const done = completePreliminary(startWithPotSizes(sizeA, sizeB, seed, { knockoutSize: size }));
        const previousPartners = new Set(relationsOf(done.preliminaryRounds.flatMap((round) => round.duels)).partners);
        const knockout = startChristmasKnockout(closePreliminary(done), seededRandom(seed * 7));
        const { partners } = relationsOf(knockout.knockoutRounds[0].duels);

        expect(
          partners.filter((partnership) => previousPartners.has(partnership)),
          `seed=${seed}`,
        ).toEqual([]);
      }
    });

    it('AC16: avoids partner repeats across earlier knockout rounds too', () => {
      for (const seed of [1, 2, 3]) {
        const run = playWholeTournament(8, 8, 8, false, seed);
        const allDuels = [
          ...run.preliminaryDone.preliminaryRounds.flatMap((round) => round.duels),
          ...run.stages[0].duels,
        ];
        const earlierPartners = new Set(relationsOf(allDuels).partners);
        // Among the 4 semifinal A and 4 semifinal B players a repeat-free team draw is not
        // guaranteed, so check by brute force whether one exists; if so it must be chosen.
        const semifinal = run.stages[1].duels;
        const semiA = semifinal.flatMap((duel) => [duel.team1.playerA, duel.team2.playerA]);
        const semiB = semifinal.flatMap((duel) => [duel.team1.playerB, duel.team2.playerB]);
        const repeatFreeExists = permutations(semiB).some((perm) =>
          semiA.every((player, index) => !earlierPartners.has(key(player, perm[index]))),
        );
        const repeats = relationsOf(semifinal).partners.filter((partnership) => earlierPartners.has(partnership));

        if (repeatFreeExists) {
          expect(repeats, `seed=${seed}`).toEqual([]);
        }
      }
    });

    describe('AC16: lexicographic minimum of partner, then direct, then indirect repeats', () => {
      type RepeatCounts = [partners: number, direct: number, indirect: number];

      /**
       * A repeat is a relation (partnership, direct or indirect opponent) in the new draw that already
       * occurred earlier in the tournament; each relation of the new draw counts once.
       */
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

      /** All draws of 4 A and 4 B players: 24 team assignments x 3 ways to split 4 teams into 2 duels. */
      const allDraws = (playersA: string[], playersB: string[]): ChristmasDuel[][] => {
        const splits = [
          [
            [0, 1],
            [2, 3],
          ],
          [
            [0, 2],
            [1, 3],
          ],
          [
            [0, 3],
            [1, 2],
          ],
        ];
        return permutations(playersB).flatMap((orderB) => {
          const teams = playersA.map((playerA, index) => ({ playerA, playerB: orderB[index] }));
          return splits.map((split) =>
            split.map(([first, second], index) => ({
              id: `candidate-${index}`,
              team1: teams[first],
              team2: teams[second],
              results: {},
            })),
          );
        });
      };

      const expectMinimalDraw = (drawn: ChristmasDuel[], history: ChristmasDuel[], label: string) => {
        expect(drawn).toHaveLength(2);
        const playersA = drawn.flatMap((duel) => [duel.team1.playerA, duel.team2.playerA]);
        const playersB = drawn.flatMap((duel) => [duel.team1.playerB, duel.team2.playerB]);
        const minimum = allDraws(playersA, playersB)
          .map((draw) => repeatCounts(draw, history))
          .sort(compareCounts)[0];

        expect(repeatCounts(drawn, history), label).toEqual(minimum);
      };

      it('picks a lexicographically minimal semifinal draw over preliminary and quarterfinal history (8 teams)', () => {
        for (const seed of [1, 2, 3, 4, 5]) {
          const run = playWholeTournament(8, 8, 8, false, seed);
          const history = [
            ...run.preliminaryDone.preliminaryRounds.flatMap((round) => round.duels),
            ...run.stages[0].duels,
          ];

          expectMinimalDraw(run.stages[1].duels, history, `semifinal seed=${seed}`);
        }
      });

      it('picks a lexicographically minimal first knockout round for 4 + 4 players and 4 teams', () => {
        for (const seed of [1, 2, 3, 4, 5, 6]) {
          const done = completePreliminary(startWithPotSizes(4, 4, seed, { knockoutSize: 4 }));
          const knockout = startChristmasKnockout(closePreliminary(done), seededRandom(seed * 13));
          const history = done.preliminaryRounds.flatMap((round) => round.duels);

          expectMinimalDraw(knockout.knockoutRounds[0].duels, history, `first round seed=${seed}`);
        }
      });

      it('picks a lexicographically minimal final draw (4 teams, after the semifinal)', () => {
        for (const seed of [1, 2, 3, 4]) {
          const run = playWholeTournament(5, 5, 4, false, seed);
          const history = [
            ...run.preliminaryDone.preliminaryRounds.flatMap((round) => round.duels),
            ...run.stages[0].duels,
          ];
          const [finalDuel] = run.stages[1].duels;
          const teamsA = [finalDuel.team1.playerA, finalDuel.team2.playerA];
          const teamsB = [finalDuel.team1.playerB, finalDuel.team2.playerB];
          // Only 2 possible final draws: keep or swap the B players.
          const candidates: ChristmasDuel[][] = [teamsB, [teamsB[1], teamsB[0]]].map((orderB) => [
            {
              id: 'candidate',
              team1: { playerA: teamsA[0], playerB: orderB[0] },
              team2: { playerA: teamsA[1], playerB: orderB[1] },
              results: {},
            },
          ]);
          const minimum = candidates.map((draw) => repeatCounts(draw, history)).sort(compareCounts)[0];

          expect(run.stages[1].duels).toHaveLength(1);
          expect(repeatCounts(run.stages[1].duels, history), `final seed=${seed}`).toEqual(minimum);
        }
      });
    });

    it('AC17: the team winning 2 of 3 matches advances with both players', () => {
      const done = completePreliminary(startWithPotSizes(5, 5, 3, { knockoutSize: 4 }));
      let knockout = startChristmasKnockout(closePreliminary(done), seededRandom(3));
      const [semiOne, semiTwo] = knockout.knockoutRounds[0].duels;

      // team2 wins semi one 2:1 in matches, team1 wins semi two 2:1.
      knockout = enterDuel(knockout, semiOne, { A: [3, 0], B: [1, 3], team: [2, 3] });
      knockout = enterDuel(knockout, semiTwo, { A: [3, 2], B: [0, 3], team: [3, 1] });
      const next = drawNextChristmasKnockoutRound(closeLatestKnockout(knockout), seededRandom(4));
      const newDuels = next.knockoutRounds.slice(1).flatMap((round) => round.duels);

      expect(newDuels).toHaveLength(1);
      expect(duelPlayers(newDuels[0]).sort()).toEqual(
        [...teamPlayers(semiOne, 'team2'), ...teamPlayers(semiTwo, 'team1')].sort(),
      );
    });

    it('AC17: the next knockout round can only be drawn when every duel has all 3 matches', () => {
      const done = completePreliminary(startWithPotSizes(5, 5, 3, { knockoutSize: 4 }));
      let knockout = startChristmasKnockout(closePreliminary(done), seededRandom(3));
      const [semiOne, semiTwo] = knockout.knockoutRounds[0].duels;

      knockout = enterDuel(knockout, semiOne, TEAM1_SWEEP);
      knockout = updateChristmasResult(knockout, semiTwo.id, 'A', 3, 0);
      knockout = updateChristmasResult(knockout, semiTwo.id, 'B', 3, 0);

      expect(() => drawNextChristmasKnockoutRound(knockout, seededRandom(1))).toThrow();
    });

    it('AC17: knockout results are correctable until the next round is drawn, then locked', () => {
      const done = completePreliminary(startWithPotSizes(5, 5, 3, { knockoutSize: 4 }));
      let knockout = startChristmasKnockout(closePreliminary(done), seededRandom(3));
      const [semiOne, semiTwo] = knockout.knockoutRounds[0].duels;

      knockout = enterDuel(knockout, semiOne, TEAM1_SWEEP);
      knockout = enterDuel(knockout, semiTwo, TEAM1_SWEEP);
      // Correction flips semi one to team2 (team2 now wins B and team match).
      knockout = updateChristmasResult(knockout, semiOne.id, 'B', 0, 3);
      knockout = updateChristmasResult(knockout, semiOne.id, 'team', 1, 3);

      const next = drawNextChristmasKnockoutRound(closeLatestKnockout(knockout), seededRandom(5));
      const finalDuel = next.knockoutRounds.slice(1).flatMap((round) => round.duels)[0];

      expect(duelPlayers(finalDuel).sort()).toEqual(
        [...teamPlayers(semiOne, 'team2'), ...teamPlayers(semiTwo, 'team1')].sort(),
      );
      expect(() => updateChristmasResult(next, semiOne.id, 'A', 0, 3)).toThrowError(/\S/);
    });

    it.each([
      [5, 5, 4],
      [9, 9, 8],
    ])(
      'AC18: pots %i + %i, %i teams with third-place match: final and third-place duel are newly drawn',
      (sizeA, sizeB, size) => {
        const run = playWholeTournament(sizeA, sizeB, size, true, 6);
        const semifinal = run.stages[run.stages.length - 2].duels;
        const lastStage = run.stages[run.stages.length - 1].duels;
        const semiWinners = semifinal.flatMap((duel) => teamPlayers(duel, 'team1')).sort();
        const semiLosers = semifinal.flatMap((duel) => teamPlayers(duel, 'team2')).sort();

        expect(semifinal).toHaveLength(2);
        expect(lastStage).toHaveLength(2);
        const finalDuel = lastStage.find((duel) => semiWinners.includes(duel.team1.playerA));
        const thirdPlaceDuel = lastStage.find((duel) => semiLosers.includes(duel.team1.playerA));
        expect(finalDuel).toBeDefined();
        expect(thirdPlaceDuel).toBeDefined();
        expect(duelPlayers(finalDuel as ChristmasDuel).sort()).toEqual(semiWinners);
        expect(duelPlayers(thirdPlaceDuel as ChristmasDuel).sort()).toEqual(semiLosers);
        for (const duel of lastStage) {
          for (const team of [duel.team1, duel.team2]) {
            expect(run.final.pots.A).toContain(team.playerA);
            expect(run.final.pots.B).toContain(team.playerB);
          }
        }
      },
    );

    it('AC18: the teams of the final and third-place duel are drawn anew (not kept from the semifinal)', () => {
      // Over several seeds, the re-draw must produce at least one team that did not exist in the semifinal.
      const changed = [1, 2, 3, 4, 5, 6, 7, 8].some((seed) => {
        const run = playWholeTournament(5, 5, 4, true, seed);
        const semifinalTeams = new Set(relationsOf(run.stages[run.stages.length - 2].duels).partners);
        const lastTeams = relationsOf(run.stages[run.stages.length - 1].duels).partners;
        return lastTeams.some((team) => !semifinalTeams.has(team));
      });

      expect(changed).toBe(true);
    });
  });

  describe('placements', () => {
    const nonQualifiedPlaces = (run: ReturnType<typeof playWholeTournament>, firstPlace: number) => {
      const qualified = new Set(run.stages[0].duels.flatMap(duelPlayers));
      return Object.fromEntries(
        run.preliminaryOrder
          .filter((player) => !qualified.has(player))
          .map((player, index) => [player, firstPlace + index]),
      );
    };

    const assign = (target: Record<string, number>, players: string[], place: number) => {
      players.forEach((player) => {
        target[player] = place;
      });
    };

    it('AC19: 8 teams with third-place match share places 1, 2, 3, 4, 5 and non-qualified follow from 9', () => {
      const run = playWholeTournament(9, 9, 8, true, 7);
      const [quarterfinal, semifinal, finals] = run.stages.map((stage) => stage.duels);
      const semiWinners = semifinal.flatMap((duel) => teamPlayers(duel, 'team1'));
      const finalDuel = finals.find((duel) => semiWinners.includes(duel.team1.playerA)) as ChristmasDuel;
      const thirdPlaceDuel = finals.find((duel) => duel !== finalDuel) as ChristmasDuel;

      const expected: Record<string, number> = {};
      assign(expected, teamPlayers(finalDuel, 'team1'), 1);
      assign(expected, teamPlayers(finalDuel, 'team2'), 2);
      assign(expected, teamPlayers(thirdPlaceDuel, 'team1'), 3);
      assign(expected, teamPlayers(thirdPlaceDuel, 'team2'), 4);
      assign(
        expected,
        quarterfinal.flatMap((duel) => teamPlayers(duel, 'team2')),
        5,
      );
      Object.assign(expected, nonQualifiedPlaces(run, 9));

      expect(run.stages).toHaveLength(3);
      expect(quarterfinal).toHaveLength(4);
      expect(run.final.status).toBe(TournamentStatus.COMPLETED);
      expect(run.final.placements).toHaveLength(18);
      expect(placementMap(run.final)).toEqual(expected);
    });

    it('AC20: 8 teams without third-place match: semifinal losers share place 3', () => {
      const run = playWholeTournament(9, 9, 8, false, 8);
      const [quarterfinal, semifinal, finals] = run.stages.map((stage) => stage.duels);

      const expected: Record<string, number> = {};
      assign(expected, teamPlayers(finals[0], 'team1'), 1);
      assign(expected, teamPlayers(finals[0], 'team2'), 2);
      assign(
        expected,
        semifinal.flatMap((duel) => teamPlayers(duel, 'team2')),
        3,
      );
      assign(
        expected,
        quarterfinal.flatMap((duel) => teamPlayers(duel, 'team2')),
        5,
      );
      Object.assign(expected, nonQualifiedPlaces(run, 9));

      expect(finals).toHaveLength(1);
      expect(run.final.status).toBe(TournamentStatus.COMPLETED);
      expect(placementMap(run.final)).toEqual(expected);
    });

    it('AC20: 16 teams: round-of-16 losers share place 9 and non-qualified start at 17', () => {
      const run = playWholeTournament(17, 17, 16, false, 9);
      const [roundOf16, quarterfinal, semifinal, finals] = run.stages.map((stage) => stage.duels);

      const expected: Record<string, number> = {};
      assign(expected, teamPlayers(finals[0], 'team1'), 1);
      assign(expected, teamPlayers(finals[0], 'team2'), 2);
      assign(
        expected,
        semifinal.flatMap((duel) => teamPlayers(duel, 'team2')),
        3,
      );
      assign(
        expected,
        quarterfinal.flatMap((duel) => teamPlayers(duel, 'team2')),
        5,
      );
      assign(
        expected,
        roundOf16.flatMap((duel) => teamPlayers(duel, 'team2')),
        9,
      );
      Object.assign(expected, nonQualifiedPlaces(run, 17));

      expect(run.stages).toHaveLength(4);
      expect(roundOf16).toHaveLength(8);
      expect(placementMap(run.final)).toEqual(expected);
    }, 30_000);

    it('AC20: 2 teams (final only): non-qualified start at place 3', () => {
      const run = playWholeTournament(4, 4, 2, false, 10);
      const [finals] = run.stages.map((stage) => stage.duels);

      const expected: Record<string, number> = {};
      assign(expected, teamPlayers(finals[0], 'team1'), 1);
      assign(expected, teamPlayers(finals[0], 'team2'), 2);
      Object.assign(expected, nonQualifiedPlaces(run, 3));

      expect(placementMap(run.final)).toEqual(expected);
      expect(Object.values(expected).sort((a, b) => a - b)).toEqual([1, 1, 2, 2, 3, 4, 5, 6]);
    });

    it('AC20: 4 teams without third-place match: non-qualified start at place 5', () => {
      const run = playWholeTournament(5, 5, 4, false, 11);
      const [semifinal, finals] = run.stages.map((stage) => stage.duels);

      const expected: Record<string, number> = {};
      assign(expected, teamPlayers(finals[0], 'team1'), 1);
      assign(expected, teamPlayers(finals[0], 'team2'), 2);
      assign(
        expected,
        semifinal.flatMap((duel) => teamPlayers(duel, 'team2')),
        3,
      );
      Object.assign(expected, nonQualifiedPlaces(run, 5));

      expect(run.stages).toHaveLength(2);
      expect(placementMap(run.final)).toEqual(expected);
    });

    it('AC24: 2 teams with third-place match enabled: exactly one duel (final), option has no effect', () => {
      const done = completePreliminary(startWithPotSizes(4, 4, 12, { knockoutSize: 2, thirdPlaceMatch: true }));
      const knockout = startChristmasKnockout(closePreliminary(done), seededRandom(12));

      expect(knockout.knockoutRounds.flatMap((round) => round.duels)).toHaveLength(1);

      const run = playWholeTournament(4, 4, 2, true, 12);
      const finals = run.stages[0].duels;
      const expected: Record<string, number> = {};
      assign(expected, teamPlayers(finals[0], 'team1'), 1);
      assign(expected, teamPlayers(finals[0], 'team2'), 2);
      Object.assign(expected, nonQualifiedPlaces(run, 3));

      expect(run.stages).toHaveLength(1);
      expect(run.final.knockoutRounds.flatMap((round) => round.duels)).toHaveLength(1);
      expect(run.final.status).toBe(TournamentStatus.COMPLETED);
      expect(placementMap(run.final)).toEqual(expected);
    });
  });
});

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) {
    return [items];
  }
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest]),
  );
}
