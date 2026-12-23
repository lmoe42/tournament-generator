import { Paper, Typography } from '@mui/material';
import React from 'react';

import { Placement } from 'types';

interface PlacementListProps {
  placements: Placement[];
}

const PlacementList: React.FC<PlacementListProps> = ({ placements }) => (
  <Paper component="section" aria-label="Platzierungen" variant="outlined" sx={{ p: 2 }}>
    <Typography variant="h6" sx={{ mb: 1 }}>
      Platzierungen
    </Typography>
    {placements.length === 0 ? (
      <Typography color="text.secondary">Stehen fest, sobald das Turnier abgeschlossen ist.</Typography>
    ) : (
      placements.map(({ participant, place }) => (
        <Typography key={participant}>
          {place}. {participant}
        </Typography>
      ))
    )}
  </Paper>
);

export default PlacementList;
