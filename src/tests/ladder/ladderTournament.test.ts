import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createLadderTournament,
  finishLadderTournament,
  getLadderChallenges,
  getLadderOpponents,
  recordLadderChallenge,
  startLadderTournament,
  undoLadderChallenge,
} from 'logic/ladderTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { resetToDraft } from 'logic/tournamentCore';
import { LadderTournament, TournamentStatus, TournamentTypes } from 'types';
import { installMemoryLocalStorage } from '../christmas/helpers';
import { FIVE, NAME, draft, lose, placementOrder, ranking, start, win } from './helpers';

beforeEach(() => {
  installMemoryLocalStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Leiterturnier: creating and starting', () => {
  it('AC1: creates a draft with a challenge range of 2 by default', () => {
    expect(TournamentTypes.LADDER).toBe('Leiterturnier');
    expect(draft()).toMatchObject({
      name: NAME,
      type: TournamentTypes.LADDER,
      status: TournamentStatus.DRAFT,
      participants: FIVE,
      settings: { challengeRange: 2 },
    });
  });

  it('AC1: accepts 2 participants', () => {
    expect(start(['Ada', 'Bert']).status).toBe(TournamentStatus.RUNNING);
  });

  it.each([[[]], [['Ada']], [['Ada', 'Ada']]])('AC1: rejects creating and starting with %j', (participants) => {
    expect(() => createLadderTournament({ name: NAME, participants })).toThrow();
    expect(() => startLadderTournament({ ...draft(), participants })).toThrow();
  });
});

describe('Leiterturnier: seeding', () => {
  it('AC3: takes the seeding as the initial ranking', () => {
    const seeding = ['Dana', 'Ada', 'Eve', 'Cyd', 'Bert'];
    const tournament = start(seeding);

    expect(tournament.status).toBe(TournamentStatus.RUNNING);
    expect(ranking(tournament)).toEqual(seeding);
    expect(getLadderChallenges(tournament)).toEqual([]);
  });
});

describe('Leiterturnier: allowed challenges', () => {
  it('AC4: offers only opponents at most 2 places above by default', () => {
    const tournament = start();

    expect([...getLadderOpponents(tournament, 'Ada')]).toEqual([]);
    expect([...getLadderOpponents(tournament, 'Bert')]).toEqual(['Ada']);
    expect([...getLadderOpponents(tournament, 'Dana')].sort()).toEqual(['Bert', 'Cyd']);
    expect([...getLadderOpponents(tournament, 'Eve')].sort()).toEqual(['Cyd', 'Dana']);
  });

  it.each([
    [1, ['Dana']],
    [3, ['Bert', 'Cyd', 'Dana']],
    [10, ['Ada', 'Bert', 'Cyd', 'Dana']],
  ])('AC4: follows a configured range of %s', (range, expected) => {
    const tournament = start(FIVE, range);

    expect(tournament.settings.challengeRange).toBe(range);
    expect([...getLadderOpponents(tournament, 'Eve')].sort()).toEqual(expected);
  });

  it('AC4: measures the distance in the current ranking, not the seeding', () => {
    const tournament = win(start(), 'Eve', 'Cyd');
    // Ada, Bert, Eve, Dana, Cyd
    expect([...getLadderOpponents(tournament, 'Cyd')].sort()).toEqual(['Dana', 'Eve']);
    expect(() => win(tournament, 'Cyd', 'Bert')).toThrow();
  });

  it.each([
    ['too far above', 'Dana', 'Ada'],
    ['below the challenger', 'Bert', 'Cyd'],
    ['the challenger', 'Cyd', 'Cyd'],
    ['not a participant', 'Cyd', 'Zoe'],
    ['challenged by a non-participant', 'Zoe', 'Eve'],
  ])('AC4: rejects a challenge against someone %s', (_, challenger, opponent) => {
    expect(() => win(start(), challenger, opponent)).toThrow();
  });

  it('AC4: rejects a challenge before the start', () => {
    expect(() => win(draft(), 'Bert', 'Ada')).toThrow();
  });
});

describe('Leiterturnier: results', () => {
  it('AC5: swaps both places when the challenger wins', () => {
    expect(ranking(win(start(), 'Dana', 'Bert'))).toEqual(['Ada', 'Dana', 'Cyd', 'Bert', 'Eve']);
  });

  it('AC5: keeps the ranking when the challenged participant wins', () => {
    const tournament = lose(start(), 'Dana', 'Bert');

    expect(ranking(tournament)).toEqual(FIVE);
    expect(getLadderChallenges(tournament)).toHaveLength(1);
    expect(tournament.status).toBe(TournamentStatus.RUNNING);
  });

  it.each([0, 7])('AC5: rejects a draw of %s:%s', (score) => {
    expect(() => recordLadderChallenge(start(), 'Bert', 'Ada', score, score)).toThrow();
  });
});

describe('Leiterturnier: history and undo', () => {
  const played = (): LadderTournament =>
    recordLadderChallenge(recordLadderChallenge(start(), 'Cyd', 'Ada', 11, 8), 'Eve', 'Dana', 3, 11);

  it('AC6: lists the challenges in the order played with their scores', () => {
    const challenges = getLadderChallenges(played());

    expect(challenges).toHaveLength(2);
    expect(challenges[0]).toMatchObject({
      challenger: 'Cyd',
      opponent: 'Ada',
      challengerScore: 11,
      opponentScore: 8,
    });
    expect(challenges[1]).toMatchObject({
      challenger: 'Eve',
      opponent: 'Dana',
      challengerScore: 3,
      opponentScore: 11,
    });
  });

  it('AC6: keeps more than ten challenges in order, including repeated pairs', () => {
    let tournament = start(['Ada', 'Bert']);
    for (let index = 0; index < 12; index += 1) {
      const [top, bottom] = ranking(tournament);
      tournament = recordLadderChallenge(tournament, bottom, top, 20 + index, 1);
    }

    expect(getLadderChallenges(tournament).map((challenge) => challenge.challengerScore)).toEqual(
      Array.from({ length: 12 }, (_, index) => 20 + index),
    );
  });

  it('AC6: undoes only the latest challenge and restores the ranking before it', () => {
    const first = win(start(), 'Cyd', 'Ada');
    const second = win(first, 'Dana', 'Bert');

    const undone = undoLadderChallenge(second);

    expect(ranking(undone)).toEqual(ranking(first));
    expect(getLadderChallenges(undone)).toEqual(getLadderChallenges(first));
    const empty = undoLadderChallenge(undone);
    expect(ranking(empty)).toEqual(FIVE);
    expect(getLadderChallenges(empty)).toEqual([]);
    expect(empty.status).toBe(TournamentStatus.RUNNING);
  });

  it('AC6: keeps the ranking when a lost challenge is undone', () => {
    const before = win(start(), 'Cyd', 'Ada');

    expect(ranking(undoLadderChallenge(lose(before, 'Eve', 'Dana')))).toEqual(ranking(before));
  });
});

describe('Leiterturnier: completion', () => {
  it('AC7: takes the places from the current ranking', () => {
    const finished = finishLadderTournament(win(win(start(), 'Cyd', 'Ada'), 'Eve', 'Dana'));

    expect(finished.status).toBe(TournamentStatus.COMPLETED);
    expect(placementOrder(finished)).toEqual(['Cyd', 'Bert', 'Ada', 'Eve', 'Dana']);
    expect((finished.placements ?? []).map((placement) => placement.place).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('AC7: accepts no more challenges once finished', () => {
    const finished = finishLadderTournament(win(start(), 'Bert', 'Ada'));

    expect(() => win(finished, 'Cyd', 'Ada')).toThrow();
  });

  it('AC7: has no places while the ladder is running', () => {
    expect(win(start(), 'Bert', 'Ada').placements ?? []).toEqual([]);
  });
});

describe('Leiterturnier: persistence and reset', () => {
  it('AC2: loads a started tournament unchanged and can be continued', () => {
    const tournament = lose(win(start(FIVE, 3), 'Dana', 'Ada'), 'Eve', 'Cyd');

    saveTournament(tournament);
    const loaded = getTournament(NAME) as LadderTournament;

    expect(loaded).toEqual(tournament);
    expect(ranking(loaded)).toEqual(['Dana', 'Bert', 'Cyd', 'Ada', 'Eve']);
    expect(getLadderChallenges(loaded)).toEqual(getLadderChallenges(tournament));
    expect(ranking(undoLadderChallenge(undoLadderChallenge(loaded)))).toEqual(FIVE);
  });

  it('AC2: loads a completed tournament with its placements', () => {
    const tournament = finishLadderTournament(win(start(), 'Bert', 'Ada'));

    saveTournament(tournament);

    expect(getTournament(NAME)).toEqual(tournament);
  });

  it('AC2: resets to a draft that keeps participants and settings and forgets all challenges', () => {
    const reset = resetToDraft(finishLadderTournament(win(start(FIVE, 3), 'Dana', 'Ada')));

    expect(reset).toMatchObject({
      status: TournamentStatus.DRAFT,
      participants: FIVE,
      placements: [],
      settings: { challengeRange: 3 },
    });
    const restarted = startLadderTournament(reset);
    expect(ranking(restarted)).toEqual(FIVE);
    expect(getLadderChallenges(restarted)).toEqual([]);
  });
});
