import { pairByStandings } from 'logic/swissPairing';
import { rankStandings } from 'logic/tieBreak';
import { completeMatch, getDefaultAmericanoSettings } from 'logic/tournamentCore';
import { AmericanoTournament, Match, MatchStatus, Round, Standing, TournamentStatus, TournamentTypes } from 'types';

type CreateAmericanoTournamentInput = {
  name: string;
  participants: string[];
  roundsCount?: number;
  pointsPerMatch?: number;
};

type Team = [string, string];

const PHASE = 'americano';
const PLAYERS_PER_MATCH = 4;

const ensureEnoughParticipants = (participants: string[]): void => {
  if (participants.length < PLAYERS_PER_MATCH) {
    throw new Error(`Americano braucht mindestens ${PLAYERS_PER_MATCH} Teilnehmer.`);
  }
};

const ensurePositiveInteger = (value: number, label: string): void => {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${label} muss eine ganze Zahl ab 1 sein.`);
  }
};

/** Counts how often two participants came together, regardless of their order. */
const createPairCounter = () => {
  const counts = new Map<string, number>();
  const keyOf = (participantA: string, participantB: string): string =>
    JSON.stringify([participantA, participantB].sort());
  const get = (participantA: string, participantB: string): number =>
    counts.get(keyOf(participantA, participantB)) ?? 0;

  return {
    get,
    add: (participantA: string, participantB: string): void => {
      counts.set(keyOf(participantA, participantB), get(participantA, participantB) + 1);
    },
  };
};

type PairCounter = ReturnType<typeof createPairCounter>;

/** Pairs players who were partners least often; repeats only happen when the round cannot be filled without them. */
const createTeams = (players: string[], partners: PairCounter): Team[] => {
  const fewest = Math.min(
    ...players.flatMap((player, index) => players.slice(index + 1).map((other) => partners.get(player, other))),
  );

  return pairByStandings(players, (playerA, playerB) => partners.get(playerA, playerB) > fewest);
};

/** Gives every team the remaining team its players have faced least often. */
const createDuels = (teams: Team[], opponents: PairCounter): [Team, Team][] => {
  const countMeetings = (teamA: Team, teamB: Team): number =>
    teamA.reduce(
      (sum, playerA) => sum + teamB.reduce((count, playerB) => count + opponents.get(playerA, playerB), 0),
      0,
    );
  const duels: [Team, Team][] = [];
  let remaining = teams;

  while (remaining.length > 1) {
    const [teamA, ...others] = remaining;
    const teamB = others.reduce((best, team) =>
      countMeetings(teamA, team) < countMeetings(teamA, best) ? team : best,
    );
    duels.push([teamA, teamB]);
    remaining = others.filter((team) => team !== teamB);
  }

  return duels;
};

const createSchedule = (participants: string[], roundsCount: number): Round[] => {
  const partners = createPairCounter();
  const opponents = createPairCounter();
  const sittingOutCount = participants.length % PLAYERS_PER_MATCH;

  return Array.from({ length: roundsCount }, (_, roundIndex) => {
    const roundNumber = roundIndex + 1;
    const roundId = `americano-round-${roundNumber}`;
    // Going through the list in circles keeps the number of rounds sat out equal, give or take one.
    const sittingOut = new Set(
      Array.from(
        { length: sittingOutCount },
        (__, index) => participants[(roundIndex * sittingOutCount + index) % participants.length],
      ),
    );
    const teams = createTeams(
      participants.filter((participant) => !sittingOut.has(participant)),
      partners,
    );
    const duels = createDuels(teams, opponents);

    teams.forEach(([playerA, playerB]) => partners.add(playerA, playerB));
    duels.forEach(([teamA, teamB]) =>
      teamA.forEach((playerA) => teamB.forEach((playerB) => opponents.add(playerA, playerB))),
    );

    return {
      id: roundId,
      name: `Runde ${roundNumber}`,
      roundNumber,
      phase: PHASE,
      matches: duels.map(
        ([teamA, teamB], matchIndex): Match => ({
          id: `${roundId}-match-${matchIndex + 1}`,
          roundId,
          roundNumber,
          phase: PHASE,
          teamA,
          teamB,
          participantA: teamA.join(' & '),
          participantB: teamB.join(' & '),
          status: MatchStatus.OPEN,
        }),
      ),
    };
  });
};

const createStanding = (participant: string, matches: Match[]): Standing => {
  const standing = { participant, played: 0, wins: 0, draws: 0, losses: 0, scoreFor: 0, scoreAgainst: 0 };

  for (const { result, teamA, teamB } of matches) {
    const isInTeamA = teamA?.includes(participant);
    if (!result || (!isInTeamA && !teamB?.includes(participant))) {
      continue;
    }

    const [own, other] = isInTeamA ? [result.scoreA, result.scoreB] : [result.scoreB, result.scoreA];
    standing.played += 1;
    standing.scoreFor += own;
    standing.scoreAgainst += other;
    standing.wins += own > other ? 1 : 0;
    standing.draws += own === other ? 1 : 0;
    standing.losses += own < other ? 1 : 0;
  }

  return { ...standing, points: standing.scoreFor, scoreDiff: standing.scoreFor - standing.scoreAgainst };
};

/** Averages keep the ranking fair for participants who sat out more often. */
const perMatch = (value: number, { played }: Standing): number => (played > 0 ? value / played : 0);

const rankParticipants = (tournament: AmericanoTournament) => {
  const matches = tournament.rounds.flatMap((round) => round.matches);

  return rankStandings(
    tournament.participants.map((participant) => createStanding(participant, matches)),
    {
      compare: (standingA, standingB) =>
        perMatch(standingB.points, standingB) - perMatch(standingA.points, standingA) ||
        perMatch(standingB.scoreDiff, standingB) - perMatch(standingA.scoreDiff, standingA) ||
        standingB.wins - standingA.wins,
      tieBreakOrder: tournament.tieBreakOrder,
    },
  );
};

export const getAmericanoStandings = (tournament: AmericanoTournament): Standing[] =>
  rankParticipants(tournament).standings;

/** Ties in all criteria, which need a manual decision. */
export const getAmericanoTies = (tournament: AmericanoTournament): string[][] => rankParticipants(tournament).ties;

export const getAmericanoSittingOut = (tournament: AmericanoTournament, round: Round): string[] => {
  const playing = new Set(round.matches.flatMap(({ teamA = [], teamB = [] }) => [...teamA, ...teamB]));

  return tournament.participants.filter((participant) => !playing.has(participant));
};

export const createAmericanoTournament = ({
  name,
  participants,
  ...input
}: CreateAmericanoTournamentInput): AmericanoTournament => {
  ensureEnoughParticipants(participants);
  const defaults = getDefaultAmericanoSettings(participants.length);
  const settings = {
    roundsCount: input.roundsCount ?? defaults.roundsCount,
    pointsPerMatch: input.pointsPerMatch ?? defaults.pointsPerMatch,
  };
  ensurePositiveInteger(settings.roundsCount, 'Die Rundenzahl');
  ensurePositiveInteger(settings.pointsPerMatch, 'Die Punktzahl pro Spiel');

  const tournament: AmericanoTournament = {
    name,
    participants: [...participants],
    type: TournamentTypes.AMERICANO,
    status: TournamentStatus.DRAFT,
    rounds: [],
    standings: [],
    placements: [],
    settings,
  };

  return { ...tournament, standings: getAmericanoStandings(tournament) };
};

export const startAmericanoTournament = (tournament: AmericanoTournament): AmericanoTournament => {
  ensureEnoughParticipants(tournament.participants);

  const started = {
    ...tournament,
    status: TournamentStatus.RUNNING,
    rounds: createSchedule(tournament.participants, tournament.settings.roundsCount),
  };

  return { ...started, standings: getAmericanoStandings(started) };
};

export const updateAmericanoMatchResult = (
  tournament: AmericanoTournament,
  matchId: string,
  scoreA: number,
  scoreB: number,
): AmericanoTournament => {
  const { pointsPerMatch } = tournament.settings;
  const matches = tournament.rounds.flatMap((round) => round.matches);
  const matchToUpdate = matches.find((match) => match.id === matchId);

  if (!matchToUpdate) {
    throw new Error('Das Match wurde nicht gefunden.');
  }

  if (![scoreA, scoreB].every((score) => Number.isInteger(score) && score >= 0)) {
    throw new Error('Punkte müssen ganze Zahlen ab 0 sein.');
  }

  if (scoreA + scoreB !== pointsPerMatch) {
    throw new Error(`Die Punkte beider Teams müssen zusammen ${pointsPerMatch} ergeben.`);
  }

  const completedMatch = completeMatch(matchToUpdate, { scoreA, scoreB }, { allowDraw: true });
  const rounds = tournament.rounds.map((round) => ({
    ...round,
    matches: round.matches.map((match) => (match.id === matchId ? completedMatch : match)),
  }));
  const isComplete = rounds.flatMap((round) => round.matches).every((match) => match.status === MatchStatus.COMPLETED);
  const updated = {
    ...tournament,
    rounds,
    status: isComplete ? TournamentStatus.COMPLETED : TournamentStatus.RUNNING,
  };

  return { ...updated, standings: getAmericanoStandings(updated) };
};
