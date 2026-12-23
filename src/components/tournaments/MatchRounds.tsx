import { Box, Paper, Stack, Typography } from '@mui/material';
import React from 'react';

import MatchCard from 'components/tournaments/MatchCard';
import { Match, Round } from 'types';

interface MatchRoundsProps {
  /** Heading of a match card, by the position of the match in its round. */
  getMatchTitle?: (matchIndex: number) => string;
  /** Extra line below the round name. */
  getNote?: (round: Round) => string | undefined;
  rounds: Round[];
  onSubmit?: (matchId: string, scoreA: number, scoreB: number) => void;
}

const MatchRounds: React.FC<MatchRoundsProps> = ({ getMatchTitle, getNote, rounds, onSubmit }) => {
  if (rounds.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 3, textAlign: 'center' }}>
        <Typography color="text.secondary">Noch keine Paarungen generiert.</Typography>
      </Paper>
    );
  }

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {rounds.map((round) => {
        const note = getNote?.(round);
        return (
          <Paper key={round.id} variant="outlined" sx={{ p: 2 }}>
            <Stack spacing={1.5}>
              <Typography variant="h6">{round.name}</Typography>
              {note && (
                <Typography color="text.secondary" variant="body2">
                  {note}
                </Typography>
              )}
              <Box
                sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' } }}
              >
                {round.matches.map((match: Match, index) => (
                  <MatchCard key={match.id} match={match} title={getMatchTitle?.(index)} onSubmit={onSubmit} />
                ))}
              </Box>
            </Stack>
          </Paper>
        );
      })}
    </Box>
  );
};

export default MatchRounds;
