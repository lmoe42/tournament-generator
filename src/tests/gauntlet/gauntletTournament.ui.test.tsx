import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ExistingTournaments from 'components/tournaments/ExistingTournaments';
import Tournament from 'components/tournaments/Tournament';
import TournamentCreationModal from 'components/tournaments/TournamentCreationModal';
import TrophyCeremony from 'components/tournaments/TrophyCeremony';
import { getTournament, saveTournament } from 'logic/persistence';
import { GauntletTournament, TournamentStatus, TournamentTypes } from 'types';
import { installMemoryLocalStorage } from '../christmas/helpers';
import { FIVE, NAME, draft, matchesOf, sidesOf, start } from './helpers';

// Confetti draws on a canvas, which jsdom does not support; it is purely visual.
vi.mock('react-confetti', () => ({ default: () => null }));

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<TournamentCreationModal open onClose={() => undefined} />} />
        <Route path="/tournaments" element={<ExistingTournaments />} />
        <Route path="/tournament/:name" element={<Tournament />} />
        <Route path="/tournament/:name/results" element={<TrophyCeremony />} />
      </Routes>
    </MemoryRouter>,
  );

const pagePath = `/tournament/${encodeURIComponent(NAME)}`;

const openStarted = () => {
  saveTournament(start());
  renderAt(pagePath);
};

const stored = () => getTournament(NAME) as GauntletTournament;

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

const saveButtons = () => screen.getAllByRole('button', { name: 'Ergebnis speichern' });

/** The names each match card shows. A card holds its names next to the row with the score fields. */
const cardParticipants = (): string[][] =>
  saveButtons().map((button) => {
    const card = button.parentElement?.parentElement as HTMLElement;
    return FIVE.filter((participant) => within(card).queryAllByText(participant, { selector: 'p' }).length > 0);
  });

/** Enters a score into the match card with score fields for both participants. */
const enterScore = (first: string, second: string, firstScore: number, secondScore: number) => {
  const fields = saveButtons()
    .map((button) => button.parentElement as HTMLElement)
    .find((element) => {
      const scope = within(element);
      return scope.queryByLabelText(first) && scope.queryByLabelText(second);
    }) as HTMLElement;
  fireEvent.change(within(fields).getByLabelText(first), { target: { value: String(firstScore) } });
  fireEvent.change(within(fields).getByLabelText(second), { target: { value: String(secondScore) } });
  fireEvent.click(within(fields).getByRole('button', { name: 'Ergebnis speichern' }));
};

/** Eve, the lowest seed, wins all four matches. */
const playAll = () => {
  enterScore('Eve', 'Dana', 2, 1);
  enterScore('Eve', 'Cyd', 2, 1);
  enterScore('Eve', 'Bert', 2, 1);
  enterScore('Eve', 'Ada', 2, 1);
};

const fillForm = (participants: string[]) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Turniertyp' }));
  fireEvent.click(screen.getByRole('option', { name: 'Gauntlet' }));
  fireEvent.change(screen.getByLabelText('Turniername'), { target: { value: NAME } });
  fireEvent.change(screen.getByLabelText('Teilnehmer'), { target: { value: participants.join('\n') } });
};

beforeEach(() => {
  installMemoryLocalStorage();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Gauntlet: dialog and draft page', () => {
  it('AC1: stores a draft with 3 participants and opens its page', () => {
    renderAt('/');
    fillForm(['Ada', 'Bert', 'Cyd']);
    click('Turnier erstellen');

    expect(stored()).toMatchObject({
      type: TournamentTypes.GAUNTLET,
      status: TournamentStatus.DRAFT,
      participants: ['Ada', 'Bert', 'Cyd'],
    });
    expect(screen.getByRole('heading', { name: NAME })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Starten' })).toBeTruthy();
  });

  it.each([
    ['2 participants', ['Ada', 'Bert']],
    ['only 2 unique participants', ['Ada', 'Bert', 'Ada']],
  ])('AC1: shows an error when created with %s', (_, participants) => {
    renderAt('/');
    fillForm(participants);
    click('Turnier erstellen');

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(getTournament(NAME)).toBeUndefined();
  });

  it('AC1: shows an error when started with fewer than 3 participants', () => {
    saveTournament({ ...draft(), participants: ['Ada', 'Bert'] });
    renderAt(pagePath);
    click('Starten');

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(stored()).toMatchObject({ status: TournamentStatus.DRAFT, rounds: [] });
  });
});

describe('Gauntlet: tournament page', () => {
  it('AC3/AC4: shows all matches after "Starten" with the known participants filled in', () => {
    saveTournament(draft());
    renderAt(pagePath);
    click('Starten');

    expect(stored().status).toBe(TournamentStatus.RUNNING);
    const cards = cardParticipants();
    expect(cards).toHaveLength(4);
    expect(cards).toEqual(expect.arrayContaining([['Dana', 'Eve'], ['Cyd'], ['Bert'], ['Ada']]));
    // Only the first match can be entered yet.
    expect(screen.getAllByText('TBD')).toHaveLength(3);
  });

  it('AC3: moves the winner on to the next higher seed', () => {
    openStarted();
    enterScore('Dana', 'Eve', 1, 2);

    expect(sidesOf(matchesOf(stored())[1])).toEqual(['Cyd', 'Eve']);
    expect(cardParticipants()).toContainEqual(['Cyd', 'Eve']);
  });

  it('AC5: shows an error and stores nothing for a draw', () => {
    openStarted();
    const before = stored();

    enterScore('Dana', 'Eve', 3, 3);

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(stored()).toEqual(before);
  });

  it('AC7: keeps later results without asking when the winner stays the same', () => {
    openStarted();
    playAll();

    enterScore('Dana', 'Eve', 0, 9);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(stored().status).toBe(TournamentStatus.COMPLETED);
    expect(matchesOf(stored()).filter((match) => match.result !== undefined)).toHaveLength(4);
    expect([matchesOf(stored())[0].result?.scoreA, matchesOf(stored())[0].result?.scoreB].sort()).toEqual([0, 9]);
  });

  it('AC7: asks before a changed winner discards the dependent results', async () => {
    openStarted();
    playAll();
    const before = stored();

    enterScore('Dana', 'Eve', 5, 0);
    expect(screen.getByRole('dialog').textContent).toContain('3 bereits eingetragene Ergebnisse gehen verloren');
    click('Abbrechen');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(stored()).toEqual(before);

    enterScore('Dana', 'Eve', 5, 0);
    click('Korrigieren');

    expect(stored().status).toBe(TournamentStatus.RUNNING);
    expect(matchesOf(stored()).filter((match) => match.result !== undefined)).toHaveLength(1);
    expect(sidesOf(matchesOf(stored())[1])).toEqual(['Cyd', 'Dana']);
  });
});

describe('Gauntlet: lifecycle', () => {
  it('AC2: shows the same state when the page is opened again', () => {
    openStarted();
    enterScore('Dana', 'Eve', 1, 2);
    const before = stored();
    cleanup();

    renderAt(pagePath);

    expect(stored()).toEqual(before);
    expect(cardParticipants()).toContainEqual(['Cyd', 'Eve']);
  });

  it('AC2: shows the progress in the overview', () => {
    openStarted();
    enterScore('Dana', 'Eve', 1, 2);
    cleanup();

    renderAt('/tournaments');

    expect(screen.getByText(NAME)).toBeTruthy();
    expect(screen.getByText('Gauntlet')).toBeTruthy();
    expect(screen.getByText('1/4')).toBeTruthy();
    const progress = screen.getByRole('progressbar', { name: `${NAME} progress` });
    expect(progress.getAttribute('aria-valuenow')).toBe('25');
  });

  it('AC2: returns to a draft only after confirming "Zurücksetzen"', async () => {
    openStarted();
    enterScore('Dana', 'Eve', 1, 2);
    const running = stored();

    click('Zurücksetzen');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(stored()).toEqual(running);

    click('Zurücksetzen');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Zurücksetzen' }));

    expect(stored()).toMatchObject({ status: TournamentStatus.DRAFT, rounds: [], participants: FIVE });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Starten' })).toBeTruthy();
  });

  it('AC2/AC6: shows the final placements in the ceremony after completion', () => {
    openStarted();
    expect(screen.queryByRole('button', { name: 'Ergebnisse' })).toBeNull();
    playAll();

    click('Ergebnisse');

    expect(screen.getByText('1. Eve')).toBeTruthy();
    expect(screen.getByText('2. Ada')).toBeTruthy();
    expect(screen.getByText('3. Bert')).toBeTruthy();
    expect(screen.getByText('4. Cyd')).toBeTruthy();
    expect(screen.getByText('5. Dana')).toBeTruthy();
  });
});
