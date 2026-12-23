import { useState } from 'react';

import { saveTournament } from 'logic/persistence';
import { countDiscardedResults, resetToDraft } from 'logic/tournamentCore';
import { GenericTournament } from 'types';

interface UseGenericTournamentOptions<T extends GenericTournament> {
  initialTournament: T;
  updateResult: (tournament: T, matchId: string, scoreA: number, scoreB: number) => T;
  /** Brings data stored by older versions into a playable state. */
  repair?: (tournament: T) => T;
}

/** State shared by the pages of all generic tournament types: saving, errors, corrections and reset. */
const useGenericTournament = <T extends GenericTournament>({
  initialTournament,
  updateResult,
  repair,
}: UseGenericTournamentOptions<T>) => {
  const [tournament, setTournament] = useState<T>(() => (repair ? repair(initialTournament) : initialTournament));
  const [error, setError] = useState('');
  const [pendingCorrection, setPendingCorrection] = useState<{ next: T; discardedResults: number }>();
  // Changing the revision remounts the match cards, so a cancelled correction shows the stored score again.
  const [revision, setRevision] = useState(0);

  const update = (nextTournament: T) => {
    setTournament(nextTournament);
    saveTournament(nextTournament);
  };

  const run = (action: (tournament: T) => T, fallbackMessage: string) => {
    try {
      setError('');
      update(action(tournament));
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : fallbackMessage);
    }
  };

  const submitResult = (matchId: string, scoreA: number, scoreB: number) => {
    try {
      setError('');
      const next = updateResult(tournament, matchId, scoreA, scoreB);
      const discardedResults = countDiscardedResults(tournament, next);

      if (discardedResults > 0) {
        setPendingCorrection({ next, discardedResults });
      } else {
        update(next);
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Ergebnis konnte nicht gespeichert werden.');
    }
  };

  const confirmCorrection = () => {
    if (pendingCorrection) {
      update(pendingCorrection.next);
      setPendingCorrection(undefined);
    }
  };

  const cancelCorrection = () => {
    setPendingCorrection(undefined);
    setRevision((current) => current + 1);
  };

  const updateParticipants = (participants: string[]) => update(resetToDraft({ ...tournament, participants }));

  const reset = () => {
    setError('');
    update(resetToDraft(tournament));
  };

  return {
    tournament,
    error,
    revision,
    discardedResults: pendingCorrection?.discardedResults,
    update,
    run,
    submitResult,
    confirmCorrection,
    cancelCorrection,
    updateParticipants,
    reset,
  };
};

export type GenericTournamentController<T extends GenericTournament> = ReturnType<typeof useGenericTournament<T>>;

export default useGenericTournament;
