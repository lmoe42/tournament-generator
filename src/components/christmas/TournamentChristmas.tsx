import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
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
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import ShuffleIcon from '@mui/icons-material/Shuffle';
import DuelCard from 'components/christmas/DuelCard';
import PotAssignment from 'components/christmas/PotAssignment';
import TournamentPageShell from 'components/tournaments/TournamentPageShell';
import {
  assignChristmasPlayer,
  canDrawNextChristmasKnockoutRound,
  canStartChristmasKnockout,
  drawNextChristmasKnockoutRound,
  getChristmasKnockoutRoundName,
  getChristmasKnockoutSizeOptions,
  getChristmasPotError,
  getChristmasStandings,
  getUnassignedChristmasPlayers,
  hasNextChristmasKnockoutRound,
  isChristmasDuelEditable,
  setChristmasKnockoutSize,
  startChristmasKnockout,
  startChristmasPreliminary,
  updateChristmasResult,
} from 'logic/christmasTournament';
import { saveTournament } from 'logic/persistence';
import { ChristmasMatchKind, ChristmasPot, ChristmasRound, ChristmasTournament, TournamentStatus } from 'types';

interface TournamentChristmasProps {
  initialTournament: ChristmasTournament;
}

const errorMessage = (error: unknown, fallback: string): string => (error instanceof Error ? error.message : fallback);

const TournamentChristmas: React.FC<TournamentChristmasProps> = ({ initialTournament }) => {
  const [tournament, setTournament] = useState(initialTournament);
  const [error, setError] = useState('');

  const updateTournament = (nextTournament: ChristmasTournament) => {
    setTournament(nextTournament);
    saveTournament(nextTournament);
  };

  const run = (action: () => ChristmasTournament, fallback: string) => {
    try {
      setError('');
      updateTournament(action());
    } catch (actionError) {
      setError(errorMessage(actionError, fallback));
    }
  };

  const handleAssign = (player: string, pot: ChristmasPot | null) =>
    run(() => assignChristmasPlayer(tournament, player, pot), 'Spieler konnte nicht verschoben werden.');

  const handleResult = (duelId: string, kind: ChristmasMatchKind, scoreA: number, scoreB: number) =>
    run(
      () => updateChristmasResult(tournament, duelId, kind, scoreA, scoreB),
      'Ergebnis konnte nicht gespeichert werden.',
    );

  const isDraft = tournament.status === TournamentStatus.DRAFT;
  const potError = getChristmasPotError(tournament);
  const sizeOptions = getChristmasKnockoutSizeOptions(tournament.pots.A.length, tournament.pots.B.length);
  const knockoutStarted = tournament.knockoutRounds.length > 0;
  const showNextKnockoutRound = hasNextChristmasKnockoutRound(tournament);

  const actions = (
    <>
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

  const renderRound = (round: ChristmasRound, title: string) => (
    <Paper key={round.id} variant="outlined" sx={{ p: 2 }}>
      <Typography variant="h6" sx={{ mb: 1.5 }}>
        {title}
      </Typography>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        {round.duels.map((duel) => (
          <DuelCard
            key={duel.id}
            duel={duel}
            editable={isChristmasDuelEditable(tournament, duel.id)}
            onSubmit={handleResult}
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
            {knockoutRoundsNewestFirst.map((round) => renderRound(round, getChristmasKnockoutRoundName(round)))}
            {tournament.preliminaryRounds.map((round) => renderRound(round, `Vorrunde ${round.roundNumber}`))}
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
    </TournamentPageShell>
  );
};

export default TournamentChristmas;
