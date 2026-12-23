import { Box, Button, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import React, { useState } from 'react';

import FlagIcon from '@mui/icons-material/Flag';
import UndoIcon from '@mui/icons-material/Undo';
import ConfirmDialog from 'components/tournaments/ConfirmDialog';
import GenericTournamentPage from 'components/tournaments/GenericTournamentPage';
import MatchCard from 'components/tournaments/MatchCard';
import useGenericTournament from 'components/tournaments/useGenericTournament';
import {
  finishLadderTournament,
  getLadderChallenges,
  getLadderOpponents,
  getLadderRanking,
  recordLadderChallenge,
  startLadderTournament,
  undoLadderChallenge,
} from 'logic/ladderTournament';
import { LadderTournament, MatchStatus, TournamentStatus } from 'types';

interface TournamentLadderProps {
  initialTournament: LadderTournament;
}

const emptySelection = { challenger: '', opponent: '' };

const TournamentLadder: React.FC<TournamentLadderProps> = ({ initialTournament }) => {
  const [selection, setSelection] = useState(emptySelection);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const controller = useGenericTournament({
    initialTournament,
    updateResult: (current: LadderTournament, _matchId, challengerScore, opponentScore) => {
      const next = recordLadderChallenge(
        current,
        selection.challenger,
        selection.opponent,
        challengerScore,
        opponentScore,
      );
      setSelection(emptySelection);
      return next;
    },
  });
  const { tournament } = controller;
  const isRunning = tournament.status === TournamentStatus.RUNNING;
  const ranking = getLadderRanking(tournament);
  const challenges = getLadderChallenges(tournament);
  // The top of the ladder has nobody to challenge.
  const challengers = ranking.slice(1);
  // Undoing or resetting can make an earlier selection invalid.
  const challenger = challengers.includes(selection.challenger) ? selection.challenger : '';
  const opponents = getLadderOpponents(tournament, challenger);
  const opponent = opponents.includes(selection.opponent) ? selection.opponent : '';

  return (
    <GenericTournamentPage
      actions={
        isRunning && challenges.length > 0 ? (
          <Button variant="contained" startIcon={<FlagIcon />} onClick={() => setConfirmFinish(true)}>
            Turnier beenden
          </Button>
        ) : undefined
      }
      controller={controller}
      start={startLadderTournament}
    >
      {tournament.status !== TournamentStatus.DRAFT && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 380px' } }}>
          <Stack spacing={2}>
            {isRunning && (
              <Paper component="section" aria-label="Neue Herausforderung" variant="outlined" sx={{ p: 2 }}>
                <Typography variant="h6">Neue Herausforderung</Typography>
                <Typography color="text.secondary" variant="body2">
                  Gegner dürfen höchstens {tournament.settings.challengeRange}{' '}
                  {tournament.settings.challengeRange === 1 ? 'Platz' : 'Plätze'} weiter oben stehen. Gewinnt der
                  Herausforderer, tauschen beide die Plätze.
                </Typography>
                <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: '1fr 1fr', my: 2 }}>
                  <TextField
                    select
                    label="Herausforderer"
                    value={challenger}
                    onChange={(event) => setSelection({ challenger: event.target.value, opponent: '' })}
                  >
                    {challengers.map((participant) => (
                      <MenuItem key={participant} value={participant}>
                        {participant}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    disabled={!challenger}
                    label="Gegner"
                    value={opponent}
                    onChange={(event) => setSelection({ challenger, opponent: event.target.value })}
                  >
                    {opponents.map((participant) => (
                      <MenuItem key={participant} value={participant}>
                        {participant}
                      </MenuItem>
                    ))}
                  </TextField>
                </Box>
                {opponent && (
                  <MatchCard
                    key={JSON.stringify([challenger, opponent])}
                    match={{
                      id: 'new-challenge',
                      roundId: 'new-challenge',
                      roundNumber: 1,
                      phase: 'ladder',
                      participantA: challenger,
                      participantB: opponent,
                      status: MatchStatus.OPEN,
                    }}
                    title="Herausforderung"
                    onSubmit={controller.submitResult}
                  />
                )}
              </Paper>
            )}

            <Paper component="section" aria-label="Herausforderungen" variant="outlined" sx={{ p: 2 }}>
              <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
                <Typography variant="h6">Herausforderungen</Typography>
                {isRunning && challenges.length > 0 && (
                  <Button
                    startIcon={<UndoIcon />}
                    onClick={() =>
                      controller.run(undoLadderChallenge, 'Herausforderung konnte nicht rückgängig gemacht werden.')
                    }
                  >
                    Letzte Herausforderung rückgängig
                  </Button>
                )}
              </Stack>
              {challenges.length === 0 ? (
                <Typography color="text.secondary">Noch keine Herausforderung gespielt.</Typography>
              ) : (
                <Box component="ol" sx={{ mb: 0, pl: 3 }}>
                  {challenges.map((challenge, index) => (
                    <Typography component="li" key={index}>
                      {challenge.challenger} gegen {challenge.opponent}:{' '}
                      <strong>
                        {challenge.challengerScore}:{challenge.opponentScore}
                      </strong>
                    </Typography>
                  ))}
                </Box>
              )}
            </Paper>
          </Stack>

          <Paper component="section" aria-label="Rangliste" variant="outlined" sx={{ alignSelf: 'start', p: 2 }}>
            <Typography variant="h6">Rangliste</Typography>
            <Box component="ol" sx={{ mb: 0, pl: 3 }}>
              {ranking.map((participant) => (
                <Typography component="li" key={participant}>
                  {participant}
                </Typography>
              ))}
            </Box>
          </Paper>
        </Box>
      )}

      {confirmFinish && (
        <ConfirmDialog
          title="Turnier beenden?"
          confirmLabel="Turnier beenden"
          onCancel={() => setConfirmFinish(false)}
          onConfirm={() => {
            setConfirmFinish(false);
            controller.run(finishLadderTournament, 'Turnier konnte nicht beendet werden.');
          }}
        >
          Die aktuelle Rangliste wird zum Endstand. Danach sind keine weiteren Herausforderungen möglich.
        </ConfirmDialog>
      )}
    </GenericTournamentPage>
  );
};

export default TournamentLadder;
