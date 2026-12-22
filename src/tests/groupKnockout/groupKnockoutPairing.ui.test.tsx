import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Tournament from 'components/tournaments/Tournament';
import { updateKnockoutMatchResult } from 'logic/knockoutTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { KnockoutTournament } from 'types';
import { installMemoryLocalStorage } from '../christmas/helpers';
import { NAME, allMatches, knockoutRounds, pairings, playedGroups, withOldKnockoutStage } from './helpers';

// Confetti draws on a canvas, which jsdom does not support; it is purely visual.
vi.mock('react-confetti', () => ({ default: () => null }));

const stored = (): KnockoutTournament => getTournament(NAME) as KnockoutTournament;

const openPage = (tournament: KnockoutTournament) => {
  saveTournament(tournament);
  render(
    <MemoryRouter initialEntries={[`/tournament/${encodeURIComponent(NAME)}`]}>
      <Routes>
        <Route path="/tournament/:name" element={<Tournament />} />
      </Routes>
    </MemoryRouter>,
  );
};

const enterScore = (participantA: string, participantB: string, scoreA: number, scoreB: number) => {
  const card = screen
    .getAllByRole('button', { name: 'Ergebnis speichern' })
    .map((button) => button.parentElement as HTMLElement)
    .find((element) => {
      const scope = within(element);
      return scope.queryByLabelText(participantA) && scope.queryByLabelText(participantB);
    }) as HTMLElement;
  fireEvent.change(within(card).getByLabelText(participantA), { target: { value: String(scoreA) } });
  fireEvent.change(within(card).getByLabelText(participantB), { target: { value: String(scoreB) } });
  fireEvent.click(within(card).getByRole('button', { name: 'Ergebnis speichern' }));
};

// Group 1: P01, P03, P05. Group 2: P02, P04, P06. The old pairing is P01 - P03 and P02 - P04.
const oldTournament = () =>
  updateKnockoutMatchResult(withOldKnockoutStage(playedGroups(6, 2, 2)), 'knockout-r1-m1', 3, 0);

describe('KO-Turnier with group stage', () => {
  beforeEach(() => installMemoryLocalStorage());
  afterEach(() => cleanup());

  it('AC1: starts the knockout stage with cross pairings from the page', () => {
    openPage(playedGroups(6, 2, 2));
    fireEvent.click(screen.getByRole('button', { name: 'KO-Phase starten' }));

    expect(pairings(stored())).toEqual(['P01 - P04', 'P02 - P03']);
  });

  it('AC5: keeps an old bracket when it is opened and a group score is corrected', () => {
    const before = oldTournament();
    openPage(before);

    expect(screen.queryByRole('button', { name: 'KO-Phase starten' })).toBeNull();
    enterScore('P01', 'P05', 7, 0);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(stored().knockoutStarted).toBe(true);
    expect(knockoutRounds(stored())).toEqual(knockoutRounds(before));
  });

  it('AC6: drops an old bracket after confirming the correction and restarts it with cross pairings', () => {
    openPage(oldTournament());

    // P05 beats P03 and thereby takes the second qualifying place of group 1.
    enterScore('P03', 'P05', 0, 5);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Korrigieren', hidden: true }));

    expect(stored().knockoutStarted).toBe(false);
    expect(allMatches(stored()).every((match) => match.phase === 'group')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'KO-Phase starten', hidden: true }));

    expect(pairings(stored())).toEqual(['P01 - P04', 'P02 - P05']);
  });
});
