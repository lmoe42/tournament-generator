export type Pairing = [string, string];

/**
 * Size of a maximum matching in a general graph (Edmonds' blossom algorithm, O(n³)).
 * `canPair[a][b]` tells whether the vertices a and b are connected.
 */
const getMaximumMatchingSize = (canPair: boolean[][]): number => {
  const count = canPair.length;
  const partner: number[] = new Array(count).fill(-1);

  const findAugmentingPath = (root: number): boolean => {
    const used: boolean[] = new Array(count).fill(false);
    const parent: number[] = new Array(count).fill(-1);
    const base = Array.from({ length: count }, (_, index) => index);
    const queue = [root];
    used[root] = true;

    const findCommonBase = (first: number, second: number): number => {
      const visited: boolean[] = new Array(count).fill(false);
      let vertex = base[first];
      visited[vertex] = true;
      while (partner[vertex] !== -1) {
        vertex = base[parent[partner[vertex]]];
        visited[vertex] = true;
      }
      vertex = base[second];
      while (!visited[vertex]) {
        vertex = base[parent[partner[vertex]]];
      }
      return vertex;
    };

    const markPath = (start: number, commonBase: number, startChild: number, inBlossom: boolean[]) => {
      let vertex = start;
      let child = startChild;
      while (base[vertex] !== commonBase) {
        inBlossom[base[vertex]] = true;
        inBlossom[base[partner[vertex]]] = true;
        parent[vertex] = child;
        child = partner[vertex];
        vertex = parent[partner[vertex]];
      }
    };

    for (let head = 0; head < queue.length; head += 1) {
      const vertex = queue[head];

      for (let next = 0; next < count; next += 1) {
        if (!canPair[vertex][next] || base[vertex] === base[next] || partner[vertex] === next) {
          continue;
        }

        if (next === root || (partner[next] !== -1 && parent[partner[next]] !== -1)) {
          const commonBase = findCommonBase(vertex, next);
          const inBlossom: boolean[] = new Array(count).fill(false);
          markPath(vertex, commonBase, next, inBlossom);
          markPath(next, commonBase, vertex, inBlossom);
          for (let index = 0; index < count; index += 1) {
            if (inBlossom[base[index]]) {
              base[index] = commonBase;
              if (!used[index]) {
                used[index] = true;
                queue.push(index);
              }
            }
          }
        } else if (parent[next] === -1) {
          parent[next] = vertex;
          if (partner[next] === -1) {
            let current = next;
            while (current !== -1) {
              const previous = parent[current];
              const following = partner[previous];
              partner[current] = previous;
              partner[previous] = current;
              current = following;
            }
            return true;
          }
          used[partner[next]] = true;
          queue.push(partner[next]);
        }
      }
    }

    return false;
  };

  let size = 0;
  for (let vertex = 0; vertex < count; vertex += 1) {
    if (partner[vertex] === -1 && findAugmentingPath(vertex)) {
      size += 1;
    }
  }
  return size;
};

/** Fewest repeated pairings with which all participants can be paired. */
const getMinimumRepeats = (participants: string[], havePlayed: (a: string, b: string) => boolean): number =>
  participants.length / 2 -
  getMaximumMatchingSize(participants.map((a) => participants.map((b) => a !== b && !havePlayed(a, b))));

/**
 * Pairs from the top of the table down, each participant with the closest possible opponent. An opponent is only
 * possible if the rest can still be paired with the fewest repeats overall, which avoids an exponential search.
 */
export const pairByStandings = (
  participants: string[],
  havePlayed: (participantA: string, participantB: string) => boolean,
): Pairing[] => {
  const pairings: Pairing[] = [];
  let remaining = participants;
  let allowedRepeats = getMinimumRepeats(remaining, havePlayed);

  while (remaining.length > 1) {
    const [participantA, ...opponents] = remaining;

    for (const participantB of opponents) {
      const rest = opponents.filter((participant) => participant !== participantB);
      const repeatsInRest = allowedRepeats - (havePlayed(participantA, participantB) ? 1 : 0);

      if (repeatsInRest >= 0 && getMinimumRepeats(rest, havePlayed) <= repeatsInRest) {
        pairings.push([participantA, participantB]);
        remaining = rest;
        allowedRepeats = repeatsInRest;
        break;
      }
    }
  }

  return pairings;
};
