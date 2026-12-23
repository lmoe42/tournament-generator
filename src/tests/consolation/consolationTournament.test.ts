import { beforeEach, describe, expect, it } from 'vitest';

import {
  createConsolationTournament,
  startConsolationTournament,
  updateConsolationMatchResult,
} from 'logic/consolationTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { countDiscardedResults } from 'logic/tournamentCore';
import { ConsolationTournament, Match, MatchStatus, TournamentStatus, TournamentTypes } from 'types';
import { installMemoryLocalStorage } from '../christmas/helpers';
import {
  STRATEGIES,
  allMatches,
  bracketMatches,
  consolationWinners,
  firstMatchLosers,
  involves,
  isPlayable,
  makeParticipants,
  playAll,
  playedMatches,
  start,
} from './helpers';

const counts = Array.from({ length: 14 }, (_, index) => index + 4);

const findMatch = (tournament: ConsolationTournament, id: string): Match => {
  const match = allMatches(tournament).find((candidate) => candidate.id === id);
  if (!match) {
    throw new Error(`Missing match ${id}`);
  }
  return match;
};

/** Enters the opposite winner for an already played match. */
const flip = (tournament: ConsolationTournament, match: Match): ConsolationTournament =>
  match.winner === match.participantA
    ? updateConsolationMatchResult(tournament, match.id, 1, 2)
    : updateConsolationMatchResult(tournament, match.id, 2, 1);

/** A match whose pairing stays the same does not depend on the correction, so it must stay as it was. */
const expectUnaffectedMatchesKept = (
  before: ConsolationTournament,
  after: ConsolationTournament,
  correctedId: string,
) => {
  for (const match of allMatches(before)) {
    const next = allMatches(after).find((candidate) => candidate.id === match.id);
    if (
      match.id !== correctedId &&
      match.status === MatchStatus.COMPLETED &&
      next &&
      next.participantA === match.participantA &&
      next.participantB === match.participantB
    ) {
      expect(next).toEqual(match);
    }
  }
};

beforeEach(() => {
  installMemoryLocalStorage();
});

describe('KO mit Trostrunde: creating and starting', () => {
  it('AC1: creates a draft of the new type', () => {
    const draft = createConsolationTournament({ name: 'Trost', participants: makeParticipants(4) });

    expect(draft).toMatchObject({
      name: 'Trost',
      type: TournamentTypes.CONSOLATION,
      status: TournamentStatus.DRAFT,
      participants: makeParticipants(4),
      rounds: [],
    });
    expect(TournamentTypes.CONSOLATION).toBe('KO mit Trostrunde');
  });

  it.each([0, 1, 2, 3])('AC1: refuses to create with %i participants', (count) => {
    expect(() => createConsolationTournament({ name: 'Trost', participants: makeParticipants(count) })).toThrow();
  });

  it('AC1: refuses duplicate participants', () => {
    expect(() => createConsolationTournament({ name: 'Trost', participants: ['A', 'B', 'C', 'A'] })).toThrow();
  });

  it('AC1: refuses to start a draft with fewer than 4 participants', () => {
    const draft = createConsolationTournament({ name: 'Trost', participants: makeParticipants(4) });

    expect(() => startConsolationTournament({ ...draft, participants: makeParticipants(3) })).toThrow();
  });
});

describe('KO mit Trostrunde: persistence', () => {
  it('AC2: keeps draft, running and completed state through saving and loading', () => {
    const draft = createConsolationTournament({ name: 'Trost', participants: makeParticipants(7) });
    saveTournament(draft);
    expect(getTournament('Trost')).toEqual(draft);

    let running = startConsolationTournament(draft);
    for (let step = 0; step < 4; step += 1) {
      const next = allMatches(running).find(isPlayable) as Match;
      running = updateConsolationMatchResult(running, next.id, 2, 1);
    }
    saveTournament(running);
    expect(getTournament('Trost')).toEqual(running);

    const completed = playAll(running);
    saveTournament(completed);
    expect(getTournament('Trost')).toEqual(completed);
  });
});

describe('KO mit Trostrunde: brackets', () => {
  it('AC3: moves first round losers to the consolation bracket and eliminates a later loser', () => {
    let tournament = start(4);
    const [first, second] = bracketMatches(tournament, 'knockout');

    tournament = updateConsolationMatchResult(tournament, first.id, 2, 1);
    const firstLoser = findMatch(tournament, first.id).loser as string;
    expect(bracketMatches(tournament, 'consolation').some((match) => involves(match, firstLoser))).toBe(true);

    tournament = updateConsolationMatchResult(tournament, second.id, 2, 1);
    const secondLoser = findMatch(tournament, second.id).loser as string;
    const consolation = bracketMatches(tournament, 'consolation').filter(isPlayable);
    expect(consolation).toHaveLength(1);
    expect([consolation[0].participantA, consolation[0].participantB].sort()).toEqual([firstLoser, secondLoser].sort());

    const final = bracketMatches(tournament, 'knockout').filter(isPlayable)[0];
    tournament = updateConsolationMatchResult(tournament, final.id, 2, 1);
    const finalLoser = findMatch(tournament, final.id).loser as string;
    expect(bracketMatches(tournament, 'consolation').some((match) => involves(match, finalLoser))).toBe(false);
  });

  it.each(counts)(
    'AC3/AC5: exactly the first match losers play the consolation bracket, also after a bye (%i participants)',
    (count) => {
      for (const strategy of STRATEGIES) {
        const tournament = playAll(start(count), strategy);
        const entrants = new Set(
          bracketMatches(tournament, 'consolation')
            .flatMap((match) => [match.participantA, match.participantB])
            .filter((participant): participant is string => Boolean(participant)),
        );

        expect([...entrants].sort(), strategy.label).toEqual(firstMatchLosers(tournament).sort());
      }
    },
  );

  it.each(counts)('AC4: a consolation loss eliminates and one winner remains (%i participants)', (count) => {
    for (const strategy of STRATEGIES) {
      const tournament = playAll(start(count), strategy);
      const played = playedMatches(tournament, 'consolation');

      played.forEach((match, index) => {
        const loser = match.loser as string;
        expect(
          played.slice(index + 1).some((later) => involves(later, loser)),
          strategy.label,
        ).toBe(false);
      });
      // Single elimination: every entrant but the winner loses exactly once.
      expect(played.length, strategy.label).toBe(firstMatchLosers(tournament).length - 1);
      expect(consolationWinners(tournament), strategy.label).toHaveLength(1);
      expect(played.at(-1)?.winner, strategy.label).toBe(consolationWinners(tournament)[0]);
    }
  });

  it.each(counts)('AC5: completes with %i participants, whoever wins', (count) => {
    for (const strategy of STRATEGIES) {
      const tournament = playAll(start(count), strategy);

      expect(tournament.status, strategy.label).toBe(TournamentStatus.COMPLETED);
      expect(
        allMatches(tournament).filter((match) => match.status === MatchStatus.OPEN),
        strategy.label,
      ).toEqual([]);
      // count - 1 matches decide a single elimination main bracket.
      expect(playedMatches(tournament, 'knockout'), strategy.label).toHaveLength(count - 1);
    }
  });

  it.each(counts)('AC6: places follow the main bracket rounds (%i participants)', (count) => {
    for (const strategy of STRATEGIES) {
      const tournament = playAll(start(count), strategy);
      const rounds = tournament.rounds
        .filter((round) => round.phase === 'knockout')
        .sort((a, b) => b.roundNumber - a.roundNumber);
      const champion = rounds[0].matches[0].winner as string;
      const expected = [{ participant: champion, place: 1 }];

      for (const round of rounds) {
        const place = expected.length + 1;
        round.matches.forEach((match) => {
          if (match.status === MatchStatus.COMPLETED) {
            expected.push({ participant: match.loser as string, place });
          }
        });
      }

      const byName = (a: { participant: string }, b: { participant: string }) =>
        a.participant.localeCompare(b.participant);
      const actual = (tournament.placements ?? []).map(({ participant, place }) => ({ participant, place }));

      expect(actual.sort(byName), strategy.label).toEqual(expected.sort(byName));
    }
  });

  it('AC6: shares places as in the KO-Turnier', () => {
    const tournament = playAll(start(8));

    expect(tournament.placements?.map((placement) => placement.place).sort()).toEqual([1, 2, 3, 3, 5, 5, 5, 5]);
  });
});

describe('KO mit Trostrunde: corrections', () => {
  it('AC7: reopens only the dependent matches of both brackets', () => {
    const finished = playAll(start(8));
    const corrected8 = bracketMatches(finished, 'knockout')[0];
    const oldWinner = corrected8.winner as string;
    const oldLoser = corrected8.loser as string;

    const corrected = flip(finished, corrected8);

    expect(corrected.status).toBe(TournamentStatus.RUNNING);
    expect(countDiscardedResults(finished, corrected)).toBeGreaterThan(0);
    expectUnaffectedMatchesKept(finished, corrected, corrected8.id);

    // The other first round matches and the other semi final do not depend on the corrected match.
    const unaffectedMain = bracketMatches(finished, 'knockout').filter(
      (match) => match.id !== corrected8.id && !involves(match, oldWinner) && !involves(match, oldLoser),
    );
    expect(unaffectedMain).toHaveLength(4);
    unaffectedMain.forEach((match) => expect(findMatch(corrected, match.id)).toEqual(match));

    // The consolation match between two other first round losers stays as well.
    const otherConsolation = playedMatches(finished, 'consolation')
      .slice(0, 2)
      .filter((match) => !involves(match, oldLoser));
    expect(otherConsolation).toHaveLength(1);
    expect(findMatch(corrected, otherConsolation[0].id)).toEqual(otherConsolation[0]);

    // The new loser takes the place of the old one.
    const consolation = bracketMatches(corrected, 'consolation');
    expect(consolation.some((match) => involves(match, oldWinner))).toBe(true);
    expect(consolation.some((match) => involves(match, oldLoser))).toBe(false);
    expect(playAll(corrected).status).toBe(TournamentStatus.COMPLETED);
  });

  it('AC7: correcting a consolation result leaves the main bracket untouched', () => {
    const finished = playAll(start(8));

    const corrected = flip(finished, playedMatches(finished, 'consolation')[0]);

    expect(bracketMatches(corrected, 'knockout')).toEqual(bracketMatches(finished, 'knockout'));
    expect(countDiscardedResults(finished, corrected)).toBe(1);
  });

  it('AC7: keeps everything when only the score changes', () => {
    const finished = playAll(start(6));
    const match = playedMatches(finished, 'knockout')[0];

    const corrected =
      match.winner === match.participantA
        ? updateConsolationMatchResult(finished, match.id, 9, 1)
        : updateConsolationMatchResult(finished, match.id, 1, 9);

    expect(corrected.status).toBe(TournamentStatus.COMPLETED);
    expect(countDiscardedResults(finished, corrected)).toBe(0);
  });

  it.each(counts)('AC5/AC7: still completes after any correction (%i participants)', (count) => {
    const finished = playAll(start(count), STRATEGIES[3]);
    const played = allMatches(finished).filter((match) => match.status === MatchStatus.COMPLETED);

    for (const match of played) {
      const corrected = flip(finished, match);
      expectUnaffectedMatchesKept(finished, corrected, match.id);
      const replayed = playAll(corrected, STRATEGIES[4]);

      expect(replayed.status, match.id).toBe(TournamentStatus.COMPLETED);
      expect(consolationWinners(replayed), match.id).toHaveLength(1);
      expect(playedMatches(replayed, 'consolation'), match.id).toHaveLength(firstMatchLosers(replayed).length - 1);
    }
  });
});
