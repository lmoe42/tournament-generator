import { MatchStatus, Tournament, TournamentSummary, TournamentTypes } from 'types';
import { getStrongmanTournamentSummary } from 'logic/strongman/summary';

export const getTournamentSummary = (tournament: Tournament): TournamentSummary => {
  switch (tournament.type) {
    case TournamentTypes.STRONGMAN:
      return getStrongmanTournamentSummary(tournament);
    case TournamentTypes.ROUND_ROBIN:
    case TournamentTypes.KNOCKOUT:
    case TournamentTypes.SWISS:
    case TournamentTypes.DOUBLE_ELIMINATION: {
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
