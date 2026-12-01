import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import LockIcon from '@mui/icons-material/Lock';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import ShuffleIcon from '@mui/icons-material/Shuffle';
import UndoIcon from '@mui/icons-material/Undo';
import DuelCard from 'components/christmas/DuelCard';
import PotAssignment from 'components/christmas/PotAssignment';
import TournamentPageShell from 'components/tournaments/TournamentPageShell';
import {
  assignChristmasPlayer,
  canCloseChristmasRound,
  canDrawNextChristmasKnockoutRound,
  canRedrawChristmasRound,
  canReopenChristmasRound,
  canResetChristmasToPots,
  canStartChristmasKnockout,
  ChristmasPhase,
  closeChristmasRound,
  drawNextChristmasKnockoutRound,
  getChristmasKnockoutRoundName,
  getChristmasKnockoutSizeOptions,
  getChristmasPotError,
  getChristmasStandings,
  getUnassignedChristmasPlayers,
  hasChristmasPreliminaryResults,
  hasNextChristmasKnockoutRound,
  isChristmasDuelEditable,
  isChristmasRoundClosed,
  redrawChristmasRound,
  reopenChristmasRound,
  resetChristmasToPots,
  setChristmasKnockoutSize,
  startChristmasKnockout,
  startChristmasPreliminary,
  updateChristmasResult,
  updateChristmasSetResults,
} from 'logic/christmasTournament';
import { saveTournament } from 'logic/persistence';
import {
  ChristmasMatchKind,
  ChristmasPot,
  ChristmasRound,
  ChristmasSetScore,
  ChristmasTournament,
  TournamentStatus,
} from 'types';

interface TournamentChristmasProps {
  initialTournament: ChristmasTournament;
}

const errorMessage = (error: unknown, fallback: string): string => (error instanceof Error ? error.message : fallback);

const TournamentChristmas: React.FC<TournamentChristmasProps> = ({ initialTournament }) => {
  const [tournament, setTournament] = useState(initialTournament);
  const [error, setError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const updateTournament = (nextTournament: ChristmasTournament) => {
    setTournament(nextTournament);
    saveTournament(nextTournament);
  };

  /** Returns true when the action succeeded and was saved. */
  const run = (action: () => ChristmasTournament, fallback: string): boolean => {
    try {
      setError('');
      updateTournament(action());
      return true;
    } catch (actionError) {
      setError(errorMessage(actionError, fallback));
      return false;
    }
  };

  const handleAssign = (player: string, pot: ChristmasPot | null) =>
    run(() => assignChristmasPlayer(tournament, player, pot), 'Spieler konnte nicht verschoben werden.');

  const handleResult = (duelId: string, kind: ChristmasMatchKind, scoreA: number, scoreB: number) =>
    run(
      () => updateChristmasResult(tournament, duelId, kind, scoreA, scoreB),
      'Ergebnis konnte nicht gespeichert werden.',
    );

  const handleSetResults = (duelId: string, kind: ChristmasMatchKind, sets: ChristmasSetScore[]) =>
    run(
      () => updateChristmasSetResults(tournament, duelId, kind, sets),
      'Satzergebnisse konnten nicht gespeichert werden.',
    );

  const resetToPots = () =>
    run(() => resetChristmasToPots(tournament), 'Zurück zur Topf-Einteilung ist nicht möglich.');

  // Only ask when results would actually be lost.
  const handleResetClick = () => {
    if (hasChristmasPreliminaryResults(tournament)) {
      setConfirmReset(true);
    } else {
      resetToPots();
    }
  };

  const isDraft = tournament.status === TournamentStatus.DRAFT;
  const potError = getChristmasPotError(tournament);
  const sizeOptions = getChristmasKnockoutSizeOptions(tournament.pots.A.length, tournament.pots.B.length);
  const knockoutStarted = tournament.knockoutRounds.length > 0;
  const showNextKnockoutRound = hasNextChristmasKnockoutRound(tournament);

  const actions = (
    <>
      {canResetChristmasToPots(tournament) && (
        <Button variant="outlined" startIcon={<UndoIcon />} onClick={handleResetClick}>
          Zurück zur Topf-Einteilung
        </Button>
      )}
      {isDraft && (
        <Button
          variant="contained"
          startIcon={<PlayArrowIcon />}
          disabled={Boolean(potError)}
          onClick={() => run(() => startChristmasPreliminary(tournament), 'Vorrunde konnte nicht gestartet werden.')}
        >
          Vorrunde starten
        </Button>
      )}
      {tournament.status === TournamentStatus.RUNNING && !knockoutStarted && (
        <Button
          variant="contained"
          startIcon={<PlayArrowIcon />}
          disabled={!canStartChristmasKnockout(tournament)}
          onClick={() => run(() => startChristmasKnockout(tournament), 'KO-Phase konnte nicht gestartet werden.')}
        >
          KO-Phase starten
        </Button>
      )}
      {showNextKnockoutRound && (
        <Button
          variant="contained"
          startIcon={<ShuffleIcon />}
          disabled={!canDrawNextChristmasKnockoutRound(tournament)}
          onClick={() =>
            run(() => drawNextChristmasKnockoutRound(tournament), 'Nächste KO-Runde konnte nicht ausgelost werden.')
          }
        >
          Nächste KO-Runde auslosen
        </Button>
      )}
    </>
  );

  const renderRoundControls = (round: ChristmasRound, phase: ChristmasPhase) => {
    const { roundNumber } = round;
    // Final and third-place duel form one knockout round; its controls are shown with the final.
    if (round.thirdPlace) {
      return (
        <Typography color="text.secondary" variant="body2" sx={{ mb: 1.5 }}>
          Wird zusammen mit dem Finale neu ausgelost und abgeschlossen.
        </Typography>
      );
    }
    if (isChristmasRoundClosed(tournament, phase, roundNumber)) {
      return canReopenChristmasRound(tournament, phase, roundNumber) ? (
        <Stack direction="row" spacing={1} sx={{ mb: 1.5 }}>
          <Button
            size="small"
            startIcon={<LockOpenIcon />}
            variant="outlined"
            onClick={() =>
              run(
                () => reopenChristmasRound(tournament, phase, roundNumber),
                'Runde konnte nicht wieder geöffnet werden.',
              )
            }
          >
            Runde wieder öffnen
          </Button>
        </Stack>
      ) : null;
    }

    const canRedraw = canRedrawChristmasRound(tournament, phase, roundNumber);
    const rounds = (phase === 'preliminary' ? tournament.preliminaryRounds : tournament.knockoutRounds).filter(
      (candidate) => candidate.roundNumber === roundNumber,
    );
    const resultsEntered = rounds.some((candidate) =>
      candidate.duels.some((duel) => Object.keys(duel.results).length > 0),
    );

    return (
      <Stack spacing={1} sx={{ mb: 1.5 }}>
        <Stack direction="row" spacing={1}>
          <Button
            size="small"
            startIcon={<ShuffleIcon />}
            variant="outlined"
            disabled={!canRedraw}
            onClick={() =>
              run(
                () => redrawChristmasRound(tournament, phase, roundNumber),
                'Runde konnte nicht neu ausgelost werden.',
              )
            }
          >
            Runde neu auslosen
          </Button>
          <Button
            size="small"
            startIcon={<LockIcon />}
            variant="contained"
            disabled={!canCloseChristmasRound(tournament, phase, roundNumber)}
            onClick={() =>
              run(() => closeChristmasRound(tournament, phase, roundNumber), 'Runde konnte nicht abgeschlossen werden.')
            }
          >
            Runde abschliessen
          </Button>
        </Stack>
        {!canRedraw && resultsEntered && (
          <Typography color="text.secondary" variant="body2">
            Neu auslosen nicht möglich: In dieser Runde sind bereits Ergebnisse eingetragen.
          </Typography>
        )}
      </Stack>
    );
  };

  const renderRound = (round: ChristmasRound, title: string, phase: ChristmasPhase) => {
    const headingId = `christmas-round-${round.id}`;
    const closed = isChristmasRoundClosed(tournament, phase, round.roundNumber);

    return (
      <Paper
        key={round.id}
        component="section"
        role="region"
        aria-labelledby={headingId}
        variant="outlined"
        sx={{ p: 2 }}
      >
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
          <Typography id={headingId} variant="h6">
            {title}
          </Typography>
          {closed && <Chip icon={<LockIcon />} label="Abgeschlossen" size="small" />}
        </Stack>
        {renderRoundControls(round, phase)}
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
          {round.duels.map((duel) => (
            <DuelCard
              // The players are part of the key so that a redraw (same duel ids) resets the inputs.
              key={`${duel.id}:${duel.team1.playerA}:${duel.team1.playerB}:${duel.team2.playerA}:${duel.team2.playerB}`}
              duel={duel}
              editable={isChristmasDuelEditable(tournament, duel.id)}
              onSubmit={handleResult}
              onSubmitSets={handleSetResults}
            />
          ))}
        </Box>
        {(round.teamBye || round.playerBye !== undefined) && (
          <Typography color="text.secondary" variant="body2" sx={{ mt: 1.5 }}>
            Freilos (5 Punkte):{' '}
            {[
              ...(round.teamBye ? [`${round.teamBye.playerA} / ${round.teamBye.playerB}`] : []),
              ...(round.playerBye !== undefined ? [round.playerBye] : []),
            ].join(', ')}
          </Typography>
        )}
      </Paper>
    );
  };

  const knockoutRoundsNewestFirst = [...tournament.knockoutRounds].sort(
    (left, right) => right.roundNumber - left.roundNumber || Number(left.thirdPlace) - Number(right.thirdPlace),
  );

  return (
    <TournamentPageShell
      actions={actions}
      error={error}
      name={tournament.name}
      participantsCount={tournament.participants.length}
      status={tournament.status}
      type={tournament.type}
    >
      {isDraft ? (
        <Stack spacing={2}>
          {potError && <Alert severity="info">{potError}</Alert>}
          <Paper variant="outlined" sx={{ p: 2 }}>
            {sizeOptions.length > 0 ? (
              <TextField
                select
                label="KO-Grösse"
                value={tournament.settings.knockoutSize}
                onChange={(event) =>
                  run(
                    () => setChristmasKnockoutSize(tournament, Number(event.target.value)),
                    'KO-Grösse konnte nicht gesetzt werden.',
                  )
                }
                sx={{ minWidth: 200 }}
                helperText="Beste Spieler je Topf, die in die KO-Phase einziehen"
              >
                {sizeOptions.map((size) => (
                  <MenuItem key={size} value={size}>
                    {size} Teams
                  </MenuItem>
                ))}
              </TextField>
            ) : (
              <Typography color="text.secondary" variant="body2">
                KO-Grösse: wählbar, sobald beide Töpfe mindestens 2 Spieler haben.
              </Typography>
            )}
          </Paper>
          <PotAssignment
            potA={tournament.pots.A}
            potB={tournament.pots.B}
            unassigned={getUnassignedChristmasPlayers(tournament)}
            onAssign={handleAssign}
          />
        </Stack>
      ) : (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 420px' } }}>
          <Stack spacing={2}>
            {knockoutRoundsNewestFirst.map((round) =>
              renderRound(round, getChristmasKnockoutRoundName(round), 'knockout'),
            )}
            {tournament.preliminaryRounds.map((round) =>
              renderRound(round, `Vorrunde ${round.roundNumber}`, 'preliminary'),
            )}
          </Stack>
          <Paper variant="outlined" sx={{ p: 2, alignSelf: 'start' }}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              Tabelle Vorrunde
            </Typography>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Platz</TableCell>
                    <TableCell>Spieler</TableCell>
                    <TableCell>Topf</TableCell>
                    <TableCell align="right">Punkte</TableCell>
                    <TableCell align="right">Siege</TableCell>
                    <TableCell align="right">Sätze</TableCell>
                    <TableCell align="right">Diff</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {getChristmasStandings(tournament).map((standing, index) => (
                    <TableRow key={standing.participant}>
                      <TableCell>{index + 1}</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>{standing.participant}</TableCell>
                      <TableCell>{standing.pot ?? '-'}</TableCell>
                      <TableCell align="right">{standing.points}</TableCell>
                      <TableCell align="right">{standing.matchesWon}</TableCell>
                      <TableCell align="right">
                        {standing.setsWon}:{standing.setsLost}
                      </TableCell>
                      <TableCell align="right">{standing.setDiff}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </Box>
      )}
      {/* Mounted only while open: the closing transition would keep the page hidden from assistive tech. */}
      {confirmReset && (
        <Dialog open onClose={() => setConfirmReset(false)}>
          <DialogTitle>Zurück zur Topf-Einteilung?</DialogTitle>
          <DialogContent>
            <DialogContentText>
              Alle Vorrunden und Lose werden verworfen. Die bereits eingetragenen Ergebnisse gehen verloren. Die
              Topf-Einteilung und die KO-Grösse bleiben erhalten.
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setConfirmReset(false)}>Abbrechen</Button>
            <Button
              color="error"
              variant="contained"
              onClick={() => {
                setConfirmReset(false);
                resetToPots();
              }}
            >
              Zurücksetzen
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </TournamentPageShell>
  );
};

export default TournamentChristmas;
