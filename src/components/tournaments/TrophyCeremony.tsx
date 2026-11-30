import { Box, Button, Stack, Typography } from '@mui/material';
import React, { useEffect, useState } from 'react';

import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import Confetti from 'react-confetti';
import Trophy1 from 'assets/trophy1.svg';
import Trophy2 from 'assets/trophy2.svg';
import Trophy3 from 'assets/trophy3.svg';
import { getTournament } from 'logic/persistence';
import { TournamentTypes } from 'types';
import { useNavigate } from 'react-router-dom';
import { useParams } from 'react-router-dom';
import { useWindowSize } from '@react-hook/window-size';

const decodeRouteName = (name: string): string => {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};

const TrophyCeremony = () => {
  const navigate = useNavigate();

  const { name } = useParams<{ name: string }>();
  const [confettiPieces, setConfettiPieces] = useState(2000);
  const [width, height] = useWindowSize();

  const tournament = name ? getTournament(decodeRouteName(name)) : undefined;

  useEffect(() => {
    // Gradually decrease confetti pieces
    const interval = setInterval(() => {
      setConfettiPieces((prev) => {
        if (prev <= 0) {
          clearInterval(interval);
          return 0;
        }
        return prev - 10;
      });
    }, 100); // Adjust speed here
    return () => clearInterval(interval);
  }, []);

  if (!tournament) {
    return (
      <Typography align="center" color="error">
        Tournament not found
      </Typography>
    );
  }

  const backToTournament = () => {
    navigate(`/tournament/${encodeURIComponent(tournament.name)}`);
  };

  const placements =
    tournament.type === TournamentTypes.STRONGMAN
      ? tournament.participants.map((participant, index) => ({ participant, place: index + 1 }))
      : tournament.placements && tournament.placements.length > 0
      ? [...tournament.placements].sort((a, b) => a.place - b.place)
      : tournament.type === TournamentTypes.CHRISTMAS
      ? []
      : [...tournament.standings]
          .sort((a, b) => (a.place ?? Number.MAX_SAFE_INTEGER) - (b.place ?? Number.MAX_SAFE_INTEGER))
          .map((standing, index) => ({ participant: standing.participant, place: standing.place ?? index + 1 }));
  // In the christmas tournament a whole team shares a place, so the podium shows every player of a place.
  // Other types keep showing a single name per place.
  const sharesPlaces = tournament.type === TournamentTypes.CHRISTMAS;
  const podium = [1, 2, 3].map((place) => {
    const onPlace = placements
      .filter((placement) => placement.place === place)
      .map((placement) => placement.participant);
    return onPlace.length === 0 ? '-' : sharesPlaces ? onPlace.join(', ') : onPlace[0];
  });

  return (
    <Box display="flex" flexDirection="column" alignItems="center" width="100%" marginTop={8} p={4}>
      {confettiPieces > 0 && <Confetti width={width} height={height} numberOfPieces={confettiPieces} />}
      {/* Podium Layout */}
      <Stack direction="row" justifyContent="center" alignItems="flex-end" spacing={6} mb={6}>
        {/* Second Place */}
        <Box display="flex" flexDirection="column" alignItems="center" position="relative" top={16}>
          <Box component="img" src={Trophy2} alt="Second Place Trophy" sx={{ width: 250 }} />
          <Typography variant="h6" mt={1} fontWeight="bold">
            2. {podium[1]}
          </Typography>
        </Box>

        {/* First Place */}
        <Box display="flex" flexDirection="column" alignItems="center" position="relative" top={-16} zIndex={1}>
          <Box component="img" src={Trophy1} alt="First Place Trophy" sx={{ width: 300 }} />
          <Typography variant="h5" fontWeight="bold" mt={1}>
            1. {podium[0]}
          </Typography>
        </Box>

        {/* Third Place */}
        <Box display="flex" flexDirection="column" alignItems="center" position="relative" top={16}>
          <Box component="img" src={Trophy3} alt="Third Place Trophy" sx={{ width: 250 }} />
          <Typography variant="h6" fontWeight="bold" mt={1}>
            3. {podium[2]}
          </Typography>
        </Box>
      </Stack>

      {/* Remaining Participants */}
      <Box mt={4}>
        {placements
          .filter((placement) => placement.place > 3)
          .map((placement) => (
            <Typography key={placement.participant} variant="body1" align="center" mt={1}>
              {placement.place}. {placement.participant}
            </Typography>
          ))}

        <Button
          variant="contained"
          color="primary"
          startIcon={<ArrowBackIcon />}
          onClick={backToTournament}
          sx={{ mt: 6 }}
        >
          Back to Tournament
        </Button>
      </Box>
    </Box>
  );
};

export default TrophyCeremony;
