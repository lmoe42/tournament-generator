import React, { useState } from 'react';

import ConfirmDialog from 'components/tournaments/ConfirmDialog';
import ParticipantsModal from 'components/tournaments/ParticipantsModal';
import SeedingList from 'components/tournaments/SeedingList';
import TournamentPageShell from 'components/tournaments/TournamentPageShell';
import { GenericTournamentController } from 'components/tournaments/useGenericTournament';
import { shuffleParticipants } from 'logic/tournamentCore';
import { GenericTournament, TournamentStatus } from 'types';

interface GenericTournamentPageProps<T extends GenericTournament> {
  actions?: React.ReactNode;
  children: React.ReactNode;
  controller: GenericTournamentController<T>;
  start: (tournament: T) => T;
}

const normalizeParticipants = (participants: string[]): string[] =>
  Array.from(new Set(participants.map((participant) => participant.trim()).filter(Boolean)));

/** Frame shared by all generic tournament types: header, seeding, participants and confirmations. */
const GenericTournamentPage = <T extends GenericTournament>({
  actions,
  children,
  controller,
  start,
}: GenericTournamentPageProps<T>) => {
  const [participantsModalOpen, setParticipantsModalOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const { discardedResults, tournament } = controller;
  const isDraft = tournament.status === TournamentStatus.DRAFT;

  return (
    <TournamentPageShell
      actions={actions}
      error={controller.error}
      name={tournament.name}
      onManageParticipants={isDraft ? () => setParticipantsModalOpen(true) : undefined}
      onReset={isDraft ? undefined : () => setConfirmReset(true)}
      onStart={() => controller.run(start, 'Turnier konnte nicht gestartet werden.')}
      participantsCount={tournament.participants.length}
      status={tournament.status}
      type={tournament.type}
    >
      {isDraft && (
        <SeedingList
          participants={tournament.participants}
          onShuffle={() => controller.updateParticipants(shuffleParticipants(tournament.participants))}
        />
      )}

      {children}

      <ParticipantsModal
        open={participantsModalOpen}
        onClose={() => setParticipantsModalOpen(false)}
        onUpdate={(participants) => {
          controller.updateParticipants(normalizeParticipants(participants));
          setParticipantsModalOpen(false);
        }}
        tournament={tournament}
      />

      {confirmReset && (
        <ConfirmDialog
          title="Turnier zurücksetzen?"
          confirmLabel="Zurücksetzen"
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => {
            setConfirmReset(false);
            controller.reset();
          }}
        >
          Alle Paarungen und Ergebnisse werden gelöscht. Teilnehmer und Einstellungen bleiben erhalten und können danach
          geändert werden.
        </ConfirmDialog>
      )}

      {discardedResults !== undefined && (
        <ConfirmDialog
          title="Spätere Ergebnisse löschen?"
          confirmLabel="Korrigieren"
          onCancel={controller.cancelCorrection}
          onConfirm={controller.confirmCorrection}
        >
          Durch diese Korrektur ändern sich spätere Paarungen.{' '}
          {discardedResults === 1
            ? 'Ein bereits eingetragenes Ergebnis geht verloren.'
            : `${discardedResults} bereits eingetragene Ergebnisse gehen verloren.`}
        </ConfirmDialog>
      )}
    </TournamentPageShell>
  );
};

export default GenericTournamentPage;
