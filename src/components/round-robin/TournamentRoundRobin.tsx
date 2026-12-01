import { Box, Paper, Stack, Typography } from '@mui/material';
import React, { useState } from 'react';

import MatchRounds from 'components/tournaments/MatchRounds';
import ParticipantsModal from 'components/tournaments/ParticipantsModal';
import StandingsTable from 'components/tournaments/StandingsTable';
import TournamentPageShell from 'components/tournaments/TournamentPageShell';
import { saveTournament } from 'logic/persistence';
import {
  getRoundRobinStandings,
  startRoundRobinTournament,
  updateRoundRobinMatchResult,
} from 'logic/roundRobinTournament';
import { RoundRobinTournament, TournamentStatus } from 'types';

interface TournamentRoundRobinProps {
  initialTournament: RoundRobinTournament;
}

const normalizeParticipants = (participants: string[]): string[] =>
  Array.from(new Set(participants.map((participant) => participant.trim()).filter(Boolean)));

const TournamentRoundRobin: React.FC<TournamentRoundRobinProps> = ({ initialTournament }) => {
  const [tournament, setTournament] = useState(initialTournament);
  const [participantsModalOpen, setParticipantsModalOpen] = useState(false);
  const [error, setError] = useState('');

  const updateTournament = (nextTournament: RoundRobinTournament) => {
    setTournament(nextTournament);
    saveTournament(nextTournament);
  };

  const handleParticipantsUpdate = (participants: string[]) => {
    const updatedParticipants = normalizeParticipants(participants);
    updateTournament({
      ...tournament,
      participants: updatedParticipants,
      standings: updatedParticipants.map((participant) => ({
        participant,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        points: 0,
        scoreFor: 0,
        scoreAgainst: 0,
        scoreDiff: 0,
      })),
    });
    setParticipantsModalOpen(false);
  };

  const handleStart = () => {
    try {
      setError('');
      updateTournament(startRoundRobinTournament(tournament));
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : 'Turnier konnte nicht gestartet werden.');
    }
  };

  const handleSubmit = (matchId: string, scoreA: number, scoreB: number) => {
    try {
      setError('');
      updateTournament(updateRoundRobinMatchResult(tournament, matchId, scoreA, scoreB));
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Ergebnis konnte nicht gespeichert werden.');
    }
  };

  return (
    <TournamentPageShell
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
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 360px' } }}>
        <MatchRounds rounds={tournament.rounds} onSubmit={handleSubmit} />
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              Tabelle
            </Typography>
            <StandingsTable standings={getRoundRobinStandings(tournament)} />
          </Paper>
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

export default TournamentRoundRobin;
