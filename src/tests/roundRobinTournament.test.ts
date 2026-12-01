import { describe, expect, it } from 'vitest';

import {
  createRoundRobinTournament,
  getRoundRobinStandings,
  isRoundRobinComplete,
  startRoundRobinTournament,
  updateRoundRobinMatchResult,
} from 'logic/roundRobinTournament';
import { Match, MatchStatus, RoundRobinTournament, TournamentStatus, TournamentTypes } from 'types';

const getRealMatches = (tournament: RoundRobinTournament): Match[] =>
  tournament.rounds.flatMap((round) => round.matches).filter((match) => match.status !== MatchStatus.BYE);

const getByeMatches = (tournament: RoundRobinTournament): Match[] =>
  tournament.rounds.flatMap((round) => round.matches).filter((match) => match.status === MatchStatus.BYE);

const pairKey = (match: Match): string => [match.participantA, match.participantB].sort().join(' vs ');

const getMatch = (tournament: RoundRobinTournament, participantA: string, participantB: string): Match => {
  const match = getRealMatches(tournament).find(
    (candidate) =>
      (candidate.participantA === participantA && candidate.participantB === participantB) ||
      (candidate.participantA === participantB && candidate.participantB === participantA),
  );

  if (!match) {
    throw new Error(`Missing match ${participantA} vs ${participantB}`);
  }

  return match;
};

const updateMatchResultForParticipants = (
  tournament: RoundRobinTournament,
  participantA: string,
  scoreA: number,
  participantB: string,
  scoreB: number,
): RoundRobinTournament => {
  const match = getMatch(tournament, participantA, participantB);

  return updateRoundRobinMatchResult(
    tournament,
    match.id,
    match.participantA === participantA ? scoreA : scoreB,
    match.participantB === participantB ? scoreB : scoreA,
  );
};

describe('roundRobinTournament', () => {
  it('validates that at least two participants are required', () => {
    expect(() => createRoundRobinTournament({ name: 'Too small', participants: ['Ada'] })).toThrow(
      'A round robin tournament needs at least two participants.',
    );
  });

  it('creates every pairing exactly once for a single round robin schedule', () => {
    const tournament = startRoundRobinTournament(
      createRoundRobinTournament({
        name: 'League',
        participants: ['Ada', 'Grace', 'Linus', 'Margaret'],
      }),
    );

    const realMatches = getRealMatches(tournament);
    const pairings = realMatches.map(pairKey);

    expect(tournament).toMatchObject({
      name: 'League',
      type: TournamentTypes.ROUND_ROBIN,
      status: TournamentStatus.RUNNING,
      settings: {
        doubleRound: false,
      },
    });
    expect(tournament.rounds).toHaveLength(3);
    expect(realMatches).toHaveLength(6);
    expect(new Set(pairings)).toEqual(
      new Set([
        'Ada vs Grace',
        'Ada vs Linus',
        'Ada vs Margaret',
        'Grace vs Linus',
        'Grace vs Margaret',
        'Linus vs Margaret',
      ]),
    );
    expect(getByeMatches(tournament)).toEqual([]);
  });

  it('models one bye per round when the participant count is odd', () => {
    const tournament = startRoundRobinTournament(
      createRoundRobinTournament({
        name: 'Odd league',
        participants: ['Ada', 'Grace', 'Linus'],
      }),
    );

    const byeMatches = getByeMatches(tournament);

    expect(tournament.rounds).toHaveLength(3);
    expect(getRealMatches(tournament)).toHaveLength(3);
    expect(byeMatches).toHaveLength(3);
    expect(
      tournament.rounds.every(
        (round) => round.matches.filter((match) => match.status === MatchStatus.BYE).length === 1,
      ),
    ).toBe(true);
    expect(new Set(byeMatches.map((match) => match.participantA))).toEqual(new Set(['Ada', 'Grace', 'Linus']));
  });

  it('creates a deliberately marked return leg for double round robin schedules', () => {
    const tournament = startRoundRobinTournament(
      createRoundRobinTournament({
        name: 'Home and away',
        participants: ['Ada', 'Grace', 'Linus'],
        doubleRound: true,
      }),
    );

    const realMatches = getRealMatches(tournament);

    expect(tournament.rounds).toHaveLength(6);
    expect(realMatches).toHaveLength(6);
    expect(realMatches.filter((match) => pairKey(match) === 'Ada vs Grace')).toHaveLength(2);
    expect(realMatches.some((match) => match.id.includes('leg-2'))).toBe(true);
    expect(realMatches.some((match) => match.participantA === 'Grace' && match.participantB === 'Ada')).toBe(true);
    expect(getByeMatches(tournament)).toHaveLength(6);
  });

  it('recalculates standings when a match result is corrected', () => {
    const created = createRoundRobinTournament({
      name: 'Correction league',
      participants: ['Ada', 'Grace', 'Linus'],
      scoring: { win: 2, draw: 1, loss: 0, bye: 0 },
    });
    const started = startRoundRobinTournament(created);
    const firstResult = updateMatchResultForParticipants(started, 'Ada', 1, 'Grace', 0);
    const corrected = updateMatchResultForParticipants(firstResult, 'Ada', 1, 'Grace', 2);

    expect(getRoundRobinStandings(firstResult).find((standing) => standing.participant === 'Ada')).toMatchObject({
      played: 1,
      wins: 1,
      draws: 0,
      losses: 0,
      points: 2,
      scoreFor: 1,
      scoreAgainst: 0,
      scoreDiff: 1,
    });
    expect(getRoundRobinStandings(corrected).find((standing) => standing.participant === 'Grace')).toMatchObject({
      played: 1,
      wins: 1,
      draws: 0,
      losses: 0,
      points: 2,
      scoreFor: 2,
      scoreAgainst: 1,
      scoreDiff: 1,
    });
    expect(getRoundRobinStandings(corrected).find((standing) => standing.participant === 'Ada')).toMatchObject({
      played: 1,
      wins: 0,
      losses: 1,
      points: 0,
      scoreFor: 1,
      scoreAgainst: 2,
      scoreDiff: -1,
    });
  });

  it('sorts standings by points, score difference, scored points, head-to-head, then name', () => {
    let tournament = startRoundRobinTournament(
      createRoundRobinTournament({
        name: 'Tie breakers',
        participants: ['Ada', 'Grace', 'Linus', 'Margaret'],
      }),
    );

    tournament = updateMatchResultForParticipants(tournament, 'Ada', 1, 'Grace', 0);
    tournament = updateMatchResultForParticipants(tournament, 'Ada', 0, 'Linus', 0);
    tournament = updateMatchResultForParticipants(tournament, 'Ada', 0, 'Margaret', 1);
    tournament = updateMatchResultForParticipants(tournament, 'Grace', 2, 'Linus', 2);
    tournament = updateMatchResultForParticipants(tournament, 'Grace', 1, 'Margaret', 0);
    tournament = updateMatchResultForParticipants(tournament, 'Linus', 2, 'Margaret', 2);

    expect(getRoundRobinStandings(tournament).map((standing) => standing.participant)).toEqual([
      'Grace',
      'Margaret',
      'Ada',
      'Linus',
    ]);
  });

  it('uses name as the stable final tie-breaker when direct comparison is drawn', () => {
    let tournament = startRoundRobinTournament(
      createRoundRobinTournament({
        name: 'Name tie breaker',
        participants: ['Linus', 'Ada'],
      }),
    );

    tournament = updateRoundRobinMatchResult(tournament, getRealMatches(tournament)[0].id, 1, 1);

    expect(getRoundRobinStandings(tournament).map((standing) => standing.participant)).toEqual(['Ada', 'Linus']);
  });

  it('marks the tournament completed when every real match is completed', () => {
    let tournament = startRoundRobinTournament(
      createRoundRobinTournament({
        name: 'Final league',
        participants: ['Ada', 'Grace', 'Linus'],
      }),
    );

    expect(isRoundRobinComplete(tournament)).toBe(false);

    for (const match of getRealMatches(tournament)) {
      tournament = updateRoundRobinMatchResult(tournament, match.id, 1, 0);
    }

    expect(isRoundRobinComplete(tournament)).toBe(true);
    expect(tournament.status).toBe(TournamentStatus.COMPLETED);
  });
});
