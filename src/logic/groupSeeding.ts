/** The participants of a first-round match; without an opponent the participant gets a bye. */
export type FirstRoundPairing = [participantA: string, participantB?: string];

/** Seed indexes (0 = best) in bracket order, so that the best seeds meet as late as possible: 0-3, 1-2 for 4 slots. */
const createSeedOrder = (participantCount: number): number[] => {
  let order = [0, 1];

  while (order.length < participantCount) {
    const lastSeed = order.length * 2 - 1;
    order = order.flatMap((seed) => [seed, lastSeed - seed]);
  }

  return order;
};

/** The round (1 = first round) in which two bracket positions meet if both keep winning. */
const getMeetingRound = (positionA: number, positionB: number): number => {
  let round = 0;

  while (Math.floor(positionA / 2 ** round) !== Math.floor(positionB / 2 ** round)) {
    round += 1;
  }

  return round;
};

/** Assigns every group one of the seeds it accepts (bipartite matching), or returns undefined if that is impossible. */
const assignSeeds = (
  groupCount: number,
  seeds: number[],
  accepts: (groupIndex: number, seed: number) => boolean,
): number[] | undefined => {
  const groupBySeed = new Map<number, number>();

  const assign = (groupIndex: number, visited: Set<number>): boolean =>
    seeds.some((seed) => {
      if (visited.has(seed) || !accepts(groupIndex, seed)) {
        return false;
      }

      visited.add(seed);
      const currentGroup = groupBySeed.get(seed);

      if (currentGroup !== undefined && !assign(currentGroup, visited)) {
        return false;
      }

      groupBySeed.set(seed, groupIndex);
      return true;
    });

  for (let groupIndex = 0; groupIndex < groupCount; groupIndex += 1) {
    if (!assign(groupIndex, new Set())) {
      return undefined;
    }
  }

  const seedByGroup = new Map([...groupBySeed].map(([seed, groupIndex]) => [groupIndex, seed]));
  return Array.from({ length: groupCount }, (_, groupIndex) => seedByGroup.get(groupIndex) ?? 0);
};

/**
 * Pairs the qualifiers of a group stage for the first knockout round. Expects at least two groups with the same number
 * of qualifiers, each ordered by group rank.
 *
 * Better group ranks get better seeds, so they meet weaker ranks first and receive the byes. Within a rank, the seeds
 * are assigned so that participants of the same group meet late. A first-round match within a group is
 * always avoidable: the first-round opponents of one rank never all come from the same group.
 */
export const createGroupPairings = (qualifiersByGroup: string[][]): FirstRoundPairing[] => {
  const groupCount = qualifiersByGroup.length;
  const qualifiersPerGroup = qualifiersByGroup[0].length;
  const seedOrder = createSeedOrder(groupCount * qualifiersPerGroup);
  const roundsCount = Math.log2(seedOrder.length);
  // Group winners are seeded in group order.
  const seedsByGroup = qualifiersByGroup.map((_, groupIndex) => [groupIndex]);

  for (let rank = 1; rank < qualifiersPerGroup; rank += 1) {
    const seeds = Array.from({ length: groupCount }, (_, index) => rank * groupCount + index);
    let assigned: number[] | undefined;

    for (let earliestRound = roundsCount; !assigned && earliestRound > 0; earliestRound -= 1) {
      assigned = assignSeeds(groupCount, seeds, (groupIndex, seed) =>
        seedsByGroup[groupIndex].every(
          (other) => getMeetingRound(seedOrder.indexOf(other), seedOrder.indexOf(seed)) >= earliestRound,
        ),
      );
    }

    assigned?.forEach((seed, groupIndex) => seedsByGroup[groupIndex].push(seed));
  }

  const participantBySeed = new Map(
    seedsByGroup.flatMap((seeds, groupIndex) =>
      seeds.map((seed, rank) => [seed, qualifiersByGroup[groupIndex][rank]] as const),
    ),
  );
  const pairings: FirstRoundPairing[] = [];

  for (let position = 0; position < seedOrder.length; position += 2) {
    // The better seed of a match always comes first and always exists; only its opponent can be missing.
    const [participantA, participantB] = [seedOrder[position], seedOrder[position + 1]].map((seed) =>
      participantBySeed.get(seed),
    );

    if (participantA !== undefined) {
      pairings.push([participantA, participantB]);
    }
  }

  return pairings;
};
