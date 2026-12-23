import React, { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, LinearProgress, Link, ListItemButton, Paper, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';

import { TournamentSummary, TournamentTypes } from 'types';
import { getExistingTournaments } from 'logic/persistence';
import { getTournamentSummary } from 'logic/tournamentSummary';
import { TOURNAMENT_TYPES_IN_DISPLAY_ORDER, TOURNAMENT_TYPE_EXPLANATIONS } from 'logic/tournamentTypes';
import ExpandablePanel, { rowFocusSx } from 'components/app/ExpandablePanel';
import TournamentCreationModal from 'components/tournaments/TournamentCreationModal';
import TrophySvg from 'assets/trophy.svg';

const renderTypeRow = (type: TournamentTypes, onSelect: (type: TournamentTypes) => void) => (
  <ListItemButton
    key={type}
    component="button"
    onClick={() => onSelect(type)}
    sx={{ ...rowFocusSx, font: 'inherit', gap: 1, py: 1.5 }}
  >
    <Box component="span" sx={{ flexGrow: 1, minWidth: 0 }}>
      <Typography component="span" sx={{ display: 'block', fontWeight: 700 }}>
        {type}
      </Typography>
      <Typography component="span" color="text.secondary" sx={{ display: 'block', fontSize: '0.8125rem' }}>
        {TOURNAMENT_TYPE_EXPLANATIONS[type]}
      </Typography>
    </Box>
    <ChevronRightIcon color="action" />
  </ListItemButton>
);

const renderTournamentRow = (summary: TournamentSummary) => (
  <ListItemButton
    key={summary.name}
    component={RouterLink}
    to={`/tournament/${encodeURIComponent(summary.name)}`}
    sx={{ ...rowFocusSx, display: 'block', py: 1.5 }}
  >
    <Box component="span" sx={{ alignItems: 'baseline', display: 'flex', gap: 1.5, justifyContent: 'space-between' }}>
      <Typography component="span" sx={{ fontWeight: 700, minWidth: 0, overflowWrap: 'anywhere' }}>
        {summary.name}
      </Typography>
      <Typography component="span" variant="body2" color="secondary" sx={{ flexShrink: 0 }}>
        {summary.type}
      </Typography>
    </Box>
    <Box component="span" sx={{ alignItems: 'center', color: 'text.secondary', display: 'flex', gap: 1.5, mt: 0.5 }}>
      <Typography component="span" variant="body2" sx={{ flexShrink: 0 }}>
        {summary.participantsCount} Teilnehmer
      </Typography>
      {/* Decorative: the percentage next to it says the same. */}
      <LinearProgress
        aria-hidden
        variant="determinate"
        value={summary.progress}
        sx={{ bgcolor: '#edf0ed', borderRadius: 999, flexGrow: 1, height: 6 }}
      />
      <Typography component="span" variant="body2" sx={{ flexShrink: 0 }}>
        {summary.progress}%
      </Typography>
    </Box>
  </ListItemButton>
);

const LandingPage: React.FC = () => {
  const [selectedType, setSelectedType] = useState<TournamentTypes | null>(null);
  // Tournaments are stored in the order of their creation, so the reverse is newest first.
  const [summaries] = useState(() => getExistingTournaments().map(getTournamentSummary).reverse());

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto', px: { xs: 2, md: 3 }, py: { xs: 3, md: 5 } }}>
      <Box
        sx={{
          alignItems: 'center',
          display: 'flex',
          gap: { sm: 4, md: 6 },
          justifyContent: 'space-between',
          mb: { xs: 4, md: 5 },
        }}
      >
        <Box sx={{ maxWidth: 680, minWidth: 0 }}>
          <Typography variant="h4" component="h1">
            Tournament Generator
          </Typography>
          <Typography sx={{ fontSize: '1.125rem', mt: 1 }}>
            Verwalte Turniere, Teilnehmer, Events und Ergebnistabellen lokal im Browser.
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            {`Wähle aus ${TOURNAMENT_TYPES_IN_DISPLAY_ORDER.length} Turnierarten, vom Rundenturnier über KO mit Gruppenphase bis zum Americano. Du trägst die Ergebnisse ein, der Generator berechnet Paarungen, Tabellen und Platzierungen.`}
          </Typography>
        </Box>
        <Box
          component="img"
          src={TrophySvg}
          alt=""
          sx={{ display: { xs: 'none', sm: 'block' }, flexShrink: 0, height: 184, mr: { md: 4 }, width: 'auto' }}
        />
      </Box>

      <Box
        sx={{
          alignItems: 'start',
          display: 'grid',
          gap: { xs: 4, md: 3 },
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' },
        }}
      >
        <section aria-labelledby="new-tournament-title">
          <Typography id="new-tournament-title" variant="h5" component="h2">
            Neues Turnier
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5, mt: 0.5 }}>
            Wähle zuerst die Turnierart.
          </Typography>
          <ExpandablePanel
            rows={TOURNAMENT_TYPES_IN_DISPLAY_ORDER.map((type) => renderTypeRow(type, setSelectedType))}
            expandLabel={(count) => `${count} weitere Turnierarten anzeigen`}
          />
        </section>

        <section aria-labelledby="existing-tournaments-title">
          <Typography id="existing-tournaments-title" variant="h5" component="h2">
            Bestehende Turniere
          </Typography>
          <Typography variant="body2" sx={{ mb: 1.5, mt: 0.5 }}>
            <Link component={RouterLink} to="/tournaments">
              Zur Turnierübersicht
            </Link>
          </Typography>
          {summaries.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 3 }}>
              <Typography color="text.secondary">
                Noch keine Turniere vorhanden. Wähle eine Turnierart, um zu beginnen.
              </Typography>
            </Paper>
          ) : (
            <ExpandablePanel
              rows={summaries.map(renderTournamentRow)}
              expandLabel={(count) =>
                count === 1 ? '1 weiteres Turnier anzeigen' : `${count} weitere Turniere anzeigen`
              }
            />
          )}
        </section>
      </Box>

      {/* Mounted per choice, so that every dialog starts with an empty form. */}
      {selectedType && <TournamentCreationModal type={selectedType} onClose={() => setSelectedType(null)} />}
    </Box>
  );
};

export default LandingPage;
