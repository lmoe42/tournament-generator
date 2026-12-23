import { Box, Paper, Stack, Typography } from '@mui/material';
import React from 'react';

import GenericTournamentPage from 'components/tournaments/GenericTournamentPage';
import MatchRounds from 'components/tournaments/MatchRounds';
import StandingsTable from 'components/tournaments/StandingsTable';
import TieBreakPanel from 'components/tournaments/TieBreakPanel';
import useGenericTournament from 'components/tournaments/useGenericTournament';
import {
  getAmericanoSittingOut,
  getAmericanoStandings,
  getAmericanoTies,
  startAmericanoTournament,
  updateAmericanoMatchResult,
} from 'logic/americanoTournament';
import { applyTieBreakOrder } from 'logic/tieBreak';
import { AmericanoTournament, Round, TournamentStatus } from 'types';

interface TournamentAmericanoProps {
  initialTournament: AmericanoTournament;
}

const TournamentAmericano: React.FC<TournamentAmericanoProps> = ({ initialTournament }) => {
  const controller = useGenericTournament({ initialTournament, updateResult: updateAmericanoMatchResult });
  const { tournament } = controller;

  const handleDecideTie = (order: string[]) => {
    const decided = applyTieBreakOrder(tournament, order);
    controller.update({ ...decided, standings: getAmericanoStandings(decided) });
  };

  const getPauseNote = (round: Round): string | undefined => {
    const sittingOut = getAmericanoSittingOut(tournament, round);
    return sittingOut.length > 0 ? `Pause: ${sittingOut.join(', ')}` : undefined;
  };

  return (
    <GenericTournamentPage controller={controller} start={startAmericanoTournament}>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 420px' } }}>
        <MatchRounds
          key={controller.revision}
          getNote={getPauseNote}
          rounds={tournament.rounds}
          onSubmit={controller.submitResult}
        />
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              Tabelle
            </Typography>
            <Typography color="text.secondary" variant="body2" sx={{ mb: 2 }}>
              {tournament.settings.roundsCount} Runden, {tournament.settings.pointsPerMatch} Punkte pro Spiel. Es zählt
              der Punkteschnitt pro Spiel.
            </Typography>
            {tournament.status === TournamentStatus.COMPLETED && (
              <TieBreakPanel ties={getAmericanoTies(tournament)} onDecide={handleDecideTie} />
            )}
            <StandingsTable standings={getAmericanoStandings(tournament)} showAverage />
          </Paper>
        </Stack>
      </Box>
    </GenericTournamentPage>
  );
};

export default TournamentAmericano;
