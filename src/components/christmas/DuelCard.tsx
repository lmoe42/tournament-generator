import React, { useEffect, useState } from 'react';
import { Box, Button, Chip, Divider, Paper, Stack, TextField, Typography } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { ChristmasDuel, ChristmasMatchKind } from 'types';
import { CHRISTMAS_MATCH_KINDS, isChristmasDuelComplete } from 'logic/christmasTournament';

interface DuelCardProps {
  duel: ChristmasDuel;
  editable: boolean;
  onSubmit: (duelId: string, kind: ChristmasMatchKind, scoreA: number, scoreB: number) => void;
}

const sidesOf = (duel: ChristmasDuel, kind: ChristmasMatchKind): [string, string] => {
  switch (kind) {
    case 'A':
      return [duel.team1.playerA, duel.team2.playerA];
    case 'B':
      return [duel.team1.playerB, duel.team2.playerB];
    case 'team':
      return [`${duel.team1.playerA} / ${duel.team1.playerB}`, `${duel.team2.playerA} / ${duel.team2.playerB}`];
  }
};

const kindLabel: Record<ChristmasMatchKind, string> = {
  A: 'Einzel A',
  B: 'Einzel B',
  team: 'Team-Match',
};

const MatchRow: React.FC<{
  duel: ChristmasDuel;
  kind: ChristmasMatchKind;
  editable: boolean;
  onSubmit: DuelCardProps['onSubmit'];
}> = ({ duel, kind, editable, onSubmit }) => {
  const result = duel.results[kind];
  const [scoreA, setScoreA] = useState(result?.scoreA?.toString() ?? '');
  const [scoreB, setScoreB] = useState(result?.scoreB?.toString() ?? '');
  const [sideA, sideB] = sidesOf(duel, kind);

  useEffect(() => {
    setScoreA(result?.scoreA?.toString() ?? '');
    setScoreB(result?.scoreB?.toString() ?? '');
  }, [duel.id, result?.scoreA, result?.scoreB]);

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 800, textTransform: 'uppercase' }}>
        {kindLabel[kind]}
      </Typography>
      <Box sx={{ alignItems: 'center', display: 'grid', gap: 1, gridTemplateColumns: '1fr 1fr auto', mt: 0.5 }}>
        <TextField
          disabled={!editable}
          inputProps={{ min: 0, max: 3 }}
          label={sideA}
          onChange={(event) => setScoreA(event.target.value)}
          size="small"
          type="number"
          value={scoreA}
        />
        <TextField
          disabled={!editable}
          inputProps={{ min: 0, max: 3 }}
          label={sideB}
          onChange={(event) => setScoreB(event.target.value)}
          size="small"
          type="number"
          value={scoreB}
        />
        <Button
          aria-label={`Ergebnis ${kindLabel[kind]} speichern`}
          disabled={!editable || scoreA === '' || scoreB === ''}
          onClick={() => onSubmit(duel.id, kind, Number(scoreA), Number(scoreB))}
          sx={{ minWidth: 44, px: 1 }}
          variant="outlined"
        >
          <SaveIcon fontSize="small" />
        </Button>
      </Box>
    </Box>
  );
};

const DuelCard: React.FC<DuelCardProps> = ({ duel, editable, onSubmit }) => (
  <Paper variant="outlined" sx={{ p: 1.5 }}>
    <Stack spacing={1.25}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
        <Typography sx={{ fontWeight: 800 }}>
          {duel.team1.playerA} / {duel.team1.playerB}
          <Typography component="span" color="text.secondary" sx={{ mx: 1 }}>
            vs
          </Typography>
          {duel.team2.playerA} / {duel.team2.playerB}
        </Typography>
        <Chip
          label={isChristmasDuelComplete(duel) ? 'Abgeschlossen' : 'Offen'}
          size="small"
          variant={isChristmasDuelComplete(duel) ? 'filled' : 'outlined'}
        />
      </Stack>
      <Divider />
      {CHRISTMAS_MATCH_KINDS.map((kind) => (
        <MatchRow key={kind} duel={duel} kind={kind} editable={editable} onSubmit={onSubmit} />
      ))}
    </Stack>
  </Paper>
);

export default DuelCard;
