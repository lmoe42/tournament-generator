import { Alert, Box, Button, FormControlLabel, Modal, Stack, Switch, TextField, Typography } from '@mui/material';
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
import { TOURNAMENT_TYPE_EXPLANATIONS } from 'logic/tournamentTypes';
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
  type: TournamentTypes; // Type of the tournament to create
  onClose: () => void; // Function to close the modal
}

const TournamentCreationModal: React.FC<TournamentCreationModalProps> = ({ type, onClose }) => {
  const [tournamentName, setTournamentName] = useState('');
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
    type === TournamentTypes.ROUND_ROBIN ||
    type === TournamentTypes.SWISS ||
    (type === TournamentTypes.KNOCKOUT && useGroupStage);
  // Only the swiss system awards points for a bye.
  const scoringFields = (['win', 'draw', 'loss', 'bye'] as const).filter(
    (field) => field !== 'bye' || type === TournamentTypes.SWISS,
  );

  const createTournamentByType = (name: string, participants: string[]): Tournament => {
    switch (type) {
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

    onClose();
    navigate(`/tournament/${encodeURIComponent(name)}`);
  };

  return (
    <Modal open onClose={onClose}>
      <Box
        role="dialog"
        aria-modal
        aria-labelledby="create-tournament-modal-title"
        aria-describedby="create-tournament-modal-description"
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
        <Typography id="create-tournament-modal-title" variant="h6" component="h2">
          {type}
        </Typography>
        <Typography id="create-tournament-modal-description" variant="body2" color="text.secondary">
          {TOURNAMENT_TYPE_EXPLANATIONS[type]}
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
          label="Teilnehmer"
          value={participantsText}
          onChange={(e) => {
            setParticipantsText(e.target.value);
            setError('');
            if (type === TournamentTypes.SWISS) {
              const participantCount = e.target.value
                .split(/[\n,]/)
                .map((participant) => participant.trim())
                .filter(Boolean).length;
              setSwissRoundsCount(participantCount > 0 ? recommendSwissRounds(participantCount) : 3);
            }
            if (type === TournamentTypes.AMERICANO) {
              suggestAmericanoRounds(parseParticipants(e.target.value).length);
            }
          }}
          fullWidth
          margin="normal"
          multiline
          minRows={3}
          placeholder="Ein Teilnehmer pro Zeile oder per Komma getrennt"
        />

        {type === TournamentTypes.ROUND_ROBIN && (
          <FormControlLabel
            control={<Switch checked={doubleRound} onChange={(event) => setDoubleRound(event.target.checked)} />}
            label="Hin- und Rueckrunde"
          />
        )}

        {type === TournamentTypes.KNOCKOUT && (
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

        {type === TournamentTypes.SWISS && (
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

        {type === TournamentTypes.SWISS &&
          getSwissWarnings(parseParticipants().length, swissRoundsCount).map((warning) => (
            <Alert key={warning} severity="warning" sx={{ mt: 1 }}>
              {warning}
            </Alert>
          ))}

        {type === TournamentTypes.AMERICANO && (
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

        {type === TournamentTypes.KAISER && (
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

        {type === TournamentTypes.LADDER && (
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

        {type === TournamentTypes.FREE_FOR_ALL && (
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

        {type === TournamentTypes.CHRISTMAS && (
          <FormControlLabel
            control={
              <Switch checked={thirdPlaceMatch} onChange={(event) => setThirdPlaceMatch(event.target.checked)} />
            }
            label="Spiel um Platz 3"
          />
        )}

        {type === TournamentTypes.DOUBLE_ELIMINATION && (
          <FormControlLabel
            control={<Switch checked={bracketReset} onChange={(event) => setBracketReset(event.target.checked)} />}
            label="Bracket-Reset-Finale aktivieren"
          />
        )}

        <Stack direction={{ xs: 'column-reverse', sm: 'row' }} justifyContent="flex-end" spacing={1.5} sx={{ mt: 2 }}>
          <Button onClick={onClose}>Andere Turnierart</Button>
          <Button variant="contained" color="primary" onClick={handleCreateTournament}>
            Turnier erstellen
          </Button>
        </Stack>
      </Box>
    </Modal>
  );
};

export default TournamentCreationModal;
