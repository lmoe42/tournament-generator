import {
  Alert,
  Box,
  Button,
  FormControlLabel,
  MenuItem,
  Modal,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { visuallyHidden } from '@mui/utils';
import React, { useState } from 'react';

import { createAmericanoTournament } from 'logic/americanoTournament';
import { createTournament } from 'logic/persistence';
import { createChristmasTournament } from 'logic/christmasTournament';
import { createConsolationTournament } from 'logic/consolationTournament';
import { createDoubleEliminationTournament } from 'logic/doubleEliminationTournament';
import { createFreeForAllTournament } from 'logic/freeForAllTournament';
import { createGauntletTournament } from 'logic/gauntletTournament';
import { createKaiserTournament } from 'logic/kaiserTournament';
import { createKnockoutTournament } from 'logic/knockoutTournament';
import { createLadderTournament } from 'logic/ladderTournament';
import { createRoundRobinTournament } from 'logic/roundRobinTournament';
import { createSwissTournament, getSwissWarnings, recommendSwissRounds } from 'logic/swissTournament';
import {
  DEFAULT_FREE_FOR_ALL_SETTINGS,
  DEFAULT_KAISER_ROUNDS,
  DEFAULT_LADDER_CHALLENGE_RANGE,
  defaultScoring,
  getDefaultAmericanoSettings,
} from 'logic/tournamentCore';
import { ScoringConfig, Tournament, TournamentTypes } from 'types';
import { useNavigate } from 'react-router-dom';

const scoringLabels: Record<keyof ScoringConfig, string> = {
  win: 'Punkte Sieg',
  draw: 'Punkte Unentschieden',
  loss: 'Punkte Niederlage',
  bye: 'Punkte Freilos',
};

const defaultAmericanoSettings = getDefaultAmericanoSettings(0);

interface TournamentCreationModalProps {
  open: boolean; // Modal open state
  onClose: () => void; // Function to close the modal
}

const TournamentCreationModal: React.FC<TournamentCreationModalProps> = ({ open, onClose }) => {
  const [tournamentName, setTournamentName] = useState('');
  const [selectedType, setSelectedType] = useState(TournamentTypes.STRONGMAN);
  const [participantsText, setParticipantsText] = useState('');
  const [doubleRound, setDoubleRound] = useState(false);
  const [useGroupStage, setUseGroupStage] = useState(false);
  const [groupCount, setGroupCount] = useState(2);
  const [qualifiersPerGroup, setQualifiersPerGroup] = useState(1);
  const [thirdPlaceMatch, setThirdPlaceMatch] = useState(false);
  const [swissRoundsCount, setSwissRoundsCount] = useState(3);
  const [americanoSettings, setAmericanoSettings] = useState(defaultAmericanoSettings);
  const [kaiserRoundsCount, setKaiserRoundsCount] = useState(DEFAULT_KAISER_ROUNDS);
  const [ladderChallengeRange, setLadderChallengeRange] = useState(DEFAULT_LADDER_CHALLENGE_RANGE);
  const [freeForAllSettings, setFreeForAllSettings] = useState(DEFAULT_FREE_FOR_ALL_SETTINGS);
  const [bracketReset, setBracketReset] = useState(true);
  const [scoring, setScoring] = useState(defaultScoring);
  const [error, setError] = useState('');

  const navigate = useNavigate();

  const validateTournamentName = (name: string) => {
    if (!name.trim()) {
      setError('Tournament name cannot be empty.');
      return false;
    }

    setError('');
    return true;
  };

  const resetForm = () => {
    setTournamentName('');
    setSelectedType(TournamentTypes.STRONGMAN);
    setParticipantsText('');
    setDoubleRound(false);
    setUseGroupStage(false);
    setGroupCount(2);
    setQualifiersPerGroup(1);
    setThirdPlaceMatch(false);
    setSwissRoundsCount(3);
    setAmericanoSettings(defaultAmericanoSettings);
    setKaiserRoundsCount(DEFAULT_KAISER_ROUNDS);
    setLadderChallengeRange(DEFAULT_LADDER_CHALLENGE_RANGE);
    setFreeForAllSettings(DEFAULT_FREE_FOR_ALL_SETTINGS);
    setBracketReset(true);
    setScoring(defaultScoring);
    setError('');
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const parseParticipants = (text = participantsText): string[] => {
    return text
      .split(/[\n,]/)
      .map((participant) => participant.trim())
      .filter(Boolean);
  };

  const suggestAmericanoRounds = (participantsCount: number) => {
    const { roundsCount } = getDefaultAmericanoSettings(participantsCount);
    setAmericanoSettings((current) => ({ ...current, roundsCount }));
  };

  const usesScoring =
    selectedType === TournamentTypes.ROUND_ROBIN ||
    selectedType === TournamentTypes.SWISS ||
    (selectedType === TournamentTypes.KNOCKOUT && useGroupStage);
  // Only the swiss system awards points for a bye.
  const scoringFields = (['win', 'draw', 'loss', 'bye'] as const).filter(
    (field) => field !== 'bye' || selectedType === TournamentTypes.SWISS,
  );

  const createTournamentByType = (name: string, participants: string[]): Tournament => {
    switch (selectedType) {
      case TournamentTypes.ROUND_ROBIN:
        return createRoundRobinTournament({ name, participants, doubleRound, scoring });
      case TournamentTypes.KNOCKOUT:
        return createKnockoutTournament({
          name,
          participants,
          useGroupStage,
          groupCount,
          qualifiersPerGroup,
          thirdPlaceMatch,
          scoring,
        });
      case TournamentTypes.SWISS:
        return createSwissTournament({ name, participants, roundsCount: swissRoundsCount, scoring });
      case TournamentTypes.DOUBLE_ELIMINATION:
        return createDoubleEliminationTournament({ name, participants, bracketReset });
      case TournamentTypes.CONSOLATION:
        return createConsolationTournament({ name, participants });
      case TournamentTypes.AMERICANO:
        return createAmericanoTournament({ name, participants, ...americanoSettings });
      case TournamentTypes.KAISER:
        return createKaiserTournament({ name, participants, roundsCount: kaiserRoundsCount });
      case TournamentTypes.LADDER:
        return createLadderTournament({ name, participants, challengeRange: ladderChallengeRange });
      case TournamentTypes.GAUNTLET:
        return createGauntletTournament({ name, participants });
      case TournamentTypes.FREE_FOR_ALL:
        return createFreeForAllTournament({ name, participants, ...freeForAllSettings });
      case TournamentTypes.CHRISTMAS:
        return createChristmasTournament({ name, participants, thirdPlaceMatch });
      case TournamentTypes.STRONGMAN:
      default:
        return {
          name,
          participants,
          events: [],
          type: TournamentTypes.STRONGMAN,
        };
    }
  };

  const handleCreateTournament = () => {
    if (!validateTournamentName(tournamentName)) {
      return;
    }

    const name = tournamentName.trim();
    const participants = parseParticipants();
    if (new Set(participants).size !== participants.length) {
      setError('Teilnehmernamen muessen eindeutig sein.');
      return;
    }

    let newTournament: Tournament;

    try {
      newTournament = createTournamentByType(name, participants);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Tournament could not be created.');
      return;
    }

    const result = createTournament(newTournament);
    if (!result.success) {
      setError(result.error);
      return;
    }

    resetForm();
    onClose();
    navigate(`/tournament/${encodeURIComponent(name)}`);
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      aria-labelledby="create-tournament-modal-title"
      aria-describedby="create-tournament-modal-description"
    >
      <Box
        sx={{
          bgcolor: 'background.paper',
          borderRadius: 2,
          boxShadow: '0 24px 60px rgba(19, 58, 20, 0.22)',
          left: '50%',
          maxHeight: 'calc(100% - 32px)',
          maxWidth: 440,
          overflowY: 'auto',
          p: 3,
          position: 'absolute',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          width: 'calc(100% - 32px)',
        }}
      >
        <Typography id="create-tournament-modal-title" variant="h6">
          Neues Turnier
        </Typography>
        <Typography id="create-tournament-modal-description" sx={visuallyHidden}>
          Enter a unique tournament name and choose a tournament type.
        </Typography>
        {error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error}
          </Alert>
        )}
        <TextField
          label="Turniername"
          value={tournamentName}
          onChange={(e) => {
            setTournamentName(e.target.value);
            setError('');
          }}
          fullWidth
          margin="normal"
        />
        <TextField
          select
          label="Turniertyp"
          value={selectedType}
          onChange={(e) => {
            const nextType = e.target.value as TournamentTypes;
            setSelectedType(nextType);
            if (nextType === TournamentTypes.SWISS) {
              const participantCount = parseParticipants().length;
              setSwissRoundsCount(participantCount > 0 ? recommendSwissRounds(participantCount) : 3);
            }
            if (nextType === TournamentTypes.AMERICANO) {
              suggestAmericanoRounds(parseParticipants().length);
            }
          }}
          fullWidth
          margin="normal"
        >
          {Object.values(TournamentTypes).map((type) => (
            <MenuItem key={type} value={type}>
              {type}
            </MenuItem>
          ))}
        </TextField>

        <TextField
          label="Teilnehmer"
          value={participantsText}
          onChange={(e) => {
            setParticipantsText(e.target.value);
            setError('');
            if (selectedType === TournamentTypes.SWISS) {
              const participantCount = e.target.value
                .split(/[\n,]/)
                .map((participant) => participant.trim())
                .filter(Boolean).length;
              setSwissRoundsCount(participantCount > 0 ? recommendSwissRounds(participantCount) : 3);
            }
            if (selectedType === TournamentTypes.AMERICANO) {
              suggestAmericanoRounds(parseParticipants(e.target.value).length);
            }
          }}
          fullWidth
          margin="normal"
          multiline
          minRows={3}
          placeholder="Ein Teilnehmer pro Zeile oder per Komma getrennt"
        />

        {selectedType === TournamentTypes.ROUND_ROBIN && (
          <FormControlLabel
            control={<Switch checked={doubleRound} onChange={(event) => setDoubleRound(event.target.checked)} />}
            label="Hin- und Rueckrunde"
          />
        )}

        {selectedType === TournamentTypes.KNOCKOUT && (
          <Stack spacing={1}>
            <FormControlLabel
              control={<Switch checked={useGroupStage} onChange={(event) => setUseGroupStage(event.target.checked)} />}
              label="Mit Gruppenphase"
            />
            {useGroupStage && (
              <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: '1fr 1fr' }}>
                <TextField
                  label="Gruppen"
                  type="number"
                  value={groupCount}
                  onChange={(event) => setGroupCount(Number(event.target.value))}
                  inputProps={{ min: 2 }}
                />
                <TextField
                  label="Qualifikanten"
                  type="number"
                  value={qualifiersPerGroup}
                  onChange={(event) => setQualifiersPerGroup(Number(event.target.value))}
                  inputProps={{ min: 1 }}
                />
              </Box>
            )}
            <FormControlLabel
              control={
                <Switch checked={thirdPlaceMatch} onChange={(event) => setThirdPlaceMatch(event.target.checked)} />
              }
              label="Spiel um Platz 3"
            />
          </Stack>
        )}

        {selectedType === TournamentTypes.SWISS && (
          <TextField
            label="Runden"
            type="number"
            value={swissRoundsCount}
            onChange={(event) => setSwissRoundsCount(Number(event.target.value))}
            fullWidth
            margin="normal"
            inputProps={{ min: 2 }}
          />
        )}

        {selectedType === TournamentTypes.SWISS &&
          getSwissWarnings(parseParticipants().length, swissRoundsCount).map((warning) => (
            <Alert key={warning} severity="warning" sx={{ mt: 1 }}>
              {warning}
            </Alert>
          ))}

        {selectedType === TournamentTypes.AMERICANO && (
          <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: '1fr 1fr', mt: 1 }}>
            <TextField
              label="Runden"
              type="number"
              value={americanoSettings.roundsCount}
              onChange={(event) =>
                setAmericanoSettings({ ...americanoSettings, roundsCount: Number(event.target.value) })
              }
              inputProps={{ min: 1 }}
            />
            <TextField
              label="Punkte pro Spiel"
              type="number"
              value={americanoSettings.pointsPerMatch}
              onChange={(event) =>
                setAmericanoSettings({ ...americanoSettings, pointsPerMatch: Number(event.target.value) })
              }
              inputProps={{ min: 1 }}
            />
          </Box>
        )}

        {selectedType === TournamentTypes.KAISER && (
          <TextField
            label="Runden"
            type="number"
            value={kaiserRoundsCount}
            onChange={(event) => setKaiserRoundsCount(Number(event.target.value))}
            fullWidth
            margin="normal"
            inputProps={{ min: 1 }}
          />
        )}

        {selectedType === TournamentTypes.LADDER && (
          <TextField
            label="Maximaler Platzabstand"
            type="number"
            value={ladderChallengeRange}
            onChange={(event) => setLadderChallengeRange(Number(event.target.value))}
            fullWidth
            margin="normal"
            inputProps={{ min: 1 }}
          />
        )}

        {selectedType === TournamentTypes.FREE_FOR_ALL && (
          <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: '1fr 1fr', mt: 1 }}>
            <TextField
              label="Lobbygröße"
              type="number"
              value={freeForAllSettings.lobbySize}
              onChange={(event) =>
                setFreeForAllSettings({ ...freeForAllSettings, lobbySize: Number(event.target.value) })
              }
              inputProps={{ min: 3 }}
            />
            <TextField
              label="Runden"
              type="number"
              value={freeForAllSettings.roundsCount}
              onChange={(event) =>
                setFreeForAllSettings({ ...freeForAllSettings, roundsCount: Number(event.target.value) })
              }
              inputProps={{ min: 1 }}
            />
          </Box>
        )}

        {usesScoring && (
          <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: '1fr 1fr', mt: 1 }}>
            {scoringFields.map((field) => (
              <TextField
                key={field}
                label={scoringLabels[field]}
                type="number"
                size="small"
                value={scoring[field]}
                onChange={(event) => setScoring({ ...scoring, [field]: Number(event.target.value) })}
                inputProps={{ min: 0 }}
              />
            ))}
          </Box>
        )}

        {selectedType === TournamentTypes.CHRISTMAS && (
          <FormControlLabel
            control={
              <Switch checked={thirdPlaceMatch} onChange={(event) => setThirdPlaceMatch(event.target.checked)} />
            }
            label="Spiel um Platz 3"
          />
        )}

        {selectedType === TournamentTypes.DOUBLE_ELIMINATION && (
          <FormControlLabel
            control={<Switch checked={bracketReset} onChange={(event) => setBracketReset(event.target.checked)} />}
            label="Bracket-Reset-Finale aktivieren"
          />
        )}

        <Stack direction={{ xs: 'column-reverse', sm: 'row' }} justifyContent="flex-end" spacing={1.5} sx={{ mt: 2 }}>
          <Button onClick={handleClose}>Abbrechen</Button>
          <Button variant="contained" color="primary" onClick={handleCreateTournament}>
            Turnier erstellen
          </Button>
        </Stack>
      </Box>
    </Modal>
  );
};

export default TournamentCreationModal;
