import {
  ChristmasDuel,
  ChristmasMatchKind,
  ChristmasMatchResult,
  ChristmasPot,
  ChristmasRound,
  ChristmasSetScore,
  ChristmasStanding,
  ChristmasTeam,
  ChristmasTournament,
  Placement,
  TournamentStatus,
  TournamentTypes,
} from 'types';

type Random = () => number;

/** A round is addressed by its phase and round number; a knockout number covers final and third-place duel. */
export type ChristmasPhase = 'preliminary' | 'knockout';

type CreateChristmasTournamentInput = {
  name: string;
  participants: string[];
  thirdPlaceMatch?: boolean;
};

export const CHRISTMAS_KNOCKOUT_SIZES = [2, 4, 8, 16];
export const CHRISTMAS_MATCH_KINDS: ChristmasMatchKind[] = ['A', 'B', 'team'];

const MIN_POT_SIZE = 4;
const PRELIMINARY_ROUNDS = 3;
const PREFERRED_KNOCKOUT_SIZE = 8;
const SETS_TO_WIN = 3;
const WIN_POINTS = 4;
const BYE_POINTS = 5;

// Search limits are counts, not time limits, so that a fixed seed always yields the same draw.
const PRELIMINARY_ATTEMPTS_PER_BOUND = 60;
const PRELIMINARY_MAX_INDIRECT_BOUND = 6;
const PRELIMINARY_NODE_LIMIT = 4000;
const KNOCKOUT_STEP_LIMIT = 3_000_000;
const PRELIMINARY_REDRAW_STEP_LIMIT = 300_000;
const PRELIMINARY_REDRAW_BYE_ATTEMPTS = 12;

// ---------------------------------------------------------------------------------------------
// Creation and pots
// ---------------------------------------------------------------------------------------------

export const getChristmasKnockoutSizeOptions = (sizeA: number, sizeB: number): number[] =>
  CHRISTMAS_KNOCKOUT_SIZES.filter((size) => sizeA >= size && sizeB >= size);

export const getDefaultChristmasKnockoutSize = (sizeA: number, sizeB: number): number => {
  const options = getChristmasKnockoutSizeOptions(sizeA, sizeB);
  if (options.includes(PREFERRED_KNOCKOUT_SIZE)) {
    return PREFERRED_KNOCKOUT_SIZE;
  }
  return options.length > 0 ? options[options.length - 1] : CHRISTMAS_KNOCKOUT_SIZES[0];
};

export const createChristmasTournament = (input: CreateChristmasTournamentInput): ChristmasTournament => ({
  name: input.name,
  participants: [...input.participants],
  type: TournamentTypes.CHRISTMAS,
  status: TournamentStatus.DRAFT,
  settings: {
    thirdPlaceMatch: input.thirdPlaceMatch ?? false,
    knockoutSize: getDefaultChristmasKnockoutSize(0, 0),
    knockoutSizeChosen: false,
  },
  pots: { A: [], B: [] },
  preliminaryRounds: [],
  knockoutRounds: [],
  lots: {},
  placements: [],
});

/** Keeps the stored knockout size valid and following the preselection until the user picks one. */
const withKnockoutSizeForPots = (tournament: ChristmasTournament): ChristmasTournament => {
  const { A, B } = tournament.pots;
  const options = getChristmasKnockoutSizeOptions(A.length, B.length);
  const { knockoutSize, knockoutSizeChosen } = tournament.settings;

  if (knockoutSizeChosen && options.includes(knockoutSize)) {
    return tournament;
  }

  return {
    ...tournament,
    settings: { ...tournament.settings, knockoutSize: getDefaultChristmasKnockoutSize(A.length, B.length) },
  };
};

export const assignChristmasPlayer = (
  tournament: ChristmasTournament,
  player: string,
  pot: ChristmasPot | null,
): ChristmasTournament => {
  if (tournament.status !== TournamentStatus.DRAFT) {
    throw new Error('Die Töpfe können nach dem Start nicht mehr geändert werden.');
  }
  if (!tournament.participants.includes(player)) {
    throw new Error(`${player} nimmt nicht an diesem Turnier teil.`);
  }

  const potA = tournament.pots.A.filter((candidate) => candidate !== player);
  const potB = tournament.pots.B.filter((candidate) => candidate !== player);

  return withKnockoutSizeForPots({
    ...tournament,
    pots: {
      A: pot === 'A' ? [...potA, player] : potA,
      B: pot === 'B' ? [...potB, player] : potB,
    },
  });
};

export const setChristmasKnockoutSize = (tournament: ChristmasTournament, size: number): ChristmasTournament => {
  if (tournament.status !== TournamentStatus.DRAFT) {
    throw new Error('Die KO-Grösse kann nach dem Start nicht mehr geändert werden.');
  }
  const options = getChristmasKnockoutSizeOptions(tournament.pots.A.length, tournament.pots.B.length);
  if (!options.includes(size)) {
    throw new Error(`KO-Grösse ${size} ist für diese Töpfe nicht möglich.`);
  }

  return { ...tournament, settings: { ...tournament.settings, knockoutSize: size, knockoutSizeChosen: true } };
};

export const getUnassignedChristmasPlayers = (tournament: ChristmasTournament): string[] =>
  tournament.participants.filter(
    (player) => !tournament.pots.A.includes(player) && !tournament.pots.B.includes(player),
  );

/** Returns why the preliminary round cannot start yet, or undefined if the pots are valid. */
export const getChristmasPotError = (tournament: ChristmasTournament): string | undefined => {
  const unassigned = getUnassignedChristmasPlayers(tournament);
  if (unassigned.length > 0) {
    return `Noch nicht alle Spieler sind einem Topf zugeordnet (${unassigned.length} offen).`;
  }

  const { A, B } = tournament.pots;
  if (A.length < MIN_POT_SIZE || B.length < MIN_POT_SIZE) {
    return `Jeder Topf braucht mindestens ${MIN_POT_SIZE} Spieler (Topf A: ${A.length}, Topf B: ${B.length}).`;
  }

  if (Math.abs(A.length - B.length) > 1) {
    return `Die Topfgrössen dürfen sich höchstens um 1 unterscheiden (Topf A: ${A.length}, Topf B: ${B.length}).`;
  }

  return undefined;
};

// ---------------------------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------------------------

const shuffle = <T>(items: T[], random: Random): T[] => {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
};

const pairKey = (first: string, second: string): string =>
  first < second ? `${first}\u0000${second}` : `${second}\u0000${first}`;

/** Relations between players in played duels; team byes create no relation. */
type History = {
  partners: Set<string>;
  direct: Set<string>;
  indirect: Set<string>;
};

const emptyHistory = (): History => ({ partners: new Set(), direct: new Set(), indirect: new Set() });

const addDuelToHistory = (history: History, { team1, team2 }: Pick<ChristmasDuel, 'team1' | 'team2'>) => {
  history.partners.add(pairKey(team1.playerA, team1.playerB));
  history.partners.add(pairKey(team2.playerA, team2.playerB));
  history.direct.add(pairKey(team1.playerA, team2.playerA));
  history.direct.add(pairKey(team1.playerB, team2.playerB));
  history.indirect.add(pairKey(team1.playerA, team2.playerB));
  history.indirect.add(pairKey(team1.playerB, team2.playerA));
};

const historyOf = (duels: ChristmasDuel[]): History => {
  const history = emptyHistory();
  duels.forEach((duel) => addDuelToHistory(history, duel));
  return history;
};

const allDuels = (tournament: ChristmasTournament): ChristmasDuel[] => [
  ...tournament.preliminaryRounds.flatMap((round) => round.duels),
  ...tournament.knockoutRounds.flatMap((round) => round.duels),
];

/** Candidate duel: team1 = (a1, b1), team2 = (a2, b2). */
type DuelDraft = [a1: string, b1: string, a2: string, b2: string];

const toDuel = ([a1, b1, a2, b2]: DuelDraft, id: string): ChristmasDuel => ({
  id,
  team1: { playerA: a1, playerB: b1 },
  team2: { playerA: a2, playerB: b2 },
  results: {},
});

// ---------------------------------------------------------------------------------------------
// Preliminary draw
// ---------------------------------------------------------------------------------------------

/**
 * Depth-first search for one round: partner and direct-opponent repeats are forbidden, indirect
 * repeats may add up to `indirectBudget`. Returns undefined when no draw is found within the node limit.
 */
const drawPreliminaryDuels = (
  playersA: string[],
  playersB: string[],
  history: History,
  indirectBudget: number,
): { duels: DuelDraft[]; indirect: number } | undefined => {
  const usedA = new Set<string>();
  const usedB = new Set<string>();
  const duels: DuelDraft[] = [];
  let nodes = 0;
  let aborted = false;

  const search = (cost: number): number | undefined => {
    nodes += 1;
    if (nodes > PRELIMINARY_NODE_LIMIT) {
      aborted = true;
      return undefined;
    }

    const a1 = playersA.find((player) => !usedA.has(player));
    if (a1 === undefined) {
      return cost;
    }
    usedA.add(a1);

    for (const a2 of playersA) {
      if (usedA.has(a2) || history.direct.has(pairKey(a1, a2))) {
        continue;
      }
      usedA.add(a2);

      for (const b1 of playersB) {
        if (usedB.has(b1) || history.partners.has(pairKey(a1, b1))) {
          continue;
        }
        usedB.add(b1);

        const candidates = playersB
          .filter(
            (b2) => !usedB.has(b2) && !history.partners.has(pairKey(a2, b2)) && !history.direct.has(pairKey(b1, b2)),
          )
          .map((b2) => ({
            b2,
            cost: Number(history.indirect.has(pairKey(a1, b2))) + Number(history.indirect.has(pairKey(a2, b1))),
          }))
          .sort((left, right) => left.cost - right.cost);

        for (const candidate of candidates) {
          if (cost + candidate.cost > indirectBudget) {
            break;
          }
          usedB.add(candidate.b2);
          duels.push([a1, b1, a2, candidate.b2]);
          const total = search(cost + candidate.cost);
          if (total !== undefined) {
            return total;
          }
          duels.pop();
          usedB.delete(candidate.b2);
          if (aborted) {
            return undefined;
          }
        }

        usedB.delete(b1);
      }

      usedA.delete(a2);
    }

    usedA.delete(a1);
    return undefined;
  };

  const indirect = search(0);
  return indirect === undefined ? undefined : { duels, indirect };
};

const pickBye = (candidates: string[], byeTaken: Set<string>): string => {
  // Nobody gets a second bye while someone in the pot has none.
  const player = candidates.find((candidate) => !byeTaken.has(candidate)) ?? candidates[0];
  byeTaken.add(player);
  return player;
};

const tryDrawPreliminary = (
  potA: string[],
  potB: string[],
  random: Random,
  indirectBound: number,
): ChristmasRound[] | undefined => {
  const history = emptyHistory();
  const byeTaken = new Set<string>();
  const teamCount = Math.min(potA.length, potB.length);
  const rounds: ChristmasRound[] = [];
  let indirectUsed = 0;

  for (let roundNumber = 1; roundNumber <= PRELIMINARY_ROUNDS; roundNumber += 1) {
    let activeA = shuffle(potA, random);
    let activeB = shuffle(potB, random);
    let playerBye: string | undefined;
    let teamBye: ChristmasTeam | undefined;

    if (activeA.length > activeB.length) {
      playerBye = pickBye(activeA, byeTaken);
      activeA = activeA.filter((player) => player !== playerBye);
    } else if (activeB.length > activeA.length) {
      playerBye = pickBye(activeB, byeTaken);
      activeB = activeB.filter((player) => player !== playerBye);
    }

    if (teamCount % 2 === 1) {
      const byeA = pickBye(activeA, byeTaken);
      const byeB = pickBye(activeB, byeTaken);
      teamBye = { playerA: byeA, playerB: byeB };
      activeA = activeA.filter((player) => player !== byeA);
      activeB = activeB.filter((player) => player !== byeB);
    }

    const drawn = drawPreliminaryDuels(activeA, activeB, history, indirectBound - indirectUsed);
    if (!drawn) {
      return undefined;
    }
    indirectUsed += drawn.indirect;

    const duels = drawn.duels.map((draft, index) => toDuel(draft, `prelim-${roundNumber}-${index + 1}`));
    duels.forEach((duel) => addDuelToHistory(history, duel));
    rounds.push({
      id: `prelim-${roundNumber}`,
      roundNumber,
      duels,
      ...(teamBye ? { teamBye } : {}),
      ...(playerBye !== undefined ? { playerBye } : {}),
    });
  }

  return rounds;
};

/**
 * Draws all three preliminary rounds at once. Hard rules: no repeated partnership, no repeated direct
 * opponent, byes spread fairly. Indirect repeats are minimised by trying increasing bounds.
 */
const drawPreliminaryRounds = (potA: string[], potB: string[], random: Random): ChristmasRound[] => {
  const bounds = [...Array.from({ length: PRELIMINARY_MAX_INDIRECT_BOUND + 1 }, (_, bound) => bound), Infinity];

  for (const bound of bounds) {
    for (let attempt = 0; attempt < PRELIMINARY_ATTEMPTS_PER_BOUND; attempt += 1) {
      const rounds = tryDrawPreliminary(potA, potB, random, bound);
      if (rounds) {
        return rounds;
      }
    }
  }

  throw new Error('Die Vorrunde konnte nicht ausgelost werden. Bitte erneut versuchen.');
};

export const startChristmasPreliminary = (
  tournament: ChristmasTournament,
  random: Random = Math.random,
): ChristmasTournament => {
  if (tournament.status !== TournamentStatus.DRAFT) {
    throw new Error('Die Vorrunde wurde bereits gestartet.');
  }
  const potError = getChristmasPotError(tournament);
  if (potError) {
    throw new Error(potError);
  }

  const lots = Object.fromEntries(tournament.participants.map((player) => [player, random()]));
  const preliminaryRounds = drawPreliminaryRounds(tournament.pots.A, tournament.pots.B, random);

  return {
    ...withKnockoutSizeForPots(tournament),
    status: TournamentStatus.RUNNING,
    lots,
    preliminaryRounds,
    knockoutRounds: [],
    placements: [],
  };
};

// ---------------------------------------------------------------------------------------------
// Results and standings
// ---------------------------------------------------------------------------------------------

export const isValidChristmasScore = (scoreA: number, scoreB: number): boolean =>
  Number.isInteger(scoreA) &&
  Number.isInteger(scoreB) &&
  ((scoreA === SETS_TO_WIN && scoreB >= 0 && scoreB < SETS_TO_WIN) ||
    (scoreB === SETS_TO_WIN && scoreA >= 0 && scoreA < SETS_TO_WIN));

export const isChristmasDuelComplete = (duel: ChristmasDuel): boolean =>
  CHRISTMAS_MATCH_KINDS.every((kind) => duel.results[kind] !== undefined);

const isRoundComplete = (round: ChristmasRound): boolean => round.duels.every(isChristmasDuelComplete);

/** The team that won at least 2 of the 3 matches, or undefined while the duel is incomplete. */
const getDuelWinner = (duel: ChristmasDuel): { winner: ChristmasTeam; loser: ChristmasTeam } | undefined => {
  if (!isChristmasDuelComplete(duel)) {
    return undefined;
  }
  const team1Wins = CHRISTMAS_MATCH_KINDS.filter((kind) => {
    const result = duel.results[kind];
    return result !== undefined && result.scoreA > result.scoreB;
  }).length;

  return team1Wins >= 2 ? { winner: duel.team1, loser: duel.team2 } : { winner: duel.team2, loser: duel.team1 };
};

const latestKnockoutRoundNumber = (tournament: ChristmasTournament): number =>
  tournament.knockoutRounds.reduce((latest, round) => Math.max(latest, round.roundNumber), 0);

const latestKnockoutRounds = (tournament: ChristmasTournament): ChristmasRound[] => {
  const latest = latestKnockoutRoundNumber(tournament);
  return tournament.knockoutRounds.filter((round) => round.roundNumber === latest);
};

const roundsOf = (tournament: ChristmasTournament, phase: ChristmasPhase, roundNumber: number): ChristmasRound[] =>
  (phase === 'preliminary' ? tournament.preliminaryRounds : tournament.knockoutRounds).filter(
    (round) => round.roundNumber === roundNumber,
  );

const hasResults = (rounds: ChristmasRound[]): boolean =>
  rounds.some((round) => round.duels.some((duel) => Object.keys(duel.results).length > 0));

/**
 * A round is closed when it carries the flag. Data saved before round control has no flags, so an
 * earlier phase also counts as closed once a later one has started (Vorrunden once the knockout runs,
 * a knockout round once the next is drawn, the final once the tournament is completed).
 */
export const isChristmasRoundClosed = (
  tournament: ChristmasTournament,
  phase: ChristmasPhase,
  roundNumber: number,
): boolean => {
  const rounds = roundsOf(tournament, phase, roundNumber);
  if (rounds.length === 0) {
    return false;
  }
  if (rounds.every((round) => round.closed)) {
    return true;
  }
  if (phase === 'preliminary') {
    return tournament.knockoutRounds.length > 0;
  }
  return roundNumber < latestKnockoutRoundNumber(tournament) || tournament.status === TournamentStatus.COMPLETED;
};

const findDuelRound = (
  tournament: ChristmasTournament,
  duelId: string,
): { phase: ChristmasPhase; round: ChristmasRound } | undefined => {
  const hasDuel = (round: ChristmasRound) => round.duels.some((duel) => duel.id === duelId);
  const preliminary = tournament.preliminaryRounds.find(hasDuel);
  if (preliminary) {
    return { phase: 'preliminary', round: preliminary };
  }
  const knockout = tournament.knockoutRounds.find(hasDuel);
  return knockout ? { phase: 'knockout', round: knockout } : undefined;
};

/**
 * Results are editable while their round is open: in the preliminary until the knockout starts, in the
 * knockout only in the current round.
 */
export const isChristmasDuelEditable = (tournament: ChristmasTournament, duelId: string): boolean => {
  const found = findDuelRound(tournament, duelId);
  if (!found || isChristmasRoundClosed(tournament, found.phase, found.round.roundNumber)) {
    return false;
  }
  return found.phase === 'preliminary'
    ? tournament.knockoutRounds.length === 0
    : found.round.roundNumber === latestKnockoutRoundNumber(tournament);
};

export const getChristmasStandings = (tournament: ChristmasTournament): ChristmasStanding[] => {
  const standings = new Map<string, ChristmasStanding>(
    tournament.participants.map((participant) => [
      participant,
      {
        participant,
        pot: tournament.pots.A.includes(participant) ? 'A' : tournament.pots.B.includes(participant) ? 'B' : undefined,
        played: 0,
        byes: 0,
        points: 0,
        matchesWon: 0,
        matchesLost: 0,
        setsWon: 0,
        setsLost: 0,
        setDiff: 0,
      },
    ]),
  );

  const credit = (player: string, own: number, other: number) => {
    const standing = standings.get(player);
    if (!standing) {
      return;
    }
    const won = own > other;
    standing.points += won ? WIN_POINTS : own;
    standing.matchesWon += won ? 1 : 0;
    standing.matchesLost += won ? 0 : 1;
    standing.setsWon += own;
    standing.setsLost += other;
  };

  for (const round of tournament.preliminaryRounds) {
    for (const duel of round.duels) {
      const sides: Record<ChristmasMatchKind, [string[], string[]]> = {
        A: [[duel.team1.playerA], [duel.team2.playerA]],
        B: [[duel.team1.playerB], [duel.team2.playerB]],
        team: [
          [duel.team1.playerA, duel.team1.playerB],
          [duel.team2.playerA, duel.team2.playerB],
        ],
      };
      for (const kind of CHRISTMAS_MATCH_KINDS) {
        const result = duel.results[kind];
        if (!result) {
          continue;
        }
        sides[kind][0].forEach((player) => credit(player, result.scoreA, result.scoreB));
        sides[kind][1].forEach((player) => credit(player, result.scoreB, result.scoreA));
      }
      if (isChristmasDuelComplete(duel)) {
        [...sides.team[0], ...sides.team[1]].forEach((player) => {
          const standing = standings.get(player);
          if (standing) {
            standing.played += 1;
          }
        });
      }
    }

    // A bye counts once its round is evaluated, i.e. all duels of the round are complete.
    if (isRoundComplete(round)) {
      const byePlayers = [
        ...(round.teamBye ? [round.teamBye.playerA, round.teamBye.playerB] : []),
        ...(round.playerBye !== undefined ? [round.playerBye] : []),
      ];
      byePlayers.forEach((player) => {
        const standing = standings.get(player);
        if (standing) {
          standing.points += BYE_POINTS;
          standing.byes += 1;
        }
      });
    }
  }

  const order = new Map(tournament.participants.map((participant, index) => [participant, index]));
  const lotOf = (player: string) => tournament.lots[player] ?? Number.POSITIVE_INFINITY;

  return [...standings.values()]
    .map((standing) => ({ ...standing, setDiff: standing.setsWon - standing.setsLost }))
    .sort(
      (left, right) =>
        right.points - left.points ||
        right.matchesWon - left.matchesWon ||
        right.setDiff - left.setDiff ||
        lotOf(left.participant) - lotOf(right.participant) ||
        (order.get(left.participant) ?? 0) - (order.get(right.participant) ?? 0),
    );
};

const mapDuel = (
  rounds: ChristmasRound[],
  duelId: string,
  update: (duel: ChristmasDuel) => ChristmasDuel,
): ChristmasRound[] =>
  rounds.map((round) =>
    round.duels.some((duel) => duel.id === duelId)
      ? { ...round, duels: round.duels.map((duel) => (duel.id === duelId ? update(duel) : duel)) }
      : round,
  );

const storeResult = (
  tournament: ChristmasTournament,
  duelId: string,
  kind: ChristmasMatchKind,
  result: ChristmasMatchResult,
): ChristmasTournament => {
  if (!CHRISTMAS_MATCH_KINDS.includes(kind)) {
    throw new Error(`Unbekanntes Match ${kind}.`);
  }

  const exists = allDuels(tournament).some((duel) => duel.id === duelId);
  if (!exists) {
    throw new Error('Duell nicht gefunden.');
  }
  if (!isChristmasDuelEditable(tournament, duelId)) {
    throw new Error(
      'Dieses Ergebnis ist gesperrt, weil die Runde abgeschlossen ist oder die nächste Phase bereits ausgelost wurde.',
    );
  }

  const update = (duel: ChristmasDuel): ChristmasDuel => ({
    ...duel,
    results: { ...duel.results, [kind]: result },
  });

  return withKnockoutOutcome({
    ...tournament,
    preliminaryRounds: mapDuel(tournament.preliminaryRounds, duelId, update),
    knockoutRounds: mapDuel(tournament.knockoutRounds, duelId, update),
  });
};

/** Enters a plain set score such as 3:2, without set points. */
export const updateChristmasResult = (
  tournament: ChristmasTournament,
  duelId: string,
  kind: ChristmasMatchKind,
  scoreA: number,
  scoreB: number,
): ChristmasTournament => {
  if (!isValidChristmasScore(scoreA, scoreB)) {
    throw new Error(`Ungültiges Ergebnis ${scoreA}:${scoreB}. Erlaubt sind 3:0, 3:1, 3:2, 0:3, 1:3 und 2:3.`);
  }
  return storeResult(tournament, duelId, kind, { scoreA, scoreB });
};

/**
 * Checks set points only generally (the sport is not fixed): integers >= 0, no tied set, exactly one
 * side wins 3 sets and no set follows the 3rd set win. Returns the derived set score or an error message.
 */
export const deriveChristmasSetScore = (
  sets: ChristmasSetScore[],
): { scoreA: number; scoreB: number } | { error: string } => {
  let scoreA = 0;
  let scoreB = 0;

  for (const [index, set] of sets.entries()) {
    const number = index + 1;
    if (scoreA === SETS_TO_WIN || scoreB === SETS_TO_WIN) {
      return { error: `Ungültige Satzergebnisse: Nach dem ${SETS_TO_WIN}. Satzgewinn folgt kein weiterer Satz.` };
    }
    if (![set.scoreA, set.scoreB].every((value) => Number.isInteger(value) && value >= 0)) {
      return { error: `Ungültige Satzpunkte in Satz ${number}: erlaubt sind nur ganze Zahlen ab 0.` };
    }
    if (set.scoreA === set.scoreB) {
      return { error: `Ungültige Satzpunkte: Satz ${number} ist unentschieden (${set.scoreA}:${set.scoreB}).` };
    }
    if (set.scoreA > set.scoreB) {
      scoreA += 1;
    } else {
      scoreB += 1;
    }
  }

  if (scoreA !== SETS_TO_WIN && scoreB !== SETS_TO_WIN) {
    return {
      error: `Ungültige Satzergebnisse (${scoreA}:${scoreB}): Ein Spieler muss genau ${SETS_TO_WIN} Sätze gewinnen.`,
    };
  }
  return { scoreA, scoreB };
};

/** Enters the points of each set; the set score is derived from them and stored together with the sets. */
export const updateChristmasSetResults = (
  tournament: ChristmasTournament,
  duelId: string,
  kind: ChristmasMatchKind,
  sets: ChristmasSetScore[],
): ChristmasTournament => {
  const derived = deriveChristmasSetScore(sets);
  if ('error' in derived) {
    throw new Error(derived.error);
  }
  return storeResult(tournament, duelId, kind, {
    scoreA: derived.scoreA,
    scoreB: derived.scoreB,
    sets: sets.map(({ scoreA, scoreB }) => ({ scoreA, scoreB })),
  });
};

// ---------------------------------------------------------------------------------------------
// Knockout
// ---------------------------------------------------------------------------------------------

export const canStartChristmasKnockout = (tournament: ChristmasTournament): boolean =>
  tournament.status === TournamentStatus.RUNNING &&
  tournament.knockoutRounds.length === 0 &&
  tournament.preliminaryRounds.length > 0 &&
  tournament.preliminaryRounds.every(
    (round) => isRoundComplete(round) && isChristmasRoundClosed(tournament, 'preliminary', round.roundNumber),
  );

/**
 * Branch and bound over all draws of k A and k B players into k teams and k/2 duels. Minimises
 * lexicographically (partner, direct, indirect) repeats against the history, each relation of the new
 * draw counting once. Exhaustive for small k; for large k the step limit may stop it at the best draw found.
 */
const drawKnockoutDuels = (
  playersA: string[],
  playersB: string[],
  history: History,
  random: Random,
  stepLimit = KNOCKOUT_STEP_LIMIT,
): DuelDraft[] => {
  const orderA = shuffle(playersA, random);
  const orderB = shuffle(playersB, random);
  // Counts per category are at most k <= 16, so base 64 keeps the categories lexicographic.
  const weight = { partner: 64 * 64, direct: 64, indirect: 1 };
  const usedA = new Set<string>();
  const usedB = new Set<string>();
  const current: DuelDraft[] = [];
  let best: DuelDraft[] | undefined;
  let bestCost = Number.POSITIVE_INFINITY;
  let steps = 0;

  const search = (cost: number) => {
    if (cost >= bestCost || steps > stepLimit) {
      return;
    }
    const a1 = orderA.find((player) => !usedA.has(player));
    if (a1 === undefined) {
      best = [...current];
      bestCost = cost;
      return;
    }

    const candidates: Array<{ draft: DuelDraft; cost: number }> = [];
    for (const a2 of orderA) {
      if (a2 === a1 || usedA.has(a2)) {
        continue;
      }
      for (const b1 of orderB) {
        if (usedB.has(b1)) {
          continue;
        }
        for (const b2 of orderB) {
          if (b2 === b1 || usedB.has(b2)) {
            continue;
          }
          steps += 1;
          const increment =
            weight.partner *
              (Number(history.partners.has(pairKey(a1, b1))) + Number(history.partners.has(pairKey(a2, b2)))) +
            weight.direct *
              (Number(history.direct.has(pairKey(a1, a2))) + Number(history.direct.has(pairKey(b1, b2)))) +
            weight.indirect *
              (Number(history.indirect.has(pairKey(a1, b2))) + Number(history.indirect.has(pairKey(a2, b1))));
          candidates.push({ draft: [a1, b1, a2, b2], cost: increment });
        }
      }
    }
    // Stable sort: equal costs keep the shuffled order, so ties are decided by the draw.
    candidates.sort((left, right) => left.cost - right.cost);

    for (const candidate of candidates) {
      if (cost + candidate.cost >= bestCost || steps > stepLimit) {
        break;
      }
      const [, b1, a2, b2] = candidate.draft;
      usedA.add(a1);
      usedA.add(a2);
      usedB.add(b1);
      usedB.add(b2);
      current.push(candidate.draft);
      search(cost + candidate.cost);
      current.pop();
      usedA.delete(a1);
      usedA.delete(a2);
      usedB.delete(b1);
      usedB.delete(b2);
    }
  };

  search(0);
  if (!best) {
    throw new Error('Die KO-Runde konnte nicht ausgelost werden.');
  }
  return best;
};

const drawKnockoutRound = (
  teams: ChristmasTeam[],
  history: History,
  random: Random,
  roundNumber: number,
  thirdPlace = false,
): ChristmasRound => {
  const id = thirdPlace ? `ko-${roundNumber}-third` : `ko-${roundNumber}`;
  const drafts = drawKnockoutDuels(
    teams.map((team) => team.playerA),
    teams.map((team) => team.playerB),
    history,
    random,
  );
  return {
    id,
    roundNumber,
    duels: drafts.map((draft, index) => toDuel(draft, `${id}-${index + 1}`)),
    ...(thirdPlace ? { thirdPlace: true } : {}),
  };
};

export const startChristmasKnockout = (
  tournament: ChristmasTournament,
  random: Random = Math.random,
): ChristmasTournament => {
  if (!canStartChristmasKnockout(tournament)) {
    throw new Error('Die KO-Phase kann erst starten, wenn alle Vorrunden vollständig und abgeschlossen sind.');
  }

  const { A, B } = tournament.pots;
  const options = getChristmasKnockoutSizeOptions(A.length, B.length);
  const size = options.includes(tournament.settings.knockoutSize)
    ? tournament.settings.knockoutSize
    : getDefaultChristmasKnockoutSize(A.length, B.length);
  const ranking = getChristmasStandings(tournament).map((standing) => standing.participant);
  const bestA = ranking.filter((player) => A.includes(player)).slice(0, size);
  const bestB = ranking.filter((player) => B.includes(player)).slice(0, size);
  const teams = bestA.map((playerA, index) => ({ playerA, playerB: bestB[index] }));

  return {
    ...tournament,
    knockoutRounds: [drawKnockoutRound(teams, historyOf(allDuels(tournament)), random, 1)],
  };
};

const mainKnockoutRound = (rounds: ChristmasRound[]): ChristmasRound | undefined =>
  rounds.find((round) => !round.thirdPlace);

/** True while the knockout is running and the final has not been drawn yet. */
export const hasNextChristmasKnockoutRound = (tournament: ChristmasTournament): boolean => {
  const main = mainKnockoutRound(latestKnockoutRounds(tournament));
  return main !== undefined && main.duels.length > 1;
};

export const canDrawNextChristmasKnockoutRound = (tournament: ChristmasTournament): boolean =>
  hasNextChristmasKnockoutRound(tournament) &&
  isChristmasRoundClosed(tournament, 'knockout', latestKnockoutRoundNumber(tournament));

export const drawNextChristmasKnockoutRound = (
  tournament: ChristmasTournament,
  random: Random = Math.random,
): ChristmasTournament => {
  const latest = latestKnockoutRounds(tournament);
  const main = mainKnockoutRound(latest);
  if (!main) {
    throw new Error('Die KO-Phase wurde noch nicht gestartet.');
  }
  if (main.duels.length <= 1) {
    throw new Error('Das Finale ist bereits ausgelost.');
  }
  if (!latest.every(isRoundComplete) || !isChristmasRoundClosed(tournament, 'knockout', main.roundNumber)) {
    throw new Error('Die nächste KO-Runde kann erst ausgelost werden, wenn die aktuelle Runde abgeschlossen ist.');
  }

  const outcomes = main.duels.map(getDuelWinner).filter((outcome) => outcome !== undefined);
  const winners = outcomes.map((outcome) => outcome.winner);
  const losers = outcomes.map((outcome) => outcome.loser);
  const roundNumber = latestKnockoutRoundNumber(tournament) + 1;
  const history = historyOf(allDuels(tournament));
  const rounds = [drawKnockoutRound(winners, history, random, roundNumber)];

  // Semifinal (4 teams) decided: the losers are drawn into two new teams for the third-place duel.
  if (main.duels.length === 2 && tournament.settings.thirdPlaceMatch) {
    rounds.push(drawKnockoutRound(losers, history, random, roundNumber, true));
  }

  return withKnockoutOutcome({ ...tournament, knockoutRounds: [...tournament.knockoutRounds, ...rounds] });
};

// ---------------------------------------------------------------------------------------------
// Placements
// ---------------------------------------------------------------------------------------------

const computePlacements = (tournament: ChristmasTournament): Placement[] => {
  const places = new Map<string, number>();
  const setPlace = (team: ChristmasTeam, place: number) => {
    places.set(team.playerA, place);
    places.set(team.playerB, place);
  };

  // Ascending round order: the third-place duel overrides the shared semifinal place 3.
  const sorted = [...tournament.knockoutRounds].sort((left, right) => left.roundNumber - right.roundNumber);
  for (const round of sorted) {
    const teamCount = round.duels.length * 2;
    for (const duel of round.duels) {
      const outcome = getDuelWinner(duel);
      if (!outcome) {
        continue;
      }
      if (round.thirdPlace) {
        setPlace(outcome.winner, 3);
        setPlace(outcome.loser, 4);
      } else if (teamCount === 2) {
        setPlace(outcome.winner, 1);
        setPlace(outcome.loser, 2);
      } else {
        // Losers of a round with k teams share place k/2 + 1 (semifinal 3, quarterfinal 5, ...).
        setPlace(outcome.loser, teamCount / 2 + 1);
      }
    }
  }

  const ranking = getChristmasStandings(tournament).map((standing) => standing.participant);
  const firstRound = sorted[0];
  const knockoutTeams = firstRound ? firstRound.duels.length * 2 : 0;
  const qualified = new Set(
    (firstRound?.duels ?? []).flatMap((duel) => [
      duel.team1.playerA,
      duel.team1.playerB,
      duel.team2.playerA,
      duel.team2.playerB,
    ]),
  );
  ranking
    .filter((player) => !qualified.has(player))
    .forEach((player, index) => places.set(player, knockoutTeams + 1 + index));

  const rank = new Map(ranking.map((player, index) => [player, index]));
  return ranking
    .filter((player) => places.has(player))
    .map((participant) => ({ participant, place: places.get(participant) ?? 0 }))
    .sort(
      (left, right) =>
        left.place - right.place || (rank.get(left.participant) ?? 0) - (rank.get(right.participant) ?? 0),
    );
};

/**
 * Completes the tournament once the final (and the third-place duel, if drawn) is decided and closed.
 * Uses the stored flag only: a legacy completed tournament keeps its status until an action changes it.
 */
const withKnockoutOutcome = (tournament: ChristmasTournament): ChristmasTournament => {
  const latest = latestKnockoutRounds(tournament);
  const main = mainKnockoutRound(latest);
  const finished =
    main !== undefined &&
    main.duels.length === 1 &&
    latest.every((round) => isRoundComplete(round) && round.closed === true);

  return finished
    ? { ...tournament, status: TournamentStatus.COMPLETED, placements: computePlacements(tournament) }
    : { ...tournament, status: TournamentStatus.RUNNING, placements: [] };
};

/** Name of a knockout round for display. */
export const getChristmasKnockoutRoundName = (round: ChristmasRound): string => {
  if (round.thirdPlace) {
    return 'Spiel um Platz 3';
  }
  switch (round.duels.length * 2) {
    case 2:
      return 'Finale';
    case 4:
      return 'Halbfinale';
    case 8:
      return 'Viertelfinale';
    case 16:
      return 'Achtelfinale';
    default:
      return `KO-Runde ${round.roundNumber}`;
  }
};

// ---------------------------------------------------------------------------------------------
// Round control: back to the pots, redraw, close and reopen
// ---------------------------------------------------------------------------------------------

/** True while any preliminary result would be lost by going back to the pot assignment. */
export const hasChristmasPreliminaryResults = (tournament: ChristmasTournament): boolean =>
  hasResults(tournament.preliminaryRounds);

export const canResetChristmasToPots = (tournament: ChristmasTournament): boolean =>
  tournament.status === TournamentStatus.RUNNING &&
  tournament.knockoutRounds.length === 0 &&
  tournament.preliminaryRounds.length > 0 &&
  !isChristmasRoundClosed(tournament, 'preliminary', 1);

/** Back to DRAFT: pots and settings stay, rounds, results and lots are dropped (redrawn on the next start). */
export const resetChristmasToPots = (tournament: ChristmasTournament): ChristmasTournament => {
  if (!canResetChristmasToPots(tournament)) {
    throw new Error(
      'Zurück zur Topf-Einteilung ist nur möglich, solange Vorrunde 1 nicht abgeschlossen und die KO-Phase nicht gestartet ist.',
    );
  }
  return {
    ...tournament,
    status: TournamentStatus.DRAFT,
    preliminaryRounds: [],
    knockoutRounds: [],
    lots: {},
    placements: [],
  };
};

/** Why a round cannot be redrawn, or undefined if it can (a valid draw may still not exist). */
const getRedrawBlocker = (
  tournament: ChristmasTournament,
  phase: ChristmasPhase,
  roundNumber: number,
): string | undefined => {
  const rounds = roundsOf(tournament, phase, roundNumber);
  if (tournament.status !== TournamentStatus.RUNNING || rounds.length === 0) {
    return 'Diese Runde gibt es nicht oder das Turnier läuft nicht.';
  }
  if (isChristmasRoundClosed(tournament, phase, roundNumber)) {
    return 'Eine abgeschlossene Runde kann nicht neu ausgelost werden.';
  }
  if (phase === 'preliminary' && tournament.knockoutRounds.length > 0) {
    return 'Die Vorrunden können nach dem Start der KO-Phase nicht mehr neu ausgelost werden.';
  }
  if (phase === 'knockout' && roundNumber !== latestKnockoutRoundNumber(tournament)) {
    return 'Nur die aktuelle KO-Runde kann neu ausgelost werden.';
  }
  if (hasResults(rounds)) {
    return 'In dieser Runde sind bereits Ergebnisse eingetragen.';
  }
  return undefined;
};

export const canRedrawChristmasRound = (
  tournament: ChristmasTournament,
  phase: ChristmasPhase,
  roundNumber: number,
): boolean => getRedrawBlocker(tournament, phase, roundNumber) === undefined;

const indirectRepeats = (drafts: DuelDraft[], history: History): number =>
  drafts.reduce(
    (total, [a1, b1, a2, b2]) =>
      total + Number(history.indirect.has(pairKey(a1, b2))) + Number(history.indirect.has(pairKey(a2, b1))),
    0,
  );

const breaksHardRules = (drafts: DuelDraft[], history: History): boolean =>
  drafts.some(
    ([a1, b1, a2, b2]) =>
      history.partners.has(pairKey(a1, b1)) ||
      history.partners.has(pairKey(a2, b2)) ||
      history.direct.has(pairKey(a1, a2)) ||
      history.direct.has(pairKey(b1, b2)),
  );

/**
 * Redraws one Vorrunde against the other two: byes go to players without a bye in the other rounds,
 * partner and direct repeats are forbidden, indirect repeats minimised. The weighted knockout search
 * minimises (partner, direct, indirect) lexicographically, so its result is valid whenever a valid draw exists.
 */
const redrawPreliminaryRound = (
  tournament: ChristmasTournament,
  roundNumber: number,
  random: Random,
): ChristmasTournament => {
  const target = roundsOf(tournament, 'preliminary', roundNumber)[0];
  const others = tournament.preliminaryRounds.filter((round) => round !== target);
  const history = historyOf(others.flatMap((round) => round.duels));
  const { A: potA, B: potB } = tournament.pots;
  const teamCount = Math.min(potA.length, potB.length);
  const hasByes = potA.length !== potB.length || teamCount % 2 === 1;

  let best: { round: ChristmasRound; indirect: number } | undefined;
  for (let attempt = 0; attempt < (hasByes ? PRELIMINARY_REDRAW_BYE_ATTEMPTS : 1); attempt += 1) {
    const byeTaken = new Set(
      others.flatMap((round) => [
        ...(round.teamBye ? [round.teamBye.playerA, round.teamBye.playerB] : []),
        ...(round.playerBye !== undefined ? [round.playerBye] : []),
      ]),
    );
    let activeA = shuffle(potA, random);
    let activeB = shuffle(potB, random);
    let playerBye: string | undefined;
    let teamBye: ChristmasTeam | undefined;

    if (activeA.length > activeB.length) {
      playerBye = pickBye(activeA, byeTaken);
      activeA = activeA.filter((player) => player !== playerBye);
    } else if (activeB.length > activeA.length) {
      playerBye = pickBye(activeB, byeTaken);
      activeB = activeB.filter((player) => player !== playerBye);
    }
    if (teamCount % 2 === 1) {
      const byeA = pickBye(activeA, byeTaken);
      const byeB = pickBye(activeB, byeTaken);
      teamBye = { playerA: byeA, playerB: byeB };
      activeA = activeA.filter((player) => player !== byeA);
      activeB = activeB.filter((player) => player !== byeB);
    }

    const drafts = drawKnockoutDuels(activeA, activeB, history, random, PRELIMINARY_REDRAW_STEP_LIMIT);
    if (breaksHardRules(drafts, history)) {
      continue;
    }
    const indirect = indirectRepeats(drafts, history);
    if (!best || indirect < best.indirect) {
      best = {
        indirect,
        round: {
          id: target.id,
          roundNumber: target.roundNumber,
          duels: drafts.map((draft, index) => toDuel(draft, `${target.id}-${index + 1}`)),
          ...(teamBye ? { teamBye } : {}),
          ...(playerBye !== undefined ? { playerBye } : {}),
        },
      };
    }
    if (best.indirect === 0) {
      break;
    }
  }

  if (!best) {
    throw new Error(
      `Vorrunde ${roundNumber} kann nicht neu ausgelost werden: Jede Auslosung würde Partner oder direkte Gegner ` +
        'aus den anderen Vorrunden wiederholen. Die Runde bleibt unverändert. Alternative: Zurück zur Topf-Einteilung.',
    );
  }
  const redrawn = best.round;
  return {
    ...tournament,
    preliminaryRounds: tournament.preliminaryRounds.map((round) => (round === target ? redrawn : round)),
  };
};

/** Redraws the current knockout round from the same players; final and third-place duel together. */
const redrawKnockoutRound = (
  tournament: ChristmasTournament,
  roundNumber: number,
  random: Random,
): ChristmasTournament => {
  const targets = roundsOf(tournament, 'knockout', roundNumber).sort(
    (left, right) => Number(Boolean(left.thirdPlace)) - Number(Boolean(right.thirdPlace)),
  );
  const history = historyOf([
    ...tournament.preliminaryRounds.flatMap((round) => round.duels),
    ...tournament.knockoutRounds.filter((round) => !targets.includes(round)).flatMap((round) => round.duels),
  ]);
  const redrawn = new Map(
    targets.map((round) => [
      round,
      drawKnockoutRound(
        round.duels.flatMap((duel) => [duel.team1, duel.team2]),
        history,
        random,
        roundNumber,
        Boolean(round.thirdPlace),
      ),
    ]),
  );

  return withKnockoutOutcome({
    ...tournament,
    knockoutRounds: tournament.knockoutRounds.map((round) => redrawn.get(round) ?? round),
  });
};

export const redrawChristmasRound = (
  tournament: ChristmasTournament,
  phase: ChristmasPhase,
  roundNumber: number,
  random: Random = Math.random,
): ChristmasTournament => {
  const blocker = getRedrawBlocker(tournament, phase, roundNumber);
  if (blocker) {
    throw new Error(blocker);
  }
  return phase === 'preliminary'
    ? redrawPreliminaryRound(tournament, roundNumber, random)
    : redrawKnockoutRound(tournament, roundNumber, random);
};

/** Why a round cannot be closed, or undefined if it can. Rounds close in order. */
const getCloseBlocker = (
  tournament: ChristmasTournament,
  phase: ChristmasPhase,
  roundNumber: number,
): string | undefined => {
  const rounds = roundsOf(tournament, phase, roundNumber);
  if (tournament.status !== TournamentStatus.RUNNING || rounds.length === 0) {
    return 'Diese Runde gibt es nicht oder das Turnier läuft nicht.';
  }
  if (isChristmasRoundClosed(tournament, phase, roundNumber)) {
    return 'Die Runde ist bereits abgeschlossen.';
  }
  if (!rounds.every(isRoundComplete)) {
    return 'Die Runde kann erst abgeschlossen werden, wenn alle Duelle vollständig sind.';
  }
  const previousClosed =
    phase === 'preliminary'
      ? roundNumber <= 1 || isChristmasRoundClosed(tournament, 'preliminary', roundNumber - 1)
      : roundNumber <= 1
      ? tournament.preliminaryRounds.every((round) =>
          isChristmasRoundClosed(tournament, 'preliminary', round.roundNumber),
        )
      : isChristmasRoundClosed(tournament, 'knockout', roundNumber - 1);
  if (!previousClosed) {
    return 'Die Runde kann erst abgeschlossen werden, wenn die vorherige Runde abgeschlossen ist.';
  }
  return undefined;
};

export const canCloseChristmasRound = (
  tournament: ChristmasTournament,
  phase: ChristmasPhase,
  roundNumber: number,
): boolean => getCloseBlocker(tournament, phase, roundNumber) === undefined;

const setRoundsClosed = (
  tournament: ChristmasTournament,
  phase: ChristmasPhase,
  roundNumber: number,
  closed: boolean,
): ChristmasTournament => {
  const update = (rounds: ChristmasRound[]) =>
    rounds.map((round) => (round.roundNumber === roundNumber ? { ...round, closed } : round));
  return phase === 'preliminary'
    ? { ...tournament, preliminaryRounds: update(tournament.preliminaryRounds) }
    : withKnockoutOutcome({ ...tournament, knockoutRounds: update(tournament.knockoutRounds) });
};

/** Locks the results of a round; closing the final completes the tournament. */
export const closeChristmasRound = (
  tournament: ChristmasTournament,
  phase: ChristmasPhase,
  roundNumber: number,
): ChristmasTournament => {
  const blocker = getCloseBlocker(tournament, phase, roundNumber);
  if (blocker) {
    throw new Error(blocker);
  }
  return setRoundsClosed(tournament, phase, roundNumber, true);
};

/** A closed round can be reopened until the following round is closed or the next phase/round is drawn. */
export const canReopenChristmasRound = (
  tournament: ChristmasTournament,
  phase: ChristmasPhase,
  roundNumber: number,
): boolean => {
  if (!isChristmasRoundClosed(tournament, phase, roundNumber)) {
    return false;
  }
  if (phase === 'knockout') {
    return roundNumber === latestKnockoutRoundNumber(tournament);
  }
  return tournament.knockoutRounds.length === 0 && !isChristmasRoundClosed(tournament, 'preliminary', roundNumber + 1);
};

export const reopenChristmasRound = (
  tournament: ChristmasTournament,
  phase: ChristmasPhase,
  roundNumber: number,
): ChristmasTournament => {
  if (!canReopenChristmasRound(tournament, phase, roundNumber)) {
    throw new Error(
      'Die Runde kann nicht wieder geöffnet werden: Sie ist nicht abgeschlossen, oder die folgende Runde ist bereits abgeschlossen bzw. ausgelost.',
    );
  }
  return setRoundsClosed(tournament, phase, roundNumber, false);
};
