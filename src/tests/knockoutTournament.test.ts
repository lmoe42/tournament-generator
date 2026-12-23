import { describe, expect, it } from 'vitest';

import {
  createKnockoutTournament,
  getKnockoutStandings,
  isKnockoutComplete,
  startKnockoutFromGroups,
  startKnockoutTournament,
  updateKnockoutMatchResult,
} from 'logic/knockoutTournament';
import { MatchStatus, TournamentStatus } from 'types';

describe('knockoutTournament', () => {
  it('rejects knockout tournaments with fewer than two participants', () => {
    expect(() => createKnockoutTournament({ name: 'Cup', participants: ['Ada'] })).toThrow(
      'A knockout tournament needs at least 2 participants.',
    );
  });

  it('pads non-power-of-two brackets with explicit byes and useful round names', () => {
    const tournament = startKnockoutTournament(
      createKnockoutTournament({
        name: 'Five Player Cup',
        participants: ['Ada', 'Bert', 'Cyd', 'Dana', 'Eve'],
      }),
    );

    expect(tournament.status).toBe(TournamentStatus.RUNNING);
    expect(tournament.knockoutStarted).toBe(true);
    expect(tournament.rounds.map((round) => round.name)).toEqual(['Viertelfinale', 'Halbfinale', 'Finale']);
    expect(tournament.rounds[0].matches).toHaveLength(4);
    expect(tournament.rounds[0].matches.filter((match) => match.status === MatchStatus.BYE)).toHaveLength(3);
    expect(tournament.rounds[0].matches.every((match) => match.participantA || match.participantB)).toBe(true);
  });

  it('moves winners into the next match and derives the placements from the bracket', () => {
    let tournament = startKnockoutTournament(
      createKnockoutTournament({
        name: 'Four Player Cup',
        participants: ['Ada', 'Bert', 'Cyd', 'Dana'],
      }),
    );

    const [firstSemi, secondSemi] = tournament.rounds[0].matches;
    tournament = updateKnockoutMatchResult(tournament, firstSemi.id, 10, 4);
    tournament = updateKnockoutMatchResult(tournament, secondSemi.id, 3, 9);

    const final = tournament.rounds[1].matches[0];
    expect(final.participantA).toBe('Ada');
    expect(final.participantB).toBe('Dana');

    tournament = updateKnockoutMatchResult(tournament, final.id, 7, 5);

    expect(isKnockoutComplete(tournament)).toBe(true);
    expect(tournament.status).toBe(TournamentStatus.COMPLETED);
    expect(tournament.placements).toEqual([
      { participant: 'Ada', place: 1 },
      { participant: 'Dana', place: 2 },
      { participant: 'Bert', place: 3 },
      { participant: 'Cyd', place: 3 },
    ]);
  });

  it('supports an optional third-place match before completing placements', () => {
    let tournament = startKnockoutTournament(
      createKnockoutTournament({
        name: 'Podium Cup',
        participants: ['Ada', 'Bert', 'Cyd', 'Dana'],
        thirdPlaceMatch: true,
      }),
    );

    const [firstSemi, secondSemi] = tournament.rounds[0].matches;
    tournament = updateKnockoutMatchResult(tournament, firstSemi.id, 10, 4);
    tournament = updateKnockoutMatchResult(tournament, secondSemi.id, 3, 9);

    const final = tournament.rounds.find((round) => round.name === 'Finale')?.matches[0];
    const thirdPlace = tournament.rounds.find((round) => round.phase === 'third-place')?.matches[0];

    expect(final).toBeDefined();
    expect(thirdPlace).toMatchObject({
      participantA: 'Bert',
      participantB: 'Cyd',
      status: MatchStatus.OPEN,
    });

    tournament = updateKnockoutMatchResult(tournament, final!.id, 7, 5);
    expect(isKnockoutComplete(tournament)).toBe(false);
    expect(tournament.status).toBe(TournamentStatus.RUNNING);

    tournament = updateKnockoutMatchResult(tournament, thirdPlace!.id, 6, 8);

    expect(tournament.status).toBe(TournamentStatus.COMPLETED);
    expect(tournament.placements).toEqual([
      { participant: 'Ada', place: 1 },
      { participant: 'Dana', place: 2 },
      { participant: 'Cyd', place: 3 },
      { participant: 'Bert', place: 4 },
    ]);
  });

  it('creates balanced group round robins and ranks standings with configured scoring', () => {
    let tournament = startKnockoutTournament(
      createKnockoutTournament({
        name: 'Group Cup',
        participants: ['Ada', 'Bert', 'Cyd', 'Dana', 'Eve', 'Fay'],
        useGroupStage: true,
        groupCount: 2,
        qualifiersPerGroup: 1,
      }),
    );

    expect(tournament.groups).toEqual({
      'group-1': ['Ada', 'Cyd', 'Eve'],
      'group-2': ['Bert', 'Dana', 'Fay'],
    });
    expect(tournament.rounds.filter((round) => round.phase === 'group')).toHaveLength(2);
    expect(tournament.rounds.every((round) => round.matches).valueOf()).toBeTruthy();
    expect(
      tournament.rounds.flatMap((round) => round.matches).filter((match) => match.groupId === 'group-1'),
    ).toHaveLength(3);

    const groupOneMatches = tournament.rounds
      .flatMap((round) => round.matches)
      .filter((match) => match.groupId === 'group-1');
    tournament = updateKnockoutMatchResult(tournament, groupOneMatches[0].id, 2, 0);
    tournament = updateKnockoutMatchResult(tournament, groupOneMatches[1].id, 1, 1);
    tournament = updateKnockoutMatchResult(tournament, groupOneMatches[2].id, 0, 3);

    expect(
      getKnockoutStandings(tournament, 'group-1').map(({ participant, points, scoreDiff }) => ({
        participant,
        points,
        scoreDiff,
      })),
    ).toEqual([
      { participant: 'Eve', points: 4, scoreDiff: 3 },
      { participant: 'Ada', points: 4, scoreDiff: 2 },
      { participant: 'Cyd', points: 0, scoreDiff: -5 },
    ]);
  });

  it('uses head-to-head as a group tie-breaker when the tied participants are clear', () => {
    let tournament = startKnockoutTournament(
      createKnockoutTournament({
        name: 'Tie Break Cup',
        participants: ['Ada', 'Fay', 'Bert', 'Gina', 'Cyd', 'Hank', 'Dana', 'Ivy'],
        useGroupStage: true,
        groupCount: 2,
        qualifiersPerGroup: 2,
      }),
    );

    const match = (participantA: string, participantB: string) => {
      const found = tournament.rounds
        .flatMap((round) => round.matches)
        .find((candidate) => candidate.participantA === participantA && candidate.participantB === participantB);

      if (!found) {
        throw new Error(`Missing group match ${participantA} vs ${participantB}`);
      }

      return found;
    };

    tournament = updateKnockoutMatchResult(tournament, match('Ada', 'Bert').id, 1, 0);
    tournament = updateKnockoutMatchResult(tournament, match('Ada', 'Cyd').id, 0, 1);
    tournament = updateKnockoutMatchResult(tournament, match('Ada', 'Dana').id, 1, 0);
    tournament = updateKnockoutMatchResult(tournament, match('Bert', 'Cyd').id, 1, 0);
    tournament = updateKnockoutMatchResult(tournament, match('Bert', 'Dana').id, 1, 0);
    tournament = updateKnockoutMatchResult(tournament, match('Cyd', 'Dana').id, 0, 2);

    expect(
      getKnockoutStandings(tournament, 'group-1')
        .slice(0, 2)
        .map((standing) => standing.participant),
    ).toEqual(['Ada', 'Bert']);
  });

  it('starts a knockout bracket from group qualifiers and adds byes when needed', () => {
    let tournament = startKnockoutTournament(
      createKnockoutTournament({
        name: 'Qualifier Cup',
        participants: ['Ada', 'Bert', 'Cyd', 'Dana', 'Eve', 'Fay'],
        useGroupStage: true,
        groupCount: 3,
        qualifiersPerGroup: 1,
      }),
    );

    for (const match of tournament.rounds.flatMap((round) => round.matches)) {
      tournament = updateKnockoutMatchResult(tournament, match.id, 3, 1);
    }

    tournament = startKnockoutFromGroups(tournament);

    const knockoutRounds = tournament.rounds.filter((round) => round.phase === 'knockout');
    expect(tournament.knockoutStarted).toBe(true);
    expect(knockoutRounds.map((round) => round.name)).toEqual(['Halbfinale', 'Finale']);
    expect(knockoutRounds[0].matches).toHaveLength(2);
    expect(knockoutRounds[0].matches.filter((match) => match.status === MatchStatus.BYE)).toHaveLength(1);
    expect(
      knockoutRounds[0].matches.flatMap((match) => [match.participantA, match.participantB]).filter(Boolean),
    ).toEqual(['Ada', 'Bert', 'Cyd']);
  });
});
