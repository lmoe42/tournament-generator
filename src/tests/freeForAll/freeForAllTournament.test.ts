import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  canGenerateNextFreeForAllRound,
  createFreeForAllTournament,
  enterFreeForAllResult,
  generateNextFreeForAllRound,
  getFreeForAllStandings,
  getFreeForAllTies,
  startFreeForAllTournament,
} from 'logic/freeForAllTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { applyTieBreakOrder } from 'logic/tieBreak';
import { resetToDraft } from 'logic/tournamentCore';
import { FreeForAllTournament, TournamentStatus, TournamentTypes } from 'types';
import { installMemoryLocalStorage } from '../christmas/helpers';
import {
  EIGHT,
  NAME,
  SIX,
  draft,
  enter,
  lobbiesOf,
  lobbyWith,
  membersOf,
  nextRound,
  placementOrder,
  placesFor,
  playDecidedTournament,
  playRound,
  start,
  tableOrder,
} from './helpers';

beforeEach(() => {
  installMemoryLocalStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const names = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => `P${String(index + 1).padStart(2, '0')}`);

const standingOf = (tournament: FreeForAllTournament, participant: string) =>
  getFreeForAllStandings(tournament).find((standing) => standing.participant === participant);

describe('Free-for-All: creating and starting', () => {
  it('AC1: creates a draft with lobbies of 4 and 3 rounds by default', () => {
    expect(TournamentTypes.FREE_FOR_ALL).toBe('Free-for-All');
    const tournament = draft();

    expect(tournament).toMatchObject({
      name: NAME,
      type: TournamentTypes.FREE_FOR_ALL,
      status: TournamentStatus.DRAFT,
      participants: SIX,
      settings: { lobbySize: 4, roundsCount: 3 },
    });
    expect(lobbiesOf(tournament, 1)).toEqual([]);
  });

  it('AC1: accepts 3 participants', () => {
    expect(start(['Ada', 'Bert', 'Cyd']).status).toBe(TournamentStatus.RUNNING);
  });

  it.each([[[]], [['Ada', 'Bert']], [['Ada', 'Bert', 'Ada']]])(
    'AC1: rejects creating and starting with %j',
    (participants) => {
      expect(() => createFreeForAllTournament({ name: NAME, participants })).toThrow();
      expect(() => startFreeForAllTournament({ ...draft(), participants })).toThrow();
    },
  );

  it.each([2, 0, 3.5])('AC3: rejects a lobby size of %s', (lobbySize) => {
    expect(() => draft(SIX, { lobbySize })).toThrow();
  });

  it.each([0, -1, 1.5])('AC7: rejects %s rounds', (roundsCount) => {
    expect(() => draft(SIX, { roundsCount })).toThrow();
  });
});

describe('Free-for-All: lobbies', () => {
  it.each([
    [3, 4, [3]],
    [4, 4, [4]],
    [5, 4, [2, 3]],
    [8, 4, [4, 4]],
    [9, 4, [3, 3, 3]],
    [10, 4, [3, 3, 4]],
    [13, 4, [3, 3, 3, 4]],
    [4, 3, [2, 2]],
    [7, 3, [2, 2, 3]],
    [11, 5, [3, 4, 4]],
    [12, 6, [6, 6]],
  ])('AC3: splits %s participants with lobby size %s into lobbies of %j', (count, lobbySize, sizes) => {
    const participants = names(count);
    let tournament = start(participants, { lobbySize, roundsCount: 3 });

    for (let roundNumber = 1; roundNumber <= 3; roundNumber += 1) {
      const lobbies = lobbiesOf(tournament, roundNumber);

      expect(lobbies.map((lobby) => lobby.participants.length).sort()).toEqual(sizes);
      expect(lobbies.flatMap((lobby) => lobby.participants).sort()).toEqual(participants);
      expect(new Set(lobbies.map((lobby) => lobby.id)).size).toBe(lobbies.length);

      tournament = playRound(tournament, roundNumber);
      if (roundNumber < 3) {
        tournament = nextRound(tournament);
      }
    }
  });

  it('AC6: fills the first round by the seeding', () => {
    const seeding = ['Hal', 'Cyd', 'Ada', 'Gus', 'Finn', 'Bert', 'Eve', 'Dana'];

    expect(membersOf(start(seeding), 1)).toEqual([
      ['Ada', 'Cyd', 'Gus', 'Hal'],
      ['Bert', 'Dana', 'Eve', 'Finn'],
    ]);
  });

  it('AC6: fills uneven first round lobbies with neighbours in the seeding', () => {
    const participants = names(10);
    const lobbies = lobbiesOf(start(participants), 1).map((lobby) =>
      lobby.participants.map((participant) => participants.indexOf(participant)).sort((a, b) => a - b),
    );

    expect(lobbies.sort((a, b) => a[0] - b[0]).flat()).toEqual(participants.map((_, index) => index));
  });

  it('AC6: fills the next round by the current table', () => {
    let tournament = start(EIGHT, { lobbySize: 4 });
    tournament = enter(tournament, 1, ['Dana', 'Cyd', 'Bert', 'Ada']);
    tournament = enter(tournament, 1, ['Hal', 'Gus', 'Finn', 'Eve']);

    tournament = nextRound(tournament);

    expect(membersOf(tournament, 2)).toEqual([
      ['Ada', 'Bert', 'Eve', 'Finn'],
      ['Cyd', 'Dana', 'Gus', 'Hal'],
    ]);
  });

  it('AC6: uses the points of all rounds for the third round', () => {
    let tournament = start(SIX, { lobbySize: 3, roundsCount: 3 });
    tournament = enter(tournament, 1, ['Ada', 'Bert', 'Cyd']);
    tournament = enter(tournament, 1, ['Dana', 'Eve', 'Finn']);
    tournament = nextRound(tournament);
    tournament = enter(tournament, 2, ['Bert', 'Dana', 'Ada']);
    tournament = enter(tournament, 2, ['Finn', 'Cyd', 'Eve']);
    tournament = nextRound(tournament);

    expect(membersOf(tournament, 3)).toEqual([
      ['Ada', 'Cyd', 'Eve'],
      ['Bert', 'Dana', 'Finn'],
    ]);
  });

  it('AC6: generates the next round only once every lobby has a result', () => {
    let tournament = start(SIX, { lobbySize: 3 });
    expect(canGenerateNextFreeForAllRound(tournament)).toBe(false);
    expect(() => generateNextFreeForAllRound(tournament)).toThrow();

    tournament = enter(tournament, 1, ['Ada', 'Bert', 'Cyd']);
    expect(canGenerateNextFreeForAllRound(tournament)).toBe(false);
    expect(() => generateNextFreeForAllRound(tournament)).toThrow();

    tournament = enter(tournament, 1, ['Dana', 'Eve', 'Finn']);
    expect(canGenerateNextFreeForAllRound(tournament)).toBe(true);
    expect(lobbiesOf(tournament, 2)).toEqual([]);
  });
});

describe('Free-for-All: results', () => {
  const running = () => start(SIX, { lobbySize: 3 });

  it('AC4: stores the places of a lobby', () => {
    const tournament = enter(running(), 1, ['Cyd', 'Ada', 'Bert']);

    expect(lobbyWith(tournament, 1, 'Ada').places).toEqual({ Cyd: 1, Ada: 2, Bert: 3 });
    expect(lobbyWith(tournament, 1, 'Dana').places).toBeUndefined();
  });

  it.each<[string, Record<string, number>]>([
    ['no places', {}],
    ['a missing place', { Ada: 1, Bert: 2 }],
    ['a duplicate place', { Ada: 1, Bert: 1, Cyd: 2 }],
    ['a place of 0', { Ada: 0, Bert: 1, Cyd: 2 }],
    ['a place above the lobby size', { Ada: 1, Bert: 2, Cyd: 4 }],
    ['a fractional place', { Ada: 1, Bert: 2, Cyd: 2.5 }],
    ['a participant of another lobby', { Ada: 1, Bert: 2, Dana: 3 }],
    ['an additional participant', { Ada: 1, Bert: 2, Cyd: 3, Dana: 4 }],
  ])('AC4: rejects a result with %s', (_, places) => {
    const tournament = running();

    expect(() => enterFreeForAllResult(tournament, lobbyWith(tournament, 1, 'Ada').id, places)).toThrow();
  });

  it('AC4: allows places only up to the number of participants of a smaller lobby', () => {
    const tournament = start(['Ada', 'Bert', 'Cyd', 'Dana', 'Eve']);
    const lobby = lobbiesOf(tournament, 1).find((candidate) => candidate.participants.length === 2);
    const [first, second] = lobby?.participants ?? [];

    expect(() => enterFreeForAllResult(tournament, lobby?.id ?? '', { [first]: 1, [second]: 3 })).toThrow();
  });

  it('AC4: rejects an unknown lobby', () => {
    expect(() => enterFreeForAllResult(running(), 'nope', placesFor(['Ada', 'Bert', 'Cyd']))).toThrow();
  });
});

describe('Free-for-All: points and table', () => {
  it('AC5: gives lobby size - place + 1 points', () => {
    const tournament = enter(start(EIGHT), 1, ['Cyd', 'Ada', 'Dana', 'Bert']);

    expect(['Cyd', 'Ada', 'Dana', 'Bert', 'Eve'].map((name) => standingOf(tournament, name)?.points)).toEqual([
      4, 3, 2, 1, 0,
    ]);
    expect(standingOf(tournament, 'Cyd')).toMatchObject({ wins: 1, place: 1 });
  });

  it('AC5: counts the points from the lobby size setting, also in a smaller lobby', () => {
    const tournament = enter(start(['Ada', 'Bert', 'Cyd'], { lobbySize: 5 }), 1, ['Bert', 'Cyd', 'Ada']);

    expect(['Bert', 'Cyd', 'Ada'].map((name) => standingOf(tournament, name)?.points)).toEqual([5, 4, 3]);
  });

  it('AC5: ranks by points, then first places, then best place in the latest round', () => {
    const tournament = playDecidedTournament();

    expect(tableOrder(tournament)).toEqual(['Bert', 'Ada', 'Cyd', 'Dana', 'Eve', 'Finn']);
    expect(getFreeForAllStandings(tournament).map((standing) => standing.points)).toEqual([5, 5, 4, 4, 4, 2]);
    expect(getFreeForAllStandings(tournament).map((standing) => standing.place)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(getFreeForAllTies(tournament)).toEqual([]);
  });

  it('AC5: ranks total points above the number of first places', () => {
    let tournament = start(EIGHT, { lobbySize: 4, roundsCount: 2 });
    tournament = enter(tournament, 1, ['Ada', 'Bert', 'Cyd', 'Dana']);
    tournament = enter(tournament, 1, ['Eve', 'Finn', 'Gus', 'Hal']);
    tournament = nextRound(tournament);
    tournament = enter(tournament, 2, ['Ada', 'Bert', 'Finn', 'Eve']);
    tournament = enter(tournament, 2, ['Cyd', 'Dana', 'Gus', 'Hal']);

    // Bert has 6 points without a first place and stays above Eve with 5 points and one first place.
    expect(tableOrder(tournament)).toEqual(['Ada', 'Cyd', 'Bert', 'Eve', 'Finn', 'Dana', 'Gus', 'Hal']);
    expect(getFreeForAllStandings(tournament).map((standing) => standing.points)).toEqual([8, 6, 6, 5, 5, 4, 4, 2]);
  });

  const tied = (): FreeForAllTournament => {
    let tournament = start(SIX, { lobbySize: 3, roundsCount: 1 });
    tournament = enter(tournament, 1, ['Ada', 'Bert', 'Cyd']);
    return enter(tournament, 1, ['Dana', 'Eve', 'Finn']);
  };

  it('AC5: reports participants equal in all criteria as ties', () => {
    const ties = getFreeForAllTies(tied()).map((tie) => [...tie].sort());

    expect(ties).toEqual([
      ['Ada', 'Dana'],
      ['Bert', 'Eve'],
      ['Cyd', 'Finn'],
    ]);
  });

  it('AC5: applies a manual order to tied participants only', () => {
    const decided = applyTieBreakOrder(applyTieBreakOrder(tied(), ['Dana', 'Ada']), ['Finn', 'Bert']);

    expect(tableOrder(decided)).toEqual(['Dana', 'Ada', 'Bert', 'Eve', 'Finn', 'Cyd']);
  });
});

describe('Free-for-All: completion', () => {
  it.each([
    [undefined, 3],
    [1, 1],
    [5, 5],
  ])('AC7: with roundsCount %s is complete after %s rounds', (roundsCount, rounds) => {
    let tournament = start(SIX, { lobbySize: 3, roundsCount });

    for (let roundNumber = 1; roundNumber <= rounds; roundNumber += 1) {
      if (roundNumber > 1) {
        tournament = nextRound(tournament);
      }
      expect(tournament.status).toBe(TournamentStatus.RUNNING);
      expect(tournament.placements ?? []).toEqual([]);
      tournament = playRound(tournament, roundNumber);
    }

    expect(tournament.status).toBe(TournamentStatus.COMPLETED);
    expect(canGenerateNextFreeForAllRound(tournament)).toBe(false);
    expect(() => generateNextFreeForAllRound(tournament)).toThrow();
  });

  it('AC7: takes the final places from the table', () => {
    const tournament = playDecidedTournament();

    expect(tournament.status).toBe(TournamentStatus.COMPLETED);
    expect(placementOrder(tournament)).toEqual(['Bert', 'Ada', 'Cyd', 'Dana', 'Eve', 'Finn']);
    expect((tournament.placements ?? []).map((placement) => placement.place).sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('Free-for-All: corrections', () => {
  const secondRound = (): FreeForAllTournament => {
    let tournament = start(SIX, { lobbySize: 3, roundsCount: 3 });
    tournament = enter(tournament, 1, ['Ada', 'Bert', 'Cyd']);
    tournament = enter(tournament, 1, ['Dana', 'Eve', 'Finn']);
    return playRound(nextRound(tournament), 2);
  };

  it('AC8: removes all later rounds when an earlier result changes', () => {
    const third = playRound(nextRound(secondRound()), 3);

    const corrected = enter(third, 1, ['Cyd', 'Bert', 'Ada']);

    expect(lobbiesOf(corrected, 2)).toEqual([]);
    expect(lobbiesOf(corrected, 3)).toEqual([]);
    expect(lobbyWith(corrected, 1, 'Cyd').places).toEqual({ Cyd: 1, Bert: 2, Ada: 3 });
    expect(lobbyWith(corrected, 1, 'Dana').places).toEqual({ Dana: 1, Eve: 2, Finn: 3 });
    expect(corrected.status).toBe(TournamentStatus.RUNNING);
    expect(corrected.placements ?? []).toEqual([]);
    expect(canGenerateNextFreeForAllRound(corrected)).toBe(true);
  });

  it('AC8: keeps the later rounds when the same result is entered again', () => {
    const tournament = secondRound();

    const resubmitted = enter(tournament, 1, ['Ada', 'Bert', 'Cyd']);

    expect(lobbiesOf(resubmitted, 2)).toEqual(lobbiesOf(tournament, 2));
  });

  it('AC8: keeps all rounds when a result of the latest round changes', () => {
    const tournament = secondRound();
    const lobby = lobbiesOf(tournament, 2)[0];
    const reversed = placesFor([...lobby.participants].reverse());

    const corrected = enterFreeForAllResult(tournament, lobby.id, reversed);

    expect(lobbiesOf(corrected, 1)).toEqual(lobbiesOf(tournament, 1));
    expect(lobbiesOf(corrected, 2)).toHaveLength(2);
    expect(lobbiesOf(corrected, 2)[0].places).toEqual(reversed);
  });
});

describe('Free-for-All: persistence and reset', () => {
  it('AC2: loads a started tournament unchanged and can be continued', () => {
    let tournament = start(SIX, { lobbySize: 3, roundsCount: 2 });
    tournament = enter(tournament, 1, ['Ada', 'Bert', 'Cyd']);

    saveTournament(tournament);
    const loaded = getTournament(NAME) as FreeForAllTournament;

    expect(loaded).toEqual(tournament);
    const continued = nextRound(enter(loaded, 1, ['Dana', 'Eve', 'Finn']));
    expect(lobbiesOf(continued, 2)).toHaveLength(2);
  });

  it('AC2: loads a completed tournament with its placements and manual order', () => {
    const tournament = applyTieBreakOrder(playDecidedTournament(), ['Dana', 'Ada']);

    saveTournament(tournament);

    expect(getTournament(NAME)).toEqual(tournament);
  });

  it('AC2: resets to a draft that keeps participants and settings and forgets all results', () => {
    const reset = resetToDraft(playDecidedTournament());

    expect(reset).toMatchObject({
      status: TournamentStatus.DRAFT,
      participants: SIX,
      placements: [],
      settings: { lobbySize: 3, roundsCount: 2 },
    });
    expect(lobbiesOf(reset, 1)).toEqual([]);
    const restarted = startFreeForAllTournament(reset);
    expect(lobbiesOf(restarted, 1).every((lobby) => lobby.places === undefined)).toBe(true);
    expect(getFreeForAllStandings(restarted).every((standing) => standing.points === 0)).toBe(true);
  });
});
