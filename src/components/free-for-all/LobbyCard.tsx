import { Box, Button, Chip, Paper, Stack, TextField, Typography } from '@mui/material';
import React, { useState } from 'react';

import SaveIcon from '@mui/icons-material/Save';
import { FreeForAllLobby } from 'logic/freeForAllTournament';

interface LobbyCardProps {
  lobby: FreeForAllLobby;
  /** Accessible name, unique on the page. */
  label: string;
  title: string;
  onSubmit: (lobbyId: string, places: Record<string, number>) => void;
}

const LobbyCard: React.FC<LobbyCardProps> = ({ lobby, label, title, onSubmit }) => {
  const [places, setPlaces] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      lobby.participants.map((participant) => [participant, lobby.places?.[participant]?.toString() ?? '']),
    ),
  );

  const handleSubmit = () => {
    const enteredPlaces = Object.entries(places).filter(([, place]) => place !== '');
    onSubmit(lobby.id, Object.fromEntries(enteredPlaces.map(([participant, place]) => [participant, Number(place)])));
  };

  return (
    <Paper component="section" aria-label={label} variant="outlined" sx={{ p: 1.5 }}>
      <Stack spacing={1.25}>
        <Stack direction="row" justifyContent="space-between" spacing={1}>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 800, textTransform: 'uppercase' }}>
            {title}
          </Typography>
          <Chip
            label={lobby.places ? 'Abgeschlossen' : 'Offen'}
            size="small"
            variant={lobby.places ? 'filled' : 'outlined'}
          />
        </Stack>
        <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: '1fr 1fr' }}>
          {lobby.participants.map((participant) => (
            <TextField
              key={participant}
              inputProps={{ max: lobby.participants.length, min: 1 }}
              label={participant}
              onChange={(event) => setPlaces({ ...places, [participant]: event.target.value })}
              size="small"
              type="number"
              value={places[participant]}
            />
          ))}
        </Box>
        <Button onClick={handleSubmit} startIcon={<SaveIcon />} variant="outlined">
          Ergebnis speichern
        </Button>
      </Stack>
    </Paper>
  );
};

export default LobbyCard;
