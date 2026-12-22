import { Box, Paper, Stack, Typography } from '@mui/material';
import React from 'react';

import GenericTournamentPage from 'components/tournaments/GenericTournamentPage';
import MatchRounds from 'components/tournaments/MatchRounds';
import StandingsTable from 'components/tournaments/StandingsTable';
import TieBreakPanel from 'components/tournaments/TieBreakPanel';
import useGenericTournament from 'components/tournaments/useGenericTournament';
import {
  getRoundRobinStandings,
  getRoundRobinTies,
  startRoundRobinTournament,
  updateRoundRobinMatchResult,
} from 'logic/roundRobinTournament';
import { applyTieBreakOrder } from 'logic/tieBreak';
import { RoundRobinTournament, TournamentStatus } from 'types';

interface TournamentRoundRobinProps {
  initialTournament: RoundRobinTournament;
}

const TournamentRoundRobin: React.FC<TournamentRoundRobinProps> = ({ initialTournament }) => {
  const controller = useGenericTournament({ initialTournament, updateResult: updateRoundRobinMatchResult });
  const { tournament } = controller;

  const handleDecideTie = (order: string[]) => {
    const decided = applyTieBreakOrder(tournament, order);
    controller.update({ ...decided, standings: getRoundRobinStandings(decided) });
  };

  return (
    <GenericTournamentPage controller={controller} start={startRoundRobinTournament}>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 360px' } }}>
        <MatchRounds key={controller.revision} rounds={tournament.rounds} onSubmit={controller.submitResult} />
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              Tabelle
            </Typography>
            {tournament.status === TournamentStatus.COMPLETED && (
              <TieBreakPanel ties={getRoundRobinTies(tournament)} onDecide={handleDecideTie} />
            )}
            <StandingsTable standings={getRoundRobinStandings(tournament)} />
          </Paper>
        </Stack>
      </Box>
    </GenericTournamentPage>
  );
};

export default TournamentRoundRobin;
