import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import React from 'react';

import AddIcon from '@mui/icons-material/Add';
import GenericTournamentPage from 'components/tournaments/GenericTournamentPage';
import MatchRounds from 'components/tournaments/MatchRounds';
import StandingsTable from 'components/tournaments/StandingsTable';
import TieBreakPanel from 'components/tournaments/TieBreakPanel';
import useGenericTournament from 'components/tournaments/useGenericTournament';
import {
  generateNextSwissRound,
  getSwissStandings,
  getSwissTies,
  getSwissWarnings,
  startSwissTournament,
  updateSwissMatchResult,
} from 'logic/swissTournament';
import { applyTieBreakOrder } from 'logic/tieBreak';
import { MatchStatus, SwissTournament, TournamentStatus } from 'types';

interface TournamentSwissProps {
  initialTournament: SwissTournament;
}

const isLatestRoundComplete = (tournament: SwissTournament): boolean => {
  const latestRound = tournament.rounds[tournament.rounds.length - 1];

  if (!latestRound) {
    return false;
  }

  return latestRound.matches
    .filter((match) => match.status !== MatchStatus.BYE)
    .every((match) => match.status === MatchStatus.COMPLETED);
};

const TournamentSwiss: React.FC<TournamentSwissProps> = ({ initialTournament }) => {
  const controller = useGenericTournament({ initialTournament, updateResult: updateSwissMatchResult });
  const { tournament } = controller;

  const handleDecideTie = (order: string[]) => {
    const decided = applyTieBreakOrder(tournament, order);
    controller.update({ ...decided, standings: getSwissStandings(decided) });
  };

  const canGenerateRound =
    tournament.status === TournamentStatus.RUNNING &&
    tournament.generatedRounds < tournament.settings.roundsCount &&
    isLatestRoundComplete(tournament);

  return (
    <GenericTournamentPage
      actions={
        canGenerateRound ? (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => controller.run(generateNextSwissRound, 'Naechste Runde konnte nicht erzeugt werden.')}
          >
            Naechste Runde
          </Button>
        ) : undefined
      }
      controller={controller}
      start={startSwissTournament}
    >
      {tournament.status === TournamentStatus.DRAFT &&
        getSwissWarnings(tournament.participants.length, tournament.settings.roundsCount).map((warning) => (
          <Alert key={warning} severity="warning" sx={{ mb: 2 }}>
            {warning}
          </Alert>
        ))}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 380px' } }}>
        <MatchRounds key={controller.revision} rounds={tournament.rounds} onSubmit={controller.submitResult} />
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              Tabelle
            </Typography>
            <Typography color="text.secondary" variant="body2" sx={{ mb: 2 }}>
              Runde {tournament.generatedRounds}/{tournament.settings.roundsCount}
            </Typography>
            {tournament.status === TournamentStatus.COMPLETED && (
              <TieBreakPanel ties={getSwissTies(tournament)} onDecide={handleDecideTie} />
            )}
            <StandingsTable standings={getSwissStandings(tournament)} showBuchholz />
          </Paper>
        </Stack>
      </Box>
    </GenericTournamentPage>
  );
};

export default TournamentSwiss;
