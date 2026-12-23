import { Button, Paper, Stack, Typography } from '@mui/material';
import React from 'react';

import ShuffleIcon from '@mui/icons-material/Shuffle';

interface SeedingListProps {
  onShuffle: () => void;
  participants: string[];
}

const SeedingList: React.FC<SeedingListProps> = ({ onShuffle, participants }) => (
  <Paper component="section" aria-label="Setzliste" variant="outlined" sx={{ mb: 2, p: 2 }}>
    <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
      <Typography variant="h6">Setzliste</Typography>
      <Button disabled={participants.length < 2} onClick={onShuffle} startIcon={<ShuffleIcon />}>
        Zufällig setzen
      </Button>
    </Stack>
    <Typography color="text.secondary" variant="body2">
      Die Reihenfolge bestimmt die Paarungen beim Start.
    </Typography>
    <Stack component="ol" sx={{ columns: { sm: 2, md: 3 }, display: 'block', mb: 0, pl: 3 }}>
      {participants.map((participant) => (
        <Typography component="li" key={participant}>
          {participant}
        </Typography>
      ))}
    </Stack>
  </Paper>
);

export default SeedingList;
