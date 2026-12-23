import { describe, expect, it } from 'vitest';

import {
  createSwissTournament,
  generateNextSwissRound,
  getSwissWarnings,
  startSwissTournament,
  updateSwissMatchResult,
} from 'logic/swissTournament';
import { pairByStandings } from 'logic/swissPairing';
import { Match, MatchStatus, SwissTournament, TournamentStatus } from 'types';
import { seededRandom } from './christmas/helpers';

const makeParticipants = (count: number): string[] =>
  Array.from({ length: count }, (_, index) => `P${String(index + 1).padStart(2, '0')}`);

const start = (count: number, roundsCount: number): SwissTournament =>
  startSwissTournament(createSwissTournament({ name: 'Swiss', participants: makeParticipants(count), roundsCount }));

const playRound = (tournament: SwissTournament): SwissTournament =>
  (tournament.rounds.at(-1)?.matches ?? [])
    .filter((match) => match.status === MatchStatus.OPEN)
    .reduce(
      (current, match, index) => updateSwissMatchResult(current, match.id, 2 + (index % 3), index % 2),
      tournament,
    );

const playRounds = (tournament: SwissTournament, count: number): SwissTournament => {
  let current = playRound(tournament);
  for (let round = 1; round < count; round += 1) {
    current = playRound(generateNextSwissRound(current));
  }
  return current;
};

const pairKeys = (tournament: SwissTournament): string[] =>
  tournament.rounds
    .flatMap((round) => round.matches)
    .filter((match: Match) => match.status !== MatchStatus.BYE)
    .map((match) => [match.participantA, match.participantB].sort().join(' vs '));

describe('swiss corrections', () => {
  it('discards later rounds with results when an earlier result changes', () => {
    const finished = playRounds(start(6, 3), 3);
    expect(finished.status).toBe(TournamentStatus.COMPLETED);

    const corrected = updateSwissMatchResult(finished, 'swiss-r1-m1', 0, 4);

    expect(corrected.rounds).toHaveLength(1);
    expect(corrected.generatedRounds).toBe(1);
    expect(corrected.status).toBe(TournamentStatus.RUNNING);
  });

  it('keeps later rounds when the same result is saved again', () => {
    const finished = playRounds(start(6, 3), 3);
    const { scoreA = 0, scoreB = 0 } = finished.rounds[0].matches[0].result ?? {};

    expect(updateSwissMatchResult(finished, 'swiss-r1-m1', scoreA, scoreB)).toEqual(finished);
  });

  it('forgets the byes of discarded rounds', () => {
    let tournament = generateNextSwissRound(playRound(start(5, 4)));
    expect(tournament.byeParticipants).toHaveLength(2);

    tournament = updateSwissMatchResult(tournament, 'swiss-r1-m1', 0, 4);

    expect(tournament.byeParticipants).toEqual(['P05']);
  });

  it('ignores byes of discarded rounds that an older version left in the stored data', () => {
    const tournament = { ...playRound(start(5, 4)), byeParticipants: ['P05', 'P04', 'P03', 'P02'] };

    expect(generateNextSwissRound(tournament).byeParticipants).toEqual(['P05', expect.not.stringMatching('P05')]);
  });
});

describe('swiss pairing', () => {
  it.each([4, 6, 8, 10])('completes a full schedule for %i participants without crashing', (count) => {
    const tournament = playRounds(start(count, count - 1), count - 1);

    expect(tournament.rounds.every((round) => round.matches.length === count / 2)).toBe(true);
  });

  it('pairs 64 participants without repeats in reasonable time', () => {
    const startedAt = performance.now();
    const tournament = playRounds(start(64, 6), 6);

    expect(new Set(pairKeys(tournament)).size).toBe(6 * 32);
    expect(performance.now() - startedAt).toBeLessThan(3000);
  });

  it('finds the fewest possible repeats, compared with trying every pairing', () => {
    const fewestRepeats = (participants: string[], played: Set<string>): number => {
      if (participants.length === 0) {
        return 0;
      }
      const [first, ...others] = participants;
      return Math.min(
        ...others.map(
          (other) =>
            (played.has(`${first}|${other}`) ? 1 : 0) +
            fewestRepeats(
              others.filter((participant) => participant !== other),
              played,
            ),
        ),
      );
    };
    const random = seededRandom(7);

    for (let run = 0; run < 300; run += 1) {
      const participants = makeParticipants(4 + 2 * (run % 3));
      const density = 0.4 + 0.5 * random();
      const played = new Set<string>();
      participants.forEach((a, index) =>
        participants.slice(index + 1).forEach((b) => random() < density && played.add(`${a}|${b}`)),
      );
      const havePlayed = (a: string, b: string) => played.has(`${a}|${b}`) || played.has(`${b}|${a}`);

      const pairings = pairByStandings(participants, havePlayed);

      expect(pairings.flat().sort()).toEqual(participants);
      expect(pairings.filter(([a, b]) => havePlayed(a, b))).toHaveLength(fewestRepeats(participants, played));
    }
  });
});

describe('getSwissWarnings', () => {
  it('warns when the number of rounds makes repeated pairings unavoidable', () => {
    expect(getSwissWarnings(4, 3)).toEqual([]);
    expect(getSwissWarnings(4, 4)).toHaveLength(1);
    expect(getSwissWarnings(5, 5)).toEqual([]);
    expect(getSwissWarnings(5, 6)).toHaveLength(1);
  });

  it('recommends at least four participants', () => {
    expect(getSwissWarnings(3, 2)).toEqual([expect.stringContaining('4 Teilnehmer')]);
    expect(getSwissWarnings(0, 3)).toEqual([]);
  });
});
