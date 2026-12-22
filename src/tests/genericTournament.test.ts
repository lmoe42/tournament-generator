import { describe, expect, it } from 'vitest';

import {
  createDoubleEliminationTournament,
  startDoubleEliminationTournament,
  updateDoubleEliminationMatchResult,
} from 'logic/doubleEliminationTournament';
import { createKnockoutTournament, startKnockoutTournament } from 'logic/knockoutTournament';
import { createRoundRobinTournament, startRoundRobinTournament } from 'logic/roundRobinTournament';
import { createSwissTournament, startSwissTournament } from 'logic/swissTournament';
import { resetToDraft, shuffleParticipants, validateScoring } from 'logic/tournamentCore';
import { TournamentStatus } from 'types';

const participants = ['Ada', 'Bert', 'Cyd', 'Dana', 'Eve'];

describe('starting a tournament', () => {
  it.each([[[]], [['Ada']]])('is rejected for the participants %j', (tooFew: string[]) => {
    const base = { name: 'Small', participants };

    expect(() => startRoundRobinTournament({ ...createRoundRobinTournament(base), participants: tooFew })).toThrow(
      'at least two',
    );
    expect(() => startKnockoutTournament({ ...createKnockoutTournament(base), participants: tooFew })).toThrow(
      'at least 2',
    );
    expect(() => startSwissTournament({ ...createSwissTournament(base), participants: tooFew })).toThrow(
      'at least two',
    );
    expect(() =>
      startDoubleEliminationTournament({ ...createDoubleEliminationTournament(base), participants: tooFew }),
    ).toThrow('at least two');
  });

  it('is rejected when a group has fewer members than qualifiers', () => {
    const input = { name: 'Cup', participants, useGroupStage: true, groupCount: 2, qualifiersPerGroup: 3 };
    expect(() => createKnockoutTournament(input)).toThrow('At most 2 participants per group can qualify');

    const draft = createKnockoutTournament({ ...input, qualifiersPerGroup: 2 });
    expect(() => startKnockoutTournament({ ...draft, participants: participants.slice(0, 3) })).toThrow(
      'at least 2 participants per group',
    );
  });
});

describe('resetToDraft', () => {
  it('removes pairings and results but keeps participants and settings', () => {
    let tournament = startDoubleEliminationTournament(
      createDoubleEliminationTournament({ name: 'Double', participants, bracketReset: false }),
    );
    tournament = updateDoubleEliminationMatchResult(tournament, 'de-wb-r1-m1', 1, 0);

    const draft = resetToDraft(tournament);

    expect(draft).toMatchObject({
      participants,
      settings: { bracketReset: false },
      status: TournamentStatus.DRAFT,
      rounds: [],
      placements: [],
      eliminated: [],
      losses: { Ada: 0, Bert: 0 },
    });
    expect(startDoubleEliminationTournament(draft).status).toBe(TournamentStatus.RUNNING);
  });

  it('clears the round and bye bookkeeping of the swiss system', () => {
    const draft = resetToDraft(startSwissTournament(createSwissTournament({ name: 'Swiss', participants })));

    expect(draft).toMatchObject({ generatedRounds: 0, byeParticipants: [], status: TournamentStatus.DRAFT });
  });

  it('clears the groups of the knockout tournament', () => {
    const draft = resetToDraft(
      startKnockoutTournament(createKnockoutTournament({ name: 'Cup', participants, useGroupStage: true })),
    );

    expect(draft).toMatchObject({ groups: {}, knockoutStarted: false, status: TournamentStatus.DRAFT });
  });
});

describe('shuffleParticipants', () => {
  it('returns a permutation without changing the input', () => {
    const shuffled = shuffleParticipants(participants, () => 0);

    expect(shuffled).not.toEqual(participants);
    expect([...shuffled].sort()).toEqual(participants);
    expect(participants[0]).toBe('Ada');
  });
});

describe('validateScoring', () => {
  it('accepts sensible values and rejects negative or inverted ones', () => {
    expect(() => validateScoring({ win: 2, draw: 1, loss: 0, bye: 2 })).not.toThrow();
    expect(() => validateScoring({ win: 3, draw: 1, loss: -1, bye: 3 })).toThrow();
    expect(() => validateScoring({ win: 1, draw: 2, loss: 0, bye: 1 })).toThrow();
    expect(() => validateScoring({ win: 0, draw: 0, loss: 0, bye: 0 })).toThrow();
    expect(() => validateScoring({ win: Number.NaN, draw: 1, loss: 0, bye: 3 })).toThrow();
  });
});

describe('double round robin', () => {
  it('labels first and second leg', () => {
    const start = (doubleRound: boolean) =>
      startRoundRobinTournament(
        createRoundRobinTournament({ name: 'League', participants: ['Ada', 'Bert', 'Cyd', 'Dana'], doubleRound }),
      ).rounds.map((round) => round.name);

    expect(start(true)).toEqual([
      'Runde 1 (Hinrunde)',
      'Runde 2 (Hinrunde)',
      'Runde 3 (Hinrunde)',
      'Runde 4 (Rückrunde)',
      'Runde 5 (Rückrunde)',
      'Runde 6 (Rückrunde)',
    ]);
    expect(start(false)[0]).toBe('Runde 1');
  });
});
