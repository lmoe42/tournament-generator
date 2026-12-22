import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import React from 'react';

import AccountTreeIcon from '@mui/icons-material/AccountTree';
import Bracket from 'components/tournaments/Bracket';
import GenericTournamentPage from 'components/tournaments/GenericTournamentPage';
import MatchRounds from 'components/tournaments/MatchRounds';
import PlacementList from 'components/tournaments/PlacementList';
import StandingsTable from 'components/tournaments/StandingsTable';
import TieBreakPanel from 'components/tournaments/TieBreakPanel';
import useGenericTournament from 'components/tournaments/useGenericTournament';
import {
  getKnockoutStandings,
  getKnockoutTies,
  repairKnockoutTournament,
  startKnockoutFromGroups,
  startKnockoutTournament,
  updateKnockoutMatchResult,
} from 'logic/knockoutTournament';
import { applyTieBreakOrder } from 'logic/tieBreak';
import { KnockoutTournament, MatchStatus, TournamentStatus } from 'types';

interface TournamentKnockoutProps {
  initialTournament: KnockoutTournament;
}

const areGroupMatchesComplete = (tournament: KnockoutTournament): boolean => {
  const groupMatches = tournament.rounds.flatMap((round) => round.matches).filter((match) => match.phase === 'group');

  return groupMatches.length > 0 && groupMatches.every((match) => match.status === MatchStatus.COMPLETED);
};

const TournamentKnockout: React.FC<TournamentKnockoutProps> = ({ initialTournament }) => {
  const controller = useGenericTournament({
    initialTournament,
    repair: repairKnockoutTournament,
    updateResult: updateKnockoutMatchResult,
  });
  const { submitResult, tournament } = controller;

  const groupRounds = tournament.rounds.filter((round) => round.phase === 'group');
  const knockoutRounds = tournament.rounds.filter((round) => round.phase === 'knockout');
  const thirdPlaceRounds = tournament.rounds.filter((round) => round.phase === 'third-place');
  const canStartKnockout =
    tournament.settings.useGroupStage &&
    tournament.status === TournamentStatus.RUNNING &&
    !tournament.knockoutStarted &&
    areGroupMatchesComplete(tournament);

  return (
    <GenericTournamentPage
      actions={
        canStartKnockout ? (
          <Button
            variant="contained"
            startIcon={<AccountTreeIcon />}
            onClick={() => controller.run(startKnockoutFromGroups, 'KO-Phase konnte nicht gestartet werden.')}
          >
            KO-Phase starten
          </Button>
        ) : undefined
      }
      controller={controller}
      start={startKnockoutTournament}
    >
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', xl: 'minmax(0, 1fr) 420px' },
        }}
      >
        <Stack key={controller.revision} spacing={2} sx={{ minWidth: 0 }}>
          {groupRounds.length > 0 && (
            <>
              <Typography variant="h6">Gruppenphase</Typography>
              <MatchRounds rounds={groupRounds} onSubmit={submitResult} />
            </>
          )}
          <Typography variant="h6">KO-Baum</Typography>
          <Bracket label="KO-Baum" rounds={knockoutRounds} onSubmit={submitResult} />
          {thirdPlaceRounds.length > 0 && <MatchRounds rounds={thirdPlaceRounds} onSubmit={submitResult} />}
        </Stack>

        <Stack spacing={2}>
          <PlacementList placements={tournament.placements ?? []} />
          {Object.keys(tournament.groups ?? {}).map((groupId, index) => (
            <Paper key={groupId} variant="outlined" sx={{ p: 2 }}>
              <Typography variant="h6" sx={{ mb: 1 }}>
                Gruppe {index + 1}
              </Typography>
              {canStartKnockout && (
                <TieBreakPanel
                  ties={getKnockoutTies(tournament, groupId)}
                  onDecide={(order) => controller.update(applyTieBreakOrder(tournament, order))}
                />
              )}
              <StandingsTable standings={getKnockoutStandings(tournament, groupId)} />
            </Paper>
          ))}
        </Stack>
      </Box>
    </GenericTournamentPage>
  );
};

export default TournamentKnockout;
