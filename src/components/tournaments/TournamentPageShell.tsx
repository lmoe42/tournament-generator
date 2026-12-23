import { Alert, Box, Button, Chip, Stack, Typography } from '@mui/material';
import React from 'react';

import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import GroupIcon from '@mui/icons-material/Group';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { TournamentStatus, TournamentTypes } from 'types';
import { useNavigate } from 'react-router-dom';

interface TournamentPageShellProps {
  actions?: React.ReactNode;
  children: React.ReactNode;
  error?: string;
  name: string;
  onManageParticipants?: () => void;
  onReset?: () => void;
  onStart?: () => void;
  participantsCount: number;
  status?: TournamentStatus;
  type: TournamentTypes;
}

const statusLabel: Record<TournamentStatus, string> = {
  [TournamentStatus.DRAFT]: 'Entwurf',
  [TournamentStatus.RUNNING]: 'Laeuft',
  [TournamentStatus.COMPLETED]: 'Abgeschlossen',
};

const TournamentPageShell: React.FC<TournamentPageShellProps> = ({
  actions,
  children,
  error,
  name,
  onManageParticipants,
  onReset,
  onStart,
  participantsCount,
  status = TournamentStatus.DRAFT,
  type,
}) => {
  const navigate = useNavigate();

  return (
    <Box sx={{ px: { xs: 2, md: 3 }, py: { xs: 2, md: 3 } }}>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2} sx={{ mb: 2.5 }}>
        <Box>
          <Typography variant="overline" color="primary" sx={{ fontWeight: 800 }}>
            {type}
          </Typography>
          <Typography variant="h4">{name}</Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
            <Chip
              label={statusLabel[status]}
              size="small"
              color={status === TournamentStatus.COMPLETED ? 'secondary' : 'default'}
            />
            <Chip label={`${participantsCount} Teilnehmer`} size="small" variant="outlined" />
          </Stack>
        </Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/tournaments')}>
            Uebersicht
          </Button>
          {onManageParticipants && (
            <Button variant="outlined" startIcon={<GroupIcon />} onClick={onManageParticipants}>
              Teilnehmer
            </Button>
          )}
          {onReset && (
            <Button variant="outlined" color="error" startIcon={<RestartAltIcon />} onClick={onReset}>
              Zurücksetzen
            </Button>
          )}
          {onStart && status === TournamentStatus.DRAFT && (
            <Button variant="contained" startIcon={<PlayArrowIcon />} onClick={onStart}>
              Starten
            </Button>
          )}
          {status === TournamentStatus.COMPLETED && (
            <Button
              variant="contained"
              startIcon={<EmojiEventsIcon />}
              onClick={() => navigate(`/tournament/${encodeURIComponent(name)}/results`)}
            >
              Ergebnisse
            </Button>
          )}
          {actions}
        </Stack>
      </Stack>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      {children}
    </Box>
  );
};

export default TournamentPageShell;
