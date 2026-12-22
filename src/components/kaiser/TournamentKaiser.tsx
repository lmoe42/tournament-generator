import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import React from 'react';

import AddIcon from '@mui/icons-material/Add';
import GenericTournamentPage from 'components/tournaments/GenericTournamentPage';
import MatchRounds from 'components/tournaments/MatchRounds';
import PlacementList from 'components/tournaments/PlacementList';
import useGenericTournament from 'components/tournaments/useGenericTournament';
import {
  canGenerateNextKaiserRound,
  generateNextKaiserRound,
  getKaiserWaitingParticipant,
  startKaiserTournament,
  updateKaiserMatchResult,
} from 'logic/kaiserTournament';
import { KaiserTournament, Round } from 'types';

interface TournamentKaiserProps {
  initialTournament: KaiserTournament;
}

const getFieldName = (matchIndex: number): string => (matchIndex === 0 ? 'Kaiserfeld' : `Feld ${matchIndex + 1}`);

const TournamentKaiser: React.FC<TournamentKaiserProps> = ({ initialTournament }) => {
  const controller = useGenericTournament({ initialTournament, updateResult: updateKaiserMatchResult });
  const { tournament } = controller;

  const getPauseNote = (round: Round): string | undefined => {
    const waiting = getKaiserWaitingParticipant(tournament, round);
    return waiting === undefined ? undefined : `Pause: ${waiting}`;
  };

  return (
    <GenericTournamentPage
      actions={
        canGenerateNextKaiserRound(tournament) ? (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => controller.run(generateNextKaiserRound, 'Nächste Runde konnte nicht erzeugt werden.')}
          >
            Nächste Runde
          </Button>
        ) : undefined
      }
      controller={controller}
      start={startKaiserTournament}
    >
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 380px' } }}>
        <MatchRounds
          key={controller.revision}
          getMatchTitle={getFieldName}
          getNote={getPauseNote}
          rounds={tournament.rounds}
          onSubmit={controller.submitResult}
        />
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography sx={{ fontWeight: 700 }}>
              Runde {tournament.rounds.length}/{tournament.settings.roundsCount}
            </Typography>
            <Typography color="text.secondary" variant="body2">
              Sieger rücken ein Feld auf, Verlierer ein Feld ab. Die letzte Runde entscheidet über die Plätze.
            </Typography>
          </Paper>
          <PlacementList placements={tournament.placements ?? []} />
        </Stack>
      </Box>
    </GenericTournamentPage>
  );
};

export default TournamentKaiser;
