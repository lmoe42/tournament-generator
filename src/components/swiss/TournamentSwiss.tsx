import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import React, { useState } from 'react';

import AddIcon from '@mui/icons-material/Add';
import MatchRounds from 'components/tournaments/MatchRounds';
import ParticipantsModal from 'components/tournaments/ParticipantsModal';
import StandingsTable from 'components/tournaments/StandingsTable';
import TournamentPageShell from 'components/tournaments/TournamentPageShell';
import { saveTournament } from 'logic/persistence';
import {
  generateNextSwissRound,
  getSwissStandings,
  startSwissTournament,
  updateSwissMatchResult,
} from 'logic/swissTournament';
import { MatchStatus, SwissTournament, TournamentStatus } from 'types';

interface TournamentSwissProps {
  initialTournament: SwissTournament;
}

const normalizeParticipants = (participants: string[]): string[] =>
  Array.from(new Set(participants.map((participant) => participant.trim()).filter(Boolean)));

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
  const [tournament, setTournament] = useState(initialTournament);
  const [participantsModalOpen, setParticipantsModalOpen] = useState(false);
  const [error, setError] = useState('');

  const updateTournament = (nextTournament: SwissTournament) => {
    setTournament(nextTournament);
    saveTournament(nextTournament);
  };

  const handleParticipantsUpdate = (participants: string[]) => {
    const updatedParticipants = normalizeParticipants(participants);
    updateTournament({
      ...tournament,
      participants: updatedParticipants,
      standings: [],
      byeParticipants: [],
    });
    setParticipantsModalOpen(false);
  };

  const handleStart = () => {
    try {
      setError('');
      updateTournament(startSwissTournament(tournament));
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : 'Turnier konnte nicht gestartet werden.');
    }
  };

  const handleGenerateNextRound = () => {
    try {
      setError('');
      updateTournament(generateNextSwissRound(tournament));
    } catch (roundError) {
      setError(roundError instanceof Error ? roundError.message : 'Naechste Runde konnte nicht erzeugt werden.');
    }
  };

  const handleSubmit = (matchId: string, scoreA: number, scoreB: number) => {
    try {
      setError('');
      updateTournament(updateSwissMatchResult(tournament, matchId, scoreA, scoreB));
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Ergebnis konnte nicht gespeichert werden.');
    }
  };

  const canGenerateRound =
    tournament.status === TournamentStatus.RUNNING &&
    tournament.generatedRounds < tournament.settings.roundsCount &&
    isLatestRoundComplete(tournament);

  return (
    <TournamentPageShell
      actions={
        canGenerateRound ? (
          <Button variant="contained" startIcon={<AddIcon />} onClick={handleGenerateNextRound}>
            Naechste Runde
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
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 380px' } }}>
        <MatchRounds rounds={tournament.rounds} onSubmit={handleSubmit} />
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              Tabelle
            </Typography>
            <Typography color="text.secondary" variant="body2" sx={{ mb: 2 }}>
              Runde {tournament.generatedRounds}/{tournament.settings.roundsCount}
            </Typography>
            <StandingsTable standings={getSwissStandings(tournament)} showBuchholz />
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

export default TournamentSwiss;
