import { completeMatch, createByeMatch, defaultScoring } from 'logic/tournamentCore';
import {
  KnockoutTournament,
  Match,
  MatchStatus,
  Placement,
  Round,
  ScoringConfig,
  Standing,
  TournamentStatus,
  TournamentTypes,
} from 'types';

type CreateKnockoutTournamentInput = {
  name: string;
  participants: string[];
  useGroupStage?: boolean;
  groupCount?: number;
  qualifiersPerGroup?: number;
  thirdPlaceMatch?: boolean;
  scoring?: ScoringConfig;
};

type KnockoutBuildResult = {
  rounds: Round[];
  standings: Standing[];
};

const nextPowerOfTwo = (value: number): number => {
  let power = 1;

  while (power < value) {
    power *= 2;
  }

  return power;
};

const roundNameForSlots = (slots: number, fallbackRoundNumber: number): string => {
  switch (slots) {
    case 2:
      return 'Finale';
    case 4:
      return 'Halbfinale';
    case 8:
      return 'Viertelfinale';
    case 16:
      return 'Achtelfinale';
    case 32:
      return 'Sechzehntelfinale';
    default:
      return `Runde ${fallbackRoundNumber}`;
  }
};

const createEmptyStanding = (participant: string): Standing => ({
  participant,
  played: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  points: 0,
  scoreFor: 0,
  scoreAgainst: 0,
  scoreDiff: 0,
});

const ensureValidParticipants = (participants: string[]): string[] => {
  const normalized = participants.map((participant) => participant.trim());

  if (normalized.length < 2) {
    throw new Error('A knockout tournament needs at least 2 participants.');
  }

  if (normalized.some((participant) => participant.length === 0)) {
    throw new Error('Participant names cannot be empty.');
  }

  if (new Set(normalized).size !== normalized.length) {
    throw new Error('Participant names must be unique.');
  }

  return normalized;
};

const getMatchId = (roundNumber: number, matchNumber: number): string => `knockout-r${roundNumber}-m${matchNumber}`;

const buildKnockoutRounds = (participants: string[], thirdPlaceMatch: boolean): KnockoutBuildResult => {
  const bracketSize = nextPowerOfTwo(participants.length);
  const roundsCount = Math.log2(bracketSize);
  const rounds: Round[] = [];
  const byeCount = bracketSize - participants.length;
  // Below four participants there are no two semi-final losers who could play for third place.
  const hasThirdPlaceMatch = thirdPlaceMatch && participants.length >= 4;
  let participantIndex = 0;

  for (let roundIndex = 0; roundIndex < roundsCount; roundIndex += 1) {
    const roundNumber = roundIndex + 1;
    const slotsInRound = bracketSize / 2 ** roundIndex;
    const matchCount = slotsInRound / 2;
    const roundId = `knockout-round-${roundNumber}`;
    const isFinal = roundIndex === roundsCount - 1;
    const isSemiFinal = slotsInRound === 4;
    const matches: Match[] = [];

    for (let matchIndex = 0; matchIndex < matchCount; matchIndex += 1) {
      const matchNumber = matchIndex + 1;
      const id = getMatchId(roundNumber, matchNumber);
      const baseMatch: Match = {
        id,
        roundId,
        roundNumber,
        phase: 'knockout',
        status: MatchStatus.OPEN,
      };

      if (!isFinal) {
        baseMatch.targetMatchId = getMatchId(roundNumber + 1, Math.floor(matchIndex / 2) + 1);
        baseMatch.targetSlot = matchIndex % 2 === 0 ? 'A' : 'B';
      }

      if (hasThirdPlaceMatch && isSemiFinal) {
        baseMatch.loserTargetMatchId = 'third-place-match';
        baseMatch.loserTargetSlot = matchIndex % 2 === 0 ? 'A' : 'B';
      }

      if (roundIndex === 0) {
        if (matchIndex < byeCount) {
          const participant = participants[participantIndex];
          participantIndex += 1;
          matches.push({
            ...createByeMatch(id, roundId, roundNumber, 'knockout', participant),
            targetMatchId: baseMatch.targetMatchId,
            targetSlot: baseMatch.targetSlot,
            loserTargetMatchId: baseMatch.loserTargetMatchId,
            loserTargetSlot: baseMatch.loserTargetSlot,
          });
        } else {
          const participantA = participants[participantIndex];
          const participantB = participants[participantIndex + 1];
          participantIndex += 2;
          matches.push({
            ...baseMatch,
            participantA,
            participantB,
          });
        }
      } else {
        matches.push(baseMatch);
      }
    }

    rounds.push({
      id: roundId,
      name: roundNameForSlots(slotsInRound, roundNumber),
      roundNumber,
      phase: 'knockout',
      matches,
    });
  }

  if (hasThirdPlaceMatch) {
    rounds.push({
      id: 'third-place-round',
      name: 'Spiel um Platz 3',
      roundNumber: rounds.length + 1,
      phase: 'third-place',
      matches: [
        {
          id: 'third-place-match',
          roundId: 'third-place-round',
          roundNumber: rounds.length + 1,
          phase: 'third-place',
          status: MatchStatus.OPEN,
        },
      ],
    });
  }

  return {
    rounds: propagateParticipants(rounds),
    standings: participants.map(createEmptyStanding),
  };
};

const getAllMatches = (rounds: Round[]): Match[] => rounds.flatMap((round) => round.matches);

const isKnockoutPhase = (round: Round): boolean => round.phase === 'knockout' || round.phase === 'third-place';

/**
 * Fills every match after the first knockout round from the results before it. A result only survives while its match
 * still has the same participants, so a correction reopens exactly the matches that depend on it.
 */
const propagateParticipants = (rounds: Round[]): Round[] => {
  const slotsById = new Map<string, { A?: string; B?: string }>();

  const setSlot = (matchId: string | undefined, slot: 'A' | 'B' | undefined, participant: string | undefined) => {
    if (matchId && slot) {
      slotsById.set(matchId, { ...slotsById.get(matchId), [slot]: participant });
    }
  };

  // The third place round is stored after the final, so its slots are complete when it is reached.
  return rounds.map((round) => {
    if (!isKnockoutPhase(round)) {
      return round;
    }

    const matches = round.matches.map((match) => {
      const slots = slotsById.get(match.id);
      const isUnchanged =
        !slots ||
        (match.participantA === slots.A &&
          match.participantB === slots.B &&
          (match.status !== MatchStatus.COMPLETED || match.result !== undefined));
      const nextMatch: Match = isUnchanged
        ? match
        : {
            ...match,
            participantA: slots.A,
            participantB: slots.B,
            result: undefined,
            winner: undefined,
            loser: undefined,
            status: MatchStatus.OPEN,
          };

      setSlot(nextMatch.targetMatchId, nextMatch.targetSlot, nextMatch.winner);
      setSlot(nextMatch.loserTargetMatchId, nextMatch.loserTargetSlot, nextMatch.loser);

      return nextMatch;
    });

    return { ...round, matches };
  });
};

const buildGroups = (participants: string[], groupCount: number): Record<string, string[]> => {
  const groups: Record<string, string[]> = {};

  for (let groupIndex = 0; groupIndex < groupCount; groupIndex += 1) {
    groups[`group-${groupIndex + 1}`] = [];
  }

  participants.forEach((participant, participantIndex) => {
    groups[`group-${(participantIndex % groupCount) + 1}`].push(participant);
  });

  return groups;
};

const createGroupRounds = (groups: Record<string, string[]>): Round[] =>
  Object.entries(groups).map(([groupId, groupParticipants], groupIndex) => {
    const roundNumber = groupIndex + 1;
    const roundId = `${groupId}-round-robin`;
    const matches: Match[] = [];

    for (let participantAIndex = 0; participantAIndex < groupParticipants.length; participantAIndex += 1) {
      for (
        let participantBIndex = participantAIndex + 1;
        participantBIndex < groupParticipants.length;
        participantBIndex += 1
      ) {
        matches.push({
          id: `${groupId}-match-${matches.length + 1}`,
          roundId,
          roundNumber,
          phase: 'group',
          groupId,
          participantA: groupParticipants[participantAIndex],
          participantB: groupParticipants[participantBIndex],
          status: MatchStatus.OPEN,
        });
      }
    }

    return {
      id: roundId,
      name: `Gruppe ${groupIndex + 1}`,
      roundNumber,
      phase: 'group',
      groupId,
      matches,
    };
  });

const getHeadToHeadWinner = (matches: Match[], participantA: string, participantB: string): string | undefined => {
  const match = matches.find(
    (candidate) =>
      candidate.status === MatchStatus.COMPLETED &&
      ((candidate.participantA === participantA && candidate.participantB === participantB) ||
        (candidate.participantA === participantB && candidate.participantB === participantA)),
  );

  if (!match || match.result?.isDraw) {
    return undefined;
  }

  return match.winner;
};

const sortStandings = (standings: Standing[], matches: Match[]): Standing[] => {
  const tiedGroups = standings.reduce<Record<string, number>>((groups, standing) => {
    const key = `${standing.points}:${standing.scoreDiff}:${standing.scoreFor}`;
    return {
      ...groups,
      [key]: (groups[key] ?? 0) + 1,
    };
  }, {});

  return [...standings]
    .sort((standingA, standingB) => {
      if (standingA.points !== standingB.points) {
        return standingB.points - standingA.points;
      }

      if (standingA.scoreDiff !== standingB.scoreDiff) {
        return standingB.scoreDiff - standingA.scoreDiff;
      }

      if (standingA.scoreFor !== standingB.scoreFor) {
        return standingB.scoreFor - standingA.scoreFor;
      }

      const tieKey = `${standingA.points}:${standingA.scoreDiff}:${standingA.scoreFor}`;
      if (tiedGroups[tieKey] === 2) {
        const headToHeadWinner = getHeadToHeadWinner(matches, standingA.participant, standingB.participant);

        if (headToHeadWinner === standingA.participant) {
          return -1;
        }

        if (headToHeadWinner === standingB.participant) {
          return 1;
        }
      }

      return standingA.participant.localeCompare(standingB.participant);
    })
    .map((standing, index) => ({ ...standing, place: index + 1 }));
};

const calculateStandings = (
  participants: string[],
  matches: Match[],
  scoring: ScoringConfig,
  groupId?: string,
): Standing[] => {
  const standingsByParticipant = participants.reduce<Record<string, Standing>>(
    (standings, participant) => ({
      ...standings,
      [participant]: createEmptyStanding(participant),
    }),
    {},
  );

  for (const match of matches) {
    if (
      match.status !== MatchStatus.COMPLETED ||
      !match.participantA ||
      !match.participantB ||
      !match.result ||
      (groupId && match.groupId !== groupId)
    ) {
      continue;
    }

    const standingA = standingsByParticipant[match.participantA];
    const standingB = standingsByParticipant[match.participantB];

    if (!standingA || !standingB) {
      continue;
    }

    standingA.played += 1;
    standingB.played += 1;
    standingA.scoreFor += match.result.scoreA;
    standingA.scoreAgainst += match.result.scoreB;
    standingB.scoreFor += match.result.scoreB;
    standingB.scoreAgainst += match.result.scoreA;

    if (match.result.isDraw) {
      standingA.draws += 1;
      standingB.draws += 1;
      standingA.points += scoring.draw;
      standingB.points += scoring.draw;
    } else if (match.winner === match.participantA) {
      standingA.wins += 1;
      standingB.losses += 1;
      standingA.points += scoring.win;
      standingB.points += scoring.loss;
    } else {
      standingB.wins += 1;
      standingA.losses += 1;
      standingB.points += scoring.win;
      standingA.points += scoring.loss;
    }

    standingA.scoreDiff = standingA.scoreFor - standingA.scoreAgainst;
    standingB.scoreDiff = standingB.scoreFor - standingB.scoreAgainst;
  }

  return sortStandings(Object.values(standingsByParticipant), matches);
};

const calculateAllGroupStandings = (tournament: KnockoutTournament): Standing[] => {
  if (!tournament.groups) {
    return tournament.standings;
  }

  return Object.entries(tournament.groups).flatMap(([groupId, participants]) =>
    calculateStandings(
      participants,
      getAllMatches(tournament.rounds).filter((match) => match.groupId === groupId),
      tournament.settings.scoring,
      groupId,
    ),
  );
};

const getFinalMatch = (tournament: KnockoutTournament): Match | undefined =>
  tournament.rounds.find((round) => round.phase === 'knockout' && round.name === 'Finale')?.matches[0];

const getThirdPlaceMatch = (tournament: KnockoutTournament): Match | undefined =>
  tournament.rounds.find((round) => round.phase === 'third-place')?.matches[0];

const getFirstKnockoutRoundParticipants = (tournament: KnockoutTournament): string[] =>
  (tournament.rounds.find((round) => round.phase === 'knockout')?.matches ?? [])
    .flatMap((match) => [match.participantA, match.participantB])
    .filter((participant): participant is string => participant !== undefined);

/** Participants eliminated in the same round (or with the same group rank) share a place. */
const calculatePlacements = (tournament: KnockoutTournament): Placement[] => {
  const thirdPlace = getThirdPlaceMatch(tournament);
  const placements: Placement[] = [];
  const knockoutRounds = tournament.rounds.filter((round) => round.phase === 'knockout').reverse();

  for (const round of knockoutRounds) {
    const losers = round.matches.flatMap((match) => (match.loser ? [match.loser] : []));

    if (round.matches.length === 1) {
      const { winner } = round.matches[0];
      placements.push(...(winner ? [{ participant: winner, place: 1 }] : []));
    }

    if (round.matches.length === 2 && thirdPlace?.winner && thirdPlace.loser) {
      placements.push({ participant: thirdPlace.winner, place: 3 }, { participant: thirdPlace.loser, place: 4 });
    } else {
      placements.push(...losers.map((participant) => ({ participant, place: round.matches.length + 1 })));
    }
  }

  if (tournament.settings.useGroupStage) {
    const groupRankings = Object.keys(tournament.groups ?? {}).map((groupId) =>
      getKnockoutStandings(tournament, groupId).map((standing) => standing.participant),
    );
    const largestGroup = Math.max(0, ...groupRankings.map((ranking) => ranking.length));

    for (let rank = tournament.settings.qualifiersPerGroup; rank < largestGroup; rank += 1) {
      const place = placements.length + 1;
      groupRankings.forEach((ranking) => {
        if (ranking[rank]) {
          placements.push({ participant: ranking[rank], place });
        }
      });
    }
  }

  return placements;
};

const refreshPlacements = (tournament: KnockoutTournament): KnockoutTournament =>
  isKnockoutComplete(tournament)
    ? { ...tournament, placements: calculatePlacements(tournament), status: TournamentStatus.COMPLETED }
    : { ...tournament, placements: [], status: TournamentStatus.RUNNING };

const areGroupMatchesComplete = (tournament: KnockoutTournament): boolean =>
  tournament.rounds
    .flatMap((round) => round.matches)
    .filter((match) => match.phase === 'group')
    .every((match) => match.status === MatchStatus.COMPLETED);

const ensureValidGroupSettings = (participantsCount: number, groupCount: number, qualifiersPerGroup: number): void => {
  if (groupCount < 2) {
    throw new Error('A group stage needs at least 2 groups.');
  }

  if (participantsCount < groupCount * 2) {
    throw new Error('A group stage needs at least 2 participants per group.');
  }

  if (qualifiersPerGroup < 1) {
    throw new Error('At least one participant per group must qualify.');
  }

  const smallestGroup = Math.floor(participantsCount / groupCount);

  if (qualifiersPerGroup > smallestGroup) {
    throw new Error(`At most ${smallestGroup} participants per group can qualify, because that is the smallest group.`);
  }
};

const getQualifiers = (tournament: KnockoutTournament): string[] =>
  Object.keys(tournament.groups ?? {}).flatMap((groupId) =>
    getKnockoutStandings(tournament, groupId)
      .slice(0, tournament.settings.qualifiersPerGroup)
      .map((standing) => standing.participant),
  );

/** Drops the knockout stage when a group correction changes who qualified or how the qualifiers are seeded. */
const dropOutdatedKnockoutStage = (tournament: KnockoutTournament): KnockoutTournament => {
  if (!tournament.knockoutStarted) {
    return tournament;
  }

  const seeded = getFirstKnockoutRoundParticipants(tournament);
  const qualifiers = getQualifiers(tournament);
  const isUnchanged =
    seeded.length === qualifiers.length && seeded.every((participant, index) => participant === qualifiers[index]);

  return isUnchanged
    ? tournament
    : { ...tournament, rounds: tournament.rounds.filter((round) => round.phase === 'group'), knockoutStarted: false };
};

export const createKnockoutTournament = (input: CreateKnockoutTournamentInput): KnockoutTournament => {
  const participants = ensureValidParticipants(input.participants);
  const useGroupStage = input.useGroupStage ?? false;
  const groupCount = input.groupCount ?? 2;
  const qualifiersPerGroup = input.qualifiersPerGroup ?? 1;

  if (useGroupStage) {
    ensureValidGroupSettings(participants.length, groupCount, qualifiersPerGroup);
  }

  return {
    name: input.name,
    participants,
    type: TournamentTypes.KNOCKOUT,
    status: TournamentStatus.DRAFT,
    rounds: [],
    standings: participants.map(createEmptyStanding),
    placements: [],
    settings: {
      useGroupStage,
      groupCount,
      qualifiersPerGroup,
      thirdPlaceMatch: input.thirdPlaceMatch ?? false,
      scoring: input.scoring ?? defaultScoring,
    },
    groups: {},
    knockoutStarted: false,
  };
};

export const startKnockoutTournament = (tournament: KnockoutTournament): KnockoutTournament => {
  ensureValidParticipants(tournament.participants);

  if (tournament.settings.useGroupStage) {
    ensureValidGroupSettings(
      tournament.participants.length,
      tournament.settings.groupCount,
      tournament.settings.qualifiersPerGroup,
    );

    const groups = buildGroups(tournament.participants, tournament.settings.groupCount);

    return {
      ...tournament,
      status: TournamentStatus.RUNNING,
      rounds: createGroupRounds(groups),
      standings: tournament.participants.map(createEmptyStanding),
      groups,
      knockoutStarted: false,
    };
  }

  const knockout = buildKnockoutRounds(tournament.participants, tournament.settings.thirdPlaceMatch);

  return refreshPlacements({
    ...tournament,
    status: TournamentStatus.RUNNING,
    rounds: knockout.rounds,
    standings: knockout.standings,
    knockoutStarted: true,
  });
};

export const updateKnockoutMatchResult = (
  tournament: KnockoutTournament,
  matchId: string,
  scoreA: number,
  scoreB: number,
): KnockoutTournament => {
  const match = getAllMatches(tournament.rounds).find((candidate) => candidate.id === matchId);

  if (!match) {
    throw new Error('Match not found.');
  }

  const completedMatch = completeMatch(match, { scoreA, scoreB }, { allowDraw: match.phase === 'group' });
  const rounds = tournament.rounds.map((round) => ({
    ...round,
    matches: round.matches.map((candidate) => (candidate.id === matchId ? completedMatch : candidate)),
  }));

  if (completedMatch.phase !== 'group') {
    return refreshPlacements({ ...tournament, rounds: propagateParticipants(rounds) });
  }

  const nextTournament = dropOutdatedKnockoutStage({ ...tournament, rounds });

  return refreshPlacements({ ...nextTournament, standings: calculateAllGroupStandings(nextTournament) });
};

/** Older versions could store a third place match nobody can reach and outdated matches after corrections. */
export const repairKnockoutTournament = (tournament: KnockoutTournament): KnockoutTournament => {
  if (tournament.status !== TournamentStatus.RUNNING) {
    return tournament;
  }

  const participantsCount = getFirstKnockoutRoundParticipants(tournament).length;
  const rounds = tournament.rounds.filter((round) => round.phase !== 'third-place' || participantsCount >= 4);

  return refreshPlacements({ ...tournament, rounds: propagateParticipants(rounds) });
};

export const getKnockoutStandings = (tournament: KnockoutTournament, groupId?: string): Standing[] => {
  if (!groupId || !tournament.groups) {
    return tournament.settings.useGroupStage ? calculateAllGroupStandings(tournament) : tournament.standings;
  }

  const participants = tournament.groups[groupId] ?? [];

  return calculateStandings(
    participants,
    getAllMatches(tournament.rounds).filter((match) => match.groupId === groupId),
    tournament.settings.scoring,
    groupId,
  );
};

export const startKnockoutFromGroups = (tournament: KnockoutTournament): KnockoutTournament => {
  if (!tournament.settings.useGroupStage || !tournament.groups) {
    return startKnockoutTournament(tournament);
  }

  if (!areGroupMatchesComplete(tournament)) {
    throw new Error('All group matches must be completed before starting the knockout stage.');
  }

  const qualifiers = getQualifiers(tournament);
  const knockout = buildKnockoutRounds(qualifiers, tournament.settings.thirdPlaceMatch);
  const groupRounds = tournament.rounds.filter((round) => round.phase === 'group');

  return refreshPlacements({
    ...tournament,
    status: TournamentStatus.RUNNING,
    rounds: [...groupRounds, ...knockout.rounds],
    standings: knockout.standings,
    knockoutStarted: true,
  });
};

export const isKnockoutComplete = (tournament: KnockoutTournament): boolean => {
  const thirdPlace = getThirdPlaceMatch(tournament);

  return (
    getFinalMatch(tournament)?.status === MatchStatus.COMPLETED &&
    (!thirdPlace || thirdPlace.status === MatchStatus.COMPLETED)
  );
};
