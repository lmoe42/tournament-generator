import { Box, Paper, Stack, Typography } from '@mui/material';
import React from 'react';

import GenericTournamentPage from 'components/tournaments/GenericTournamentPage';
import MatchRounds from 'components/tournaments/MatchRounds';
import PlacementList from 'components/tournaments/PlacementList';
import useGenericTournament from 'components/tournaments/useGenericTournament';
import { startGauntletTournament, updateGauntletMatchResult } from 'logic/gauntletTournament';
import { GauntletTournament } from 'types';

interface TournamentGauntletProps {
  initialTournament: GauntletTournament;
}

const TournamentGauntlet: React.FC<TournamentGauntletProps> = ({ initialTournament }) => {
  const controller = useGenericTournament({ initialTournament, updateResult: updateGauntletMatchResult });
  const { tournament } = controller;

  return (
    <GenericTournamentPage controller={controller} start={startGauntletTournament}>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 380px' } }}>
        <MatchRounds key={controller.revision} rounds={tournament.rounds} onSubmit={controller.submitResult} />
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography color="text.secondary" variant="body2">
              Die Setzliste beginnt mit dem stärksten Teilnehmer. Die beiden letzten der Setzliste spielen zuerst, der
              Sieger trifft jeweils auf den nächsthöher Gesetzten. Platz 1 der Setzliste steigt erst im Finale ein.
            </Typography>
          </Paper>
          <PlacementList placements={tournament.placements ?? []} />
        </Stack>
      </Box>
    </GenericTournamentPage>
  );
};

export default TournamentGauntlet;
