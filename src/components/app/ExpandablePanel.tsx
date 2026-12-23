import React, { useState } from 'react';
import { Collapse, List, ListItem, ListItemButton, Paper } from '@mui/material';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

const VISIBLE_ROWS = 3;

const separator = { borderTop: '1px solid', borderTopColor: 'divider' };

/** Visible keyboard focus for every row of a panel; drawn inside because the panel clips its content. */
export const rowFocusSx = {
  '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '-2px' },
};

interface ExpandablePanelProps {
  /** One element per row, each with a key. */
  rows: React.ReactElement[];
  expandLabel: (hiddenCount: number) => string;
}

/** Outlined list that shows the first rows and lets the user expand the others. */
const ExpandablePanel: React.FC<ExpandablePanelProps> = ({ rows, expandLabel }) => {
  const [expanded, setExpanded] = useState(false);
  const hiddenRows = rows.slice(VISIBLE_ROWS);

  const renderRow = (row: React.ReactElement) => (
    <ListItem key={row.key} disablePadding>
      {row}
    </ListItem>
  );

  return (
    <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
      <List disablePadding sx={{ '& > li + li': separator }}>
        {rows.slice(0, VISIBLE_ROWS).map(renderRow)}
      </List>
      {hiddenRows.length > 0 && (
        <>
          <Collapse in={expanded} unmountOnExit>
            <List disablePadding sx={{ '& > li': separator }}>
              {hiddenRows.map(renderRow)}
            </List>
          </Collapse>
          <ListItemButton
            component="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
            sx={{
              ...separator,
              ...rowFocusSx,
              color: 'primary.main',
              font: 'inherit',
              fontWeight: 700,
              gap: 0.5,
              justifyContent: 'center',
              py: 1.25,
              // A button outside a flex container is only as wide as its content.
              width: '100%',
            }}
          >
            {expanded ? 'Weniger anzeigen' : expandLabel(hiddenRows.length)}
            {expanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
          </ListItemButton>
        </>
      )}
    </Paper>
  );
};

export default ExpandablePanel;
