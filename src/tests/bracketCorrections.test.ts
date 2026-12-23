import { describe, expect, it } from 'vitest';

import {
  createDoubleEliminationTournament,
  repairDoubleEliminationTournament,
  startDoubleEliminationTournament,
  updateDoubleEliminationMatchResult,
} from 'logic/doubleEliminationTournament';
import {
  createKnockoutTournament,
  repairKnockoutTournament,
  startKnockoutFromGroups,
  startKnockoutTournament,
  updateKnockoutMatchResult,
} from 'logic/knockoutTournament';
import { countDiscardedResults } from 'logic/tournamentCore';
import { DoubleEliminationTournament, KnockoutTournament, Match, MatchStatus, TournamentStatus } from 'types';

const makeParticipants = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => `P${String(index + 1).padStart(2, '0')}`);

const allMatches = (tournament: { rounds: { matches: Match[] }[] }): Match[] =>
  tournament.rounds.flatMap((round) => round.matches);

const getMatch = (tournament: { rounds: { matches: Match[] }[] }, id: string): Match => {
  const match = allMatches(tournament).find((candidate) => candidate.id === id);
  if (!match) {
    throw new Error(`Missing match ${id}`);
  }
  return match;
};

const playAll = <T extends { rounds: { matches: Match[] }[] }>(
  tournament: T,
  update: (tournament: T, matchId: string, scoreA: number, scoreB: number) => T,
  aWins: (matchIndex: number) => boolean = () => true,
): T => {
  let current = tournament;
  for (let index = 0; index < 500; index += 1) {
    const next = allMatches(current).find(
      (match) => match.status === MatchStatus.OPEN && match.participantA && match.participantB,
    );
    if (!next) {
      return current;
    }
    current = aWins(index) ? update(current, next.id, 2, 1) : update(current, next.id, 1, 2);
  }
  throw new Error('Tournament does not terminate.');
};

const startDouble = (count: number): DoubleEliminationTournament =>
  startDoubleEliminationTournament(
    createDoubleEliminationTournament({ name: 'Double', participants: makeParticipants(count) }),
  );

const startKnockout = (count: number, thirdPlaceMatch = false): KnockoutTournament =>
  startKnockoutTournament(
    createKnockoutTournament({ name: 'Cup', participants: makeParticipants(count), thirdPlaceMatch }),
  );

const counts = Array.from({ length: 16 }, (_, index) => index + 2);

describe('double elimination with byes', () => {
  it.each(counts)('can be completed with %i participants, whoever wins', (count) => {
    for (const aWins of [() => true, () => false, (index: number) => index % 2 === 0]) {
      const tournament = playAll(startDouble(count), updateDoubleEliminationMatchResult, aWins);

      expect(tournament.status).toBe(TournamentStatus.COMPLETED);
      expect(tournament.standings.map((standing) => standing.place)).toEqual(
        Array.from({ length: count }, (_, index) => index + 1),
      );
      expect(tournament.eliminated).toHaveLength(count - 1);
    }
  });

  it('repairs a stored tournament that is stuck because of unresolved loser bracket byes', () => {
    const finished = playAll(startDouble(3), updateDoubleEliminationMatchResult);
    // Older versions stored the loser bracket bye as an open match that waits forever.
    const stuck: DoubleEliminationTournament = {
      ...finished,
      status: TournamentStatus.RUNNING,
      rounds: finished.rounds
        .filter((round) => round.phase !== 'grand-final')
        .map((round) =>
          round.phase === 'loser-bracket'
            ? {
                ...round,
                matches: round.matches.map((match) => ({
                  ...match,
                  participantA: match.roundNumber === 1 ? match.participantA : undefined,
                  status: MatchStatus.OPEN,
                  result: undefined,
                  winner: undefined,
                  loser: undefined,
                })),
              }
            : round,
        ),
    };

    const repaired = repairDoubleEliminationTournament(stuck);

    expect(getMatch(repaired, 'de-wb-r1-m1').result).toEqual(getMatch(finished, 'de-wb-r1-m1').result);
    expect(playAll(repaired, updateDoubleEliminationMatchResult).status).toBe(TournamentStatus.COMPLETED);
  });
});

describe('double elimination corrections', () => {
  it('replaces the affected participants and discards only results of changed pairings', () => {
    const finished = playAll(startDouble(8), updateDoubleEliminationMatchResult);
    const corrected = updateDoubleEliminationMatchResult(finished, 'de-wb-r1-m1', 0, 2);

    expect(corrected.status).toBe(TournamentStatus.RUNNING);
    expect(getMatch(corrected, 'de-wb-r2-m1')).toMatchObject({ participantA: 'P02', status: MatchStatus.OPEN });
    expect(getMatch(corrected, 'de-lb-r1-m1')).toMatchObject({ participantA: 'P01', status: MatchStatus.OPEN });
    expect(getMatch(corrected, 'de-wb-r2-m2').status).toBe(MatchStatus.COMPLETED);
    expect(getMatch(corrected, 'de-lb-r1-m2').status).toBe(MatchStatus.COMPLETED);
    expect(countDiscardedResults(finished, corrected)).toBeGreaterThan(0);
    expect(playAll(corrected, updateDoubleEliminationMatchResult).status).toBe(TournamentStatus.COMPLETED);
  });

  it('keeps everything else when only the score changes', () => {
    const finished = playAll(startDouble(6), updateDoubleEliminationMatchResult);
    const corrected = updateDoubleEliminationMatchResult(finished, 'de-wb-r1-m1', 9, 1);

    expect(corrected.status).toBe(TournamentStatus.COMPLETED);
    expect(corrected.losses).toEqual(finished.losses);
    expect(corrected.eliminated).toEqual(finished.eliminated);
    expect(countDiscardedResults(finished, corrected)).toBe(0);
  });

  it('removes the bracket reset final when the first grand final is corrected', () => {
    let tournament = playAll(startDouble(2), updateDoubleEliminationMatchResult);
    tournament = updateDoubleEliminationMatchResult(tournament, 'de-gf-r1-m1', 0, 1);
    expect(getMatch(tournament, 'de-gf-r2-m1').status).toBe(MatchStatus.OPEN);

    tournament = updateDoubleEliminationMatchResult(tournament, 'de-gf-r1-m1', 1, 0);

    expect(allMatches(tournament).some((match) => match.id === 'de-gf-r2-m1')).toBe(false);
    expect(tournament.status).toBe(TournamentStatus.COMPLETED);
  });

  it('places participants by the loser bracket round of their elimination, not by entry order', () => {
    let tournament = startDouble(8);
    const enter = (id: string) => {
      tournament = updateDoubleEliminationMatchResult(tournament, id, 1, 0);
    };
    ['de-wb-r1-m1', 'de-wb-r1-m2', 'de-wb-r1-m3', 'de-wb-r1-m4', 'de-wb-r2-m1', 'de-wb-r2-m2'].forEach(enter);
    enter('de-lb-r1-m1');
    enter('de-lb-r2-m1');
    const lateLoser = getMatch(tournament, 'de-lb-r1-m2').participantB as string;
    enter('de-lb-r1-m2');

    expect(tournament.eliminated[1]).toBe(lateLoser);
  });
});

describe('knockout completion', () => {
  it.each(counts)('can be completed with a third place match and %i participants', (count) => {
    const tournament = playAll(startKnockout(count, true), updateKnockoutMatchResult);

    expect(tournament.status).toBe(TournamentStatus.COMPLETED);
    expect(tournament.placements).toHaveLength(count);
    expect(tournament.rounds.some((round) => round.phase === 'third-place')).toBe(count >= 4);
  });

  it('shares places between participants eliminated in the same round', () => {
    const tournament = playAll(startKnockout(8), updateKnockoutMatchResult);

    expect(tournament.placements?.map((placement) => placement.place)).toEqual([1, 2, 3, 3, 5, 5, 5, 5]);
  });

  it('places participants eliminated in the group stage behind all qualifiers', () => {
    const groups = playAll(
      startKnockoutTournament(
        createKnockoutTournament({ name: 'Groups', participants: makeParticipants(6), useGroupStage: true }),
      ),
      updateKnockoutMatchResult,
    );
    const tournament = playAll(startKnockoutFromGroups(groups), updateKnockoutMatchResult);

    expect(tournament.placements).toEqual([
      { participant: 'P01', place: 1 },
      { participant: 'P02', place: 2 },
      { participant: 'P03', place: 3 },
      { participant: 'P04', place: 3 },
      { participant: 'P05', place: 5 },
      { participant: 'P06', place: 5 },
    ]);
  });

  it('repairs a stored tournament that waits for an impossible third place match', () => {
    const finished = playAll(startKnockout(3, true), updateKnockoutMatchResult);
    const stuck: KnockoutTournament = {
      ...finished,
      status: TournamentStatus.RUNNING,
      rounds: [
        ...finished.rounds,
        {
          id: 'third-place-round',
          name: 'Spiel um Platz 3',
          roundNumber: 3,
          phase: 'third-place',
          matches: [
            {
              id: 'third-place-match',
              roundId: 'third-place-round',
              roundNumber: 3,
              phase: 'third-place',
              participantB: 'P03',
              status: MatchStatus.OPEN,
            },
          ],
        },
      ],
    };

    expect(repairKnockoutTournament(stuck).status).toBe(TournamentStatus.COMPLETED);
  });
});

describe('knockout corrections', () => {
  it('reopens every later match whose participants change', () => {
    const finished = playAll(startKnockout(8, true), updateKnockoutMatchResult);
    const corrected = updateKnockoutMatchResult(finished, 'knockout-r1-m1', 0, 3);

    expect(getMatch(corrected, 'knockout-r2-m1')).toMatchObject({ participantA: 'P02', status: MatchStatus.OPEN });
    expect(getMatch(corrected, 'knockout-r2-m2').status).toBe(MatchStatus.COMPLETED);
    expect(getMatch(corrected, 'knockout-r3-m1').participantA).toBeUndefined();
    expect(getMatch(corrected, 'knockout-r3-m1').status).toBe(MatchStatus.OPEN);
    expect(getMatch(corrected, 'third-place-match').status).toBe(MatchStatus.OPEN);
    expect(corrected.status).toBe(TournamentStatus.RUNNING);
    expect(corrected.placements).toEqual([]);
    expect(countDiscardedResults(finished, corrected)).toBe(3);
    expect(playAll(corrected, updateKnockoutMatchResult).status).toBe(TournamentStatus.COMPLETED);
  });

  it('keeps later results when the winner stays the same', () => {
    const finished = playAll(startKnockout(8), updateKnockoutMatchResult);
    const corrected = updateKnockoutMatchResult(finished, 'knockout-r1-m1', 7, 0);

    expect(corrected.status).toBe(TournamentStatus.COMPLETED);
    expect(countDiscardedResults(finished, corrected)).toBe(0);
  });

  describe('of group results after the knockout stage has started', () => {
    const startGroups = () => {
      const groups = playAll(
        startKnockoutTournament(
          createKnockoutTournament({ name: 'Groups', participants: makeParticipants(6), useGroupStage: true }),
        ),
        updateKnockoutMatchResult,
      );
      return playAll(startKnockoutFromGroups(groups), updateKnockoutMatchResult);
    };

    it('drops the knockout stage when the qualifiers change', () => {
      const finished = startGroups();
      // Group 1 is P01, P03, P05; P01 won all matches and loses both now.
      let corrected = updateKnockoutMatchResult(finished, 'group-1-match-1', 0, 5);
      corrected = updateKnockoutMatchResult(corrected, 'group-1-match-2', 0, 5);

      expect(corrected.knockoutStarted).toBe(false);
      expect(corrected.rounds.every((round) => round.phase === 'group')).toBe(true);
      expect(corrected.status).toBe(TournamentStatus.RUNNING);
      expect(corrected.placements).toEqual([]);
      expect(allMatches(startKnockoutFromGroups(corrected)).at(-1)?.participantA).toBe('P03');
    });

    it('keeps the knockout stage when the qualifiers stay the same', () => {
      const finished = startGroups();
      const corrected = updateKnockoutMatchResult(finished, 'group-1-match-1', 6, 0);

      expect(corrected.knockoutStarted).toBe(true);
      expect(corrected.status).toBe(TournamentStatus.COMPLETED);
      expect(countDiscardedResults(finished, corrected)).toBe(0);
    });
  });
});
