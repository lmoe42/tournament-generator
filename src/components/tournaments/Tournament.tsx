import React from 'react';
import { Box, Button, Typography } from '@mui/material';
import TournamentAmericano from 'components/americano/TournamentAmericano';
import TournamentChristmas from 'components/christmas/TournamentChristmas';
import TournamentConsolation from 'components/consolation/TournamentConsolation';
import TournamentDoubleElimination from 'components/double-elimination/TournamentDoubleElimination';
import TournamentFreeForAll from 'components/free-for-all/TournamentFreeForAll';
import TournamentGauntlet from 'components/gauntlet/TournamentGauntlet';
import TournamentKaiser from 'components/kaiser/TournamentKaiser';
import TournamentKnockout from 'components/knockout/TournamentKnockout';
import TournamentLadder from 'components/ladder/TournamentLadder';
import TournamentRoundRobin from 'components/round-robin/TournamentRoundRobin';
import TournamentSwiss from 'components/swiss/TournamentSwiss';
import StrongmanTournamentComponent from 'components/strongman/TournamentStrongman';
import { useNavigate, useParams } from 'react-router-dom';
import { TournamentTypes } from 'types';
import { getTournament } from 'logic/persistence';

const decodeRouteName = (name: string): string => {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};

const Tournament: React.FC = () => {
  const { name } = useParams<{ name: string }>(); // Get tournament name from route
  const navigate = useNavigate();

  const selectedTournament = name ? getTournament(decodeRouteName(name)) : undefined;

  // Function to render the correct tournament type component
  const renderTournamentComponent = () => {
    switch (selectedTournament?.type) {
      case TournamentTypes.STRONGMAN:
        return <StrongmanTournamentComponent initialTournament={selectedTournament} />;
      case TournamentTypes.ROUND_ROBIN:
        return <TournamentRoundRobin initialTournament={selectedTournament} />;
      case TournamentTypes.KNOCKOUT:
        return <TournamentKnockout initialTournament={selectedTournament} />;
      case TournamentTypes.SWISS:
        return <TournamentSwiss initialTournament={selectedTournament} />;
      case TournamentTypes.DOUBLE_ELIMINATION:
        return <TournamentDoubleElimination initialTournament={selectedTournament} />;
      case TournamentTypes.CONSOLATION:
        return <TournamentConsolation initialTournament={selectedTournament} />;
      case TournamentTypes.AMERICANO:
        return <TournamentAmericano initialTournament={selectedTournament} />;
      case TournamentTypes.KAISER:
        return <TournamentKaiser initialTournament={selectedTournament} />;
      case TournamentTypes.LADDER:
        return <TournamentLadder initialTournament={selectedTournament} />;
      case TournamentTypes.GAUNTLET:
        return <TournamentGauntlet initialTournament={selectedTournament} />;
      case TournamentTypes.FREE_FOR_ALL:
        return <TournamentFreeForAll initialTournament={selectedTournament} />;
      case TournamentTypes.CHRISTMAS:
        return <TournamentChristmas initialTournament={selectedTournament} />;
      default:
        return (
          <Box display="flex" flexDirection="column" alignItems="center" gap={2} mt={6}>
            <Typography variant="h5" color="error">
              Tournament not found.
            </Typography>
            <Button variant="contained" onClick={() => navigate('/tournaments')}>
              Back to tournaments
            </Button>
          </Box>
        );
    }
  };

  return renderTournamentComponent();
};

export default Tournament;
