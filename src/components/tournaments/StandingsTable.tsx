import { Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from '@mui/material';
import React from 'react';

import { Standing } from 'types';

const formatAverage = ({ played, points }: Standing): string =>
  (played > 0 ? points / played : 0).toLocaleString('de-DE', { maximumFractionDigits: 2, minimumFractionDigits: 2 });

interface StandingsTableProps {
  standings: Standing[];
  /** Average points per played match. */
  showAverage?: boolean;
  showBuchholz?: boolean;
  /** Draws, losses and scores, which only exist in matches between two sides. */
  showDuelStats?: boolean;
  showLossesCount?: boolean;
}

const StandingsTable: React.FC<StandingsTableProps> = ({
  standings,
  showAverage = false,
  showBuchholz = false,
  showDuelStats = true,
  showLossesCount = false,
}) => (
  <TableContainer component={Paper} variant="outlined">
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>Platz</TableCell>
          <TableCell>Teilnehmer</TableCell>
          <TableCell align="right">Spiele</TableCell>
          <TableCell align="right">S</TableCell>
          {showDuelStats && <TableCell align="right">U</TableCell>}
          {showDuelStats && <TableCell align="right">N</TableCell>}
          {showLossesCount && <TableCell align="right">Niederlagen</TableCell>}
          <TableCell align="right">Punkte</TableCell>
          {showAverage && <TableCell align="right">Schnitt</TableCell>}
          {showBuchholz && <TableCell align="right">Buchholz</TableCell>}
          {showDuelStats && <TableCell align="right">Scores</TableCell>}
          {showDuelStats && <TableCell align="right">Diff</TableCell>}
        </TableRow>
      </TableHead>
      <TableBody>
        {standings.map((standing, index) => (
          <TableRow key={standing.participant}>
            <TableCell>{standing.place ?? index + 1}</TableCell>
            <TableCell sx={{ fontWeight: 800 }}>{standing.participant}</TableCell>
            <TableCell align="right">{standing.played}</TableCell>
            <TableCell align="right">{standing.wins}</TableCell>
            {showDuelStats && <TableCell align="right">{standing.draws}</TableCell>}
            {showDuelStats && <TableCell align="right">{standing.losses}</TableCell>}
            {showLossesCount && <TableCell align="right">{standing.lossesCount ?? standing.losses}</TableCell>}
            <TableCell align="right">{standing.points}</TableCell>
            {showAverage && <TableCell align="right">{formatAverage(standing)}</TableCell>}
            {showBuchholz && <TableCell align="right">{standing.buchholz ?? 0}</TableCell>}
            {showDuelStats && (
              <TableCell align="right">
                {standing.scoreFor}:{standing.scoreAgainst}
              </TableCell>
            )}
            {showDuelStats && <TableCell align="right">{standing.scoreDiff}</TableCell>}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </TableContainer>
);

export default StandingsTable;
