import { describe, expect, it } from 'vitest';

import { repairKnockoutTournament, startKnockoutFromGroups, updateKnockoutMatchResult } from 'logic/knockoutTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { countDiscardedResults } from 'logic/tournamentCore';
import { KnockoutTournament, MatchStatus, TournamentStatus } from 'types';
import { installMemoryLocalStorage } from '../christmas/helpers';
import {
  NAME,
  allMatches,
  firstRound,
  groupPositions,
  knockoutRounds,
  pairings,
  playKnockout,
  playedGroups,
  withOldKnockoutStage,
} from './helpers';

type Setup = { groupCount: number; qualifiers: number; participants: number };

/** Every valid combination, once with groups of equal size and once with one larger group. */
const setups: Setup[] = [2, 3, 4, 5, 6, 7, 8].flatMap((groupCount) =>
  [1, 2, 3, 4].flatMap((qualifiers) => {
    const even = groupCount * Math.max(2, qualifiers);
    return [even, even + 1].map((participants) => ({ groupCount, qualifiers, participants }));
  }),
);

const isPowerOfTwo = (value: number): boolean => Number.isInteger(Math.log2(value));

const startFor = ({ participants, groupCount, qualifiers }: Setup): KnockoutTournament =>
  startKnockoutFromGroups(playedGroups(participants, groupCount, qualifiers));

/** The slot of the final (A or B), i.e. the half of the bracket, that a first-round participant plays towards. */
const bracketHalf = (tournament: KnockoutTournament, participant: string): string => {
  const matches = allMatches(tournament).filter((match) => match.phase === 'knockout');
  let match = knockoutRounds(tournament)[0].matches.find(
    (candidate) => candidate.participantA === participant || candidate.participantB === participant,
  );
  if (!match) {
    throw new Error(`${participant} is not in the first round`);
  }
  let slot: string = match.participantA === participant ? 'A' : 'B';
  while (match?.targetMatchId) {
    const targetId: string = match.targetMatchId;
    slot = match.targetSlot as string;
    match = matches.find((candidate) => candidate.id === targetId);
  }
  return slot;
};

describe('group stage with cross pairings', () => {
  // With all group matches won by the participant listed first, P01/P03 are first and second of group 1 and
  // P02/P04 first and second of group 2.
  it.each([4, 6, 8, 9])('AC1: pairs each group winner with the other runner-up (%i participants)', (participants) => {
    const tournament = startKnockoutFromGroups(playedGroups(participants, 2, 2));

    expect(pairings(tournament)).toEqual(['P01 - P04', 'P02 - P03']);
  });

  it.each([
    [2, 4],
    [2, 7],
    [4, 8],
    [4, 13],
    [8, 16],
    [8, 27],
  ])(
    'AC2: puts both qualifiers of a group into different halves (%i groups, %i participants)',
    (groupCount, participants) => {
      const tournament = startKnockoutFromGroups(playedGroups(participants, groupCount, 2));
      const positions = groupPositions(tournament);
      const qualified = firstRound(tournament).flat();

      expect(qualified).toHaveLength(groupCount * 2);
      for (const groupId of Object.keys(tournament.groups ?? {})) {
        const [first, second] = qualified.filter((participant) => positions.get(participant)?.groupId === groupId);
        expect([bracketHalf(tournament, first), bracketHalf(tournament, second)].sort(), groupId).toEqual(['A', 'B']);
      }
    },
  );

  it.each(setups)(
    'AC3: seeds every qualifier once without a same-group first-round match ($groupCount groups, $qualifiers qualifiers, $participants participants)',
    (setup) => {
      const tournament = startFor(setup);
      const positions = groupPositions(tournament);
      const expected = [...positions]
        .filter(([, position]) => position.rank <= setup.qualifiers)
        .map(([participant]) => participant);

      expect(firstRound(tournament).flat().sort()).toEqual(expected.sort());
      for (const match of firstRound(tournament)) {
        expect(match.length).toBeGreaterThan(0);
        if (match.length === 2) {
          expect(positions.get(match[0])?.groupId, match.join(' - ')).not.toBe(positions.get(match[1])?.groupId);
        }
      }
    },
  );

  it.each(setups.filter((setup) => !isPowerOfTwo(setup.groupCount * setup.qualifiers)))(
    'AC4: gives byes to better group ranks first ($groupCount groups, $qualifiers qualifiers, $participants participants)',
    (setup) => {
      const tournament = startFor(setup);
      const positions = groupPositions(tournament);
      const rankOf = (participant: string) => positions.get(participant)?.rank as number;
      const matches = firstRound(tournament);
      const withBye = matches.filter((match) => match.length === 1).flat();
      const playing = matches.filter((match) => match.length === 2).flat();
      let size = 1;
      while (size < setup.groupCount * setup.qualifiers) {
        size *= 2;
      }

      expect(withBye).toHaveLength(size - setup.groupCount * setup.qualifiers);
      expect(Math.max(...withBye.map(rankOf))).toBeLessThanOrEqual(Math.min(...playing.map(rankOf)));
    },
  );
});

describe('knockout stage stored with the old pairing', () => {
  // Group 1: P01, P03, P05, P07. Group 2: P02, P04, P06, P08. The old pairing is P01 - P03 and P02 - P04.
  const OLD_PAIRINGS = ['P01 - P03', 'P02 - P04'];
  const running = () => {
    const tournament = withOldKnockoutStage(playedGroups(8, 2, 2));
    return updateKnockoutMatchResult(tournament, 'knockout-r1-m1', 3, 0);
  };
  const completed = () => playKnockout(running());

  const open = (tournament: KnockoutTournament): KnockoutTournament => {
    installMemoryLocalStorage();
    saveTournament(tournament);
    return repairKnockoutTournament(getTournament(NAME) as KnockoutTournament);
  };

  it.each([
    ['running', running],
    ['completed', completed],
  ])('AC5: keeps bracket and results of a %s tournament when it is opened', (_, create) => {
    const before = create();
    const opened = open(before);

    expect(opened.knockoutStarted).toBe(true);
    expect(opened.status).toBe(before.status);
    expect(pairings(opened)).toEqual(OLD_PAIRINGS);
    expect(knockoutRounds(opened)).toEqual(knockoutRounds(before));
  });

  it.each([
    ['only the score of a match between qualifiers changes', 'group-1-match-1', 6, 0],
    ['only the score of a qualifier against a non-qualifier changes', 'group-2-match-2', 9, 0],
    ['only the ranks below the qualifiers change', 'group-1-match-6', 0, 1],
  ])('AC5: keeps bracket and results when %s', (_, matchId, scoreA, scoreB) => {
    const before = completed();
    const corrected = updateKnockoutMatchResult(open(before), matchId, scoreA, scoreB);

    expect(corrected.knockoutStarted).toBe(true);
    expect(corrected.status).toBe(TournamentStatus.COMPLETED);
    expect(knockoutRounds(corrected)).toEqual(knockoutRounds(before));
    expect(countDiscardedResults(before, corrected)).toBe(0);
  });

  it('AC5: keeps an old bracket whose byes went to a runner-up', () => {
    // Three groups of two: the old seeding gave byes to P01 and to P04, the runner-up of group 1.
    const before = playKnockout(withOldKnockoutStage(playedGroups(6, 3, 2)));
    const opened = open(before);
    const corrected = updateKnockoutMatchResult(opened, 'group-1-match-1', 6, 0);

    expect(knockoutRounds(opened)).toEqual(knockoutRounds(before));
    expect(knockoutRounds(corrected)).toEqual(knockoutRounds(before));
    expect(corrected.status).toBe(TournamentStatus.COMPLETED);
  });

  // Group 1 matches: 1 = P01-P03, 4 = P03-P05 (of the four participants P01, P03, P05, P07).
  it.each([
    // P03 loses against P05 and P07, so P05 takes the second qualifying place.
    [
      'the qualifiers change',
      [
        ['group-1-match-4', 0, 5],
        ['group-1-match-5', 0, 5],
      ],
      ['P01 - P04', 'P02 - P05'],
    ],
    // P03 beats P01, so both still qualify but swap their ranks.
    ['the qualifiers swap ranks', [['group-1-match-1', 0, 5]], ['P01 - P02', 'P03 - P04']],
  ] as const)(
    'AC6: drops the knockout stage and restarts it with cross pairings when %s',
    (_, corrections, expected) => {
      const before = completed();
      const corrected = corrections.reduce(
        (current, [matchId, scoreA, scoreB]) => updateKnockoutMatchResult(current, matchId, scoreA, scoreB),
        before,
      );

      expect(corrected.knockoutStarted).toBe(false);
      expect(corrected.rounds.every((round) => round.phase === 'group')).toBe(true);
      expect(corrected.status).toBe(TournamentStatus.RUNNING);
      expect(corrected.placements).toEqual([]);

      const restarted = startKnockoutFromGroups(corrected);
      expect(restarted.knockoutStarted).toBe(true);
      expect(pairings(restarted)).toEqual(expected);
      expect(allMatches(restarted).filter((match) => match.phase === 'knockout' && match.result)).toEqual([]);
    },
  );
});

describe('group corrections after starting the knockout stage with cross pairings', () => {
  it.each([
    [8, 2, 2],
    [6, 3, 2],
    [10, 5, 2],
    [12, 3, 4],
  ])(
    'AC5: keeps bracket and results when the ranks do not change (%i participants, %i groups, %i qualifiers)',
    (participants, groupCount, qualifiers) => {
      const before = playKnockout(startKnockoutFromGroups(playedGroups(participants, groupCount, qualifiers)));
      const corrected = updateKnockoutMatchResult(before, 'group-1-match-1', 6, 0);

      expect(corrected.knockoutStarted).toBe(true);
      expect(corrected.status).toBe(TournamentStatus.COMPLETED);
      expect(knockoutRounds(corrected)).toEqual(knockoutRounds(before));
      expect(
        allMatches(repairKnockoutTournament({ ...corrected, status: TournamentStatus.RUNNING })).filter(
          (match) => match.status === MatchStatus.OPEN,
        ),
      ).toEqual([]);
    },
  );

  it('AC6: drops the knockout stage when the group winner and runner-up swap', () => {
    const before = playKnockout(startKnockoutFromGroups(playedGroups(8, 2, 2)));
    const corrected = updateKnockoutMatchResult(before, 'group-1-match-1', 0, 5);

    expect(corrected.knockoutStarted).toBe(false);
    expect(knockoutRounds(corrected)).toEqual([]);
    expect(pairings(startKnockoutFromGroups(corrected))).toEqual(['P01 - P02', 'P03 - P04']);
  });
});
