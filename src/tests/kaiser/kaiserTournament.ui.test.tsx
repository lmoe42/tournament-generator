import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ExistingTournaments from 'components/tournaments/ExistingTournaments';
import Tournament from 'components/tournaments/Tournament';
import TournamentCreationModal from 'components/tournaments/TournamentCreationModal';
import TrophyCeremony from 'components/tournaments/TrophyCeremony';
import { getTournament, saveTournament } from 'logic/persistence';
import { KaiserTournament, Match, TournamentStatus, TournamentTypes } from 'types';
import { installMemoryLocalStorage } from '../christmas/helpers';
import { NAME, Score, draft, fieldsOf, lineUp, start, winFor } from './helpers';

// Confetti draws on a canvas, which jsdom does not support; it is purely visual.
vi.mock('react-confetti', () => ({ default: () => null }));

const FOUR = ['Ada', 'Bert', 'Cyd', 'Dana'];
const FIVE = [...FOUR, 'Eve'];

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

const openStarted = (participants: string[] = FOUR, roundsCount?: number) => {
  saveTournament(start(participants, roundsCount));
  renderAt(pagePath);
};

const stored = () => getTournament(NAME) as KaiserTournament;

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

const latestFields = () => fieldsOf(stored(), stored().rounds.length - 1);

/** The card of this match: its score fields carry the participant names and show the stored result. */
const cardOf = (match: Match): HTMLElement =>
  screen
    .getAllByRole('button', { name: 'Ergebnis speichern' })
    .map((button) => button.parentElement as HTMLElement)
    .find((element) => {
      const inputA = within(element).queryByLabelText(match.participantA as string) as HTMLInputElement | null;
      const inputB = within(element).queryByLabelText(match.participantB as string);
      return inputA && inputB && inputA.value === String(match.result?.scoreA ?? '');
    }) as HTMLElement;

const enterScore = (match: Match, [scoreA, scoreB]: Score) => {
  const card = within(cardOf(match));
  fireEvent.change(card.getByLabelText(match.participantA as string), { target: { value: String(scoreA) } });
  fireEvent.change(card.getByLabelText(match.participantB as string), { target: { value: String(scoreB) } });
  fireEvent.click(card.getByRole('button', { name: 'Ergebnis speichern' }));
};

/** Enters the latest round; `winners` names the winner of every field, in field order. */
const playRound = (winners: string[]) => {
  latestFields().forEach((match, field) => enterScore(match, winFor(match, winners[field])));
};

const selectKaiser = () => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Turniertyp' }));
  fireEvent.click(screen.getByRole('option', { name: 'Kaiserturnier' }));
};

const fillForm = (participants: string[]) => {
  fireEvent.change(screen.getByLabelText('Turniername'), { target: { value: NAME } });
  fireEvent.change(screen.getByLabelText('Teilnehmer'), { target: { value: participants.join('\n') } });
};

const roundsField = () => screen.getByLabelText('Runden') as HTMLInputElement;

beforeEach(() => {
  installMemoryLocalStorage();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Kaiserturnier: dialog and draft page', () => {
  it('AC1: stores a draft with 5 rounds and opens its page', () => {
    renderAt('/');
    selectKaiser();
    fillForm(FOUR);
    expect(roundsField().value).toBe('5');
    click('Turnier erstellen');

    expect(stored()).toMatchObject({
      type: TournamentTypes.KAISER,
      status: TournamentStatus.DRAFT,
      participants: FOUR,
      rounds: [],
      settings: { roundsCount: 5 },
    });
    expect(screen.getByRole('heading', { name: NAME })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Starten' })).toBeTruthy();
  });

  it('AC1: stores the chosen number of rounds', () => {
    renderAt('/');
    selectKaiser();
    fillForm(FOUR);
    fireEvent.change(roundsField(), { target: { value: '2' } });
    click('Turnier erstellen');

    expect(stored().settings.roundsCount).toBe(2);
  });

  it.each([
    ['3 participants', ['Ada', 'Bert', 'Cyd']],
    ['only 3 unique participants', ['Ada', 'Bert', 'Cyd', 'Ada']],
  ])('AC1: shows an error when created with %s', (_, participants) => {
    renderAt('/');
    selectKaiser();
    fillForm(participants);
    click('Turnier erstellen');

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(getTournament(NAME)).toBeUndefined();
  });

  it('AC1: shows an error when started with fewer than 4 participants', () => {
    saveTournament({ ...draft(FOUR), participants: ['Ada', 'Bert', 'Cyd'] });
    renderAt(pagePath);
    click('Starten');

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(stored()).toMatchObject({ status: TournamentStatus.DRAFT, rounds: [] });
  });
});

describe('Kaiserturnier: tournament page', () => {
  it('AC3: starts with the seeded fields, names the "Kaiserfeld" and the waiting participant', () => {
    saveTournament(draft(FIVE));
    renderAt(pagePath);
    click('Starten');

    expect(lineUp(stored(), 0)).toEqual([
      ['Ada', 'Bert'],
      ['Cyd', 'Dana'],
    ]);
    // Each field name stands before the two players of its match.
    const inReadingOrder = [
      screen.getByText(/Kaiserfeld/),
      screen.getByLabelText('Ada'),
      screen.getByLabelText('Bert'),
      screen.getByText(/Feld 2/),
      screen.getByLabelText('Cyd'),
      screen.getByLabelText('Dana'),
    ];
    inReadingOrder.slice(1).forEach((element, index) => {
      const position = inReadingOrder[index].compareDocumentPosition(element);
      expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    expect(screen.getByText(/^Pause:\s*Eve$/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Ergebnis speichern' })).toHaveLength(2);
  });

  it('AC4/AC5: offers "Nächste Runde" only once the round is complete', () => {
    openStarted(FIVE);
    const [first, second] = latestFields();
    enterScore(first, winFor(first, 'Ada'));
    expect(screen.queryByRole('button', { name: 'Nächste Runde' })).toBeNull();
    enterScore(second, winFor(second, 'Dana'));

    click('Nächste Runde');

    expect(stored().rounds).toHaveLength(2);
    expect(lineUp(stored(), 1)).toEqual([
      ['Ada', 'Dana'],
      ['Bert', 'Eve'],
    ]);
    expect(screen.getByText(/^Pause:\s*Cyd$/)).toBeTruthy();
  });

  it('AC6: shows an error and stores nothing for a draw', () => {
    openStarted();
    const before = stored();

    enterScore(latestFields()[0], [7, 7]);

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(stored()).toEqual(before);
  });
});

describe('Kaiserturnier: lifecycle', () => {
  it('AC2: shows the same state when the page is opened again', () => {
    openStarted();
    enterScore(latestFields()[0], [11, 4]);
    const before = stored();
    cleanup();

    renderAt(pagePath);

    expect(stored()).toEqual(before);
    const values = screen.getAllByLabelText('Ada').map((input) => (input as HTMLInputElement).value);
    expect(values).toContain('11');
  });

  it('AC2: shows the progress in the overview', () => {
    openStarted(FOUR, 1);
    enterScore(latestFields()[0], [11, 4]);
    cleanup();

    renderAt('/tournaments');

    expect(screen.getByText('Kaiserturnier')).toBeTruthy();
    expect(screen.getByText('1/2')).toBeTruthy();
    const progress = screen.getByRole('progressbar', { name: `${NAME} progress` });
    expect(progress.getAttribute('aria-valuenow')).toBe('50');
  });

  it('AC2: returns to a draft only after confirming "Zurücksetzen"', async () => {
    openStarted();
    enterScore(latestFields()[0], [11, 4]);
    const running = stored();

    click('Zurücksetzen');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(stored()).toEqual(running);

    click('Zurücksetzen');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Zurücksetzen' }));

    expect(stored()).toMatchObject({ status: TournamentStatus.DRAFT, rounds: [], participants: FOUR });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Starten' })).toBeTruthy();
  });

  it('AC2/AC7: shows the final placements in the ceremony after completion', () => {
    openStarted(FIVE, 2);
    playRound(['Ada', 'Cyd']);
    expect(screen.queryByRole('button', { name: 'Ergebnisse' })).toBeNull();
    click('Nächste Runde');
    // Field 1: Ada v Cyd, field 2: Bert v Eve; Dana waits.
    playRound(['Cyd', 'Eve']);

    expect(stored().status).toBe(TournamentStatus.COMPLETED);
    expect(screen.queryByRole('button', { name: 'Nächste Runde' })).toBeNull();
    click('Ergebnisse');
    expect(screen.getByText('1. Cyd')).toBeTruthy();
    expect(screen.getByText('2. Ada')).toBeTruthy();
    expect(screen.getByText('3. Eve')).toBeTruthy();
    expect(screen.getByText('4. Bert')).toBeTruthy();
    expect(screen.getByText('5. Dana')).toBeTruthy();
  });
});

describe('Kaiserturnier: corrections', () => {
  const playIntoSecondRound = () => {
    openStarted(FOUR, 3);
    playRound(['Ada', 'Cyd']);
    click('Nächste Runde');
  };

  it('AC8: asks before discarding later results; cancelling keeps everything', async () => {
    playIntoSecondRound();
    playRound(['Ada', 'Bert']);
    const before = stored();
    const first = fieldsOf(before, 0)[0];

    enterScore(first, winFor(first, 'Bert'));

    const dialog = screen.getByRole('dialog');
    expect(stored()).toEqual(before);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(stored()).toEqual(before);
    // The card shows the stored score again.
    expect(cardOf(first)).toBeTruthy();
  });

  it('AC8: removes the later rounds after confirming', async () => {
    playIntoSecondRound();
    playRound(['Ada', 'Bert']);
    const first = fieldsOf(stored(), 0)[0];

    enterScore(first, winFor(first, 'Bert'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Korrigieren' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(stored().rounds).toHaveLength(1);
    expect(fieldsOf(stored(), 0)[0].winner).toBe('Bert');
    expect(screen.getAllByRole('button', { name: 'Ergebnis speichern' })).toHaveLength(2);
    click('Nächste Runde');
    expect(lineUp(stored(), 1)).toEqual([
      ['Bert', 'Cyd'],
      ['Ada', 'Dana'],
    ]);
  });

  it('AC8: removes a later round without results without asking', () => {
    playIntoSecondRound();
    const first = fieldsOf(stored(), 0)[0];

    enterScore(first, winFor(first, 'Bert'));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(stored().rounds).toHaveLength(1);
  });
});
