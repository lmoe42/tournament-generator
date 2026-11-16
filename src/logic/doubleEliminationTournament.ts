import { completeMatch, createByeMatch } from 'logic/tournamentCore';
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

type TargetSlot = 'A' | 'B';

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

const getWinnerRounds = (tournament: DoubleEliminationTournament): Round[] =>
  tournament.rounds.filter((round) => round.phase === 'winner-bracket');

const getLoserRounds = (tournament: DoubleEliminationTournament): Round[] =>
  tournament.rounds.filter((round) => round.phase === 'loser-bracket');

const getGrandFinalRounds = (tournament: DoubleEliminationTournament): Round[] =>
  tournament.rounds.filter((round) => round.phase === 'grand-final');

const isPlayable = (match: Match): boolean =>
  match.status === MatchStatus.OPEN && Boolean(match.participantA) && Boolean(match.participantB);

const updateMatch = (
  tournament: DoubleEliminationTournament,
  matchId: string,
  updater: (match: Match) => Match,
): DoubleEliminationTournament => ({
  ...tournament,
  rounds: tournament.rounds.map((round) => ({
    ...round,
    matches: round.matches.map((match) => (match.id === matchId ? updater(match) : match)),
  })),
});

const setParticipantInMatch = (
  tournament: DoubleEliminationTournament,
  matchId: string | undefined,
  slot: TargetSlot,
  participant: string | undefined,
): DoubleEliminationTournament => {
  if (!matchId || !participant || (tournament.losses[participant] ?? 0) >= 2) {
    return tournament;
  }

  return updateMatch(tournament, matchId, (match) => {
    if (match.status !== MatchStatus.OPEN && match.status !== MatchStatus.BYE) {
      return match;
    }

    const participantA = slot === 'A' ? participant : match.participantA;
    const participantB = slot === 'B' ? participant : match.participantB;

    return {
      ...match,
      participantA,
      participantB,
      status: match.status === MatchStatus.BYE ? MatchStatus.OPEN : match.status,
    };
  });
};

const getWinnerTarget = (
  tournament: DoubleEliminationTournament,
  match: Match,
): { matchId?: string; slot: TargetSlot } => {
  const winnerRounds = getWinnerRounds(tournament);
  const roundIndex = match.roundNumber - 1;
  const currentRound = winnerRounds[roundIndex];
  const nextRound = winnerRounds[roundIndex + 1];
  const matchIndex = currentRound?.matches.findIndex((candidate) => candidate.id === match.id) ?? -1;

  if (!nextRound || matchIndex < 0) {
    return { slot: 'A' };
  }

  return {
    matchId: nextRound.matches[Math.floor(matchIndex / 2)]?.id,
    slot: matchIndex % 2 === 0 ? 'A' : 'B',
  };
};

const getLoserDropTarget = (
  tournament: DoubleEliminationTournament,
  match: Match,
): { matchId?: string; slot: TargetSlot } => {
  const loserRounds = getLoserRounds(tournament);
  const winnerRounds = getWinnerRounds(tournament);
  const currentWinnerRound = winnerRounds[match.roundNumber - 1];
  const matchIndex = currentWinnerRound?.matches.findIndex((candidate) => candidate.id === match.id) ?? -1;

  if (loserRounds.length === 0 || matchIndex < 0) {
    return { slot: 'B' };
  }

  if (match.roundNumber === 1) {
    return {
      matchId: loserRounds[0]?.matches[Math.floor(matchIndex / 2)]?.id,
      slot: matchIndex % 2 === 0 ? 'A' : 'B',
    };
  }

  const loserRound = loserRounds[2 * (match.roundNumber - 1) - 1];

  return {
    matchId: loserRound?.matches[matchIndex]?.id ?? loserRound?.matches[0]?.id,
    slot: 'B',
  };
};

const getLoserWinnerTarget = (
  tournament: DoubleEliminationTournament,
  match: Match,
): { matchId?: string; slot: TargetSlot } => {
  const loserRounds = getLoserRounds(tournament);
  const currentRoundIndex = match.roundNumber - 1;
  const nextRound = loserRounds[currentRoundIndex + 1];
  const currentRound = loserRounds[currentRoundIndex];
  const matchIndex = currentRound?.matches.findIndex((candidate) => candidate.id === match.id) ?? -1;

  if (!nextRound || matchIndex < 0) {
    return { slot: 'B' };
  }

  if (match.roundNumber % 2 === 1) {
    return {
      matchId: nextRound.matches[matchIndex]?.id ?? nextRound.matches[0]?.id,
      slot: 'A',
    };
  }

  return {
    matchId: nextRound.matches[Math.floor(matchIndex / 2)]?.id,
    slot: matchIndex % 2 === 0 ? 'A' : 'B',
  };
};

const addLoss = (
  tournament: DoubleEliminationTournament,
  participant: string | undefined,
): DoubleEliminationTournament => {
  if (!participant) {
    return tournament;
  }

  const lossesCount = (tournament.losses[participant] ?? 0) + 1;
  const alreadyEliminated = tournament.eliminated.includes(participant);

  return {
    ...tournament,
    losses: {
      ...tournament.losses,
      [participant]: lossesCount,
    },
    eliminated:
      lossesCount >= 2 && !alreadyEliminated ? [...tournament.eliminated, participant] : tournament.eliminated,
  };
};

const findFinalists = (
  tournament: DoubleEliminationTournament,
): { winnerBracketWinner?: string; loserBracketWinner?: string } => {
  const winnerFinal = getWinnerRounds(tournament).at(-1)?.matches[0];
  const loserRounds = getLoserRounds(tournament);
  const loserFinal = loserRounds.at(-1)?.matches[0];

  return {
    winnerBracketWinner: winnerFinal?.status === MatchStatus.COMPLETED ? winnerFinal.winner : undefined,
    loserBracketWinner:
      loserRounds.length === 0
        ? winnerFinal?.status === MatchStatus.COMPLETED
          ? winnerFinal.loser
          : undefined
        : loserFinal?.status === MatchStatus.COMPLETED
        ? loserFinal.winner
        : undefined,
  };
};

const addGrandFinalRound = (
  tournament: DoubleEliminationTournament,
  roundNumber: number,
  participantA: string,
  participantB: string,
): DoubleEliminationTournament => {
  if (
    getGrandFinalRounds(tournament).some((round) =>
      round.matches.some((match) => match.roundNumber === roundNumber && match.status === MatchStatus.OPEN),
    )
  ) {
    return tournament;
  }

  const round = createRound(
    `de-gf-r${roundNumber}`,
    roundNumber === 1 ? 'Grand Final' : 'Bracket Reset Final',
    roundNumber,
    'grand-final',
  );

  return {
    ...tournament,
    rounds: [
      ...tournament.rounds,
      {
        ...round,
        matches: [
          {
            ...createEmptyMatch(`de-gf-r${roundNumber}-m1`, round.id, roundNumber, 'grand-final'),
            participantA,
            participantB,
          },
        ],
      },
    ],
  };
};

const maybeCreateGrandFinal = (tournament: DoubleEliminationTournament): DoubleEliminationTournament => {
  if (getGrandFinalRounds(tournament).length > 0) {
    return tournament;
  }

  const { winnerBracketWinner, loserBracketWinner } = findFinalists(tournament);

  if (!winnerBracketWinner || !loserBracketWinner) {
    return tournament;
  }

  return addGrandFinalRound(tournament, 1, winnerBracketWinner, loserBracketWinner);
};

const updateStatusAndStandings = (tournament: DoubleEliminationTournament): DoubleEliminationTournament => ({
  ...tournament,
  status: isDoubleEliminationComplete(tournament) ? TournamentStatus.COMPLETED : tournament.status,
  standings: getDoubleEliminationStandings(tournament),
});

const propagateCompletedMatch = (
  tournament: DoubleEliminationTournament,
  match: Match,
  previousMatch?: Match,
): DoubleEliminationTournament => {
  if (!match.winner) {
    return tournament;
  }

  if (match.status !== MatchStatus.BYE && previousMatch?.status !== MatchStatus.COMPLETED) {
    tournament = addLoss(tournament, match.loser);
  }

  if (match.phase === 'winner-bracket') {
    const winnerRounds = getWinnerRounds(tournament);
    const isWinnerFinal = match.roundNumber === winnerRounds.length;

    if (!isWinnerFinal) {
      const target = getWinnerTarget(tournament, match);
      tournament = setParticipantInMatch(tournament, target.matchId, target.slot, match.winner);
    }

    if (match.loser && (tournament.losses[match.loser] ?? 0) < 2) {
      const loserRounds = getLoserRounds(tournament);

      if (loserRounds.length === 0 && isWinnerFinal) {
        tournament = maybeCreateGrandFinal(tournament);
      } else {
        const target = getLoserDropTarget(tournament, match);
        tournament = setParticipantInMatch(tournament, target.matchId, target.slot, match.loser);
      }
    }

    return maybeCreateGrandFinal(tournament);
  }

  if (match.phase === 'loser-bracket') {
    const loserRounds = getLoserRounds(tournament);
    const isLoserFinal = match.roundNumber === loserRounds.length;

    if (!isLoserFinal && (tournament.losses[match.winner] ?? 0) < 2) {
      const target = getLoserWinnerTarget(tournament, match);
      tournament = setParticipantInMatch(tournament, target.matchId, target.slot, match.winner);
    }

    return maybeCreateGrandFinal(tournament);
  }

  if (match.phase === 'grand-final') {
    const grandFinalRounds = getGrandFinalRounds(tournament);
    const resetAlreadyExists = grandFinalRounds.some((round) => round.roundNumber === 2);

    if (match.roundNumber === 1 && tournament.settings.bracketReset && !resetAlreadyExists) {
      const { winnerBracketWinner, loserBracketWinner } = findFinalists(tournament);

      if (winnerBracketWinner && loserBracketWinner && match.winner === loserBracketWinner) {
        return addGrandFinalRound(tournament, 2, winnerBracketWinner, loserBracketWinner);
      }
    }
  }

  return tournament;
};

const propagateByes = (tournament: DoubleEliminationTournament): DoubleEliminationTournament => {
  let nextTournament = tournament;
  let changed = true;

  while (changed) {
    changed = false;

    for (const match of getAllMatches(nextTournament)) {
      if (match.status !== MatchStatus.BYE || !match.winner) {
        continue;
      }

      const target = getWinnerTarget(nextTournament, match);
      const targetMatch = getAllMatches(nextTournament).find((candidate) => candidate.id === target.matchId);
      const existingParticipant = target.slot === 'A' ? targetMatch?.participantA : targetMatch?.participantB;

      if (target.matchId && existingParticipant !== match.winner) {
        nextTournament = propagateCompletedMatch(nextTournament, match);
        changed = true;
      }
    }
  }

  return nextTournament;
};

const createWinnerBracketRounds = (participants: string[], bracketSize: number): Round[] => {
  const winnerRoundCount = Math.log2(bracketSize);
  const firstRoundMatchCount = bracketSize / 2;
  const byeCount = bracketSize - participants.length;
  const realFirstRoundMatchCount = firstRoundMatchCount - byeCount;
  const rounds: Round[] = [];
  let participantIndex = 0;

  for (let roundNumber = 1; roundNumber <= winnerRoundCount; roundNumber += 1) {
    const round = createRound(
      `de-wb-r${roundNumber}`,
      `Winner Bracket Runde ${roundNumber}`,
      roundNumber,
      'winner-bracket',
    );
    const matchesCount = bracketSize / 2 ** roundNumber;

    for (let matchIndex = 0; matchIndex < matchesCount; matchIndex += 1) {
      const matchId = `de-wb-r${roundNumber}-m${matchIndex + 1}`;

      if (roundNumber === 1 && matchIndex < realFirstRoundMatchCount) {
        round.matches.push({
          ...createEmptyMatch(matchId, round.id, roundNumber, 'winner-bracket'),
          participantA: participants[participantIndex],
          participantB: participants[participantIndex + 1],
        });
        participantIndex += 2;
      } else if (roundNumber === 1) {
        const participant = participants[participantIndex];
        round.matches.push(createByeMatch(matchId, round.id, roundNumber, 'winner-bracket', participant));
        participantIndex += 1;
      } else {
        round.matches.push(createEmptyMatch(matchId, round.id, roundNumber, 'winner-bracket'));
      }
    }

    rounds.push(round);
  }

  return rounds;
};

const createLoserBracketRounds = (winnerRoundCount: number, bracketSize: number): Round[] => {
  const loserRoundCount = Math.max(0, 2 * (winnerRoundCount - 1));
  const rounds: Round[] = [];

  for (let roundNumber = 1; roundNumber <= loserRoundCount; roundNumber += 1) {
    const round = createRound(
      `de-lb-r${roundNumber}`,
      `Loser Bracket Runde ${roundNumber}`,
      roundNumber,
      'loser-bracket',
    );
    const matchesCount =
      roundNumber % 2 === 1
        ? bracketSize / 2 ** (Math.floor(roundNumber / 2) + 2)
        : bracketSize / 2 ** (roundNumber / 2 + 1);

    for (let matchIndex = 0; matchIndex < Math.max(1, matchesCount); matchIndex += 1) {
      round.matches.push(
        createEmptyMatch(`de-lb-r${roundNumber}-m${matchIndex + 1}`, round.id, roundNumber, 'loser-bracket'),
      );
    }

    rounds.push(round);
  }

  return rounds;
};

export const createDoubleEliminationTournament = ({
  name,
  participants,
  bracketReset = true,
}: CreateDoubleEliminationTournamentInput): DoubleEliminationTournament => {
  if (participants.length < 2) {
    throw new Error('A double elimination tournament needs at least two participants.');
  }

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
  const bracketSize = nextPowerOfTwo(tournament.participants.length);
  const winnerRoundCount = Math.log2(bracketSize);
  const rounds = [
    ...createWinnerBracketRounds(tournament.participants, bracketSize),
    ...createLoserBracketRounds(winnerRoundCount, bracketSize),
  ];

  return updateStatusAndStandings(
    propagateByes({
      ...tournament,
      status: TournamentStatus.RUNNING,
      rounds,
      standings: [],
      placements: [],
      losses: Object.fromEntries(
        tournament.participants.map((participant) => [participant, tournament.losses[participant] ?? 0]),
      ),
      eliminated: tournament.eliminated.filter((participant) => tournament.participants.includes(participant)),
    }),
  );
};

export const updateDoubleEliminationMatchResult = (
  tournament: DoubleEliminationTournament,
  matchId: string,
  scoreA: number,
  scoreB: number,
): DoubleEliminationTournament => {
  const match = getAllMatches(tournament).find((candidate) => candidate.id === matchId);

  if (!match) {
    throw new Error(`Unknown match: ${matchId}`);
  }

  if (!isPlayable(match)) {
    throw new Error('A double elimination match needs two active participants before a result can be entered.');
  }

  const participantA = match.participantA;
  const participantB = match.participantB;

  if (!participantA || !participantB) {
    throw new Error('A double elimination match needs two active participants before a result can be entered.');
  }

  if ((tournament.losses[participantA] ?? 0) >= 2 || (tournament.losses[participantB] ?? 0) >= 2) {
    throw new Error('Eliminated participants cannot be assigned to another match.');
  }

  const completedMatch = completeMatch(match, { scoreA, scoreB }, { allowDraw: false });
  let nextTournament = updateMatch(tournament, matchId, () => completedMatch);
  nextTournament = propagateCompletedMatch(nextTournament, completedMatch, match);

  return updateStatusAndStandings(nextTournament);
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
