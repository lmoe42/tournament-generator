// Shared helpers for the Weihnachtsturnier (christmas tournament) tests.
import { vi } from 'vitest';
import {
  assignChristmasPlayer,
  closeChristmasRound,
  createChristmasTournament,
  drawNextChristmasKnockoutRound,
  getChristmasStandings,
  setChristmasKnockoutSize,
  startChristmasKnockout,
  startChristmasPreliminary,
  updateChristmasResult,
} from 'logic/christmasTournament';
import { ChristmasDuel, ChristmasMatchKind, ChristmasRound, ChristmasTournament, TournamentStatus } from 'types';

export type Score = [number, number];
export type DuelScores = Record<ChristmasMatchKind, Score>;

export const VALID_SCORES: Score[] = [
  [3, 0],
  [3, 1],
  [3, 2],
  [0, 3],
  [1, 3],
  [2, 3],
];

/** Deterministic PRNG (mulberry32) returning values in [0, 1), like Math.random. */
export const seededRandom = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

/** Zero-padded names so that no name is a substring of another (A01 vs A10). */
export const makePlayers = (prefix: string, count: number): string[] =>
  Array.from({ length: count }, (_, index) => `${prefix}${String(index + 1).padStart(2, '0')}`);

type PotOptions = {
  name?: string;
  thirdPlaceMatch?: boolean;
  knockoutSize?: number;
};

export const createWithPots = (potA: string[], potB: string[], options: PotOptions = {}): ChristmasTournament => {
  let tournament = createChristmasTournament({
    name: options.name ?? 'Weihnachten',
    participants: [...potA, ...potB],
    thirdPlaceMatch: options.thirdPlaceMatch ?? false,
  });

  for (const player of potA) {
    tournament = assignChristmasPlayer(tournament, player, 'A');
  }

  for (const player of potB) {
    tournament = assignChristmasPlayer(tournament, player, 'B');
  }

  if (options.knockoutSize !== undefined) {
    tournament = setChristmasKnockoutSize(tournament, options.knockoutSize);
  }

  return tournament;
};

export const startWithPotSizes = (
  sizeA: number,
  sizeB: number,
  seed: number,
  options: PotOptions = {},
): ChristmasTournament =>
  startChristmasPreliminary(
    createWithPots(makePlayers('A', sizeA), makePlayers('B', sizeB), options),
    seededRandom(seed),
  );

export const duelPlayers = (duel: ChristmasDuel): string[] => [
  duel.team1.playerA,
  duel.team1.playerB,
  duel.team2.playerA,
  duel.team2.playerB,
];

export const roundPlayers = (round: ChristmasRound): string[] => [
  ...round.duels.flatMap(duelPlayers),
  ...(round.teamBye ? [round.teamBye.playerA, round.teamBye.playerB] : []),
  ...(round.playerBye ? [round.playerBye] : []),
];

export const byePlayers = (round: ChristmasRound): string[] => [
  ...(round.teamBye ? [round.teamBye.playerA, round.teamBye.playerB] : []),
  ...(round.playerBye ? [round.playerBye] : []),
];

export const enterDuel = (tournament: ChristmasTournament, duel: ChristmasDuel, scores: DuelScores) => {
  let updated = tournament;
  for (const kind of ['A', 'B', 'team'] as ChristmasMatchKind[]) {
    updated = updateChristmasResult(updated, duel.id, kind, scores[kind][0], scores[kind][1]);
  }
  return updated;
};

export const TEAM1_SWEEP: DuelScores = { A: [3, 0], B: [3, 0], team: [3, 0] };

/** Varied but deterministic valid results so the preliminary standings are not all tied. */
export const patternScores = (index: number): DuelScores => ({
  A: VALID_SCORES[(index * 3) % 6],
  B: VALID_SCORES[(index * 3 + 1) % 6],
  team: VALID_SCORES[(index * 3 + 2) % 6],
});

export const completePreliminary = (
  tournament: ChristmasTournament,
  scoresFor: (index: number) => DuelScores = patternScores,
): ChristmasTournament => {
  const duels = tournament.preliminaryRounds.flatMap((round) => round.duels);
  return duels.reduce((updated, duel, index) => enterDuel(updated, duel, scoresFor(index)), tournament);
};

/** Closes Vorrunde 1, 2 and 3 in order (all their duels must be complete). */
export const closePreliminary = (tournament: ChristmasTournament): ChristmasTournament =>
  tournament.preliminaryRounds
    .map((round) => round.roundNumber)
    .sort((left, right) => left - right)
    .reduce((updated, roundNumber) => closeChristmasRound(updated, 'preliminary', roundNumber), tournament);

export const latestKnockoutRoundNumber = (tournament: ChristmasTournament): number =>
  tournament.knockoutRounds.reduce((latest, round) => Math.max(latest, round.roundNumber), 0);

/** Closes the current knockout round (final and third-place duel together). */
export const closeLatestKnockout = (tournament: ChristmasTournament): ChristmasTournament =>
  closeChristmasRound(tournament, 'knockout', latestKnockoutRoundNumber(tournament));

export type KnockoutStage = { duels: ChristmasDuel[] };

export type KnockoutRun = {
  /** Tournament after all preliminary results with all 3 rounds closed, before the knockout start. */
  preliminaryDone: ChristmasTournament;
  /** Overall preliminary ranking (both pots) at knockout start. */
  preliminaryOrder: string[];
  /** Duels drawn per draw step (start, then each "next round" draw); team1 always wins 3:0 3:0 3:0. */
  stages: KnockoutStage[];
  final: ChristmasTournament;
};

/**
 * Plays a whole tournament: preliminary with pattern results, then the knockout where team1 always sweeps.
 * Every round is closed once complete, as the round control requires before the next phase.
 */
export const playWholeTournament = (
  sizeA: number,
  sizeB: number,
  knockoutSize: number,
  thirdPlaceMatch: boolean,
  seed: number,
): KnockoutRun => {
  const random = seededRandom(seed);
  const started = startChristmasPreliminary(
    createWithPots(makePlayers('A', sizeA), makePlayers('B', sizeB), { knockoutSize, thirdPlaceMatch }),
    random,
  );
  const preliminaryDone = closePreliminary(completePreliminary(started));
  const preliminaryOrder = getChristmasStandings(preliminaryDone).map((standing) => standing.participant);

  let tournament = startChristmasKnockout(preliminaryDone, random);
  const stages: KnockoutStage[] = [];
  let seenRounds = 0;

  for (let guard = 0; guard < 10; guard += 1) {
    const duels = tournament.knockoutRounds.slice(seenRounds).flatMap((round) => round.duels);
    seenRounds = tournament.knockoutRounds.length;
    stages.push({ duels });
    tournament = duels.reduce((updated, duel) => enterDuel(updated, duel, TEAM1_SWEEP), tournament);
    tournament = closeLatestKnockout(tournament);

    if (tournament.status === TournamentStatus.COMPLETED) {
      return { preliminaryDone, preliminaryOrder, stages, final: tournament };
    }

    tournament = drawNextChristmasKnockoutRound(tournament, random);
  }

  throw new Error('Knockout did not complete within 10 draws.');
};

export const teamPlayers = (duel: ChristmasDuel, team: 'team1' | 'team2'): string[] => [
  duel[team].playerA,
  duel[team].playerB,
];

export const placementMap = (tournament: ChristmasTournament): Record<string, number> =>
  Object.fromEntries((tournament.placements ?? []).map((placement) => [placement.participant, placement.place]));

/**
 * Map-backed localStorage stub (same approach as persistence.test.ts); the jsdom localStorage is not
 * reliably available in this test environment. Call in beforeEach; undo with vi.unstubAllGlobals().
 */
export const installMemoryLocalStorage = (): Map<string, string> => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
    clear: () => {
      storage.clear();
    },
  });
  return storage;
};
