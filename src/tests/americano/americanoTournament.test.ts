import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import {
  createAmericanoTournament,
  getAmericanoStandings,
  getAmericanoTies,
  startAmericanoTournament,
  updateAmericanoMatchResult,
} from 'logic/americanoTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { applyTieBreakOrder } from 'logic/tieBreak';
import { resetToDraft } from 'logic/tournamentCore';
import { getTournamentSummary } from 'logic/tournamentSummary';
import { AmericanoTournament, MatchStatus, TournamentStatus, TournamentTypes } from 'types';
import { installMemoryLocalStorage } from '../christmas/helpers';
import {
  Score,
  Team,
  allMatches,
  draft,
  makeParticipants,
  pairKey,
  partnerKeys,
  playAll,
  playersOf,
  sittingOut,
  start,
  teamsOf,
  withSchedule,
} from './helpers';

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const standingOf = (tournament: AmericanoTournament, participant: string) =>
  getAmericanoStandings(tournament).find((standing) => standing.participant === participant);

const ranking = (tournament: AmericanoTournament): string[] =>
  getAmericanoStandings(tournament).map((standing) => standing.participant);

beforeEach(() => {
  installMemoryLocalStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Americano: creating and starting', () => {
  it('AC1: creates a draft with 24 points per match', () => {
    const participants = makeParticipants(4);

    expect(createAmericanoTournament({ name: 'Cup', participants })).toMatchObject({
      name: 'Cup',
      participants,
      type: TournamentTypes.AMERICANO,
      status: TournamentStatus.DRAFT,
      rounds: [],
      settings: { roundsCount: 3, pointsPerMatch: 24 },
    });
    expect(TournamentTypes.AMERICANO).toBe('Americano');
  });

  it.each([
    [4, 3],
    [5, 4],
    [8, 7],
    [16, 15],
    [20, 15],
  ])('AC1: uses participants - 1 rounds, at most 15, by default (%i participants)', (count, rounds) => {
    expect(draft(makeParticipants(count)).settings.roundsCount).toBe(rounds);
  });

  it.each([0, 1, 2, 3])('AC1: does not create a tournament with %i participants', (count) => {
    expect(() => draft(makeParticipants(count))).toThrow();
  });

  it('AC1: does not start with fewer than 4 participants', () => {
    const tournament = { ...draft(makeParticipants(4)), participants: makeParticipants(3) };

    expect(() => startAmericanoTournament(tournament)).toThrow();
  });
});

describe('Americano: saving, progress and reset', () => {
  const running = (): AmericanoTournament => {
    const tournament = start(makeParticipants(6));
    return updateAmericanoMatchResult(tournament, allMatches(tournament)[0].id, 14, 10);
  };

  it('AC2: is unchanged after saving and loading', () => {
    const tournament = running();
    saveTournament(tournament);

    expect(getTournament(tournament.name)).toEqual(tournament);
  });

  it('AC2: summarizes the progress over all scheduled matches', () => {
    expect(getTournamentSummary(running())).toMatchObject({
      type: TournamentTypes.AMERICANO,
      participantsCount: 6,
      completedFields: 1,
      totalFields: 5,
      progress: 20,
    });
  });

  it('AC2: resets to a draft that keeps participants and settings and can be started again', () => {
    const reset = resetToDraft(running());

    expect(reset).toMatchObject({
      status: TournamentStatus.DRAFT,
      rounds: [],
      participants: makeParticipants(6),
      settings: { roundsCount: 5, pointsPerMatch: 24 },
    });
    const restarted = startAmericanoTournament(reset);
    expect(restarted.status).toBe(TournamentStatus.RUNNING);
    expect(allMatches(restarted).every((match) => match.status === MatchStatus.OPEN)).toBe(true);
  });
});

describe('Americano: schedule', () => {
  it.each([...range(4, 17), 22])('AC3: pairs two against two on floor(n / 4) courts with %i participants', (count) => {
    const participants = makeParticipants(count);
    const tournament = start(participants);

    expect(tournament.status).toBe(TournamentStatus.RUNNING);
    expect(tournament.rounds).toHaveLength(tournament.settings.roundsCount);
    for (const round of tournament.rounds) {
      expect(round.matches).toHaveLength(Math.floor(count / 4));
      for (const match of round.matches) {
        expect(match.status).toBe(MatchStatus.OPEN);
        expect(teamsOf(match).map((team) => team.length)).toEqual([2, 2]);
      }
      const players = round.matches.flatMap(playersOf);
      expect(new Set(players).size).toBe(players.length);
      expect(players.every((player) => participants.includes(player))).toBe(true);
    }
    const ids = allMatches(tournament).map((match) => match.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('AC3: labels each side of a match with the names of its team', () => {
    for (const match of allMatches(start(makeParticipants(8)))) {
      const [teamA, teamB] = teamsOf(match);
      expect(match.participantA).toBe(teamA.join(' & '));
      expect(match.participantB).toBe(teamB.join(' & '));
    }
  });

  it('AC3: generates the chosen number of rounds', () => {
    expect(start(makeParticipants(6), { roundsCount: 2 }).rounds).toHaveLength(2);
    expect(start(makeParticipants(4), { roundsCount: 5 }).rounds).toHaveLength(5);
  });

  it.each([4, 8])('AC4: gives everybody every partner exactly once with %i participants', (count) => {
    const participants = makeParticipants(count);
    const tournament = start(participants);

    expect(tournament.rounds).toHaveLength(count - 1);
    const allPairs = participants.flatMap((first, index) =>
      participants.slice(index + 1).map((second) => pairKey([first, second])),
    );
    expect(partnerKeys(tournament.rounds).sort()).toEqual(allPairs.sort());
  });

  const otherCounts = [5, 6, 7, ...range(9, 16)];

  it.each(otherCounts)('AC5: spreads the rounds sat out evenly with %i participants', (count) => {
    for (const roundsCount of range(1, 15)) {
      const tournament = start(makeParticipants(count), { roundsCount });
      const satOut = tournament.participants.map(
        (participant) =>
          tournament.rounds.filter((round) => sittingOut(tournament, round).includes(participant)).length,
      );

      expect(Math.max(...satOut) - Math.min(...satOut), `${roundsCount} rounds`).toBeLessThanOrEqual(1);
    }
  });

  it.each(otherCounts)('AC5: repeats no partners within the first 3 rounds with %i participants', (count) => {
    for (const roundsCount of [3, Math.min(count - 1, 15)]) {
      const pairs = partnerKeys(start(makeParticipants(count), { roundsCount }).rounds.slice(0, 3));

      expect(new Set(pairs).size).toBe(pairs.length);
    }
  });
});

describe('Americano: results', () => {
  const tournament = () => start(makeParticipants(4));
  const firstId = (current: AmericanoTournament) => allMatches(current)[0].id;

  it.each([
    [24, 0],
    [13, 11],
    [12, 12],
    [0, 24],
  ])('AC6: accepts %i:%i for 24 points per match', (scoreA, scoreB) => {
    const current = tournament();
    const updated = updateAmericanoMatchResult(current, firstId(current), scoreA, scoreB);

    expect(allMatches(updated)[0]).toMatchObject({ status: MatchStatus.COMPLETED, result: { scoreA, scoreB } });
  });

  it.each([
    [12, 11],
    [13, 12],
    [0, 0],
    [24, 24],
    [25, -1],
  ])('AC6: rejects %i:%i for 24 points per match', (scoreA, scoreB) => {
    const current = tournament();

    expect(() => updateAmericanoMatchResult(current, firstId(current), scoreA, scoreB)).toThrow();
  });

  it('AC6: uses the configured points per match', () => {
    const current = start(makeParticipants(4), { pointsPerMatch: 32 });

    expect(current.settings.pointsPerMatch).toBe(32);
    expect(() => updateAmericanoMatchResult(current, firstId(current), 13, 11)).toThrow();
    const updated = updateAmericanoMatchResult(current, firstId(current), 20, 12);
    expect(allMatches(updated)[0].result).toMatchObject({ scoreA: 20, scoreB: 12 });
  });

  it('AC7: gives every participant the points of their team', () => {
    const current = tournament();
    const [match] = allMatches(current);
    const updated = updateAmericanoMatchResult(current, match.id, 15, 9);
    const [winners, losers] = teamsOf(match);

    for (const participant of winners) {
      expect(standingOf(updated, participant)).toMatchObject({
        played: 1,
        wins: 1,
        draws: 0,
        losses: 0,
        points: 15,
        scoreFor: 15,
        scoreAgainst: 9,
        scoreDiff: 6,
      });
    }
    for (const participant of losers) {
      expect(standingOf(updated, participant)).toMatchObject({
        played: 1,
        wins: 0,
        losses: 1,
        points: 9,
        scoreFor: 9,
        scoreAgainst: 15,
        scoreDiff: -6,
      });
    }
    expect(updated.standings).toEqual(getAmericanoStandings(updated));
  });

  it('AC7: ranks by average points per played match, not by the sum', () => {
    // 5 participants and 2 rounds: two of them play once, three play twice.
    const current = start(makeParticipants(5), { roundsCount: 2 });
    const [first, second] = allMatches(current);
    const late = playersOf(second).find((player) => !playersOf(first).includes(player)) as string;
    const early = playersOf(first).find((player) => !playersOf(second).includes(player)) as string;
    const lateTeam = teamsOf(second).find((team) => team.includes(late)) as string[];
    const partner = lateTeam.find((player) => player !== late) as string;
    let updated = updateAmericanoMatchResult(current, first.id, 12, 12);
    const lateWins = teamsOf(second)[0].includes(late);
    updated = updateAmericanoMatchResult(updated, second.id, lateWins ? 20 : 4, lateWins ? 4 : 20);

    // late: 20 in 1 match; partner: 32 in 2 matches; early: 12 in 1 match; the other two: 16 in 2 matches.
    expect(ranking(updated).slice(0, 3)).toEqual([late, partner, early]);
  });

  const EAST: Team = ['Ada', 'Bert'];
  const WEST: Team = ['Cyd', 'Dana'];
  const NORTH: Team = ['Eve', 'Fay'];
  const SOUTH: Team = ['Gus', 'Hal'];
  const EIGHT = [...EAST, ...WEST, ...NORTH, ...SOUTH];

  it('AC7: ranks equal averages and point differences by wins', () => {
    const current = withSchedule(start(EIGHT, { roundsCount: 2 }), [
      [
        [EAST, WEST],
        [NORTH, SOUTH],
      ],
      [
        [EAST, WEST],
        [NORTH, SOUTH],
      ],
    ]);
    // Everybody averages 12; Eve, Fay, Gus and Hal won one match each, the others only drew.
    const updated = playAll(current, (_, index) => (index === 1 ? [24, 0] : index === 3 ? [0, 24] : [12, 12]));

    expect(ranking(updated)).toEqual([...NORTH, ...SOUTH, ...EAST, ...WEST]);
    expect(getAmericanoTies(updated)).toEqual([
      [...NORTH, ...SOUTH],
      [...EAST, ...WEST],
    ]);
  });

  it('AC7: ranks a higher average above more wins', () => {
    const current = withSchedule(start(EIGHT, { roundsCount: 2 }), [
      [
        [EAST, WEST],
        [NORTH, SOUTH],
      ],
      [
        [EAST, WEST],
        [NORTH, SOUTH],
      ],
    ]);
    const scores: Score[] = [
      [13, 11],
      [24, 0],
      [13, 11],
      [11, 13],
    ];
    const updated = playAll(current, (_, index) => scores[index]);

    // North: average 17.5 with 1 win; East: 13 with 2 wins; West: 11 with 0 wins; South: 6.5 with 1 win.
    expect(ranking(updated)).toEqual([...NORTH, ...EAST, ...WEST, ...SOUTH]);
  });

  it('AC7: orders participants equal in everything manually, without overriding the criteria', () => {
    const completed = playAll(start(['Ada', 'Bert', 'Cyd', 'Dana'], { roundsCount: 1 }), () => [14, 10]);
    const [winners, losers] = teamsOf(allMatches(completed)[0]).map((team) => team.sort());
    expect(ranking(completed)).toEqual([...winners, ...losers]);
    expect(getAmericanoTies(completed)).toEqual([winners, losers]);

    const decided = applyTieBreakOrder(completed, [losers[1], losers[0]]);

    expect(ranking(decided)).toEqual([...winners, losers[1], losers[0]]);
    expect(getAmericanoStandings(decided).map((standing) => standing.place)).toEqual([1, 2, 3, 4]);
  });
});

describe('Americano: corrections and completion', () => {
  it('AC8: recalculates the table and keeps schedule and other results', () => {
    const completed = playAll(start(makeParticipants(6)));
    const [match, ...others] = allMatches(completed);

    const corrected = updateAmericanoMatchResult(completed, match.id, 3, 21);

    expect(corrected.rounds.map((round) => round.matches.map(teamsOf))).toEqual(
      completed.rounds.map((round) => round.matches.map(teamsOf)),
    );
    expect(allMatches(corrected).slice(1)).toEqual(others);
    expect(allMatches(corrected)[0].result).toMatchObject({ scoreA: 3, scoreB: 21 });
    expect(corrected.status).toBe(TournamentStatus.COMPLETED);
    const loser = teamsOf(match)[0][0];
    const before = standingOf(completed, loser);
    expect(standingOf(corrected, loser)).toMatchObject({
      played: before?.played,
      points: (before?.points ?? 0) - 10,
      wins: (before?.wins ?? 0) - 1,
    });
    expect(corrected.standings).toEqual(getAmericanoStandings(corrected));
  });

  it('AC9: is complete only when every match has a result', () => {
    let tournament = start(makeParticipants(9), { roundsCount: 3 });
    const matches = allMatches(tournament);

    for (let index = matches.length - 1; index >= 0; index -= 1) {
      expect(tournament.status).toBe(TournamentStatus.RUNNING);
      // Enter the results backwards, so that the last round alone does not complete the tournament.
      tournament = updateAmericanoMatchResult(tournament, matches[index].id, 13, 11);
    }

    expect(tournament.status).toBe(TournamentStatus.COMPLETED);
  });
});
