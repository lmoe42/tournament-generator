import { Box, Button, Chip, Divider, Paper, Stack, TextField, Typography } from '@mui/material';
import React, { useEffect, useState } from 'react';

import SaveIcon from '@mui/icons-material/Save';
import { Match, MatchStatus } from 'types';

interface MatchCardProps {
  match: Match;
  title?: string;
  onSubmit?: (matchId: string, scoreA: number, scoreB: number) => void;
}

const getStatusLabel = (match: Match): string => {
  if (match.status === MatchStatus.BYE) {
    return 'Freilos';
  }

  if (match.status === MatchStatus.COMPLETED) {
    return 'Abgeschlossen';
  }

  return match.participantA && match.participantB ? 'Offen' : 'Wartet';
};

const MatchCard: React.FC<MatchCardProps> = ({ match, title = 'Match', onSubmit }) => {
  const [scoreA, setScoreA] = useState(match.result?.scoreA?.toString() ?? '');
  const [scoreB, setScoreB] = useState(match.result?.scoreB?.toString() ?? '');

  useEffect(() => {
    setScoreA(match.result?.scoreA?.toString() ?? '');
    setScoreB(match.result?.scoreB?.toString() ?? '');
  }, [match.id, match.result?.scoreA, match.result?.scoreB]);

  const canEdit = match.status !== MatchStatus.BYE && Boolean(match.participantA) && Boolean(match.participantB);

  const handleSubmit = () => {
    const parsedScoreA = Number(scoreA);
    const parsedScoreB = Number(scoreB);

    if (!Number.isFinite(parsedScoreA) || !Number.isFinite(parsedScoreB)) {
      return;
    }

    onSubmit?.(match.id, parsedScoreA, parsedScoreB);
  };

  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <Stack spacing={1.25}>
        <Stack direction="row" justifyContent="space-between" spacing={1}>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 800, textTransform: 'uppercase' }}>
            {title}
          </Typography>
          <Chip
            label={getStatusLabel(match)}
            size="small"
            variant={match.status === MatchStatus.OPEN ? 'outlined' : 'filled'}
          />
        </Stack>

        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Typography sx={{ fontWeight: match.winner === match.participantA ? 900 : 700 }}>
            {match.participantA ?? 'TBD'}
          </Typography>
          <Typography color="text.secondary">vs</Typography>
          <Typography sx={{ fontWeight: match.winner === match.participantB ? 900 : 700, textAlign: 'right' }}>
            {match.participantB ?? 'TBD'}
          </Typography>
        </Stack>

        {match.status === MatchStatus.BYE ? (
          <Typography color="text.secondary" variant="body2">
            {match.winner ? `${match.winner} zieht automatisch weiter.` : 'Der Teilnehmer steht noch nicht fest.'}
          </Typography>
        ) : (
          <>
            <Divider />
            <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: '1fr 1fr auto' }}>
              <TextField
                disabled={!canEdit}
                inputProps={{ min: 0 }}
                label={match.participantA ?? 'A'}
                onChange={(event) => setScoreA(event.target.value)}
                size="small"
                type="number"
                value={scoreA}
              />
              <TextField
                disabled={!canEdit}
                inputProps={{ min: 0 }}
                label={match.participantB ?? 'B'}
                onChange={(event) => setScoreB(event.target.value)}
                size="small"
                type="number"
                value={scoreB}
              />
              <Button
                aria-label="Ergebnis speichern"
                disabled={!canEdit || scoreA === '' || scoreB === ''}
                onClick={handleSubmit}
                sx={{ minWidth: 44, px: 1 }}
                variant="outlined"
              >
                <SaveIcon fontSize="small" />
              </Button>
            </Box>
          </>
        )}
      </Stack>
    </Paper>
  );
};

export default MatchCard;
