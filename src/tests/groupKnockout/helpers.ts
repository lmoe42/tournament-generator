// Shared helpers for the tests of the KO-Turnier with group stage.
import {
  createKnockoutTournament,
  getKnockoutStandings,
  startKnockoutTournament,
  updateKnockoutMatchResult,
} from 'logic/knockoutTournament';
import { KnockoutTournament, Match, MatchStatus, Round } from 'types';

export const NAME = 'Test Cup';

export const makeParticipants = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => `P${String(index + 1).padStart(2, '0')}`);

export const allMatches = (tournament: KnockoutTournament): Match[] =>
  tournament.rounds.flatMap((round) => round.matches);

export const knockoutRounds = (tournament: KnockoutTournament): Round[] =>
  tournament.rounds.filter((round) => round.phase === 'knockout');

/** The participants of each first-round match; a bye has only one. */
export const firstRound = (tournament: KnockoutTournament): string[][] =>
  knockoutRounds(tournament)[0].matches.map((match) =>
    [match.participantA, match.participantB].filter((name): name is string => name !== undefined),
  );

/** First-round pairings independent of match order and home/away slot. */
export const pairings = (tournament: KnockoutTournament): string[] =>
  firstRound(tournament)
    .map((match) => [...match].sort().join(' - '))
    .sort();

/** Plays all group matches; the participant listed first wins, so every group ranks in participant order. */
export const playGroups = (tournament: KnockoutTournament): KnockoutTournament =>
  allMatches(tournament)
    .filter((match) => match.phase === 'group')
    .reduce((current, match) => updateKnockoutMatchResult(current, match.id, 2, 1), tournament);

export const playedGroups = (
  participantCount: number,
  groupCount: number,
  qualifiersPerGroup: number,
): KnockoutTournament =>
  playGroups(
    startKnockoutTournament(
      createKnockoutTournament({
        name: NAME,
        participants: makeParticipants(participantCount),
        useGroupStage: true,
        groupCount,
        qualifiersPerGroup,
      }),
    ),
  );

export const playKnockout = (tournament: KnockoutTournament): KnockoutTournament => {
  let current = tournament;
  for (let index = 0; index < 100; index += 1) {
    const next = allMatches(current).find(
      (match) =>
        match.phase !== 'group' && match.status === MatchStatus.OPEN && match.participantA && match.participantB,
    );
    if (!next) {
      return current;
    }
    current = updateKnockoutMatchResult(current, next.id, 2, 1);
  }
  throw new Error('Tournament does not terminate.');
};

/** Group and group rank (1 = winner) of every participant. */
export const groupPositions = (tournament: KnockoutTournament): Map<string, { groupId: string; rank: number }> =>
  new Map(
    Object.keys(tournament.groups ?? {}).flatMap((groupId) =>
      getKnockoutStandings(tournament, groupId).map(
        (standing, index) => [standing.participant, { groupId, rank: index + 1 }] as const,
      ),
    ),
  );

/**
 * Adds a knockout stage exactly as older versions stored it: the qualifiers in group order (winner of group 1, runner-up
 * of group 1, winner of group 2, ...), with the byes for the first entries of that list.
 */
export const withOldKnockoutStage = (tournament: KnockoutTournament): KnockoutTournament => {
  const { qualifiersPerGroup } = tournament.settings;
  const qualifiers = Object.keys(tournament.groups ?? {}).flatMap((groupId) =>
    getKnockoutStandings(tournament, groupId)
      .slice(0, qualifiersPerGroup)
      .map((standing) => standing.participant),
  );
  let size = 1;
  while (size < qualifiers.length) {
    size *= 2;
  }
  const roundsCount = Math.log2(size);
  const byeCount = size - qualifiers.length;
  const names = ['Finale', 'Halbfinale', 'Viertelfinale', 'Achtelfinale', 'Sechzehntelfinale'];
  const queue = [...qualifiers];

  const rounds: Round[] = Array.from({ length: roundsCount }, (_, roundIndex) => {
    const roundNumber = roundIndex + 1;
    const roundId = `knockout-round-${roundNumber}`;
    const matches: Match[] = Array.from({ length: size / 2 ** roundNumber }, (__, matchIndex): Match => {
      const match: Match = {
        id: `knockout-r${roundNumber}-m${matchIndex + 1}`,
        roundId,
        roundNumber,
        phase: 'knockout',
        status: MatchStatus.OPEN,
      };
      if (roundNumber < roundsCount) {
        match.targetMatchId = `knockout-r${roundNumber + 1}-m${Math.floor(matchIndex / 2) + 1}`;
        match.targetSlot = matchIndex % 2 === 0 ? 'A' : 'B';
      }
      if (roundIndex > 0) {
        return match;
      }
      if (matchIndex < byeCount) {
        const participant = queue.shift() as string;
        return { ...match, participantA: participant, winner: participant, status: MatchStatus.BYE };
      }
      return { ...match, participantA: queue.shift(), participantB: queue.shift() };
    });

    return { id: roundId, name: names[roundsCount - roundNumber], roundNumber, phase: 'knockout', matches };
  });

  // Byes advance into the second round right away.
  for (const match of rounds[0].matches) {
    const target = rounds[1]?.matches.find((candidate) => candidate.id === match.targetMatchId);
    if (match.status === MatchStatus.BYE && target) {
      target[match.targetSlot === 'A' ? 'participantA' : 'participantB'] = match.winner;
    }
  }

  return { ...tournament, rounds: [...tournament.rounds, ...rounds], knockoutStarted: true };
};
