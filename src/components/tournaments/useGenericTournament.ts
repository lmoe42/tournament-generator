import { useState } from 'react';

import { saveTournament } from 'logic/persistence';
import { countDiscardedResults, resetToDraft } from 'logic/tournamentCore';
import { GenericTournament } from 'types';

interface UseGenericTournamentOptions<T extends GenericTournament, R extends unknown[]> {
  initialTournament: T;
  /** `R` is what is entered for a match: two scores, or e.g. the places of a lobby. */
  updateResult: (tournament: T, matchId: string, ...result: R) => T;
  /** Brings data stored by older versions into a playable state. */
  repair?: (tournament: T) => T;
}

/** State shared by the pages of all generic tournament types: saving, errors, corrections and reset. */
const useGenericTournament = <T extends GenericTournament, R extends unknown[] = [scoreA: number, scoreB: number]>({
  initialTournament,
  updateResult,
  repair,
}: UseGenericTournamentOptions<T, R>) => {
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

  const submitResult = (matchId: string, ...result: R) => {
    try {
      setError('');
      const next = updateResult(tournament, matchId, ...result);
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

/** What the shared page needs; entering results is up to the page of each type. */
export type GenericTournamentController<T extends GenericTournament> = Omit<
  ReturnType<typeof useGenericTournament<T>>,
  'submitResult'
>;

export default useGenericTournament;
