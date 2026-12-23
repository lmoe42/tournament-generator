import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Tournament from 'components/tournaments/Tournament';
import TournamentCreationModal from 'components/tournaments/TournamentCreationModal';
import TrophyCeremony from 'components/tournaments/TrophyCeremony';
import { createDoubleEliminationTournament, startDoubleEliminationTournament } from 'logic/doubleEliminationTournament';
import { createKnockoutTournament, startKnockoutTournament } from 'logic/knockoutTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { createRoundRobinTournament, startRoundRobinTournament } from 'logic/roundRobinTournament';
import { createSwissTournament, startSwissTournament } from 'logic/swissTournament';
import { GenericTournament, Match, MatchStatus, TournamentStatus } from 'types';
import { installMemoryLocalStorage } from './christmas/helpers';

// Confetti draws on a canvas, which jsdom does not support; it is purely visual.
vi.mock('react-confetti', () => ({ default: () => null }));

const NAME = 'Test Cup';
const FOUR = ['Ada', 'Bert', 'Cyd', 'Dana'];

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<TournamentCreationModal open onClose={() => undefined} />} />
        <Route path="/tournament/:name" element={<Tournament />} />
        <Route path="/tournament/:name/results" element={<TrophyCeremony />} />
      </Routes>
    </MemoryRouter>,
  );

const openPage = (tournament: GenericTournament) => {
  saveTournament(tournament);
  renderAt(`/tournament/${encodeURIComponent(NAME)}`);
};

const stored = <T extends GenericTournament>(): T => getTournament(NAME) as T;

const storedMatches = (): Match[] => stored().rounds.flatMap((round) => round.matches);

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

/** Enters a score into the n-th match card that has score fields for both participants. */
const enterScore = (participantA: string, participantB: string, scoreA: number, scoreB: number, nth = 0) => {
  const card = screen
    .getAllByRole('button', { name: 'Ergebnis speichern' })
    .map((button) => button.parentElement as HTMLElement)
    .filter((element) => {
      const scope = within(element);
      return scope.queryByLabelText(participantA) && scope.queryByLabelText(participantB);
    })[nth];
  fireEvent.change(within(card).getByLabelText(participantA), { target: { value: String(scoreA) } });
  fireEvent.change(within(card).getByLabelText(participantB), { target: { value: String(scoreB) } });
  fireEvent.click(within(card).getByRole('button', { name: 'Ergebnis speichern' }));
};

const playOpenMatches = (scoreA = 2, scoreB = 1) => {
  for (let index = 0; index < 100; index += 1) {
    const match = storedMatches().find(
      (candidate) => candidate.status === MatchStatus.OPEN && candidate.participantA && candidate.participantB,
    );
    if (!match) {
      return;
    }
    const played = storedMatches().filter(
      (candidate) =>
        candidate.participantA === match.participantA &&
        candidate.participantB === match.participantB &&
        candidate.status === MatchStatus.COMPLETED,
    ).length;
    enterScore(match.participantA as string, match.participantB as string, scoreA, scoreB, played);
  }
};

const selectType = (type: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Turniertyp' }));
  fireEvent.click(screen.getByRole('option', { name: type }));
};

const fillForm = (participants: string[]) => {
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

describe('creating a tournament', () => {
  it('stores the chosen scoring', () => {
    renderAt('/');
    selectType('Rundenturnier');
    fillForm(FOUR);
    expect(screen.queryByLabelText('Punkte Freilos')).toBeNull();
    fireEvent.change(screen.getByLabelText('Punkte Sieg'), { target: { value: '2' } });
    click('Turnier erstellen');

    expect(stored()).toMatchObject({ settings: { scoring: { win: 2, draw: 1, loss: 0 } } });
  });

  it('shows an error for a scoring that does not reward winning', () => {
    renderAt('/');
    selectType('Rundenturnier');
    fillForm(FOUR);
    fireEvent.change(screen.getByLabelText('Punkte Sieg'), { target: { value: '0' } });
    click('Turnier erstellen');

    expect(screen.getByRole('alert').textContent).toContain('win');
    expect(getTournament(NAME)).toBeUndefined();
  });

  it('warns about unavoidable repeats in the swiss system', () => {
    renderAt('/');
    selectType('Schweizer System');
    fillForm(FOUR);
    expect(screen.queryByRole('alert')).toBeNull();

    fireEvent.change(screen.getByLabelText('Runden'), { target: { value: '4' } });

    expect(screen.getByRole('alert').textContent).toContain('unvermeidbar');
    expect(screen.getByLabelText('Punkte Freilos')).toBeTruthy();
  });
});

describe('draft page', () => {
  it('shuffles the seeding', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    openPage(createKnockoutTournament({ name: NAME, participants: FOUR }));
    click('Zufällig setzen');

    const seeding = within(screen.getByRole('region', { name: 'Setzliste' })).getAllByRole('listitem');
    expect(stored().participants).not.toEqual(FOUR);
    expect(seeding.map((item) => item.textContent)).toEqual(stored().participants);
  });

  it('does not start with too few participants', () => {
    openPage({ ...createRoundRobinTournament({ name: NAME, participants: FOUR }), participants: ['Ada'] });
    click('Starten');

    expect(screen.getByRole('alert').textContent).toContain('at least two participants');
    expect(stored().status).toBe(TournamentStatus.DRAFT);
  });
});

describe('Rundenturnier', () => {
  it('can be played, reset and edited again', async () => {
    openPage(createRoundRobinTournament({ name: NAME, participants: ['Ada', 'Bert', 'Cyd'] }));
    click('Starten');
    playOpenMatches();
    expect(stored().status).toBe(TournamentStatus.COMPLETED);
    expect(screen.queryByRole('button', { name: 'Teilnehmer' })).toBeNull();

    click('Zurücksetzen');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Zurücksetzen' }));

    expect(stored()).toMatchObject({
      status: TournamentStatus.DRAFT,
      rounds: [],
      participants: ['Ada', 'Bert', 'Cyd'],
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Teilnehmer' })).toBeTruthy();
  });

  it('labels both legs', () => {
    openPage(
      startRoundRobinTournament(
        createRoundRobinTournament({ name: NAME, participants: ['Ada', 'Bert'], doubleRound: true }),
      ),
    );

    expect(screen.getByText('Runde 1 (Hinrunde)')).toBeTruthy();
    expect(screen.getByText('Runde 2 (Rückrunde)')).toBeTruthy();
  });

  it('lets the organizer decide a tie, and the ceremony follows', () => {
    openPage(startRoundRobinTournament(createRoundRobinTournament({ name: NAME, participants: ['Ada', 'Bert'] })));
    playOpenMatches(1, 1);
    click('Bert nach oben');

    expect(stored().tieBreakOrder).toEqual(['Bert', 'Ada']);
    click('Ergebnisse');
    expect(screen.getByText('1. Bert')).toBeTruthy();
  });
});

describe('KO-Turnier', () => {
  it('shows the bracket and shares third place', () => {
    openPage(startKnockoutTournament(createKnockoutTournament({ name: NAME, participants: FOUR })));
    const bracket = within(screen.getByRole('region', { name: 'KO-Baum' }));
    expect(bracket.getByText('Halbfinale')).toBeTruthy();
    expect(bracket.getByText('Finale')).toBeTruthy();

    playOpenMatches();

    const placements = within(screen.getByRole('region', { name: 'Platzierungen' }));
    expect(['1. Ada', '2. Cyd', '3. Bert', '3. Dana'].every((text) => placements.getByText(text))).toBe(true);
    click('Ergebnisse');
    expect(screen.getByText('3. Bert, Dana')).toBeTruthy();
  });

  it('asks before a correction discards later results', async () => {
    openPage(startKnockoutTournament(createKnockoutTournament({ name: NAME, participants: FOUR })));
    playOpenMatches();
    const before = stored();

    enterScore('Ada', 'Bert', 0, 5);
    expect(screen.getByRole('dialog').textContent).toContain('Ein bereits eingetragenes Ergebnis geht verloren');
    click('Abbrechen');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(stored()).toEqual(before);
    expect((screen.getByLabelText('Bert') as HTMLInputElement).value).toBe('1');

    enterScore('Ada', 'Bert', 0, 5);
    click('Korrigieren');
    expect(stored().status).toBe(TournamentStatus.RUNNING);
    expect(storedMatches().at(-1)).toMatchObject({ participantA: 'Bert', status: MatchStatus.OPEN });
  });

  it('plays a group stage with a tie decision', () => {
    openPage(createKnockoutTournament({ name: NAME, participants: FOUR, useGroupStage: true }));
    click('Starten');
    playOpenMatches(1, 1);
    click('Cyd nach oben');
    click('KO-Phase starten');
    playOpenMatches();

    expect(stored().placements).toEqual([
      { participant: 'Cyd', place: 1 },
      { participant: 'Bert', place: 2 },
      { participant: 'Ada', place: 3 },
      { participant: 'Dana', place: 3 },
    ]);
  });
});

describe('Schweizer System', () => {
  it('generates rounds until the tournament is complete', () => {
    openPage(createSwissTournament({ name: NAME, participants: [...FOUR, 'Eve'], roundsCount: 3 }));
    click('Starten');
    playOpenMatches();
    click('Naechste Runde');
    playOpenMatches();
    click('Naechste Runde');
    playOpenMatches();

    expect(stored().status).toBe(TournamentStatus.COMPLETED);
    expect(screen.queryByRole('button', { name: 'Naechste Runde' })).toBeNull();
  });

  it('asks before a correction discards later rounds', () => {
    openPage(startSwissTournament(createSwissTournament({ name: NAME, participants: FOUR, roundsCount: 2 })));
    playOpenMatches();
    click('Naechste Runde');
    playOpenMatches();

    enterScore('Ada', 'Bert', 0, 5);
    click('Korrigieren');

    expect(stored().rounds).toHaveLength(1);
  });
});

describe('Doppel-KO-System', () => {
  it('can be completed with byes and shows both brackets', () => {
    openPage(createDoubleEliminationTournament({ name: NAME, participants: [...FOUR, 'Eve', 'Fay', 'Gus'] }));
    click('Starten');
    expect(screen.getByRole('region', { name: 'Winner Bracket' })).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'Loser Bracket' })).getAllByText('Freilos').length,
    ).toBeGreaterThan(0);

    playOpenMatches();

    expect(stored().status).toBe(TournamentStatus.COMPLETED);
  });

  it('allows correcting a result', () => {
    openPage(startDoubleEliminationTournament(createDoubleEliminationTournament({ name: NAME, participants: FOUR })));
    enterScore('Ada', 'Bert', 2, 1);
    enterScore('Ada', 'Bert', 1, 2);

    expect(screen.queryByRole('alert')).toBeNull();
    expect(stored()).toMatchObject({ losses: { Ada: 1, Bert: 0 } });
  });
});
