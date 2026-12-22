import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ExistingTournaments from 'components/tournaments/ExistingTournaments';
import Tournament from 'components/tournaments/Tournament';
import TournamentCreationModal from 'components/tournaments/TournamentCreationModal';
import TrophyCeremony from 'components/tournaments/TrophyCeremony';
import { createAmericanoTournament, startAmericanoTournament } from 'logic/americanoTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { AmericanoTournament, Match, MatchStatus, TournamentStatus, TournamentTypes } from 'types';
import { installMemoryLocalStorage } from '../christmas/helpers';
import { Score, allMatches, distinctScore, sittingOut, teamsOf } from './helpers';

// Confetti draws on a canvas, which jsdom does not support; it is purely visual.
vi.mock('react-confetti', () => ({ default: () => null }));

const NAME = 'Americano Cup';
const FOUR = ['Ada', 'Bert', 'Cyd', 'Dana'];
const SIX = [...FOUR, 'Eve', 'Fay'];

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

const draftOf = (participants: string[]) => createAmericanoTournament({ name: NAME, participants });

const openStarted = (participants: string[] = FOUR) => {
  saveTournament(startAmericanoTournament(draftOf(participants)));
  renderAt(pagePath);
};

const stored = () => getTournament(NAME) as AmericanoTournament;

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

/** Enters a score into the card of this match; its score fields are labelled with the team names. */
const enterScore = (match: Match, [scoreA, scoreB]: Score) => {
  const [labelA, labelB] = teamsOf(match).map((team) => team.join(' & '));
  const card = screen
    .getAllByRole('button', { name: 'Ergebnis speichern' })
    .map((button) => button.parentElement as HTMLElement)
    .find((element) => {
      const scope = within(element);
      return scope.queryByLabelText(labelA) && scope.queryByLabelText(labelB);
    }) as HTMLElement;
  fireEvent.change(within(card).getByLabelText(labelA), { target: { value: String(scoreA) } });
  fireEvent.change(within(card).getByLabelText(labelB), { target: { value: String(scoreB) } });
  fireEvent.click(within(card).getByRole('button', { name: 'Ergebnis speichern' }));
};

const playOpenMatches = (score: (match: Match) => Score = () => [12, 12]) => {
  for (const match of allMatches(stored()).filter((candidate) => candidate.status === MatchStatus.OPEN)) {
    enterScore(match, score(match));
  }
};

const selectAmericano = () => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Turniertyp' }));
  fireEvent.click(screen.getByRole('option', { name: 'Americano' }));
};

const fillForm = (participants: string[]) => {
  fireEvent.change(screen.getByLabelText('Turniername'), { target: { value: NAME } });
  fireEvent.change(screen.getByLabelText('Teilnehmer'), { target: { value: participants.join('\n') } });
};

const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

beforeEach(() => {
  installMemoryLocalStorage();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Americano: dialog and draft page', () => {
  it('AC1: stores a draft with the default settings and opens its page', () => {
    renderAt('/');
    selectAmericano();
    fillForm(SIX);
    expect(field('Runden').value).toBe('5');
    expect(field('Punkte pro Spiel').value).toBe('24');
    click('Turnier erstellen');

    expect(stored()).toMatchObject({
      type: TournamentTypes.AMERICANO,
      status: TournamentStatus.DRAFT,
      participants: SIX,
      settings: { roundsCount: 5, pointsPerMatch: 24 },
    });
    expect(screen.getByRole('heading', { name: NAME })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Starten' })).toBeTruthy();
  });

  it('AC1: suggests the rounds when the participants are entered before the type is chosen', () => {
    renderAt('/');
    fillForm(FOUR);
    selectAmericano();

    expect(field('Runden').value).toBe('3');
  });

  it('AC1/AC6: stores the chosen rounds and points per match', () => {
    renderAt('/');
    selectAmericano();
    fillForm(FOUR);
    fireEvent.change(field('Runden'), { target: { value: '2' } });
    fireEvent.change(field('Punkte pro Spiel'), { target: { value: '32' } });
    click('Turnier erstellen');

    expect(stored().settings).toEqual({ roundsCount: 2, pointsPerMatch: 32 });
  });

  it.each([
    ['3 participants', ['Ada', 'Bert', 'Cyd']],
    ['only 3 unique participants', ['Ada', 'Bert', 'Cyd', 'Ada']],
  ])('AC1: shows an error when created with %s', (_, participants) => {
    renderAt('/');
    selectAmericano();
    fillForm(participants);
    click('Turnier erstellen');

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(getTournament(NAME)).toBeUndefined();
  });

  it('AC1: shows an error when started with fewer than 4 participants', () => {
    saveTournament({ ...draftOf(FOUR), participants: ['Ada', 'Bert', 'Cyd'] });
    renderAt(pagePath);
    click('Starten');

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(stored()).toMatchObject({ status: TournamentStatus.DRAFT, rounds: [] });
  });

  it('AC1: starts with 4 participants', () => {
    saveTournament(draftOf(FOUR));
    renderAt(pagePath);
    click('Starten');

    expect(stored().status).toBe(TournamentStatus.RUNNING);
    expect(screen.getAllByRole('button', { name: 'Ergebnis speichern' })).toHaveLength(3);
  });
});

describe('Americano: lifecycle', () => {
  it('AC2: shows the same state when the page is opened again', () => {
    openStarted(SIX);
    enterScore(allMatches(stored())[0], [15, 9]);
    const before = stored();
    cleanup();

    renderAt(pagePath);

    expect(stored()).toEqual(before);
    const [labelA] = teamsOf(allMatches(before)[0]).map((team) => team.join(' & '));
    const values = screen.getAllByLabelText(labelA).map((input) => (input as HTMLInputElement).value);
    expect(values).toContain('15');
  });

  it('AC2: shows the progress in the overview', () => {
    openStarted(SIX);
    enterScore(allMatches(stored())[0], [15, 9]);
    cleanup();

    renderAt('/tournaments');

    expect(screen.getByText('Americano')).toBeTruthy();
    expect(screen.getByText('1/5')).toBeTruthy();
    const progress = screen.getByRole('progressbar', { name: `${NAME} progress` });
    expect(progress.getAttribute('aria-valuenow')).toBe('20');
  });

  it('AC2: returns to a draft after confirming "Zurücksetzen"', async () => {
    openStarted();
    enterScore(allMatches(stored())[0], [15, 9]);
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

  it('AC2/AC9: shows the final placements in the ceremony after completion', () => {
    openStarted();
    expect(screen.queryByRole('button', { name: 'Ergebnisse' })).toBeNull();

    playOpenMatches(distinctScore);

    expect(stored().status).toBe(TournamentStatus.COMPLETED);
    click('Ergebnisse');
    expect(screen.getByText('1. Ada')).toBeTruthy();
    expect(screen.getByText('2. Bert')).toBeTruthy();
    expect(screen.getByText('3. Cyd')).toBeTruthy();
    expect(screen.getByText('4. Dana')).toBeTruthy();
  });
});

describe('Americano: tournament page', () => {
  it('AC3: names the participants sitting out in every round', () => {
    openStarted(SIX);
    const tournament = stored();
    const pauses = screen.getAllByText(/^Pause:/);

    expect(pauses).toHaveLength(tournament.rounds.length);
    tournament.rounds.forEach((round, index) => {
      const names = (pauses[index].textContent as string).replace('Pause:', '').split(',');
      expect(names.map((name) => name.trim()).sort()).toEqual(sittingOut(tournament, round).sort());
    });
  });

  it('AC3: names nobody when everybody plays', () => {
    openStarted();

    expect(screen.queryByText(/^Pause:/)).toBeNull();
  });

  it('AC6: shows an error and stores nothing if the scores do not add up', () => {
    openStarted();
    const before = stored();

    enterScore(allMatches(before)[0], [12, 11]);

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(stored()).toEqual(before);
  });

  it('AC7: offers the manual order only once the tournament is complete', () => {
    openStarted();
    const [first, ...others] = allMatches(stored());
    enterScore(first, [12, 12]);
    expect(screen.queryByRole('button', { name: /nach oben$/ })).toBeNull();
    others.forEach((match) => enterScore(match, [12, 12]));

    click('Bert nach oben');

    expect(stored().tieBreakOrder).toEqual(['Bert', 'Ada', 'Cyd', 'Dana']);
    click('Ergebnisse');
    expect(screen.getByText('1. Bert')).toBeTruthy();
    expect(screen.getByText('2. Ada')).toBeTruthy();
  });

  it('AC8: recalculates the table after a correction without losing results', () => {
    openStarted();
    playOpenMatches(distinctScore);
    const before = stored();
    const [first, ...others] = allMatches(before);

    enterScore(first, [0, 24]);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(allMatches(stored())[0].result).toMatchObject({ scoreA: 0, scoreB: 24 });
    expect(allMatches(stored()).slice(1)).toEqual(others);
    expect(stored().standings).not.toEqual(before.standings);
    const points = stored().standings.find((standing) => standing.participant === teamsOf(first)[1][0])?.points;
    const row = screen.getByRole('cell', { name: teamsOf(first)[1][0] }).closest('tr') as HTMLElement;
    expect(within(row).getAllByRole('cell', { name: String(points) }).length).toBeGreaterThan(0);
  });
});
