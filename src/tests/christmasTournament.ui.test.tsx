import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import LandingPage from 'components/app/LandingPage';
import Tournament from 'components/tournaments/Tournament';
import TrophyCeremony from 'components/tournaments/TrophyCeremony';
import {
  assignChristmasPlayer,
  getChristmasPotError,
  startChristmasKnockout,
  startChristmasPreliminary,
  updateChristmasResult,
} from 'logic/christmasTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { ChristmasTournament, TournamentStatus, TournamentTypes } from 'types';
import {
  closeLatestKnockout,
  closePreliminary,
  completePreliminary,
  createWithPots,
  enterDuel,
  TEAM1_SWEEP,
  installMemoryLocalStorage,
  makePlayers,
  placementMap,
  playWholeTournament,
  seededRandom,
} from './christmas/helpers';
import { chooseTournamentType } from './chooseTournamentType';

// Confetti draws on a canvas, which jsdom does not support; it is purely visual.
vi.mock('react-confetti', () => ({ default: () => null }));

const renderTournamentPage = (name: string) =>
  render(
    <MemoryRouter initialEntries={[`/tournament/${encodeURIComponent(name)}`]}>
      <Routes>
        <Route path="/tournament/:name" element={<Tournament />} />
      </Routes>
    </MemoryRouter>,
  );

const region = (name: string) => screen.getByRole('region', { name });

const isDisabled = (element: HTMLElement): boolean =>
  (element as HTMLButtonElement).disabled || element.getAttribute('aria-disabled') === 'true';

/**
 * Reads the offered values and the selected value of the 'KO-Grösse' combobox. Works for a
 * native <select> as well as for an MUI Select (listbox opened by mouseDown).
 */
const readKnockoutSizeSelect = (): { options: string[]; selected: string } => {
  const combobox = screen.getByRole('combobox', { name: 'KO-Grösse' });
  if (combobox instanceof HTMLSelectElement) {
    return {
      options: Array.from(combobox.options).map((option) => option.textContent?.trim() ?? ''),
      selected: combobox.selectedOptions[0]?.textContent?.trim() ?? '',
    };
  }
  fireEvent.mouseDown(combobox);
  const listbox = screen.getByRole('listbox');
  const options = within(listbox).getAllByRole('option');
  return {
    options: options.map((option) => option.textContent?.trim() ?? ''),
    selected: options.find((option) => option.getAttribute('aria-selected') === 'true')?.textContent?.trim() ?? '',
  };
};

const alertTexts = (): string =>
  screen
    .queryAllByRole('alert')
    .map((alert) => alert.textContent ?? '')
    .join('\n');

beforeEach(() => {
  installMemoryLocalStorage();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Weihnachtsturnier UI', () => {
  it('AC1: offers "Spiel um Platz 3" for the type and opens the DRAFT page with all players unassigned', async () => {
    const players = ['Anna', 'Bernd', 'Clara', 'Dieter', 'Emma', 'Fritz', 'Greta', 'Hans'];
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/tournament/:name" element={<Tournament />} />
        </Routes>
      </MemoryRouter>,
    );

    // A type without this setting must not offer it.
    chooseTournamentType('Strongman');
    expect(screen.queryByLabelText('Spiel um Platz 3')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Andere Turnierart' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    chooseTournamentType('Weihnachtsturnier');
    fireEvent.change(screen.getByLabelText('Turniername'), { target: { value: 'Xmas 2026' } });

    const thirdPlaceToggle = screen.getByLabelText('Spiel um Platz 3') as HTMLInputElement;
    const initiallyOn = thirdPlaceToggle.checked;
    fireEvent.click(thirdPlaceToggle);
    expect(thirdPlaceToggle.checked).toBe(!initiallyOn);

    fireEvent.change(screen.getByLabelText('Teilnehmer'), { target: { value: players.join('\n') } });
    fireEvent.click(screen.getByRole('button', { name: 'Turnier erstellen' }));

    const unassignedArea = await screen.findByRole('region', { name: 'Nicht zugeordnet' });
    for (const player of players) {
      expect(within(unassignedArea).getByText(player)).toBeTruthy();
    }
    expect(within(region('Topf A')).queryByText(/Anna|Bernd|Clara|Dieter|Emma|Fritz|Greta|Hans/)).toBeNull();
    expect(within(region('Topf B')).queryByText(/Anna|Bernd|Clara|Dieter|Emma|Fritz|Greta|Hans/)).toBeNull();

    const stored = getTournament('Xmas 2026') as ChristmasTournament;
    expect(stored.type).toBe(TournamentTypes.CHRISTMAS);
    expect(stored.status).toBe(TournamentStatus.DRAFT);
    expect(stored.settings.thirdPlaceMatch).toBe(!initiallyOn);
  });

  it('AC2: shows the pot assignment in Topf A, Topf B and "Nicht zugeordnet", also after a reload', () => {
    const potted = createWithPots(['A01', 'A02'], ['B01'], { name: 'Pots' });
    saveTournament({ ...potted, participants: [...potted.participants, 'U01', 'U02'] });

    const check = () => {
      expect(within(region('Topf A')).getByText('A01')).toBeTruthy();
      expect(within(region('Topf A')).getByText('A02')).toBeTruthy();
      expect(within(region('Topf B')).getByText('B01')).toBeTruthy();
      expect(within(region('Nicht zugeordnet')).getByText('U01')).toBeTruthy();
      expect(within(region('Nicht zugeordnet')).getByText('U02')).toBeTruthy();
      expect(within(region('Topf A')).queryByText('B01')).toBeNull();
      expect(within(region('Topf B')).queryByText('A01')).toBeNull();
      expect(within(region('Nicht zugeordnet')).queryByText('A01')).toBeNull();
    };

    renderTournamentPage('Pots');
    check();
    cleanup();

    // A move persisted by the page (here: via the logic) survives a reload.
    saveTournament(assignChristmasPlayer(getTournament('Pots') as ChristmasTournament, 'U01', 'B'));
    renderTournamentPage('Pots');
    expect(within(region('Topf B')).getByText('U01')).toBeTruthy();
    expect(within(region('Nicht zugeordnet')).queryByText('U01')).toBeNull();
  });

  it.each([
    [
      'unassigned players',
      () => assignChristmasPlayer(createWithPots(makePlayers('A', 4), makePlayers('B', 5)), 'B05', null),
    ],
    ['a pot with fewer than 4 players', () => createWithPots(makePlayers('A', 3), makePlayers('B', 3))],
    ['pot sizes differing by more than 1', () => createWithPots(makePlayers('A', 6), makePlayers('B', 4))],
  ])('AC3: disables "Vorrunde starten" and names the reason for %s', (_, build) => {
    const tournament = build();
    const reason = getChristmasPotError(tournament) as string;
    saveTournament(tournament);

    renderTournamentPage(tournament.name);

    expect(isDisabled(screen.getByRole('button', { name: 'Vorrunde starten' }))).toBe(true);
    expect(reason).toBeTruthy();
    expect(alertTexts()).toContain(reason);
  });

  it('AC3/AC5: enables "Vorrunde starten" for valid pots and starts three preliminary rounds', () => {
    const tournament = createWithPots(makePlayers('A', 4), makePlayers('B', 4), { knockoutSize: 4 });
    saveTournament(tournament);

    renderTournamentPage(tournament.name);
    const startButton = screen.getByRole('button', { name: 'Vorrunde starten' });
    expect(isDisabled(startButton)).toBe(false);

    fireEvent.click(startButton);

    const stored = getTournament(tournament.name) as ChristmasTournament;
    expect(stored.status).toBe(TournamentStatus.RUNNING);
    expect(stored.preliminaryRounds).toHaveLength(3);
  });

  // Adjusted for the round control spec (2026-11-30): the knockout needs all 3 preliminary rounds closed.
  it('AC15: "KO-Phase starten" is disabled until every preliminary duel is complete (and closed)', () => {
    const started = startChristmasPreliminary(
      createWithPots(makePlayers('A', 4), makePlayers('B', 4), { name: 'KO start', knockoutSize: 4 }),
      seededRandom(1),
    );
    saveTournament(started);
    renderTournamentPage('KO start');
    expect(isDisabled(screen.getByRole('button', { name: 'KO-Phase starten' }))).toBe(true);
    cleanup();

    saveTournament(closePreliminary(completePreliminary(started)));
    renderTournamentPage('KO start');
    expect(isDisabled(screen.getByRole('button', { name: 'KO-Phase starten' }))).toBe(false);
  });

  it.each([
    [6, 6, ['2', '4'], '4'],
    [9, 9, ['2', '4', '8'], '8'],
  ])(
    'AC4: with pots %i + %i the "KO-Grösse" selector offers exactly %j teams with %s preselected',
    (sizeA, sizeB, options, selected) => {
      // Pots are filled one player at a time, so the tournament passes through smaller pot sizes first.
      const tournament = createWithPots(makePlayers('A', sizeA), makePlayers('B', sizeB), { name: `KO ${sizeA}` });
      saveTournament(tournament);

      renderTournamentPage(tournament.name);
      const select = readKnockoutSizeSelect();

      expect(select.options.map((option) => option.match(/\d+/)?.[0])).toEqual(options);
      expect(select.selected.match(/\d+/)?.[0]).toBe(selected);
    },
  );

  it('AC15: clicking "KO-Phase starten" draws the first knockout round', () => {
    const done = completePreliminary(
      startChristmasPreliminary(
        createWithPots(makePlayers('A', 4), makePlayers('B', 4), { name: 'KO click', knockoutSize: 4 }),
        seededRandom(2),
      ),
    );
    saveTournament(closePreliminary(done));
    renderTournamentPage('KO click');

    fireEvent.click(screen.getByRole('button', { name: 'KO-Phase starten' }));

    const stored = getTournament('KO click') as ChristmasTournament;
    expect(stored.knockoutRounds).toHaveLength(1);
    expect(stored.knockoutRounds[0].duels).toHaveLength(2);
  });

  it('AC17: "Nächste KO-Runde auslosen" is enabled only when every knockout duel is complete and draws the next round', () => {
    const done = completePreliminary(
      startChristmasPreliminary(
        createWithPots(makePlayers('A', 5), makePlayers('B', 5), { name: 'KO next', knockoutSize: 4 }),
        seededRandom(3),
      ),
    );
    const knockout = startChristmasKnockout(closePreliminary(done), seededRandom(3));
    const [semiOne, semiTwo] = knockout.knockoutRounds[0].duels;
    let partial = enterDuel(knockout, semiOne, TEAM1_SWEEP);
    partial = updateChristmasResult(partial, semiTwo.id, 'A', 3, 0);
    partial = updateChristmasResult(partial, semiTwo.id, 'B', 3, 1);
    saveTournament(partial);

    renderTournamentPage('KO next');
    expect(isDisabled(screen.getByRole('button', { name: 'Nächste KO-Runde auslosen' }))).toBe(true);
    cleanup();

    // Adjusted for the round control spec (2026-11-30): the complete round must also be closed.
    saveTournament(closeLatestKnockout(updateChristmasResult(partial, semiTwo.id, 'team', 3, 2)));
    renderTournamentPage('KO next');
    const nextButton = screen.getByRole('button', { name: 'Nächste KO-Runde auslosen' });
    expect(isDisabled(nextButton)).toBe(false);

    fireEvent.click(nextButton);

    const stored = getTournament('KO next') as ChristmasTournament;
    expect(stored.knockoutRounds).toHaveLength(2);
    expect(stored.knockoutRounds[1].duels).toHaveLength(1);
  });

  it('AC21: the podium shows every player of a shared place', () => {
    const { final } = playWholeTournament(5, 5, 4, false, 3);
    saveTournament(final);
    const places = placementMap(final);
    const playersOn = (place: number) => Object.keys(places).filter((player) => places[player] === place);
    expect(playersOn(1)).toHaveLength(2);
    expect(playersOn(2)).toHaveLength(2);
    expect(playersOn(3)).toHaveLength(4);

    render(
      <MemoryRouter initialEntries={[`/tournament/${encodeURIComponent(final.name)}/results`]}>
        <Routes>
          <Route path="/tournament/:name/results" element={<TrophyCeremony />} />
        </Routes>
      </MemoryRouter>,
    );

    const podium: Array<[string, number]> = [
      ['First Place Trophy', 1],
      ['Second Place Trophy', 2],
      ['Third Place Trophy', 3],
    ];
    for (const [trophy, place] of podium) {
      const podiumBox = screen.getByAltText(trophy).parentElement as HTMLElement;
      for (const player of playersOn(place)) {
        expect(podiumBox.textContent, `${player} on place ${place}`).toContain(player);
      }
    }
  });
});
