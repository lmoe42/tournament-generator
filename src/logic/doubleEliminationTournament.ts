import { completeMatch } from 'logic/tournamentCore';
import {
  DoubleEliminationTournament,
  Match,
  MatchStatus,
  Round,
  Standing,
  TournamentPhase,
  TournamentStatus,
  TournamentTypes,
} from 'types';

type CreateDoubleEliminationTournamentInput = {
  name: string;
  participants: string[];
  bracketReset?: boolean;
};

/** A name, null when the slot stays empty for good (bye), undefined while the participant is still unknown. */
export type Slot = string | null | undefined;
type Slots = [Slot, Slot];

const WIN_POINTS = 3;

const nextPowerOfTwo = (value: number): number => {
  let size = 1;

  while (size < value) {
    size *= 2;
  }

  return size;
};

const createRound = (id: string, name: string, roundNumber: number, phase: TournamentPhase): Round => ({
  id,
  name,
  roundNumber,
  phase,
  matches: [],
});

const createEmptyMatch = (id: string, roundId: string, roundNumber: number, phase: TournamentPhase): Match => ({
  id,
  roundId,
  roundNumber,
  phase,
  status: MatchStatus.OPEN,
});

const getAllMatches = (tournament: DoubleEliminationTournament): Match[] =>
  tournament.rounds.flatMap((round) => round.matches);

const getGrandFinalRounds = (tournament: DoubleEliminationTournament): Round[] =>
  tournament.rounds.filter((round) => round.phase === 'grand-final');

const winnerMatchId = (roundNumber: number, matchIndex: number): string => `de-wb-r${roundNumber}-m${matchIndex + 1}`;
const loserMatchId = (roundNumber: number, matchIndex: number): string => `de-lb-r${roundNumber}-m${matchIndex + 1}`;

/** Seeds the first winner bracket round: real matches first, then one bye per missing participant. */
const createFirstRoundSlots = (participants: string[], bracketSize: number): Slots[] => {
  const matchCount = bracketSize / 2;
  const realMatchCount = participants.length - matchCount;

  return Array.from({ length: matchCount }, (_, matchIndex) =>
    matchIndex < realMatchCount
      ? [participants[matchIndex * 2], participants[matchIndex * 2 + 1]]
      : [participants[realMatchCount + matchIndex], null],
  );
};

/** Fills a match from its slots. A known result only survives while the match still has the same participants. */
export const resolveMatch = (emptyMatch: Match, [slotA, slotB]: Slots, previousMatch: Match | undefined): Match => {
  if (slotA === null || slotB === null) {
    const participant = slotA ?? slotB ?? undefined;

    return { ...emptyMatch, participantA: participant, winner: participant, status: MatchStatus.BYE };
  }

  const match = { ...emptyMatch, participantA: slotA, participantB: slotB };
  const keepsResult =
    slotA !== undefined &&
    slotB !== undefined &&
    previousMatch?.status === MatchStatus.COMPLETED &&
    previousMatch.participantA === slotA &&
    previousMatch.participantB === slotB &&
    previousMatch.result !== undefined;

  return keepsResult && previousMatch.result ? completeMatch(match, previousMatch.result, { allowDraw: false }) : match;
};

/**
 * Derives the whole bracket from the seeding and the entered results. A result only survives while its match still
 * has the same participants, so corrections and byes can never leave later matches in a stale state.
 */
const buildRounds = (participants: string[], previousMatches: Match[], bracketReset: boolean): Round[] => {
  const bracketSize = nextPowerOfTwo(participants.length);
  const winnerRoundCount = Math.log2(bracketSize);
  const loserRoundCount = Math.max(0, 2 * (winnerRoundCount - 1));
  const previousById = new Map(previousMatches.map((match) => [match.id, match]));
  const slotsById = new Map<string, Slots>();
  const rounds: Round[] = [];

  const setSlot = (matchId: string, slotIndex: 0 | 1, participant: Slot) => {
    const slots: Slots = slotsById.get(matchId) ?? [undefined, undefined];
    slots[slotIndex] = participant;
    slotsById.set(matchId, slots);
  };

  const addMatch = (round: Round, matchId: string): Match => {
    const match = resolveMatch(
      createEmptyMatch(matchId, round.id, round.roundNumber, round.phase),
      slotsById.get(matchId) ?? [undefined, undefined],
      previousById.get(matchId),
    );
    round.matches.push(match);
    return match;
  };

  createFirstRoundSlots(participants, bracketSize).forEach((slots, matchIndex) =>
    slotsById.set(winnerMatchId(1, matchIndex), slots),
  );

  let winnerFinal: Match | undefined;

  for (let roundNumber = 1; roundNumber <= winnerRoundCount; roundNumber += 1) {
    const round = createRound(
      `de-wb-r${roundNumber}`,
      `Winner Bracket Runde ${roundNumber}`,
      roundNumber,
      'winner-bracket',
    );

    for (let matchIndex = 0; matchIndex < bracketSize / 2 ** roundNumber; matchIndex += 1) {
      const match = addMatch(round, winnerMatchId(roundNumber, matchIndex));
      const halfIndex = Math.floor(matchIndex / 2);
      const halfSlot = matchIndex % 2 === 0 ? 0 : 1;
      const loser = match.status === MatchStatus.BYE ? null : match.loser;

      if (roundNumber < winnerRoundCount) {
        setSlot(winnerMatchId(roundNumber + 1, halfIndex), halfSlot, match.winner);
      } else {
        winnerFinal = match;
      }

      if (loserRoundCount > 0) {
        if (roundNumber === 1) {
          setSlot(loserMatchId(1, halfIndex), halfSlot, loser);
        } else {
          setSlot(loserMatchId(2 * (roundNumber - 1), matchIndex), 1, loser);
        }
      }
    }

    rounds.push(round);
  }

  let loserFinal: Match | undefined;

  for (let roundNumber = 1; roundNumber <= loserRoundCount; roundNumber += 1) {
    const round = createRound(
      `de-lb-r${roundNumber}`,
      `Loser Bracket Runde ${roundNumber}`,
      roundNumber,
      'loser-bracket',
    );
    const matchCount = bracketSize / 2 ** (Math.ceil(roundNumber / 2) + 1);

    for (let matchIndex = 0; matchIndex < matchCount; matchIndex += 1) {
      const matchId = loserMatchId(roundNumber, matchIndex);
      const slots = slotsById.get(matchId);
      // Two winner bracket byes feed nobody into this match, so it does not exist.
      const isEmpty = slots?.[0] === null && slots[1] === null;
      const match = isEmpty ? undefined : addMatch(round, matchId);
      const winner = isEmpty ? null : match?.winner;

      if (roundNumber === loserRoundCount) {
        loserFinal = match;
      } else if (roundNumber % 2 === 1) {
        setSlot(loserMatchId(roundNumber + 1, matchIndex), 0, winner);
      } else {
        setSlot(loserMatchId(roundNumber + 1, Math.floor(matchIndex / 2)), matchIndex % 2 === 0 ? 0 : 1, winner);
      }
    }

    rounds.push(round);
  }

  const winnerBracketWinner = winnerFinal?.winner;
  const loserBracketWinner = loserRoundCount === 0 ? winnerFinal?.loser : loserFinal?.winner;

  if (!winnerBracketWinner || !loserBracketWinner) {
    return rounds;
  }

  const addGrandFinal = (roundNumber: number, name: string): Match => {
    const round = createRound(`de-gf-r${roundNumber}`, name, roundNumber, 'grand-final');
    const matchId = `de-gf-r${roundNumber}-m1`;
    slotsById.set(matchId, [winnerBracketWinner, loserBracketWinner]);
    rounds.push(round);
    return addMatch(round, matchId);
  };

  const grandFinal = addGrandFinal(1, 'Grand Final');

  if (bracketReset && grandFinal.winner === loserBracketWinner) {
    addGrandFinal(2, 'Bracket Reset Final');
  }

  return rounds;
};

/** Recomputes rounds, losses, eliminations, standings and status from the seeding and the given results. */
const deriveTournament = (
  tournament: DoubleEliminationTournament,
  previousMatches: Match[],
): DoubleEliminationTournament => {
  const rounds = buildRounds(tournament.participants, previousMatches, tournament.settings.bracketReset);
  const losses: Record<string, number> = Object.fromEntries(
    tournament.participants.map((participant) => [participant, 0]),
  );
  const eliminated: string[] = [];

  for (const round of rounds) {
    const eliminatedInRound: string[] = [];

    for (const { loser } of round.matches) {
      if (loser) {
        losses[loser] += 1;

        if (losses[loser] >= 2) {
          eliminatedInRound.push(loser);
        }
      }
    }

    // Within a round the order in which the results were entered decides, so keep the known order.
    const entryIndex = (participant: string): number => {
      const index = tournament.eliminated.indexOf(participant);
      return index === -1 ? Number.MAX_SAFE_INTEGER : index;
    };
    eliminated.push(...eliminatedInRound.sort((a, b) => entryIndex(a) - entryIndex(b)));
  }

  const nextTournament = { ...tournament, rounds, losses, eliminated };

  return {
    ...nextTournament,
    status: isDoubleEliminationComplete(nextTournament) ? TournamentStatus.COMPLETED : TournamentStatus.RUNNING,
    standings: getDoubleEliminationStandings(nextTournament),
  };
};

const ensureEnoughParticipants = (participants: string[]): void => {
  if (participants.length < 2) {
    throw new Error('A double elimination tournament needs at least two participants.');
  }
};

export const createDoubleEliminationTournament = ({
  name,
  participants,
  bracketReset = true,
}: CreateDoubleEliminationTournamentInput): DoubleEliminationTournament => {
  ensureEnoughParticipants(participants);

  return {
    name,
    participants,
    type: TournamentTypes.DOUBLE_ELIMINATION,
    status: TournamentStatus.DRAFT,
    rounds: [],
    standings: [],
    placements: [],
    settings: {
      bracketReset,
    },
    losses: Object.fromEntries(participants.map((participant) => [participant, 0])),
    eliminated: [],
  };
};

export const startDoubleEliminationTournament = (
  tournament: DoubleEliminationTournament,
): DoubleEliminationTournament => {
  ensureEnoughParticipants(tournament.participants);

  return deriveTournament({ ...tournament, placements: [], eliminated: [] }, []);
};

/** Older versions could store running tournaments that never finish because of loser bracket byes. */
export const repairDoubleEliminationTournament = (
  tournament: DoubleEliminationTournament,
): DoubleEliminationTournament =>
  tournament.status === TournamentStatus.RUNNING ? deriveTournament(tournament, getAllMatches(tournament)) : tournament;

export const updateDoubleEliminationMatchResult = (
  tournament: DoubleEliminationTournament,
  matchId: string,
  scoreA: number,
  scoreB: number,
): DoubleEliminationTournament => {
  const matches = getAllMatches(tournament);
  const match = matches.find((candidate) => candidate.id === matchId);

  if (!match) {
    throw new Error(`Unknown match: ${matchId}`);
  }

  const completedMatch = completeMatch(match, { scoreA, scoreB }, { allowDraw: false });

  return deriveTournament(
    tournament,
    matches.map((candidate) => (candidate.id === matchId ? completedMatch : candidate)),
  );
};

export const isDoubleEliminationComplete = (tournament: DoubleEliminationTournament): boolean => {
  const grandFinals = getGrandFinalRounds(tournament).flatMap((round) => round.matches);

  if (grandFinals.length === 0) {
    return false;
  }

  const resetFinal = grandFinals.find((match) => match.roundNumber === 2);
  const firstFinal = grandFinals.find((match) => match.roundNumber === 1);

  if (resetFinal) {
    return resetFinal.status === MatchStatus.COMPLETED;
  }

  return firstFinal ? firstFinal.status === MatchStatus.COMPLETED : false;
};

export const getDoubleEliminationStandings = (tournament: DoubleEliminationTournament): Standing[] => {
  const standingsByParticipant = new Map<string, Standing>();

  for (const participant of tournament.participants) {
    standingsByParticipant.set(participant, {
      participant,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      points: 0,
      scoreFor: 0,
      scoreAgainst: 0,
      scoreDiff: 0,
      lossesCount: tournament.losses[participant] ?? 0,
    });
  }

  for (const match of getAllMatches(tournament)) {
    if (match.status !== MatchStatus.COMPLETED || !match.participantA || !match.participantB || !match.result) {
      continue;
    }

    const standingA = standingsByParticipant.get(match.participantA);
    const standingB = standingsByParticipant.get(match.participantB);

    if (!standingA || !standingB) {
      continue;
    }

    standingA.played += 1;
    standingB.played += 1;
    standingA.scoreFor += match.result.scoreA;
    standingA.scoreAgainst += match.result.scoreB;
    standingB.scoreFor += match.result.scoreB;
    standingB.scoreAgainst += match.result.scoreA;

    if (match.winner === match.participantA) {
      standingA.wins += 1;
      standingB.losses += 1;
      standingA.points += WIN_POINTS;
    } else if (match.winner === match.participantB) {
      standingB.wins += 1;
      standingA.losses += 1;
      standingB.points += WIN_POINTS;
    }
  }

  const finalMatch = getGrandFinalRounds(tournament)
    .flatMap((round) => round.matches)
    .filter((match) => match.status === MatchStatus.COMPLETED)
    .at(-1);

  if (finalMatch?.winner) {
    const runnerUp = finalMatch.loser;
    const winnerStanding = standingsByParticipant.get(finalMatch.winner);

    if (winnerStanding) {
      winnerStanding.place = 1;
    }

    if (runnerUp) {
      const runnerUpStanding = standingsByParticipant.get(runnerUp);

      if (runnerUpStanding) {
        runnerUpStanding.place = 2;
      }
    }
  }

  tournament.eliminated.forEach((participant, index) => {
    const standing = standingsByParticipant.get(participant);

    if (standing && standing.place === undefined) {
      standing.place = tournament.participants.length - index;
    }
  });

  for (const standing of standingsByParticipant.values()) {
    standing.lossesCount = tournament.losses[standing.participant] ?? standing.losses;
    standing.scoreDiff = standing.scoreFor - standing.scoreAgainst;
  }

  return [...standingsByParticipant.values()].sort((a, b) => {
    if (a.place !== undefined && b.place !== undefined) {
      return a.place - b.place;
    }

    if (a.place !== undefined) {
      return -1;
    }

    if (b.place !== undefined) {
      return 1;
    }

    return (
      b.points - a.points ||
      (a.lossesCount ?? 0) - (b.lossesCount ?? 0) ||
      b.scoreDiff - a.scoreDiff ||
      a.participant.localeCompare(b.participant)
    );
  });
};
