import { MatchStatus, Tournament, TournamentStatus, TournamentSummary, TournamentTypes } from 'types';
import { getStrongmanTournamentSummary } from 'logic/strongman/summary';
import { CHRISTMAS_MATCH_KINDS } from 'logic/christmasTournament';

export const getTournamentSummary = (tournament: Tournament): TournamentSummary => {
  switch (tournament.type) {
    case TournamentTypes.STRONGMAN:
      return getStrongmanTournamentSummary(tournament);
    case TournamentTypes.CHRISTMAS: {
      // Progress over the matches drawn so far; later knockout rounds are not known in advance.
      const duels = [...tournament.preliminaryRounds, ...tournament.knockoutRounds].flatMap((round) => round.duels);
      const totalFields = duels.length * CHRISTMAS_MATCH_KINDS.length;
      const completedFields = duels.reduce(
        (count, duel) => count + CHRISTMAS_MATCH_KINDS.filter((kind) => duel.results[kind] !== undefined).length,
        0,
      );

      return {
        name: tournament.name,
        type: tournament.type,
        participantsCount: tournament.participants.length,
        primaryCount: {
          label: 'Duelle',
          value: duels.length,
        },
        completedFields,
        totalFields,
        progress: totalFields > 0 ? Math.round((completedFields / totalFields) * 100) : 0,
      };
    }
    case TournamentTypes.LADDER: {
      const challengesCount = tournament.rounds.flatMap((round) => round.matches).length;
      // A ladder has no natural end, so ending it counts as one more open step while it is running.
      const totalFields = challengesCount + (tournament.status === TournamentStatus.RUNNING ? 1 : 0);

      return {
        name: tournament.name,
        type: tournament.type,
        participantsCount: tournament.participants.length,
        primaryCount: {
          label: 'Herausforderungen',
          value: challengesCount,
        },
        completedFields: challengesCount,
        totalFields,
        // Rounded down, so that a long running ladder never shows 100 %.
        progress: totalFields > 0 ? Math.floor((challengesCount / totalFields) * 100) : 0,
      };
    }
    case TournamentTypes.FREE_FOR_ALL: {
      const lobbies = tournament.rounds.flatMap((round) => round.matches);
      const completedFields = lobbies.filter((lobby) => lobby.status === MatchStatus.COMPLETED).length;
      // Every round has the same number of lobbies, so the rounds still to come are known.
      const totalFields = (tournament.rounds[0]?.matches.length ?? 0) * tournament.settings.roundsCount;

      return {
        name: tournament.name,
        type: tournament.type,
        participantsCount: tournament.participants.length,
        primaryCount: {
          label: 'Lobbys',
          value: totalFields,
        },
        completedFields,
        totalFields,
        // Rounded down, so that only a complete tournament shows 100 %.
        progress: totalFields > 0 ? Math.floor((completedFields / totalFields) * 100) : 0,
      };
    }
    case TournamentTypes.ROUND_ROBIN:
    case TournamentTypes.KNOCKOUT:
    case TournamentTypes.SWISS:
    case TournamentTypes.DOUBLE_ELIMINATION:
    case TournamentTypes.CONSOLATION:
    case TournamentTypes.AMERICANO:
    case TournamentTypes.KAISER:
    case TournamentTypes.GAUNTLET: {
      const matches = tournament.rounds.flatMap((round) => round.matches);
      const playableMatches = matches.filter((match) => match.status !== MatchStatus.BYE);
      const completedMatches = playableMatches.filter((match) => match.status === MatchStatus.COMPLETED);

      return {
        name: tournament.name,
        type: tournament.type,
        participantsCount: tournament.participants.length,
        primaryCount: {
          label: 'Matches',
          value: playableMatches.length,
        },
        completedFields: completedMatches.length,
        totalFields: playableMatches.length,
        progress: playableMatches.length > 0 ? Math.round((completedMatches.length / playableMatches.length) * 100) : 0,
      };
    }
  }
};
