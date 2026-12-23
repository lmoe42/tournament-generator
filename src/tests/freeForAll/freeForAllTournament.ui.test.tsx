import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ExistingTournaments from 'components/tournaments/ExistingTournaments';
import Tournament from 'components/tournaments/Tournament';
import TournamentCreationModal from 'components/tournaments/TournamentCreationModal';
import TrophyCeremony from 'components/tournaments/TrophyCeremony';
import { getTournament, saveTournament } from 'logic/persistence';
import { FreeForAllTournament, TournamentStatus, TournamentTypes } from 'types';
import { installMemoryLocalStorage } from '../christmas/helpers';
import { NAME, SIX, draft, enter, lobbiesOf, lobbyWith, membersOf, playDecidedTournament, start } from './helpers';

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

const open = (tournament: FreeForAllTournament) => {
  saveTournament(tournament);
  renderAt(pagePath);
};

const openStarted = (roundsCount = 2) => open(start(SIX, { lobbySize: 3, roundsCount }));

const stored = () => getTournament(NAME) as FreeForAllTournament;

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

/** Every lobby is a region named "Runde <round> – Lobby <number>". */
const lobbyRegions = (roundNumber: number): HTMLElement[] =>
  screen.queryAllByRole('region', { name: new RegExp(`Runde ${roundNumber}\\b.*Lobby \\d+`) });

const regionWith = (roundNumber: number, participant: string): HTMLElement => {
  const region = lobbyRegions(roundNumber).find((candidate) =>
    within(candidate).queryByRole('spinbutton', { name: participant }),
  );

  if (!region) {
    throw new Error(`No lobby with ${participant} in round ${roundNumber}`);
  }

  return region;
};

const placeField = (roundNumber: number, participant: string) =>
  within(regionWith(roundNumber, participant)).getByRole('spinbutton', { name: participant }) as HTMLInputElement;

const enterPlaces = (roundNumber: number, places: Record<string, string>) => {
  const region = within(regionWith(roundNumber, Object.keys(places)[0]));
  Object.entries(places).forEach(([participant, place]) => {
    fireEvent.change(region.getByRole('spinbutton', { name: participant }), { target: { value: place } });
  });
  fireEvent.click(region.getByRole('button', { name: 'Ergebnis speichern' }));
};

/** `order` lists the participants of one lobby from first to last place. */
const enterOrder = (roundNumber: number, order: string[]) =>
  enterPlaces(roundNumber, Object.fromEntries(order.map((participant, index) => [participant, String(index + 1)])));

const expectTable = (expected: string[]) => {
  const [, ...rows] = within(screen.getByRole('table')).getAllByRole('row');
  expect(rows).toHaveLength(expected.length);
  expected.forEach((participant, index) => expect(rows[index].textContent).toContain(participant));
};

const expectCeremony = (expected: string[]) => {
  click('Ergebnisse');
  expected.forEach((participant, index) => expect(screen.getByText(`${index + 1}. ${participant}`)).toBeTruthy());
};

const selectFreeForAll = () => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Turniertyp' }));
  fireEvent.click(screen.getByRole('option', { name: 'Free-for-All' }));
};

const fillForm = (participants: string[]) => {
  fireEvent.change(screen.getByLabelText('Turniername'), { target: { value: NAME } });
  fireEvent.change(screen.getByLabelText('Teilnehmer'), { target: { value: participants.join('\n') } });
};

const field = (label: 'Lobbygröße' | 'Runden') => screen.getByLabelText(label) as HTMLInputElement;

beforeEach(() => {
  installMemoryLocalStorage();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Free-for-All: dialog and draft page', () => {
  it('AC1: stores a draft with 3 participants and opens its page', () => {
    renderAt('/');
    selectFreeForAll();
    fillForm(['Ada', 'Bert', 'Cyd']);
    expect(field('Lobbygröße').value).toBe('4');
    expect(field('Runden').value).toBe('3');
    click('Turnier erstellen');

    expect(stored()).toMatchObject({
      type: TournamentTypes.FREE_FOR_ALL,
      status: TournamentStatus.DRAFT,
      participants: ['Ada', 'Bert', 'Cyd'],
      settings: { lobbySize: 4, roundsCount: 3 },
    });
    expect(screen.getByRole('heading', { name: NAME })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Starten' })).toBeTruthy();
  });

  it('AC3/AC7: stores the chosen lobby size and number of rounds', () => {
    renderAt('/');
    selectFreeForAll();
    fillForm(SIX);
    fireEvent.change(field('Lobbygröße'), { target: { value: '3' } });
    fireEvent.change(field('Runden'), { target: { value: '5' } });
    click('Turnier erstellen');

    expect(stored().settings).toEqual({ lobbySize: 3, roundsCount: 5 });
  });

  it.each([
    ['2 participants', ['Ada', 'Bert']],
    ['only 2 unique participants', ['Ada', 'Bert', 'Ada']],
  ])('AC1: shows an error when created with %s', (_, participants) => {
    renderAt('/');
    selectFreeForAll();
    fillForm(participants);
    click('Turnier erstellen');

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(getTournament(NAME)).toBeUndefined();
  });

  it('AC1: shows an error when started with fewer than 3 participants', () => {
    open({ ...draft(), participants: ['Ada', 'Bert'] });
    click('Starten');

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(stored().status).toBe(TournamentStatus.DRAFT);
    expect(lobbiesOf(stored(), 1)).toEqual([]);
  });
});

describe('Free-for-All: tournament page', () => {
  it('AC3: shows the lobbies of the first round after "Starten"', () => {
    open(draft(SIX, { lobbySize: 3 }));
    click('Starten');

    expect(stored().status).toBe(TournamentStatus.RUNNING);
    expect(lobbyRegions(1)).toHaveLength(2);
    expect(screen.getAllByRole('spinbutton')).toHaveLength(6);
    lobbiesOf(stored(), 1).forEach((lobby) => {
      const region = within(regionWith(1, lobby.participants[0]));
      lobby.participants.forEach((participant) => {
        expect(region.getByRole('spinbutton', { name: participant })).toBeTruthy();
      });
    });
  });

  it.each<[string, Record<string, string>]>([
    ['incomplete places', { Ada: '1', Bert: '2', Cyd: '' }],
    ['duplicate places', { Ada: '1', Bert: '1', Cyd: '2' }],
    ['a place above the lobby size', { Ada: '1', Bert: '2', Cyd: '4' }],
  ])('AC4: shows an error and stores nothing for %s', (_, places) => {
    openStarted();
    const before = stored();

    enterPlaces(1, places);

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(stored()).toEqual(before);
  });

  it('AC5: stores a result and updates the table', () => {
    openStarted();
    enterOrder(1, ['Cyd', 'Bert', 'Ada']);
    enterOrder(1, ['Finn', 'Eve', 'Dana']);

    expect(lobbyWith(stored(), 1, 'Ada').places).toEqual({ Cyd: 1, Bert: 2, Ada: 3 });
    expectTable(['Cyd', 'Finn', 'Bert', 'Eve', 'Ada', 'Dana']);
  });

  it('AC5: offers a manual order for ties only once the tournament is complete', () => {
    openStarted(1);
    enterOrder(1, ['Ada', 'Bert', 'Cyd']);
    expect(screen.queryByRole('button', { name: /nach oben/ })).toBeNull();
    enterOrder(1, ['Dana', 'Eve', 'Finn']);

    click('Dana nach oben');

    expectTable(['Dana', 'Ada', 'Bert', 'Eve', 'Cyd', 'Finn']);
    expectCeremony(['Dana', 'Ada', 'Bert', 'Eve', 'Cyd', 'Finn']);
  });

  it('AC6/AC7: offers "Nächste Runde" only for a complete round that is not the last', () => {
    openStarted();
    enterOrder(1, ['Ada', 'Bert', 'Cyd']);
    expect(screen.queryByRole('button', { name: 'Nächste Runde' })).toBeNull();
    enterOrder(1, ['Dana', 'Eve', 'Finn']);
    // The round is complete and has ties, but the tournament is not.
    expect(screen.queryByRole('button', { name: /nach oben/ })).toBeNull();

    click('Nächste Runde');

    expect(membersOf(stored(), 2)).toEqual([
      ['Ada', 'Bert', 'Dana'],
      ['Cyd', 'Eve', 'Finn'],
    ]);
    expect(lobbyRegions(2)).toHaveLength(2);
    enterOrder(2, ['Bert', 'Ada', 'Dana']);
    enterOrder(2, ['Cyd', 'Eve', 'Finn']);
    expect(stored().status).toBe(TournamentStatus.COMPLETED);
    expect(screen.queryByRole('button', { name: 'Nächste Runde' })).toBeNull();
  });
});

describe('Free-for-All: lifecycle', () => {
  it('AC2: shows the same state when the page is opened again', () => {
    openStarted();
    enterOrder(1, ['Cyd', 'Ada', 'Bert']);
    const before = stored();
    cleanup();

    renderAt(pagePath);

    expect(stored()).toEqual(before);
    expect(placeField(1, 'Cyd').value).toBe('1');
    expect(placeField(1, 'Ada').value).toBe('2');
    expect(placeField(1, 'Bert').value).toBe('3');
    expect(placeField(1, 'Dana').value).toBe('');
  });

  it('AC2: shows the progress of a running tournament in the overview', () => {
    saveTournament(enter(start(SIX, { lobbySize: 3 }), 1, ['Ada', 'Bert', 'Cyd']));

    renderAt('/tournaments');

    expect(screen.getByText('Free-for-All')).toBeTruthy();
    const progress = screen.getByRole('progressbar', { name: `${NAME} progress` });
    expect(Number(progress.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
    expect(Number(progress.getAttribute('aria-valuenow'))).toBeLessThan(100);
  });

  it('AC2: shows a completed tournament as 100 % in the overview', () => {
    saveTournament(playDecidedTournament());

    renderAt('/tournaments');

    const progress = screen.getByRole('progressbar', { name: `${NAME} progress` });
    expect(progress.getAttribute('aria-valuenow')).toBe('100');
  });

  it('AC2: returns to a draft only after confirming "Zurücksetzen"', async () => {
    openStarted();
    enterOrder(1, ['Ada', 'Bert', 'Cyd']);
    const running = stored();

    click('Zurücksetzen');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(stored()).toEqual(running);

    click('Zurücksetzen');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Zurücksetzen' }));

    expect(stored()).toMatchObject({ status: TournamentStatus.DRAFT, participants: SIX });
    expect(lobbiesOf(stored(), 1)).toEqual([]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Starten' })).toBeTruthy();
  });

  it('AC2/AC7: shows the final placements in the ceremony after completion', () => {
    open(playDecidedTournament());

    expectCeremony(['Bert', 'Ada', 'Cyd', 'Dana', 'Eve', 'Finn']);
  });
});

describe('Free-for-All: corrections', () => {
  const playIntoSecondRound = () => {
    openStarted(3);
    enterOrder(1, ['Ada', 'Bert', 'Cyd']);
    enterOrder(1, ['Dana', 'Eve', 'Finn']);
    click('Nächste Runde');
  };

  it('AC8: asks before discarding later results; cancelling keeps everything', async () => {
    playIntoSecondRound();
    enterOrder(2, ['Bert', 'Ada', 'Dana']);
    const before = stored();

    enterOrder(1, ['Cyd', 'Bert', 'Ada']);

    const dialog = screen.getByRole('dialog');
    expect(stored()).toEqual(before);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(stored()).toEqual(before);
    // The lobby shows the stored places again.
    expect(placeField(1, 'Ada').value).toBe('1');
    expect(placeField(1, 'Cyd').value).toBe('3');
  });

  it('AC8: removes the later rounds after confirming', async () => {
    playIntoSecondRound();
    enterOrder(2, ['Bert', 'Ada', 'Dana']);

    enterOrder(1, ['Cyd', 'Bert', 'Ada']);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Korrigieren' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(lobbyWith(stored(), 1, 'Cyd').places).toEqual({ Cyd: 1, Bert: 2, Ada: 3 });
    expect(lobbiesOf(stored(), 2)).toEqual([]);
    expect(lobbyRegions(2)).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Nächste Runde' })).toBeTruthy();
  });

  it('AC8: removes a later round without results without asking', () => {
    playIntoSecondRound();

    enterOrder(1, ['Cyd', 'Bert', 'Ada']);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(lobbiesOf(stored(), 2)).toEqual([]);
    expect(lobbyRegions(2)).toHaveLength(0);
  });
});
