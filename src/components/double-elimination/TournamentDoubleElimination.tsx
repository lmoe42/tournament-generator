import { Box, Paper, Stack, Typography } from '@mui/material';
import React from 'react';

import Bracket from 'components/tournaments/Bracket';
import GenericTournamentPage from 'components/tournaments/GenericTournamentPage';
import MatchRounds from 'components/tournaments/MatchRounds';
import StandingsTable from 'components/tournaments/StandingsTable';
import useGenericTournament from 'components/tournaments/useGenericTournament';
import {
  getDoubleEliminationStandings,
  repairDoubleEliminationTournament,
  startDoubleEliminationTournament,
  updateDoubleEliminationMatchResult,
} from 'logic/doubleEliminationTournament';
import { DoubleEliminationTournament } from 'types';

interface TournamentDoubleEliminationProps {
  initialTournament: DoubleEliminationTournament;
}

const TournamentDoubleElimination: React.FC<TournamentDoubleEliminationProps> = ({ initialTournament }) => {
  const controller = useGenericTournament({
    initialTournament,
    repair: repairDoubleEliminationTournament,
    updateResult: updateDoubleEliminationMatchResult,
  });
  const { submitResult, tournament } = controller;

  const winnerRounds = tournament.rounds.filter((round) => round.phase === 'winner-bracket');
  const loserRounds = tournament.rounds.filter((round) => round.phase === 'loser-bracket');
  const grandFinalRounds = tournament.rounds.filter((round) => round.phase === 'grand-final');

  return (
    <GenericTournamentPage controller={controller} start={startDoubleEliminationTournament}>
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', xl: 'minmax(0, 1fr) 420px' },
        }}
      >
        <Stack key={controller.revision} spacing={2} sx={{ minWidth: 0 }}>
          <Typography variant="h6">Winner Bracket</Typography>
          <Bracket label="Winner Bracket" rounds={winnerRounds} onSubmit={submitResult} />
          <Typography variant="h6">Loser Bracket</Typography>
          <Bracket label="Loser Bracket" rounds={loserRounds} onSubmit={submitResult} variant="loser" />
          <Typography variant="h6">Grand Final</Typography>
          <MatchRounds rounds={grandFinalRounds} onSubmit={submitResult} />
        </Stack>

        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              Stand
            </Typography>
            <StandingsTable standings={getDoubleEliminationStandings(tournament)} showLossesCount />
          </Paper>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              Ausgeschieden
            </Typography>
            {tournament.eliminated.length === 0 ? (
              <Typography color="text.secondary">Noch niemand ausgeschieden.</Typography>
            ) : (
              tournament.eliminated.map((participant) => (
                <Typography key={participant} sx={{ fontWeight: 700 }}>
                  {participant}
                </Typography>
              ))
            )}
          </Paper>
        </Stack>
      </Box>
    </GenericTournamentPage>
  );
};

export default TournamentDoubleElimination;
