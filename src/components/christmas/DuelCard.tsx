import React, { useEffect, useState } from 'react';
import { Box, Button, Chip, Divider, Paper, Stack, TextField, Typography } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { ChristmasDuel, ChristmasMatchKind, ChristmasSetScore } from 'types';
import { CHRISTMAS_MATCH_KINDS, isChristmasDuelComplete } from 'logic/christmasTournament';

interface DuelCardProps {
  duel: ChristmasDuel;
  editable: boolean;
  onSubmit: (duelId: string, kind: ChristmasMatchKind, scoreA: number, scoreB: number) => void;
  /** Returns true when the set points were stored. */
  onSubmitSets: (duelId: string, kind: ChristmasMatchKind, sets: ChristmasSetScore[]) => boolean;
}

const MAX_SETS = 5;

type SetInput = [string, string];

const setInputsOf = (sets: ChristmasSetScore[] | undefined): SetInput[] =>
  Array.from({ length: MAX_SETS }, (_, index) => {
    const set = sets?.[index];
    return set ? [String(set.scoreA), String(set.scoreB)] : ['', ''];
  });

/** Rows with any value become sets; an empty side becomes NaN so that validation names the set. */
const setsFromInputs = (inputs: SetInput[]): ChristmasSetScore[] =>
  inputs
    .filter(([left, right]) => left !== '' || right !== '')
    .map(([left, right]) => ({
      scoreA: left === '' ? Number.NaN : Number(left),
      scoreB: right === '' ? Number.NaN : Number(right),
    }));

const sidesOf = (duel: ChristmasDuel, kind: ChristmasMatchKind): [string, string] => {
  switch (kind) {
    case 'A':
      return [duel.team1.playerA, duel.team2.playerA];
    case 'B':
      return [duel.team1.playerB, duel.team2.playerB];
    case 'team':
      return [`${duel.team1.playerA} / ${duel.team1.playerB}`, `${duel.team2.playerA} / ${duel.team2.playerB}`];
  }
};

const kindLabel: Record<ChristmasMatchKind, string> = {
  A: 'Einzel A',
  B: 'Einzel B',
  team: 'Team-Match',
};

const MatchRow: React.FC<{
  duel: ChristmasDuel;
  kind: ChristmasMatchKind;
  editable: boolean;
  onSubmit: DuelCardProps['onSubmit'];
  onSubmitSets: DuelCardProps['onSubmitSets'];
}> = ({ duel, kind, editable, onSubmit, onSubmitSets }) => {
  const result = duel.results[kind];
  const [scoreA, setScoreA] = useState(result?.scoreA?.toString() ?? '');
  const [scoreB, setScoreB] = useState(result?.scoreB?.toString() ?? '');
  const [setsOpen, setSetsOpen] = useState(false);
  const [setInputs, setSetInputs] = useState<SetInput[]>(setInputsOf(result?.sets));
  const [sideA, sideB] = sidesOf(duel, kind);
  const label = kindLabel[kind];

  useEffect(() => {
    setScoreA(result?.scoreA?.toString() ?? '');
    setScoreB(result?.scoreB?.toString() ?? '');
    setSetInputs(setInputsOf(result?.sets));
  }, [duel.id, result?.scoreA, result?.scoreB, result?.sets]);

  const changeSetInput = (setIndex: number, side: 0 | 1, value: string) =>
    setSetInputs((current) =>
      current.map((input, index) => {
        if (index !== setIndex) {
          return input;
        }
        const next: SetInput = [...input];
        next[side] = value;
        return next;
      }),
    );

  const saveSets = () => {
    if (onSubmitSets(duel.id, kind, setsFromInputs(setInputs))) {
      setSetsOpen(false);
    }
  };

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 800, textTransform: 'uppercase' }}>
        {kindLabel[kind]}
      </Typography>
      <Box sx={{ alignItems: 'center', display: 'grid', gap: 1, gridTemplateColumns: '1fr 1fr auto', mt: 0.5 }}>
        <TextField
          disabled={!editable}
          inputProps={{ min: 0, max: 3 }}
          label={sideA}
          onChange={(event) => setScoreA(event.target.value)}
          size="small"
          type="number"
          value={scoreA}
        />
        <TextField
          disabled={!editable}
          inputProps={{ min: 0, max: 3 }}
          label={sideB}
          onChange={(event) => setScoreB(event.target.value)}
          size="small"
          type="number"
          value={scoreB}
        />
        <Button
          aria-label={`Ergebnis ${kindLabel[kind]} speichern`}
          disabled={!editable || scoreA === '' || scoreB === ''}
          onClick={() => onSubmit(duel.id, kind, Number(scoreA), Number(scoreB))}
          sx={{ minWidth: 44, px: 1 }}
          variant="outlined"
        >
          <SaveIcon fontSize="small" />
        </Button>
      </Box>
      {result?.sets && result.sets.length > 0 && (
        <Typography color="text.secondary" variant="body2" sx={{ mt: 0.5 }}>
          Sätze: {result.sets.map((set) => `${set.scoreA}:${set.scoreB}`).join(', ')}
        </Typography>
      )}
      {editable && !setsOpen && (
        <Button
          aria-label={`Satzergebnisse ${label} eingeben`}
          onClick={() => setSetsOpen(true)}
          size="small"
          sx={{ mt: 0.5, px: 0.5 }}
        >
          Satzpunkte eingeben
        </Button>
      )}
      {editable && setsOpen && (
        <Stack spacing={0.75} sx={{ mt: 1 }}>
          {setInputs.map(([left, right], index) => (
            <Box
              key={index}
              sx={{ alignItems: 'center', display: 'grid', gap: 1, gridTemplateColumns: '56px 1fr 1fr' }}
            >
              <Typography color="text.secondary" variant="body2">
                Satz {index + 1}
              </Typography>
              <TextField
                inputProps={{ 'aria-label': `Satzpunkte ${label} Satz ${index + 1} Seite 1`, min: 0 }}
                onChange={(event) => changeSetInput(index, 0, event.target.value)}
                placeholder={sideA}
                size="small"
                type="number"
                value={left}
              />
              <TextField
                inputProps={{ 'aria-label': `Satzpunkte ${label} Satz ${index + 1} Seite 2`, min: 0 }}
                onChange={(event) => changeSetInput(index, 1, event.target.value)}
                placeholder={sideB}
                size="small"
                type="number"
                value={right}
              />
            </Box>
          ))}
          <Stack direction="row" spacing={1}>
            <Button aria-label={`Satzergebnisse ${label} speichern`} onClick={saveSets} size="small" variant="outlined">
              Sätze speichern
            </Button>
            <Button onClick={() => setSetsOpen(false)} size="small">
              Schliessen
            </Button>
          </Stack>
        </Stack>
      )}
    </Box>
  );
};

const DuelCard: React.FC<DuelCardProps> = ({ duel, editable, onSubmit, onSubmitSets }) => (
  <Paper variant="outlined" sx={{ p: 1.5 }}>
    <Stack spacing={1.25}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
        <Typography sx={{ fontWeight: 800 }}>
          {duel.team1.playerA} / {duel.team1.playerB}
          <Typography component="span" color="text.secondary" sx={{ mx: 1 }}>
            vs
          </Typography>
          {duel.team2.playerA} / {duel.team2.playerB}
        </Typography>
        <Chip
          label={isChristmasDuelComplete(duel) ? 'Abgeschlossen' : 'Offen'}
          size="small"
          variant={isChristmasDuelComplete(duel) ? 'filled' : 'outlined'}
        />
      </Stack>
      <Divider />
      {CHRISTMAS_MATCH_KINDS.map((kind) => (
        <MatchRow
          key={kind}
          duel={duel}
          kind={kind}
          editable={editable}
          onSubmit={onSubmit}
          onSubmitSets={onSubmitSets}
        />
      ))}
    </Stack>
  </Paper>
);

export default DuelCard;
