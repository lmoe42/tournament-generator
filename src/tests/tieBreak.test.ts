import { describe, expect, it } from 'vitest';

import {
  createKnockoutTournament,
  getKnockoutTies,
  startKnockoutFromGroups,
  startKnockoutTournament,
  updateKnockoutMatchResult,
} from 'logic/knockoutTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import {
  createRoundRobinTournament,
  getRoundRobinStandings,
  getRoundRobinTies,
  startRoundRobinTournament,
  updateRoundRobinMatchResult,
} from 'logic/roundRobinTournament';
import {
  createSwissTournament,
  generateNextSwissRound,
  getSwissTies,
  startSwissTournament,
  updateSwissMatchResult,
} from 'logic/swissTournament';
import { applyTieBreakOrder } from 'logic/tieBreak';
import { Match, MatchStatus, RoundRobinTournament } from 'types';
import { installMemoryLocalStorage } from './christmas/helpers';

const drawAll = <T extends { rounds: { matches: Match[] }[] }>(
  tournament: T,
  update: (tournament: T, matchId: string, scoreA: number, scoreB: number) => T,
): T =>
  tournament.rounds
    .flatMap((round) => round.matches)
    .filter((match) => match.status === MatchStatus.OPEN)
    .reduce((current, match) => update(current, match.id, 1, 1), tournament);

const names = (tournament: RoundRobinTournament): string[] =>
  getRoundRobinStandings(tournament).map((standing) => standing.participant);

const roundRobin = (participants: string[]): RoundRobinTournament =>
  startRoundRobinTournament(createRoundRobinTournament({ name: 'League', participants }));

const enter = (tournament: RoundRobinTournament, winner: string, loser: string): RoundRobinTournament => {
  const match = tournament.rounds
    .flatMap((round) => round.matches)
    .find((candidate) =>
      [winner, loser].every((name) => [candidate.participantA, candidate.participantB].includes(name)),
    );
  if (!match) {
    throw new Error('Missing match');
  }
  return match.participantA === winner
    ? updateRoundRobinMatchResult(tournament, match.id, 1, 0)
    : updateRoundRobinMatchResult(tournament, match.id, 0, 1);
};

describe('manual tie decision', () => {
  it('reports participants who are equal in every criterion and applies the chosen order', () => {
    const tournament = drawAll(roundRobin(['Ada', 'Bert', 'Cyd']), updateRoundRobinMatchResult);
    expect(getRoundRobinTies(tournament)).toEqual([['Ada', 'Bert', 'Cyd']]);
    expect(names(tournament)).toEqual(['Ada', 'Bert', 'Cyd']);

    const decided = applyTieBreakOrder(tournament, ['Cyd', 'Ada', 'Bert']);

    expect(names(decided)).toEqual(['Cyd', 'Ada', 'Bert']);
    expect(getRoundRobinTies(decided)).toEqual([['Cyd', 'Ada', 'Bert']]);
  });

  it('does not report a tie that the direct comparison decides', () => {
    let tournament = roundRobin(['Ada', 'Bert', 'Cyd', 'Dana']);
    for (const [winner, loser] of [
      ['Bert', 'Ada'],
      ['Ada', 'Cyd'],
      ['Ada', 'Dana'],
      ['Bert', 'Cyd'],
      ['Dana', 'Bert'],
      ['Cyd', 'Dana'],
    ]) {
      tournament = enter(tournament, winner, loser);
    }

    expect(names(tournament)).toEqual(['Bert', 'Ada', 'Cyd', 'Dana']);
    expect(getRoundRobinTies(tournament)).toEqual([]);
  });

  it('reports a circular direct comparison as a tie', () => {
    let tournament = roundRobin(['Ada', 'Bert', 'Cyd']);
    tournament = enter(tournament, 'Ada', 'Bert');
    tournament = enter(tournament, 'Bert', 'Cyd');
    tournament = enter(tournament, 'Cyd', 'Ada');

    expect(getRoundRobinTies(tournament)).toHaveLength(1);
  });

  it('decides who qualifies from a group', () => {
    const groups = drawAll(
      startKnockoutTournament(
        createKnockoutTournament({ name: 'Cup', participants: ['Ada', 'Bert', 'Cyd', 'Dana'], useGroupStage: true }),
      ),
      updateKnockoutMatchResult,
    );
    expect(getKnockoutTies(groups, 'group-1')).toEqual([['Ada', 'Cyd']]);

    const knockout = startKnockoutFromGroups(applyTieBreakOrder(groups, ['Cyd', 'Ada']));

    expect(knockout.rounds.at(-1)?.matches[0]).toMatchObject({ participantA: 'Cyd', participantB: 'Bert' });
  });

  it('works for the swiss system', () => {
    let tournament = startSwissTournament(
      createSwissTournament({ name: 'Swiss', participants: ['Ada', 'Bert', 'Cyd', 'Dana'], roundsCount: 2 }),
    );
    tournament = drawAll(tournament, updateSwissMatchResult);
    tournament = drawAll(generateNextSwissRound(tournament), updateSwissMatchResult);

    const decided = applyTieBreakOrder(tournament, ['Dana', 'Cyd', 'Bert', 'Ada']);

    expect(getSwissTies(decided)).toEqual([['Dana', 'Cyd', 'Bert', 'Ada']]);
  });

  it('survives saving and loading', () => {
    installMemoryLocalStorage();
    const tournament = drawAll(roundRobin(['Ada', 'Bert']), updateRoundRobinMatchResult);
    saveTournament(applyTieBreakOrder(tournament, ['Bert', 'Ada']));

    expect(names(getTournament('League') as RoundRobinTournament)).toEqual(['Bert', 'Ada']);
  });
});
