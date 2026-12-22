import { Standing } from 'types';

type RankOptions = {
  /** Sorting criteria; participants for whom it returns 0 are tied. */
  compare: (standingA: Standing, standingB: Standing) => number;
  /** Order of tied participants by direct comparison, or undefined if it is not conclusive. */
  resolveDirectly?: (participants: string[]) => string[] | undefined;
  /** Manually chosen order, applied to ties nothing else decides. */
  tieBreakOrder?: string[];
};

type Ranking = {
  standings: Standing[];
  /** Participants only separated by the manual order or, without one, by name. */
  ties: string[][];
};

export const rankStandings = (
  standings: Standing[],
  { compare, resolveDirectly, tieBreakOrder = [] }: RankOptions,
): Ranking => {
  const sorted = [...standings].sort(compare);
  const runs: Standing[][] = [];

  for (const standing of sorted) {
    const currentRun = runs.at(-1);
    if (currentRun && compare(currentRun[0], standing) === 0) {
      currentRun.push(standing);
    } else {
      runs.push([standing]);
    }
  }

  const manualIndex = (participant: string): number => {
    const index = tieBreakOrder.indexOf(participant);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  const ties: string[][] = [];

  const ranked = runs.flatMap((run) => {
    if (run.length === 1) {
      return run;
    }

    const directOrder = resolveDirectly?.(run.map((standing) => standing.participant));
    if (directOrder) {
      return [...run].sort((a, b) => directOrder.indexOf(a.participant) - directOrder.indexOf(b.participant));
    }

    const ordered = [...run].sort(
      (a, b) => manualIndex(a.participant) - manualIndex(b.participant) || a.participant.localeCompare(b.participant),
    );
    ties.push(ordered.map((standing) => standing.participant));
    return ordered;
  });

  return { standings: ranked.map((standing, index) => ({ ...standing, place: index + 1 })), ties };
};

/** Stores the order of one tie; decisions about other participants are kept. */
export const applyTieBreakOrder = <T extends { tieBreakOrder?: string[] }>(tournament: T, order: string[]): T => ({
  ...tournament,
  tieBreakOrder: [...(tournament.tieBreakOrder ?? []).filter((participant) => !order.includes(participant)), ...order],
});
