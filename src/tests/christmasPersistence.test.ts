import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startChristmasPreliminary } from 'logic/christmasTournament';
import { createDoubleEliminationTournament } from 'logic/doubleEliminationTournament';
import { createKnockoutTournament } from 'logic/knockoutTournament';
import { getExistingTournaments, getTournament, saveTournament } from 'logic/persistence';
import { createRoundRobinTournament } from 'logic/roundRobinTournament';
import { createSwissTournament } from 'logic/swissTournament';
import { Tournament, TournamentStatus, TournamentTypes } from 'types';
import * as christmas from './christmas/helpers';

const storage = new Map<string, string>();

const makeTournament = (name: string): Tournament => ({
  name,
  participants: [],
  events: [],
  type: TournamentTypes.STRONGMAN,
});

beforeEach(() => {
  storage.clear();
  vi.stubGlobal('localStorage', {
    getItem: vi.fn((key: string) => storage.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      storage.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      storage.delete(key);
    }),
    clear: vi.fn(() => {
      storage.clear();
    }),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('persistence with the christmas tournament type (AC22)', () => {
  it('AC22: round-trips a christmas tournament in every stage without data loss', () => {
    const draft = christmas.createWithPots(christmas.makePlayers('A', 5), christmas.makePlayers('B', 5), {
      name: 'Xmas draft',
      thirdPlaceMatch: true,
      knockoutSize: 4,
    });
    const running = {
      ...christmas.completePreliminary(
        startChristmasPreliminary({ ...draft, name: 'Xmas running' }, christmas.seededRandom(1)),
      ),
    };
    const completed = { ...christmas.playWholeTournament(5, 5, 4, true, 2).final, name: 'Xmas done' };

    for (const tournament of [draft, running, completed]) {
      saveTournament(tournament);
      expect(getTournament(tournament.name)).toEqual(tournament);
    }
    expect(completed.status).toBe(TournamentStatus.COMPLETED);
  });

  it('AC22: loads tournaments of the other types unchanged next to a christmas tournament', () => {
    const swiss = createSwissTournament({ name: 'Swiss', participants: ['Ada', 'Grace', 'Linus'] });
    const knockout = createKnockoutTournament({ name: 'KO', participants: ['Ada', 'Grace', 'Linus', 'Ken'] });
    const roundRobin = createRoundRobinTournament({ name: 'RR', participants: ['Ada', 'Grace'] });
    const doubleElimination = createDoubleEliminationTournament({
      name: 'DE',
      participants: ['Ada', 'Grace', 'Linus', 'Ken'],
    });
    const strongman = makeTournament('Strongman');
    const xmas = christmas.createWithPots(christmas.makePlayers('A', 4), christmas.makePlayers('B', 4), {
      name: 'Xmas',
    });
    storage.set(
      'existingTournaments',
      JSON.stringify([swiss, knockout, xmas, roundRobin, doubleElimination, strongman]),
    );

    expect(getTournament('Swiss')).toEqual(swiss);
    expect(getTournament('KO')).toEqual(knockout);
    expect(getTournament('RR')).toEqual(roundRobin);
    expect(getTournament('DE')).toEqual(doubleElimination);
    expect(getTournament('Strongman')).toEqual({ ...strongman, status: TournamentStatus.DRAFT });
    expect(getTournament('Xmas')).toEqual(xmas);
    expect(getExistingTournaments().map((tournament) => tournament.type)).toEqual([
      TournamentTypes.SWISS,
      TournamentTypes.KNOCKOUT,
      TournamentTypes.CHRISTMAS,
      TournamentTypes.ROUND_ROBIN,
      TournamentTypes.DOUBLE_ELIMINATION,
      TournamentTypes.STRONGMAN,
    ]);
  });
});
