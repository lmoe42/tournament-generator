import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ExistingTournaments from 'components/tournaments/ExistingTournaments';
import Tournament from 'components/tournaments/Tournament';
import TournamentCreationModal from 'components/tournaments/TournamentCreationModal';
import TrophyCeremony from 'components/tournaments/TrophyCeremony';
import { createConsolationTournament, startConsolationTournament } from 'logic/consolationTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { ConsolationTournament, TournamentStatus, TournamentTypes } from 'types';
import { installMemoryLocalStorage } from '../christmas/helpers';
import { allMatches, bracketMatches, consolationWinners, isPlayable, playedMatches } from './helpers';

// Confetti draws on a canvas, which jsdom does not support; it is purely visual.
vi.mock('react-confetti', () => ({ default: () => null }));

const NAME = 'Trost Cup';
const FOUR = ['Ada', 'Bert', 'Cyd', 'Dana'];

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

const draftOf = (participants: string[]) => createConsolationTournament({ name: NAME, participants });

const openStarted = (participants: string[] = FOUR) => {
  saveTournament(startConsolationTournament(draftOf(participants)));
  renderAt(pagePath);
};

const stored = () => getTournament(NAME) as ConsolationTournament;

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

/** Enters a score into the match card with score fields for both participants. */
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

const playNextMatch = (): boolean => {
  const match = allMatches(stored()).find(isPlayable);
  if (!match) {
    return false;
  }
  enterScore(match.participantA as string, match.participantB as string, 2, 1);
  return true;
};

const playOpenMatches = () => {
  for (let index = 0; index < 100; index += 1) {
    if (!playNextMatch()) {
      return;
    }
  }
};

/** The page text names this participant directly behind the label. */
const consolationWinnerText = (participants: string[]) =>
  new RegExp(`Sieger der Trostrunde\\W*(${participants.join('|')})`);

const fillForm = (participants: string[]) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Turniertyp' }));
  fireEvent.click(screen.getByRole('option', { name: 'KO mit Trostrunde' }));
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

describe('KO mit Trostrunde: dialog and draft page', () => {
  it('AC1: stores a draft and opens its page', () => {
    renderAt('/');
    fillForm(FOUR);
    click('Turnier erstellen');

    expect(stored()).toMatchObject({
      type: TournamentTypes.CONSOLATION,
      status: TournamentStatus.DRAFT,
      participants: FOUR,
    });
    expect(screen.getByRole('button', { name: 'Starten' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: NAME })).toBeTruthy();
  });

  it('AC1: shows an error when created with fewer than 4 participants', () => {
    renderAt('/');
    fillForm(['Ada', 'Bert', 'Cyd']);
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
});

describe('KO mit Trostrunde: lifecycle', () => {
  it('AC2: shows the progress in the overview', () => {
    openStarted();
    playNextMatch();
    cleanup();

    renderAt('/tournaments');

    expect(screen.getByText(NAME)).toBeTruthy();
    expect(screen.getByText('KO mit Trostrunde')).toBeTruthy();
    expect(screen.getByText(/^1\/\d+$/)).toBeTruthy();
    const progress = screen.getByRole('progressbar', { name: `${NAME} progress` });
    expect(Number(progress.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
  });

  it('AC2: returns to a draft after confirming "Zurücksetzen"', async () => {
    openStarted();
    playNextMatch();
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

  it('AC2/AC6: shows the final placements in the ceremony', () => {
    openStarted();
    playOpenMatches();
    const placed = (place: number) =>
      (stored().placements ?? []).filter((entry) => entry.place === place).map((entry) => entry.participant);
    const [champion] = placed(1);
    const [runnerUp] = placed(2);
    const third = placed(3);
    expect(third).toHaveLength(2);

    click('Ergebnisse');

    expect(screen.getByText(`1. ${champion}`)).toBeTruthy();
    expect(screen.getByText(`2. ${runnerUp}`)).toBeTruthy();
    expect(screen.getByText(new RegExp(`^3\\. (${third[0]}, ${third[1]}|${third[1]}, ${third[0]})$`))).toBeTruthy();
  });
});

describe('KO mit Trostrunde: tournament page', () => {
  it('AC8: shows main and consolation bracket as brackets', () => {
    openStarted();

    const main = within(screen.getByRole('region', { name: 'KO-Baum' }));
    expect(main.getByText('Halbfinale')).toBeTruthy();
    expect(main.getByText('Finale')).toBeTruthy();
    const consolation = within(screen.getByRole('region', { name: 'Trostrunde' }));
    expect(consolation.getAllByRole('button', { name: 'Ergebnis speichern' }).length).toBeGreaterThan(0);
  });

  it('AC4: shows "Sieger der Trostrunde" once the last consolation match is decided', () => {
    const participants = [...FOUR, 'Eve', 'Fay'];
    openStarted(participants);
    expect(document.body.textContent).not.toMatch(consolationWinnerText(participants));

    playOpenMatches();

    expect(stored().status).toBe(TournamentStatus.COMPLETED);
    const winner = playedMatches(stored(), 'consolation').at(-1)?.winner as string;
    expect(consolationWinners(stored())).toEqual([winner]);
    expect(document.body.textContent).toMatch(consolationWinnerText([winner]));
  });

  it('AC7: asks before a correction discards dependent results', async () => {
    openStarted();
    playOpenMatches();
    const before = stored();
    const [first, second] = bracketMatches(before, 'knockout');
    const [a, b] = [first.participantA as string, first.participantB as string];

    enterScore(a, b, 0, 5);
    // The main final and the consolation match depend on this semi final.
    expect(screen.getByRole('dialog').textContent).toContain('2 bereits eingetragene Ergebnisse gehen verloren');
    click('Abbrechen');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(stored()).toEqual(before);

    enterScore(a, b, 0, 5);
    click('Korrigieren');

    expect(stored().status).toBe(TournamentStatus.RUNNING);
    const completed = allMatches(stored()).filter((match) => match.result !== undefined);
    expect(completed.map((match) => match.id).sort()).toEqual([first.id, second.id].sort());
  });
});
