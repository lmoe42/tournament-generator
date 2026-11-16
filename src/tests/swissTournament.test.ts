import { describe, expect, it } from 'vitest';

import {
  createSwissTournament,
  generateNextSwissRound,
  getSwissStandings,
  isSwissComplete,
  recommendSwissRounds,
  startSwissTournament,
  updateSwissMatchResult,
} from 'logic/swissTournament';
import { Match, MatchStatus, SwissTournament, TournamentStatus, TournamentTypes } from 'types';

const getRealMatches = (tournament: SwissTournament): Match[] =>
  tournament.rounds.flatMap((round) => round.matches).filter((match) => match.status !== MatchStatus.BYE);

const getByeMatches = (tournament: SwissTournament): Match[] =>
  tournament.rounds.flatMap((round) => round.matches).filter((match) => match.status === MatchStatus.BYE);

const pairKey = (match: Match): string => [match.participantA, match.participantB].sort().join(' vs ');

const getMatch = (tournament: SwissTournament, participantA: string, participantB: string): Match => {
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

const completeRound = (
  tournament: SwissTournament,
  results: Array<[participantA: string, participantB: string, scoreA: number, scoreB: number]>,
): SwissTournament =>
  results.reduce(
    (updated, [participantA, participantB, scoreA, scoreB]) =>
      updateSwissMatchResult(updated, getMatch(updated, participantA, participantB).id, scoreA, scoreB),
    tournament,
  );

describe('swissTournament', () => {
  it('recommends roughly ceil(log2(participants)) rounds with a technical minimum of two', () => {
    expect(recommendSwissRounds(3)).toBe(2);
    expect(recommendSwissRounds(8)).toBe(3);
    expect(recommendSwissRounds(9)).toBe(4);
    expect(recommendSwissRounds(16)).toBe(4);
    expect(() => recommendSwissRounds(0)).toThrow('Participant count must be positive.');
  });

  it('validates participant and round counts while allowing two rounds', () => {
    expect(() => createSwissTournament({ name: 'Too small', participants: ['Ada'] })).toThrow(
      'A Swiss tournament needs at least two participants.',
    );
    expect(() => createSwissTournament({ name: 'No rounds', participants: ['Ada', 'Grace'], roundsCount: 0 })).toThrow(
      'A Swiss tournament needs at least two rounds.',
    );
    expect(() =>
      createSwissTournament({ name: 'Negative rounds', participants: ['Ada', 'Grace'], roundsCount: -1 }),
    ).toThrow('A Swiss tournament needs at least two rounds.');
    expect(() =>
      createSwissTournament({
        name: 'Null rounds',
        participants: ['Ada', 'Grace'],
        roundsCount: null as unknown as number,
      }),
    ).toThrow('A Swiss tournament needs at least two rounds.');
    expect(
      createSwissTournament({ name: 'Short Swiss', participants: ['Ada', 'Grace'], roundsCount: 2 }),
    ).toMatchObject({
      name: 'Short Swiss',
      type: TournamentTypes.SWISS,
      status: TournamentStatus.DRAFT,
      settings: {
        roundsCount: 2,
      },
      generatedRounds: 0,
    });
  });

  it('pairs round one by participant order', () => {
    const tournament = startSwissTournament(
      createSwissTournament({
        name: 'Seeded Swiss',
        participants: ['Ada', 'Grace', 'Linus', 'Margaret'],
      }),
    );

    expect(tournament.status).toBe(TournamentStatus.RUNNING);
    expect(tournament.rounds).toHaveLength(1);
    expect(getRealMatches(tournament).map(pairKey)).toEqual(['Ada vs Grace', 'Linus vs Margaret']);
  });

  it('assigns one bye per odd round and avoids repeating byes while possible', () => {
    let tournament = startSwissTournament(
      createSwissTournament({
        name: 'Odd Swiss',
        participants: ['Ada', 'Grace', 'Linus', 'Margaret', 'Katherine'],
        roundsCount: 3,
      }),
    );

    expect(tournament.rounds[0].matches.filter((match) => match.status === MatchStatus.BYE)).toHaveLength(1);
    expect(getSwissStandings(tournament).find((standing) => standing.participant === 'Katherine')).toMatchObject({
      wins: 1,
      points: 3,
    });

    tournament = completeRound(tournament, [
      ['Ada', 'Grace', 1, 0],
      ['Linus', 'Margaret', 1, 0],
    ]);
    tournament = generateNextSwissRound(tournament);

    const byeParticipants = getByeMatches(tournament).map((match) => match.participantA);

    expect(tournament.rounds[1].matches.filter((match) => match.status === MatchStatus.BYE)).toHaveLength(1);
    expect(new Set(byeParticipants)).toHaveProperty('size', 2);
  });

  it('groups later rounds by standings and avoids repeated pairs while alternatives exist', () => {
    let tournament = startSwissTournament(
      createSwissTournament({
        name: 'No repeats',
        participants: ['Ada', 'Grace', 'Linus', 'Margaret'],
        roundsCount: 3,
      }),
    );

    tournament = completeRound(tournament, [
      ['Ada', 'Grace', 1, 0],
      ['Linus', 'Margaret', 1, 0],
    ]);
    tournament = generateNextSwissRound(tournament);

    expect(tournament.rounds[1].matches.map(pairKey)).toEqual(['Ada vs Linus', 'Grace vs Margaret']);

    tournament = completeRound(tournament, [
      ['Ada', 'Linus', 1, 0],
      ['Grace', 'Margaret', 1, 0],
    ]);
    tournament = generateNextSwissRound(tournament);

    expect(tournament.rounds[2].matches.map(pairKey)).toEqual(['Ada vs Margaret', 'Grace vs Linus']);
    expect(new Set(getRealMatches(tournament).map(pairKey)).size).toBe(getRealMatches(tournament).length);
  });

  it('calculates Buchholz and sorts by points, Buchholz, score difference, scored points, then name', () => {
    let tournament = startSwissTournament(
      createSwissTournament({
        name: 'Tie breaks',
        participants: ['Ada', 'Grace', 'Linus', 'Margaret'],
        roundsCount: 3,
      }),
    );

    tournament = completeRound(tournament, [
      ['Ada', 'Grace', 2, 0],
      ['Linus', 'Margaret', 2, 0],
    ]);
    tournament = generateNextSwissRound(tournament);
    tournament = completeRound(tournament, [
      ['Ada', 'Linus', 1, 0],
      ['Grace', 'Margaret', 3, 0],
    ]);
    tournament = generateNextSwissRound(tournament);
    tournament = completeRound(tournament, [
      ['Ada', 'Margaret', 4, 0],
      ['Grace', 'Linus', 1, 1],
    ]);

    const standings = getSwissStandings(tournament);

    expect(standings.map((standing) => standing.participant)).toEqual(['Ada', 'Grace', 'Linus', 'Margaret']);
    expect(standings.find((standing) => standing.participant === 'Ada')).toMatchObject({ points: 9, buchholz: 8 });
    expect(standings.find((standing) => standing.participant === 'Grace')).toMatchObject({
      points: 4,
      buchholz: 13,
      scoreDiff: 1,
      scoreFor: 4,
    });
    expect(standings.find((standing) => standing.participant === 'Linus')).toMatchObject({
      points: 4,
      buchholz: 13,
      scoreDiff: 1,
      scoreFor: 3,
    });
  });

  it('removes later open rounds when an earlier result is corrected', () => {
    let tournament = startSwissTournament(
      createSwissTournament({
        name: 'Correction Swiss',
        participants: ['Ada', 'Grace', 'Linus', 'Margaret'],
        roundsCount: 3,
      }),
    );
    const firstRoundMatchId = getMatch(tournament, 'Ada', 'Grace').id;

    tournament = completeRound(tournament, [
      ['Ada', 'Grace', 1, 0],
      ['Linus', 'Margaret', 1, 0],
    ]);
    tournament = generateNextSwissRound(tournament);

    expect(tournament.rounds).toHaveLength(2);

    tournament = updateSwissMatchResult(tournament, firstRoundMatchId, 0, 1);

    expect(tournament.rounds).toHaveLength(1);
    expect(tournament.generatedRounds).toBe(1);
    expect(getSwissStandings(tournament).find((standing) => standing.participant === 'Grace')).toMatchObject({
      wins: 1,
      points: 3,
    });
  });

  it('marks the tournament complete after the configured rounds are generated and all real matches are done', () => {
    let tournament = startSwissTournament(
      createSwissTournament({
        name: 'Final Swiss',
        participants: ['Ada', 'Grace', 'Linus', 'Margaret'],
        roundsCount: 2,
      }),
    );

    expect(isSwissComplete(tournament)).toBe(false);

    tournament = completeRound(tournament, [
      ['Ada', 'Grace', 1, 0],
      ['Linus', 'Margaret', 1, 0],
    ]);
    tournament = generateNextSwissRound(tournament);
    tournament = completeRound(tournament, [
      ['Ada', 'Linus', 1, 0],
      ['Grace', 'Margaret', 1, 0],
    ]);

    expect(isSwissComplete(tournament)).toBe(true);
    expect(tournament.status).toBe(TournamentStatus.COMPLETED);
  });
});
