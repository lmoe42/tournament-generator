import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import React from 'react';

import AddIcon from '@mui/icons-material/Add';
import LobbyCard from 'components/free-for-all/LobbyCard';
import GenericTournamentPage from 'components/tournaments/GenericTournamentPage';
import StandingsTable from 'components/tournaments/StandingsTable';
import TieBreakPanel from 'components/tournaments/TieBreakPanel';
import useGenericTournament from 'components/tournaments/useGenericTournament';
import {
  canGenerateNextFreeForAllRound,
  decideFreeForAllTie,
  enterFreeForAllResult,
  generateNextFreeForAllRound,
  getFreeForAllLobbies,
  getFreeForAllStandings,
  getFreeForAllTies,
  startFreeForAllTournament,
} from 'logic/freeForAllTournament';
import { FreeForAllTournament, TournamentStatus } from 'types';

interface TournamentFreeForAllProps {
  initialTournament: FreeForAllTournament;
}

const TournamentFreeForAll: React.FC<TournamentFreeForAllProps> = ({ initialTournament }) => {
  const controller = useGenericTournament({ initialTournament, updateResult: enterFreeForAllResult });
  const { tournament } = controller;
  const { lobbySize, roundsCount } = tournament.settings;

  return (
    <GenericTournamentPage
      actions={
        canGenerateNextFreeForAllRound(tournament) ? (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => controller.run(generateNextFreeForAllRound, 'Nächste Runde konnte nicht erzeugt werden.')}
          >
            Nächste Runde
          </Button>
        ) : undefined
      }
      controller={controller}
      start={startFreeForAllTournament}
    >
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1fr) 420px' } }}>
        <Stack key={controller.revision} spacing={2}>
          {tournament.rounds.length === 0 && (
            <Paper variant="outlined" sx={{ p: 3, textAlign: 'center' }}>
              <Typography color="text.secondary">Noch keine Lobbys generiert.</Typography>
            </Paper>
          )}
          {tournament.rounds.map((round) => (
            <Paper key={round.id} variant="outlined" sx={{ p: 2 }}>
              <Typography variant="h6" sx={{ mb: 1.5 }}>
                {round.name}
              </Typography>
              <Box
                sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' } }}
              >
                {getFreeForAllLobbies(tournament, round.roundNumber).map((lobby, index) => (
                  <LobbyCard
                    key={lobby.id}
                    label={`${round.name} – Lobby ${index + 1}`}
                    lobby={lobby}
                    title={`Lobby ${index + 1}`}
                    onSubmit={controller.submitResult}
                  />
                ))}
              </Box>
            </Paper>
          ))}
        </Stack>
        <Paper variant="outlined" sx={{ alignSelf: 'start', p: 2 }}>
          <Typography variant="h6" sx={{ mb: 1 }}>
            Tabelle
          </Typography>
          <Typography color="text.secondary" variant="body2" sx={{ mb: 2 }}>
            Runde {tournament.rounds.length}/{roundsCount}. Je Lobby werden die Plätze eingetragen: Platz 1 gibt{' '}
            {lobbySize} Punkte, jeder weitere Platz einen weniger. S zählt die ersten Plätze.
          </Typography>
          {tournament.status === TournamentStatus.COMPLETED && (
            <TieBreakPanel
              ties={getFreeForAllTies(tournament)}
              onDecide={(order) => controller.update(decideFreeForAllTie(tournament, order))}
            />
          )}
          <StandingsTable standings={getFreeForAllStandings(tournament)} showDuelStats={false} />
        </Paper>
      </Box>
    </GenericTournamentPage>
  );
};

export default TournamentFreeForAll;
