import { Box, Paper, Stack, Typography } from '@mui/material';
import React from 'react';

import Bracket from 'components/tournaments/Bracket';
import GenericTournamentPage from 'components/tournaments/GenericTournamentPage';
import PlacementList from 'components/tournaments/PlacementList';
import useGenericTournament from 'components/tournaments/useGenericTournament';
import {
  getConsolationWinner,
  startConsolationTournament,
  updateConsolationMatchResult,
} from 'logic/consolationTournament';
import { ConsolationTournament } from 'types';

interface TournamentConsolationProps {
  initialTournament: ConsolationTournament;
}

const TournamentConsolation: React.FC<TournamentConsolationProps> = ({ initialTournament }) => {
  const controller = useGenericTournament({
    initialTournament,
    updateResult: updateConsolationMatchResult,
  });
  const { submitResult, tournament } = controller;

  const mainRounds = tournament.rounds.filter((round) => round.phase === 'knockout');
  const consolationRounds = tournament.rounds.filter((round) => round.phase === 'consolation');

  return (
    <GenericTournamentPage controller={controller} start={startConsolationTournament}>
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', xl: 'minmax(0, 1fr) 420px' },
        }}
      >
        <Stack key={controller.revision} spacing={2} sx={{ minWidth: 0 }}>
          <Typography variant="h6">KO-Baum</Typography>
          <Bracket label="KO-Baum" rounds={mainRounds} onSubmit={submitResult} />
          <Typography variant="h6">Trostrunde</Typography>
          <Bracket label="Trostrunde" rounds={consolationRounds} onSubmit={submitResult} />
        </Stack>

        <Stack spacing={2}>
          <PlacementList placements={tournament.placements ?? []} />
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography sx={{ fontWeight: 700 }}>
              Sieger der Trostrunde: {getConsolationWinner(tournament) ?? 'noch offen'}
            </Typography>
          </Paper>
        </Stack>
      </Box>
    </GenericTournamentPage>
  );
};

export default TournamentConsolation;
