import { Alert, IconButton, Stack, Typography } from '@mui/material';
import React from 'react';

import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';

interface TieBreakPanelProps {
  onDecide: (order: string[]) => void;
  ties: string[][];
}

const moveUp = (tie: string[], index: number): string[] => [
  ...tie.slice(0, index - 1),
  tie[index],
  tie[index - 1],
  ...tie.slice(index + 1),
];

const TieBreakPanel: React.FC<TieBreakPanelProps> = ({ onDecide, ties }) => {
  if (ties.length === 0) {
    return null;
  }

  return (
    <Alert severity="info" sx={{ mb: 2 }}>
      <Typography sx={{ fontWeight: 800 }}>Gleichstand</Typography>
      <Typography variant="body2">
        Diese Teilnehmer sind in allen Kriterien gleich. Ohne Entscheidung gilt die alphabetische Reihenfolge.
      </Typography>
      {ties.map((tie) => (
        <Stack component="ol" key={[...tie].sort().join('|')} sx={{ mb: 0, mt: 1, pl: 2.5 }}>
          {tie.map((participant, index) => (
            <li key={participant}>
              {participant}
              {index > 0 && (
                <IconButton
                  aria-label={`${participant} nach oben`}
                  onClick={() => onDecide(moveUp(tie, index))}
                  size="small"
                >
                  <ArrowUpwardIcon fontSize="inherit" />
                </IconButton>
              )}
            </li>
          ))}
        </Stack>
      ))}
    </Alert>
  );
};

export default TieBreakPanel;
