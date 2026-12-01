import { Box, Paper, Stack, Typography } from '@mui/material';
import React, { useState } from 'react';

import MatchRounds from 'components/tournaments/MatchRounds';
import ParticipantsModal from 'components/tournaments/ParticipantsModal';
import StandingsTable from 'components/tournaments/StandingsTable';
import TournamentPageShell from 'components/tournaments/TournamentPageShell';
import { saveTournament } from 'logic/persistence';
import {
  getDoubleEliminationStandings,
  startDoubleEliminationTournament,
  updateDoubleEliminationMatchResult,
} from 'logic/doubleEliminationTournament';
import { DoubleEliminationTournament, TournamentStatus } from 'types';

interface TournamentDoubleEliminationProps {
  initialTournament: DoubleEliminationTournament;
}

const normalizeParticipants = (participants: string[]): string[] =>
  Array.from(new Set(participants.map((participant) => participant.trim()).filter(Boolean)));

const TournamentDoubleElimination: React.FC<TournamentDoubleEliminationProps> = ({ initialTournament }) => {
  const [tournament, setTournament] = useState(initialTournament);
  const [participantsModalOpen, setParticipantsModalOpen] = useState(false);
  const [error, setError] = useState('');

  const updateTournament = (nextTournament: DoubleEliminationTournament) => {
    setTournament(nextTournament);
    saveTournament(nextTournament);
  };

  const handleParticipantsUpdate = (participants: string[]) => {
    const updatedParticipants = normalizeParticipants(participants);
    updateTournament({
      ...tournament,
      participants: updatedParticipants,
      losses: Object.fromEntries(updatedParticipants.map((participant) => [participant, 0])),
      eliminated: [],
      standings: [],
    });
    setParticipantsModalOpen(false);
  };

  const handleStart = () => {
    try {
      setError('');
      updateTournament(startDoubleEliminationTournament(tournament));
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : 'Turnier konnte nicht gestartet werden.');
    }
  };

  const handleSubmit = (matchId: string, scoreA: number, scoreB: number) => {
    try {
      setError('');
      updateTournament(updateDoubleEliminationMatchResult(tournament, matchId, scoreA, scoreB));
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Ergebnis konnte nicht gespeichert werden.');
    }
  };

  const winnerRounds = tournament.rounds.filter((round) => round.phase === 'winner-bracket');
  const loserRounds = tournament.rounds.filter((round) => round.phase === 'loser-bracket');
  const grandFinalRounds = tournament.rounds.filter((round) => round.phase === 'grand-final');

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
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', xl: 'minmax(0, 1fr) 420px' } }}>
        <Stack spacing={2}>
          <Typography variant="h6">Winner Bracket</Typography>
          <MatchRounds rounds={winnerRounds} onSubmit={handleSubmit} />
          <Typography variant="h6">Loser Bracket</Typography>
          <MatchRounds rounds={loserRounds} onSubmit={handleSubmit} />
          <Typography variant="h6">Grand Final</Typography>
          <MatchRounds rounds={grandFinalRounds} onSubmit={handleSubmit} />
        </Stack>

        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              Stand
            </Typography>
            <StandingsTable standings={getDoubleEliminationStandings(tournament)} showLossesCount />
          </Paper>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              Ausgeschieden
            </Typography>
            {tournament.eliminated.length === 0 ? (
              <Typography color="text.secondary">Noch niemand ausgeschieden.</Typography>
            ) : (
              tournament.eliminated.map((participant) => (
                <Typography key={participant} sx={{ fontWeight: 700 }}>
                  {participant}
                </Typography>
              ))
            )}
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

export default TournamentDoubleElimination;
