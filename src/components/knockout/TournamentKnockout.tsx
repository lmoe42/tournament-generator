import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import React, { useState } from 'react';

import AccountTreeIcon from '@mui/icons-material/AccountTree';
import MatchRounds from 'components/tournaments/MatchRounds';
import ParticipantsModal from 'components/tournaments/ParticipantsModal';
import StandingsTable from 'components/tournaments/StandingsTable';
import TournamentPageShell from 'components/tournaments/TournamentPageShell';
import { saveTournament } from 'logic/persistence';
import {
  getKnockoutStandings,
  startKnockoutFromGroups,
  startKnockoutTournament,
  updateKnockoutMatchResult,
} from 'logic/knockoutTournament';
import { KnockoutTournament, MatchStatus, TournamentStatus } from 'types';

interface TournamentKnockoutProps {
  initialTournament: KnockoutTournament;
}

const normalizeParticipants = (participants: string[]): string[] =>
  Array.from(new Set(participants.map((participant) => participant.trim()).filter(Boolean)));

const areGroupMatchesComplete = (tournament: KnockoutTournament): boolean => {
  const groupMatches = tournament.rounds.flatMap((round) => round.matches).filter((match) => match.phase === 'group');

  return groupMatches.length > 0 && groupMatches.every((match) => match.status === MatchStatus.COMPLETED);
};

const TournamentKnockout: React.FC<TournamentKnockoutProps> = ({ initialTournament }) => {
  const [tournament, setTournament] = useState(initialTournament);
  const [participantsModalOpen, setParticipantsModalOpen] = useState(false);
  const [error, setError] = useState('');

  const updateTournament = (nextTournament: KnockoutTournament) => {
    setTournament(nextTournament);
    saveTournament(nextTournament);
  };

  const handleParticipantsUpdate = (participants: string[]) => {
    updateTournament({
      ...tournament,
      participants: normalizeParticipants(participants),
      groups: {},
      standings: [],
    });
    setParticipantsModalOpen(false);
  };

  const handleStart = () => {
    try {
      setError('');
      updateTournament(startKnockoutTournament(tournament));
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : 'Turnier konnte nicht gestartet werden.');
    }
  };

  const handleStartKnockout = () => {
    try {
      setError('');
      updateTournament(startKnockoutFromGroups(tournament));
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : 'KO-Phase konnte nicht gestartet werden.');
    }
  };

  const handleSubmit = (matchId: string, scoreA: number, scoreB: number) => {
    try {
      setError('');
      updateTournament(updateKnockoutMatchResult(tournament, matchId, scoreA, scoreB));
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Ergebnis konnte nicht gespeichert werden.');
    }
  };

  const groupRounds = tournament.rounds.filter((round) => round.phase === 'group');
  const knockoutRounds = tournament.rounds.filter(
    (round) => round.phase === 'knockout' || round.phase === 'third-place',
  );
  const canStartKnockout =
    tournament.settings.useGroupStage &&
    tournament.status === TournamentStatus.RUNNING &&
    !tournament.knockoutStarted &&
    areGroupMatchesComplete(tournament);

  return (
    <TournamentPageShell
      actions={
        canStartKnockout ? (
          <Button variant="contained" startIcon={<AccountTreeIcon />} onClick={handleStartKnockout}>
            KO-Phase starten
          </Button>
        ) : undefined
      }
      error={error}
      name={tournament.name}
      onManageParticipants={
        tournament.status === TournamentStatus.DRAFT ? () => setParticipantsModalOpen(true) : undefined
      }
      onStart={handleStart}
      participantsCount={tournament.participants.length}
      status={tournament.status}
      type={tournament.type}
    >
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', xl: 'minmax(0, 1fr) 420px' } }}>
        <Stack spacing={2}>
          {groupRounds.length > 0 && (
            <>
              <Typography variant="h6">Gruppenphase</Typography>
              <MatchRounds rounds={groupRounds} onSubmit={handleSubmit} />
            </>
          )}
          <Typography variant="h6">KO-Baum</Typography>
          <MatchRounds rounds={knockoutRounds} onSubmit={handleSubmit} />
        </Stack>

        <Stack spacing={2}>
          {tournament.groups && Object.keys(tournament.groups).length > 0 ? (
            Object.entries(tournament.groups).map(([groupId], index) => (
              <Paper key={groupId} variant="outlined" sx={{ p: 2 }}>
                <Typography variant="h6" sx={{ mb: 1 }}>
                  Gruppe {index + 1}
                </Typography>
                <StandingsTable standings={getKnockoutStandings(tournament, groupId)} />
              </Paper>
            ))
          ) : (
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="h6" sx={{ mb: 1 }}>
                Platzierungen
              </Typography>
              <StandingsTable standings={getKnockoutStandings(tournament)} />
            </Paper>
          )}
        </Stack>
      </Box>

      <ParticipantsModal
        open={participantsModalOpen}
        onClose={() => setParticipantsModalOpen(false)}
        onUpdate={handleParticipantsUpdate}
        tournament={tournament}
      />
    </TournamentPageShell>
  );
};

export default TournamentKnockout;
