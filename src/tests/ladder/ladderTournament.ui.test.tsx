import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ExistingTournaments from 'components/tournaments/ExistingTournaments';
import Tournament from 'components/tournaments/Tournament';
import TournamentCreationModal from 'components/tournaments/TournamentCreationModal';
import TrophyCeremony from 'components/tournaments/TrophyCeremony';
import { getTournament, saveTournament } from 'logic/persistence';
import { LadderTournament, TournamentStatus, TournamentTypes } from 'types';
import { installMemoryLocalStorage } from '../christmas/helpers';
import { FIVE, NAME, draft, ranking, start } from './helpers';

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

const openStarted = (participants: string[] = FIVE, challengeRange?: number) => {
  saveTournament(start(participants, challengeRange));
  renderAt(pagePath);
};

const stored = () => getTournament(NAME) as LadderTournament;

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

const openSelect = (label: 'Herausforderer' | 'Gegner') =>
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));

const choose = (label: 'Herausforderer' | 'Gegner', participant: string) => {
  openSelect(label);
  fireEvent.click(screen.getByRole('option', { name: participant }));
};

/** Picks both sides, enters the score into the fields named after them and saves. */
const challenge = (challenger: string, opponent: string, challengerScore: number, opponentScore: number) => {
  choose('Herausforderer', challenger);
  choose('Gegner', opponent);
  fireEvent.change(screen.getByRole('spinbutton', { name: challenger }), {
    target: { value: String(challengerScore) },
  });
  fireEvent.change(screen.getByRole('spinbutton', { name: opponent }), { target: { value: String(opponentScore) } });
  click('Ergebnis speichern');
};

const itemsOf = (region: string): string[] =>
  within(screen.getByRole('region', { name: region }))
    .queryAllByRole('listitem')
    .map((item) => item.textContent ?? '');

const expectRanking = (expected: string[]) => {
  const items = itemsOf('Rangliste');
  expect(items).toHaveLength(expected.length);
  expected.forEach((participant, index) => expect(items[index]).toContain(participant));
};

const finish = () => {
  click('Turnier beenden');
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Turnier beenden' }));
};

const selectLadder = () => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Turniertyp' }));
  fireEvent.click(screen.getByRole('option', { name: 'Leiterturnier' }));
};

const fillForm = (participants: string[]) => {
  fireEvent.change(screen.getByLabelText('Turniername'), { target: { value: NAME } });
  fireEvent.change(screen.getByLabelText('Teilnehmer'), { target: { value: participants.join('\n') } });
};

const rangeField = () => screen.getByLabelText('Maximaler Platzabstand') as HTMLInputElement;

beforeEach(() => {
  installMemoryLocalStorage();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Leiterturnier: dialog and draft page', () => {
  it('AC1: stores a draft with 2 participants and opens its page', () => {
    renderAt('/');
    selectLadder();
    fillForm(['Ada', 'Bert']);
    expect(rangeField().value).toBe('2');
    click('Turnier erstellen');

    expect(stored()).toMatchObject({
      type: TournamentTypes.LADDER,
      status: TournamentStatus.DRAFT,
      participants: ['Ada', 'Bert'],
      settings: { challengeRange: 2 },
    });
    expect(screen.getByRole('heading', { name: NAME })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Starten' })).toBeTruthy();
  });

  it('AC4: stores the configured number of places', () => {
    renderAt('/');
    selectLadder();
    fillForm(FIVE);
    fireEvent.change(rangeField(), { target: { value: '3' } });
    click('Turnier erstellen');

    expect(stored().settings.challengeRange).toBe(3);
  });

  it.each([
    ['1 participant', ['Ada']],
    ['only 1 unique participant', ['Ada', 'Ada']],
  ])('AC1: shows an error when created with %s', (_, participants) => {
    renderAt('/');
    selectLadder();
    fillForm(participants);
    click('Turnier erstellen');

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(getTournament(NAME)).toBeUndefined();
  });

  it('AC1: shows an error when started with fewer than 2 participants', () => {
    saveTournament({ ...draft(), participants: ['Ada'] });
    renderAt(pagePath);
    click('Starten');

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(stored().status).toBe(TournamentStatus.DRAFT);
  });
});

describe('Leiterturnier: tournament page', () => {
  it('AC3: shows the seeding as the ranking after "Starten"', () => {
    const seeding = ['Dana', 'Ada', 'Eve', 'Cyd', 'Bert'];
    saveTournament(draft(seeding));
    renderAt(pagePath);
    click('Starten');

    expect(stored().status).toBe(TournamentStatus.RUNNING);
    expect(ranking(stored())).toEqual(seeding);
    expectRanking(seeding);
  });

  it.each([
    [undefined, ['Cyd', 'Dana']],
    [3, ['Bert', 'Cyd', 'Dana']],
  ])('AC4: offers only the opponents within range %s', (range, expected) => {
    openStarted(FIVE, range);
    choose('Herausforderer', 'Eve');
    openSelect('Gegner');

    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options.sort()).toEqual(expected);
  });

  it('AC5: swaps the places when the challenger wins', () => {
    openStarted();
    challenge('Dana', 'Bert', 11, 5);

    expectRanking(['Ada', 'Dana', 'Cyd', 'Bert', 'Eve']);
    expect(ranking(stored())).toEqual(['Ada', 'Dana', 'Cyd', 'Bert', 'Eve']);
  });

  it('AC5: keeps the ranking when the challenged participant wins', () => {
    openStarted();
    challenge('Dana', 'Bert', 5, 11);

    expectRanking(FIVE);
    expect(itemsOf('Herausforderungen')).toHaveLength(1);
  });

  it('AC5: shows an error and stores nothing for a draw', () => {
    openStarted();
    const before = stored();

    challenge('Bert', 'Ada', 7, 7);

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(stored()).toEqual(before);
  });

  it('AC6: lists the challenges in order and undoes the latest one', () => {
    openStarted();
    // The first one is lost by the challenger, so the score must be shown challenger first, not winner first.
    challenge('Eve', 'Dana', 3, 11);
    challenge('Cyd', 'Ada', 11, 8);

    const [first, second, ...rest] = itemsOf('Herausforderungen');
    expect(rest).toEqual([]);
    expect(first).toMatch(/Eve.*Dana/);
    expect(first).toMatch(/3\s*:\s*11/);
    expect(second).toMatch(/Cyd.*Ada/);
    expect(second).toMatch(/11\s*:\s*8/);
    expectRanking(['Cyd', 'Bert', 'Ada', 'Dana', 'Eve']);

    click('Letzte Herausforderung rückgängig');

    expect(itemsOf('Herausforderungen')).toHaveLength(1);
    expect(itemsOf('Herausforderungen')[0]).toMatch(/Eve.*Dana/);
    expectRanking(FIVE);
    expect(ranking(stored())).toEqual(FIVE);
  });

  it('AC7: completes only after "Turnier beenden" is confirmed', async () => {
    openStarted();
    challenge('Bert', 'Ada', 11, 4);

    click('Turnier beenden');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(stored().status).toBe(TournamentStatus.RUNNING);

    finish();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(stored().status).toBe(TournamentStatus.COMPLETED);
    // No more challenges can be entered: the controls are gone or disabled.
    screen
      .queryAllByRole('button', { name: 'Ergebnis speichern' })
      .forEach((button) => expect((button as HTMLButtonElement).disabled).toBe(true));
    screen
      .queryAllByRole('combobox', { name: /Herausforderer|Gegner/ })
      .forEach((select) => expect(select.getAttribute('aria-disabled')).toBe('true'));
    expect(screen.queryByRole('button', { name: 'Turnier beenden' })).toBeNull();
  });
});

describe('Leiterturnier: lifecycle', () => {
  it('AC2: shows the same state when the page is opened again', () => {
    openStarted();
    challenge('Cyd', 'Ada', 11, 8);
    const before = stored();
    cleanup();

    renderAt(pagePath);

    expect(stored()).toEqual(before);
    expectRanking(['Cyd', 'Bert', 'Ada', 'Dana', 'Eve']);
    expect(itemsOf('Herausforderungen')[0]).toMatch(/11\s*:\s*8/);
  });

  it('AC2: shows the progress in the overview', () => {
    openStarted();
    challenge('Cyd', 'Ada', 11, 8);
    challenge('Eve', 'Dana', 3, 11);
    cleanup();

    renderAt('/tournaments');

    expect(screen.getByText('Leiterturnier')).toBeTruthy();
    // The card counts the played challenges; a running ladder is never at 100 %.
    expect(screen.getByText('Herausforderungen').nextElementSibling?.textContent).toBe('2');
    const progress = screen.getByRole('progressbar', { name: `${NAME} progress` });
    expect(Number(progress.getAttribute('aria-valuenow'))).toBeLessThan(100);
  });

  it('AC2: shows a finished ladder as 100 % in the overview', () => {
    openStarted();
    challenge('Cyd', 'Ada', 11, 8);
    finish();
    cleanup();

    renderAt('/tournaments');

    const progress = screen.getByRole('progressbar', { name: `${NAME} progress` });
    expect(progress.getAttribute('aria-valuenow')).toBe('100');
  });

  it('AC2: returns to a draft only after confirming "Zurücksetzen"', async () => {
    openStarted();
    challenge('Cyd', 'Ada', 11, 8);
    const running = stored();

    click('Zurücksetzen');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(stored()).toEqual(running);

    click('Zurücksetzen');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Zurücksetzen' }));

    expect(stored()).toMatchObject({ status: TournamentStatus.DRAFT, participants: FIVE });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    click('Starten');
    expectRanking(FIVE);
    expect(itemsOf('Herausforderungen')).toEqual([]);
  });

  it('AC2/AC7: shows the final placements in the ceremony after completion', () => {
    openStarted();
    challenge('Cyd', 'Ada', 11, 8);
    challenge('Eve', 'Dana', 11, 3);
    expect(screen.queryByRole('button', { name: 'Ergebnisse' })).toBeNull();
    finish();

    fireEvent.click(screen.getByRole('button', { name: 'Ergebnisse', hidden: true }));

    expect(screen.getByText('1. Cyd')).toBeTruthy();
    expect(screen.getByText('2. Bert')).toBeTruthy();
    expect(screen.getByText('3. Ada')).toBeTruthy();
    expect(screen.getByText('4. Eve')).toBeTruthy();
    expect(screen.getByText('5. Dana')).toBeTruthy();
  });
});
