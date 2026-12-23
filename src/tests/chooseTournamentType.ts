import { fireEvent, screen, within } from '@testing-library/react';

/**
 * Picks a tournament type on the start page, which opens the creation dialog for it.
 * The accessible name of a type button starts with the type name, followed by its explanation.
 */
export const chooseTournamentType = (type: string) => {
  const region = within(screen.getByRole('region', { name: 'Neues Turnier' }));
  const showAll = region.queryByRole('button', { name: /weitere Turnierarten anzeigen/ });
  if (showAll) {
    fireEvent.click(showAll);
  }
  fireEvent.click(region.getByRole('button', { name: new RegExp(`^${type}`) }));
};
