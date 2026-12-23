import { applyTieBreakOrder, rankStandings } from 'logic/tieBreak';
import { DEFAULT_FREE_FOR_ALL_SETTINGS } from 'logic/tournamentCore';
import { FreeForAllTournament, Match, MatchStatus, Round, Standing, TournamentStatus, TournamentTypes } from 'types';

type CreateFreeForAllTournamentInput = {
  name: string;
  participants: string[];
  lobbySize?: number;
  roundsCount?: number;
};

export type FreeForAllLobby = {
  id: string;
  participants: string[];
  /** Place of every participant, missing until the result is entered. */
  places?: Record<string, number>;
};

const PHASE = 'free-for-all';
const MIN_PARTICIPANTS = 3;
const MIN_LOBBY_SIZE = 3;

const ensureEnoughParticipants = (participants: string[]): void => {
  if (new Set(participants).size < MIN_PARTICIPANTS) {
    throw new Error(`Free-for-All braucht mindestens ${MIN_PARTICIPANTS} Teilnehmer.`);
  }
};

const ensureIntegerFrom = (value: number, minimum: number, label: string): void => {
  if (!Number.isInteger(value) || value < minimum) {
    throw new Error(`${label} muss eine ganze Zahl ab ${minimum} sein.`);
  }
};

const isRoundComplete = (round: Round): boolean =>
  round.matches.every((match) => match.status === MatchStatus.COMPLETED);

/** Neighbours of the line-up share a lobby; the first lobbies take the participants that do not divide evenly. */
const createRound = (lineUp: string[], lobbySize: number, roundNumber: number): Round => {
  const roundId = `free-for-all-round-${roundNumber}`;
  const lobbiesCount = Math.ceil(lineUp.length / lobbySize);
  const smallerSize = Math.floor(lineUp.length / lobbiesCount);
  const largerLobbiesCount = lineUp.length % lobbiesCount;
  const getStart = (index: number): number => index * smallerSize + Math.min(index, largerLobbiesCount);

  return {
    id: roundId,
    name: `Runde ${roundNumber}`,
    roundNumber,
    phase: PHASE,
    matches: Array.from(
      { length: lobbiesCount },
      (_, index): Match => ({
        id: `${roundId}-lobby-${index + 1}`,
        roundId,
        roundNumber,
        phase: PHASE,
        lobbyParticipants: lineUp.slice(getStart(index), getStart(index + 1)),
        status: MatchStatus.OPEN,
      }),
    ),
  };
};

const rankParticipants = ({ participants, rounds, settings, tieBreakOrder }: FreeForAllTournament) => {
  // The places of every participant in the order of the rounds.
  const placesByParticipant = new Map(participants.map((participant): [string, number[]] => [participant, []]));

  for (const { lobbyParticipants = [], places } of rounds.flatMap((round) => round.matches)) {
    if (places) {
      lobbyParticipants.forEach((participant) => placesByParticipant.get(participant)?.push(places[participant]));
    }
  }

  const getLatestPlace = ({ participant }: Standing): number =>
    placesByParticipant.get(participant)?.at(-1) ?? Number.MAX_SAFE_INTEGER;

  const standings = participants.map((participant): Standing => {
    const places = placesByParticipant.get(participant) ?? [];

    return {
      participant,
      played: places.length,
      wins: places.filter((place) => place === 1).length,
      points: places.reduce((sum, place) => sum + settings.lobbySize - place + 1, 0),
      // Lobbies only have places: no draws, losses or scores.
      draws: 0,
      losses: 0,
      scoreFor: 0,
      scoreAgainst: 0,
      scoreDiff: 0,
    };
  });

  return rankStandings(standings, {
    compare: (standingA, standingB) =>
      standingB.points - standingA.points ||
      standingB.wins - standingA.wins ||
      getLatestPlace(standingA) - getLatestPlace(standingB),
    tieBreakOrder,
  });
};

export const getFreeForAllStandings = (tournament: FreeForAllTournament): Standing[] =>
  rankParticipants(tournament).standings;

/** Ties in all criteria, which need a manual decision. */
export const getFreeForAllTies = (tournament: FreeForAllTournament): string[][] => rankParticipants(tournament).ties;

const withStatus = (tournament: FreeForAllTournament): FreeForAllTournament => {
  const { rounds, settings } = tournament;
  const isComplete = rounds.length >= settings.roundsCount && rounds.every(isRoundComplete);
  const standings = getFreeForAllStandings(tournament);

  return {
    ...tournament,
    standings,
    placements: isComplete
      ? standings.map(({ participant, points }, index) => ({ participant, place: index + 1, points }))
      : [],
    status: isComplete ? TournamentStatus.COMPLETED : TournamentStatus.RUNNING,
  };
};

export const createFreeForAllTournament = ({
  name,
  participants,
  lobbySize = DEFAULT_FREE_FOR_ALL_SETTINGS.lobbySize,
  roundsCount = DEFAULT_FREE_FOR_ALL_SETTINGS.roundsCount,
}: CreateFreeForAllTournamentInput): FreeForAllTournament => {
  ensureEnoughParticipants(participants);
  ensureIntegerFrom(lobbySize, MIN_LOBBY_SIZE, 'Die Lobbygröße');
  ensureIntegerFrom(roundsCount, 1, 'Die Rundenzahl');

  return {
    name,
    participants: [...participants],
    type: TournamentTypes.FREE_FOR_ALL,
    status: TournamentStatus.DRAFT,
    rounds: [],
    standings: [],
    placements: [],
    settings: { lobbySize, roundsCount },
  };
};

export const startFreeForAllTournament = (tournament: FreeForAllTournament): FreeForAllTournament => {
  const { participants, settings } = tournament;
  ensureEnoughParticipants(participants);

  return withStatus({ ...tournament, rounds: [createRound(participants, settings.lobbySize, 1)] });
};

export const getFreeForAllLobbies = (tournament: FreeForAllTournament, roundNumber: number): FreeForAllLobby[] =>
  (tournament.rounds.find((round) => round.roundNumber === roundNumber)?.matches ?? []).map(
    ({ id, lobbyParticipants = [], places }) => ({ id, participants: lobbyParticipants, places }),
  );

export const canGenerateNextFreeForAllRound = ({ rounds, settings }: FreeForAllTournament): boolean =>
  rounds.length > 0 && rounds.length < settings.roundsCount && rounds.every(isRoundComplete);

export const generateNextFreeForAllRound = (tournament: FreeForAllTournament): FreeForAllTournament => {
  if (!canGenerateNextFreeForAllRound(tournament)) {
    throw new Error(
      'Die nächste Runde ist erst möglich, wenn die aktuelle Runde vollständig und nicht die letzte ist.',
    );
  }

  const { rounds, settings } = tournament;
  const lineUp = getFreeForAllStandings(tournament).map((standing) => standing.participant);

  return withStatus({
    ...tournament,
    rounds: [...rounds, createRound(lineUp, settings.lobbySize, rounds.length + 1)],
  });
};

const ensureValidPlaces = (participants: string[], places: Record<string, number>): void => {
  const values = participants.map((participant) => places[participant]);
  const isValid =
    Object.keys(places).length === participants.length &&
    new Set(values).size === participants.length &&
    values.every((place) => Number.isInteger(place) && place >= 1 && place <= participants.length);

  if (!isValid) {
    throw new Error(`Jeder Teilnehmer der Lobby braucht einen eigenen Platz von 1 bis ${participants.length}.`);
  }
};

export const enterFreeForAllResult = (
  tournament: FreeForAllTournament,
  lobbyId: string,
  places: Record<string, number>,
): FreeForAllTournament => {
  const lobby = tournament.rounds.flatMap((round) => round.matches).find((match) => match.id === lobbyId);

  if (!lobby) {
    throw new Error('Die Lobby wurde nicht gefunden.');
  }

  const { lobbyParticipants = [], places: previousPlaces, roundNumber } = lobby;
  ensureValidPlaces(lobbyParticipants, places);

  // Later lobbies are filled by the table, so they only stay valid when nothing changes.
  const keepsLaterRounds = lobbyParticipants.every(
    (participant) => previousPlaces?.[participant] === places[participant],
  );
  const completedLobby: Match = { ...lobby, places: { ...places }, status: MatchStatus.COMPLETED };
  const rounds = tournament.rounds
    .filter((round) => keepsLaterRounds || round.roundNumber <= roundNumber)
    .map((round) => ({
      ...round,
      matches: round.matches.map((match) => (match.id === lobbyId ? completedLobby : match)),
    }));

  return withStatus({ ...tournament, rounds });
};

/** Stores the manual order of one tie and takes it over into the final places. */
export const decideFreeForAllTie = (tournament: FreeForAllTournament, order: string[]): FreeForAllTournament =>
  withStatus(applyTieBreakOrder(tournament, order));
