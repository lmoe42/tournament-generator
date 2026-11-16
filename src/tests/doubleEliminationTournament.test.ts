import { describe, expect, it } from 'vitest';

import {
  createDoubleEliminationTournament,
  getDoubleEliminationStandings,
  isDoubleEliminationComplete,
  startDoubleEliminationTournament,
  updateDoubleEliminationMatchResult,
} from 'logic/doubleEliminationTournament';
import { DoubleEliminationTournament, Match, MatchStatus, Round, TournamentStatus, TournamentTypes } from 'types';

const matchesInPhase = (tournament: DoubleEliminationTournament, phase: Match['phase']): Match[] =>
  tournament.rounds.flatMap((round) => round.matches).filter((match) => match.phase === phase);

const roundsInPhase = (tournament: DoubleEliminationTournament, phase: Round['phase']): Round[] =>
  tournament.rounds.filter((round) => round.phase === phase);

const openMatchesInPhase = (tournament: DoubleEliminationTournament, phase: Match['phase']): Match[] =>
  matchesInPhase(tournament, phase).filter(
    (match) => match.status === MatchStatus.OPEN && Boolean(match.participantA) && Boolean(match.participantB),
  );

const findOpenMatch = (tournament: DoubleEliminationTournament, participantA: string, participantB: string): Match => {
  const match = tournament.rounds
    .flatMap((round) => round.matches)
    .find(
      (candidate) =>
        candidate.status === MatchStatus.OPEN &&
        ((candidate.participantA === participantA && candidate.participantB === participantB) ||
          (candidate.participantA === participantB && candidate.participantB === participantA)),
    );

  if (!match) {
    throw new Error(`Missing open match ${participantA} vs ${participantB}`);
  }

  return match;
};

const reportWinner = (
  tournament: DoubleEliminationTournament,
  winner: string,
  loser: string,
): DoubleEliminationTournament => {
  const match = findOpenMatch(tournament, winner, loser);

  if (match.participantA === winner) {
    return updateDoubleEliminationMatchResult(tournament, match.id, 1, 0);
  }

  return updateDoubleEliminationMatchResult(tournament, match.id, 0, 1);
};

const participantHasOpenMatch = (tournament: DoubleEliminationTournament, participant: string): boolean =>
  tournament.rounds
    .flatMap((round) => round.matches)
    .some(
      (match) =>
        match.status === MatchStatus.OPEN &&
        Boolean(match.participantA) &&
        Boolean(match.participantB) &&
        (match.participantA === participant || match.participantB === participant),
    );

describe('doubleEliminationTournament', () => {
  it('validates that at least two participants are required', () => {
    expect(() => createDoubleEliminationTournament({ name: 'Too small', participants: ['Ada'] })).toThrow(
      'A double elimination tournament needs at least two participants.',
    );
  });

  it('creates winner bracket rounds with winner bracket byes for non-power-of-two fields', () => {
    const tournament = startDoubleEliminationTournament(
      createDoubleEliminationTournament({
        name: 'Five strong',
        participants: ['Ada', 'Grace', 'Linus', 'Margaret', 'Katherine'],
      }),
    );

    const winnerRounds = roundsInPhase(tournament, 'winner-bracket');
    const winnerMatches = matchesInPhase(tournament, 'winner-bracket');
    const byes = winnerMatches.filter((match) => match.status === MatchStatus.BYE);

    expect(tournament).toMatchObject({
      name: 'Five strong',
      type: TournamentTypes.DOUBLE_ELIMINATION,
      status: TournamentStatus.RUNNING,
      settings: { bracketReset: true },
    });
    expect(winnerRounds).toHaveLength(3);
    expect(winnerRounds[0].matches).toHaveLength(4);
    expect(byes).toHaveLength(3);
    expect(new Set(byes.map((match) => match.winner))).toEqual(new Set(['Linus', 'Margaret', 'Katherine']));
    expect(openMatchesInPhase(tournament, 'winner-bracket')).toHaveLength(2);
    expect(findOpenMatch(tournament, 'Ada', 'Grace')).toMatchObject({
      participantA: 'Ada',
      participantB: 'Grace',
      status: MatchStatus.OPEN,
    });
    expect(findOpenMatch(tournament, 'Margaret', 'Katherine')).toMatchObject({
      participantA: 'Margaret',
      participantB: 'Katherine',
      status: MatchStatus.OPEN,
    });
  });

  it('moves winner bracket losers into the matching loser bracket round', () => {
    let tournament = startDoubleEliminationTournament(
      createDoubleEliminationTournament({
        name: 'Drop test',
        participants: ['Ada', 'Grace', 'Linus', 'Margaret'],
      }),
    );

    tournament = reportWinner(tournament, 'Ada', 'Grace');
    tournament = reportWinner(tournament, 'Linus', 'Margaret');

    expect(tournament.losses).toMatchObject({ Grace: 1, Margaret: 1 });
    expect(
      openMatchesInPhase(tournament, 'winner-bracket').map((match) => [match.participantA, match.participantB]),
    ).toEqual([['Ada', 'Linus']]);
    expect(
      openMatchesInPhase(tournament, 'loser-bracket').map((match) => [match.participantA, match.participantB]),
    ).toEqual([['Grace', 'Margaret']]);
  });

  it('eliminates loser bracket losers on their second loss and keeps winners in the loser bracket', () => {
    let tournament = startDoubleEliminationTournament(
      createDoubleEliminationTournament({
        name: 'Second loss',
        participants: ['Ada', 'Grace', 'Linus', 'Margaret'],
      }),
    );

    tournament = reportWinner(tournament, 'Ada', 'Grace');
    tournament = reportWinner(tournament, 'Linus', 'Margaret');
    tournament = reportWinner(tournament, 'Grace', 'Margaret');

    expect(tournament.losses).toMatchObject({ Grace: 1, Margaret: 2 });
    expect(tournament.eliminated).toEqual(['Margaret']);
    expect(participantHasOpenMatch(tournament, 'Margaret')).toBe(false);
    expect(participantHasOpenMatch(tournament, 'Grace')).toBe(false);

    tournament = reportWinner(tournament, 'Ada', 'Linus');

    expect(
      openMatchesInPhase(tournament, 'loser-bracket').map((match) => [match.participantA, match.participantB]),
    ).toEqual([['Grace', 'Linus']]);
  });

  it('creates a grand final between the winner bracket winner and loser bracket winner', () => {
    let tournament = startDoubleEliminationTournament(
      createDoubleEliminationTournament({
        name: 'Final test',
        participants: ['Ada', 'Grace', 'Linus', 'Margaret'],
      }),
    );

    tournament = reportWinner(tournament, 'Ada', 'Grace');
    tournament = reportWinner(tournament, 'Linus', 'Margaret');
    tournament = reportWinner(tournament, 'Grace', 'Margaret');
    tournament = reportWinner(tournament, 'Ada', 'Linus');
    tournament = reportWinner(tournament, 'Grace', 'Linus');

    expect(openMatchesInPhase(tournament, 'grand-final')).toHaveLength(1);
    expect(findOpenMatch(tournament, 'Ada', 'Grace')).toMatchObject({
      phase: 'grand-final',
      roundNumber: 1,
    });

    tournament = reportWinner(tournament, 'Ada', 'Grace');

    expect(isDoubleEliminationComplete(tournament)).toBe(true);
    expect(tournament.status).toBe(TournamentStatus.COMPLETED);
    expect(
      getDoubleEliminationStandings(tournament)
        .slice(0, 4)
        .map((standing) => standing.participant),
    ).toEqual(['Ada', 'Grace', 'Linus', 'Margaret']);
    expect(getDoubleEliminationStandings(tournament).map((standing) => standing.place)).toEqual([1, 2, 3, 4]);
  });

  it('creates and requires a bracket reset final when the loser bracket winner wins the first grand final', () => {
    let tournament = startDoubleEliminationTournament(
      createDoubleEliminationTournament({
        name: 'Reset test',
        participants: ['Ada', 'Grace', 'Linus', 'Margaret'],
        bracketReset: true,
      }),
    );

    tournament = reportWinner(tournament, 'Ada', 'Grace');
    tournament = reportWinner(tournament, 'Linus', 'Margaret');
    tournament = reportWinner(tournament, 'Grace', 'Margaret');
    tournament = reportWinner(tournament, 'Ada', 'Linus');
    tournament = reportWinner(tournament, 'Grace', 'Linus');
    tournament = reportWinner(tournament, 'Grace', 'Ada');

    expect(isDoubleEliminationComplete(tournament)).toBe(false);
    expect(tournament.losses).toMatchObject({ Ada: 1, Grace: 1 });
    expect(openMatchesInPhase(tournament, 'grand-final')).toHaveLength(1);
    expect(findOpenMatch(tournament, 'Ada', 'Grace')).toMatchObject({
      phase: 'grand-final',
      roundNumber: 2,
    });

    tournament = reportWinner(tournament, 'Grace', 'Ada');

    expect(isDoubleEliminationComplete(tournament)).toBe(true);
    expect(
      getDoubleEliminationStandings(tournament)
        .slice(0, 2)
        .map((standing) => standing.participant),
    ).toEqual(['Grace', 'Ada']);
  });

  it('does not create new open matches for participants after their second loss', () => {
    let tournament = startDoubleEliminationTournament(
      createDoubleEliminationTournament({
        name: 'Guard test',
        participants: ['Ada', 'Grace', 'Linus', 'Margaret'],
      }),
    );

    tournament = reportWinner(tournament, 'Ada', 'Grace');
    tournament = reportWinner(tournament, 'Linus', 'Margaret');
    tournament = reportWinner(tournament, 'Grace', 'Margaret');
    tournament = reportWinner(tournament, 'Ada', 'Linus');
    tournament = reportWinner(tournament, 'Grace', 'Linus');

    expect(tournament.eliminated).toEqual(['Margaret', 'Linus']);
    expect(participantHasOpenMatch(tournament, 'Margaret')).toBe(false);
    expect(participantHasOpenMatch(tournament, 'Linus')).toBe(false);
    expect(() => reportWinner(tournament, 'Linus', 'Ada')).toThrow('Missing open match Linus vs Ada');
  });
});
