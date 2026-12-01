import React from 'react';
import {
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { Box, Chip, Paper, Stack, Typography } from '@mui/material';
import { ChristmasPot } from 'types';

type AreaId = ChristmasPot | 'unassigned';

interface PotAssignmentProps {
  potA: string[];
  potB: string[];
  unassigned: string[];
  onAssign: (player: string, pot: ChristmasPot | null) => void;
}

const DraggablePlayer: React.FC<{ player: string }> = ({ player }) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: player });

  return (
    <Chip
      ref={setNodeRef}
      label={player}
      {...attributes}
      {...listeners}
      sx={{
        cursor: 'grab',
        fontWeight: 700,
        opacity: isDragging ? 0.6 : 1,
        // Let the touch sensor handle finger drags instead of the browser scrolling the page.
        touchAction: 'none',
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        zIndex: isDragging ? 10 : undefined,
      }}
    />
  );
};

const DropArea: React.FC<{ id: AreaId; title: string; players: string[] }> = ({ id, title, players }) => {
  const { isOver, setNodeRef } = useDroppable({ id });
  const headingId = `christmas-area-${id}`;

  return (
    <Paper
      ref={setNodeRef}
      component="section"
      role="region"
      aria-labelledby={headingId}
      variant="outlined"
      sx={{
        bgcolor: isOver ? 'action.hover' : undefined,
        borderColor: isOver ? 'primary.main' : undefined,
        minHeight: 140,
        p: 2,
      }}
    >
      <Typography id={headingId} variant="h6" sx={{ mb: 0.5 }}>
        {title}
      </Typography>
      <Typography color="text.secondary" variant="body2" sx={{ mb: 1.5 }}>
        {players.length} Spieler
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        {players.map((player) => (
          <DraggablePlayer key={player} player={player} />
        ))}
      </Box>
    </Paper>
  );
};

const PotAssignment: React.FC<PotAssignmentProps> = ({ potA, potB, unassigned, onAssign }) => {
  // Mouse, touch (short press delay so scrolling still works) and keyboard (space/enter + arrow keys).
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over) {
      return;
    }
    const target = over.id as AreaId;
    onAssign(String(active.id), target === 'unassigned' ? null : target);
  };

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <Stack spacing={2}>
        <DropArea id="unassigned" title="Nicht zugeordnet" players={unassigned} />
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
          <DropArea id="A" title="Topf A" players={potA} />
          <DropArea id="B" title="Topf B" players={potB} />
        </Box>
      </Stack>
    </DndContext>
  );
};

export default PotAssignment;
