import { Box, Typography } from '@mui/material';
import React from 'react';

import MatchCard from 'components/tournaments/MatchCard';
import MatchRounds from 'components/tournaments/MatchRounds';
import { Match, Round } from 'types';

interface BracketProps {
  label: string;
  onSubmit?: (matchId: string, scoreA: number, scoreB: number) => void;
  rounds: Round[];
  /** In a loser bracket only every second round halves the number of matches. */
  variant?: 'single' | 'loser';
}

const COLUMN_WIDTH = 260;
const GAP = 32;
// Tall enough for a card with score fields, so all slots of a column have the same height and the lines meet.
const SLOT_MIN_HEIGHT = 160;
const LINE = '2px solid';

const getSlotCount = (roundIndex: number, roundCount: number, variant: 'single' | 'loser'): number => {
  const roundsUntilEnd = roundCount - 1 - roundIndex;
  return 2 ** (variant === 'loser' ? Math.floor(roundsUntilEnd / 2) : roundsUntilEnd);
};

/** Match ids end with the position in the round; loser bracket rounds can have gaps because of byes. */
const getSlotIndex = (match: Match): number => Number(match.id.match(/-m(\d+)$/)?.[1] ?? 1) - 1;

const Bracket: React.FC<BracketProps> = ({ label, onSubmit, rounds, variant = 'single' }) => {
  if (rounds.length === 0) {
    return <MatchRounds rounds={rounds} />;
  }

  return (
    <Box component="section" aria-label={label} tabIndex={0} sx={{ overflowX: 'auto', pb: 1 }}>
      <Box sx={{ display: 'flex', gap: `${GAP}px`, width: 'max-content' }}>
        {rounds.map((round, roundIndex) => {
          const slotCount = getSlotCount(roundIndex, rounds.length, variant);
          const previousRoundHalves = getSlotCount(roundIndex - 1, rounds.length, variant) > slotCount;
          const hasNextRound = roundIndex < rounds.length - 1;
          const nextRoundHalves = hasNextRound && getSlotCount(roundIndex + 1, rounds.length, variant) < slotCount;

          return (
            <Box key={round.id} sx={{ display: 'flex', flexDirection: 'column', width: COLUMN_WIDTH }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, mb: 1, textAlign: 'center' }}>
                {round.name}
              </Typography>
              {Array.from({ length: slotCount }, (_, slotIndex) => {
                const match = round.matches.find((candidate) => getSlotIndex(candidate) === slotIndex);
                const isUpper = slotIndex % 2 === 0;
                const hasPreviousMatch = rounds[roundIndex - 1]?.matches.some((candidate) => {
                  const previousSlot = getSlotIndex(candidate);
                  return (previousRoundHalves ? Math.floor(previousSlot / 2) : previousSlot) === slotIndex;
                });

                return (
                  <Box
                    key={slotIndex}
                    sx={{
                      alignItems: 'center',
                      display: 'flex',
                      flex: '1 1 0',
                      minHeight: SLOT_MIN_HEIGHT,
                      position: 'relative',
                      py: 0.75,
                      ...(match &&
                        hasPreviousMatch && {
                          '&::before': {
                            borderTop: LINE,
                            borderColor: 'divider',
                            content: '""',
                            left: -GAP / 2,
                            position: 'absolute',
                            top: '50%',
                            width: GAP / 2,
                          },
                        }),
                      ...(match &&
                        hasNextRound && {
                          '&::after': {
                            content: '""',
                            position: 'absolute',
                            right: -GAP / 2,
                            width: GAP / 2,
                            ...(!nextRoundHalves && { borderTop: LINE, top: '50%' }),
                            ...(nextRoundHalves &&
                              isUpper && { borderRight: LINE, borderTop: LINE, bottom: 0, top: '50%' }),
                            ...(nextRoundHalves &&
                              !isUpper && { borderBottom: LINE, borderRight: LINE, bottom: '50%', top: 0 }),
                            borderColor: 'divider',
                          },
                        }),
                    }}
                  >
                    {match && (
                      <Box sx={{ width: '100%' }}>
                        <MatchCard match={match} onSubmit={onSubmit} />
                      </Box>
                    )}
                  </Box>
                );
              })}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
};

export default Bracket;
