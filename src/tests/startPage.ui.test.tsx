import React from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AppRoutes from 'Routes';
import { createAmericanoTournament } from 'logic/americanoTournament';
import { createChristmasTournament } from 'logic/christmasTournament';
import { createConsolationTournament } from 'logic/consolationTournament';
import { createDoubleEliminationTournament } from 'logic/doubleEliminationTournament';
import { createFreeForAllTournament } from 'logic/freeForAllTournament';
import { createGauntletTournament } from 'logic/gauntletTournament';
import { createKaiserTournament } from 'logic/kaiserTournament';
import { createKnockoutTournament } from 'logic/knockoutTournament';
import { createLadderTournament } from 'logic/ladderTournament';
import { saveTournament } from 'logic/persistence';
import { createRoundRobinTournament, startRoundRobinTournament } from 'logic/roundRobinTournament';
import { createSwissTournament } from 'logic/swissTournament';
import { MatchStatus, Tournament, TournamentTypes } from 'types';
import { installMemoryLocalStorage } from './christmas/helpers';
import { chooseTournamentType } from './chooseTournamentType';

// Confetti draws on a canvas, which jsdom does not support; it is purely visual.
vi.mock('react-confetti', () => ({ default: () => null }));

const SUBTITLE = 'Verwalte Turniere, Teilnehmer, Events und Ergebnistabellen lokal im Browser.';
const INTRO =
  'Wähle aus 12 Turnierarten, vom Rundenturnier über KO mit Gruppenphase bis zum Americano. ' +
  'Du trägst die Ergebnisse ein, der Generator berechnet Paarungen, Tabellen und Platzierungen.';
const EMPTY_TEXT = 'Noch keine Turniere vorhanden. Wähle eine Turnierart, um zu beginnen.';

/** Name and explanation of every type, in display order. */
const TYPES: [string, string][] = [
  ['Rundenturnier', 'Jeder spielt gegen jeden. Am Ende entscheidet die Tabelle.'],
  ['KO-Turnier', 'Wer verliert, ist raus. Auf Wunsch mit Gruppenphase davor.'],
  ['Schweizer System', 'Feste Rundenzahl, niemand scheidet aus. Es spielen immer ähnlich Starke gegeneinander.'],
  ['Doppel-KO-System', 'Erst die zweite Niederlage bedeutet das Aus.'],
  ['KO mit Trostrunde', 'Wer sein erstes Spiel verliert, spielt in der Trostrunde weiter.'],
  ['Americano', 'Doppel mit wechselnden Partnern. Jeder sammelt Punkte für sich.'],
  ['Kaiserturnier', 'Sieger rücken ein Feld auf, Verlierer ein Feld ab. Ziel ist das Kaiserfeld.'],
  ['Leiterturnier', 'Fordere Bessere heraus und übernimm bei einem Sieg ihren Platz.'],
  ['Gauntlet', 'Die Schwächsten beginnen. Der Sieger trifft auf den Nächststärkeren, bis zur Nummer 1.'],
  ['Free-for-All', 'Mehrere spielen gleichzeitig in einer Lobby und holen Punkte nach Platzierung.'],
  ['Strongman', 'Eigene Events mit Gewicht, Wiederholungen oder Zeit. Punkte gibt es je Platzierung.'],
  ['Weihnachtsturnier', 'Geloste Teams aus zwei Töpfen: drei Vorrunden, danach eine KO-Phase.'],
];

/** The settings every type offers when its dialog opens, with their default values (boolean = switch). */
const SETTINGS: Record<string, Record<string, string | boolean>> = {
  Rundenturnier: {
    'Hin- und Rueckrunde': false,
    'Punkte Sieg': '3',
    'Punkte Unentschieden': '1',
    'Punkte Niederlage': '0',
  },
  'KO-Turnier': { 'Mit Gruppenphase': false, 'Spiel um Platz 3': false },
  'Schweizer System': {
    Runden: '3',
    'Punkte Sieg': '3',
    'Punkte Unentschieden': '1',
    'Punkte Niederlage': '0',
    'Punkte Freilos': '3',
  },
  'Doppel-KO-System': { 'Bracket-Reset-Finale aktivieren': true },
  'KO mit Trostrunde': {},
  // The suggested number of rounds for no participants yet.
  Americano: { Runden: '3', 'Punkte pro Spiel': '24' },
  Kaiserturnier: { Runden: '5' },
  Leiterturnier: { 'Maximaler Platzabstand': '2' },
  Gauntlet: {},
  'Free-for-All': { Lobbygröße: '4', Runden: '3' },
  Strongman: {},
  Weihnachtsturnier: { 'Spiel um Platz 3': false },
};

const NAME = 'Test Cup';
const PLAYERS = ['Ada', 'Bert', 'Cyd', 'Dana', 'Eve', 'Fay', 'Gus', 'Hal'];
const SCORING = { win: 3, draw: 1, loss: 0, bye: 3 };
const base = { name: NAME, participants: PLAYERS };

/** What must be stored when a dialog is submitted with its default settings. */
const EXPECTED: Record<string, () => Tournament> = {
  Rundenturnier: () => createRoundRobinTournament({ ...base, doubleRound: false, scoring: SCORING }),
  'KO-Turnier': () =>
    createKnockoutTournament({
      ...base,
      useGroupStage: false,
      groupCount: 2,
      qualifiersPerGroup: 1,
      thirdPlaceMatch: false,
      scoring: SCORING,
    }),
  'Schweizer System': () => createSwissTournament({ ...base, roundsCount: 3, scoring: SCORING }),
  'Doppel-KO-System': () => createDoubleEliminationTournament({ ...base, bracketReset: true }),
  'KO mit Trostrunde': () => createConsolationTournament(base),
  Americano: () => createAmericanoTournament({ ...base, roundsCount: 7, pointsPerMatch: 24 }),
  Kaiserturnier: () => createKaiserTournament({ ...base, roundsCount: 5 }),
  Leiterturnier: () => createLadderTournament({ ...base, challengeRange: 2 }),
  Gauntlet: () => createGauntletTournament(base),
  'Free-for-All': () => createFreeForAllTournament({ ...base, lobbySize: 4, roundsCount: 3 }),
  Strongman: () => ({ ...base, events: [], type: TournamentTypes.STRONGMAN }),
  Weihnachtsturnier: () => createChristmasTournament({ ...base, thirdPlaceMatch: false }),
};

const LocationProbe = () => <output data-testid="location">{useLocation().pathname}</output>;

const renderAt = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
      <LocationProbe />
    </MemoryRouter>,
  );

const path = () => decodeURIComponent(screen.getByTestId('location').textContent ?? '');

const storedRaw = () => JSON.parse(localStorage.getItem('existingTournaments') ?? '[]');

const newRegion = () => screen.getByRole('region', { name: 'Neues Turnier' });
const existingRegion = () => screen.getByRole('region', { name: 'Bestehende Turniere' });

const typeButtons = () =>
  within(newRegion())
    .getAllByRole('button')
    .filter((button) => !button.hasAttribute('aria-expanded'));

const expectTypes = (count: number) => {
  const buttons = typeButtons();
  expect(buttons).toHaveLength(count);
  buttons.forEach((button, index) => {
    const [name, explanation] = TYPES[index];
    expect(button.textContent?.startsWith(name)).toBe(true);
    expect(button.textContent).toContain(explanation);
  });
};

/** The tournament entries of the right column: everything clickable except the toggle and the overview link. */
const rows = () => {
  const region = within(existingRegion());
  return [...region.queryAllByRole('button'), ...region.queryAllByRole('link')].filter(
    (element) => !element.hasAttribute('aria-expanded') && element.textContent !== 'Zur Turnierübersicht',
  );
};

const expectRows = (names: string[]) => {
  const entries = rows();
  expect(entries).toHaveLength(names.length);
  entries.forEach((entry, index) => expect(entry.textContent).toContain(names[index]));
};

const fillForm = (name: string, participants: string[]) => {
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.change(dialog.getByLabelText('Turniername'), { target: { value: name } });
  fireEvent.change(dialog.getByLabelText('Teilnehmer'), { target: { value: participants.join('\n') } });
};

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Turnier erstellen' }));

const closeDialog = async () => {
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Andere Turnierart' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
};

const expectFreshForm = (type: string) => {
  const dialog = within(screen.getByRole('dialog'));
  expect((dialog.getByLabelText('Turniername') as HTMLInputElement).value).toBe('');
  expect((dialog.getByLabelText('Teilnehmer') as HTMLTextAreaElement).value).toBe('');
  expect(dialog.queryByRole('alert')).toBeNull();
  Object.entries(SETTINGS[type]).forEach(([label, value]) => {
    const input = dialog.getByLabelText(label) as HTMLInputElement;
    expect(typeof value === 'boolean' ? input.checked : input.value).toBe(value);
  });
};

const seed = (...names: string[]) =>
  names.forEach((name) => saveTournament(createRoundRobinTournament({ name, participants: ['Ada', 'Bert'] })));

beforeEach(() => {
  installMemoryLocalStorage();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('start page: introduction', () => {
  it('AC1: shows the heading, the subtitle and the explanation of the generator', () => {
    renderAt();

    expect(screen.getByRole('heading', { name: 'Tournament Generator' })).toBeTruthy();
    expect(screen.getByText(SUBTITLE)).toBeTruthy();
    expect(screen.getByText(INTRO)).toBeTruthy();
  });
});

describe('start page: tournament types', () => {
  it('AC2: shows three types first and expands to all 12 and back', async () => {
    renderAt();
    expectTypes(3);

    const toggle = within(newRegion()).getByRole('button', { name: '9 weitere Turnierarten anzeigen' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);

    expectTypes(12);
    const collapse = within(newRegion()).getByRole('button', { name: 'Weniger anzeigen' });
    expect(collapse.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(collapse);

    await waitFor(() => expectTypes(3));
    expect(
      within(newRegion())
        .getByRole('button', { name: '9 weitere Turnierarten anzeigen' })
        .getAttribute('aria-expanded'),
    ).toBe('false');
  });
});

describe('start page: creation dialog', () => {
  it.each(TYPES)('AC3: opens the dialog for %s with exactly its settings', (type, explanation) => {
    renderAt();
    expect(screen.queryByRole('dialog')).toBeNull();
    chooseTournamentType(type);

    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain(type);
    expect(dialog.textContent).toContain(explanation);
    expectFreshForm(type);
    expect(within(dialog).queryByLabelText('Turniertyp')).toBeNull();

    const controls = ['textbox', 'spinbutton', 'checkbox', 'switch', 'combobox', 'radio', 'slider'].flatMap((role) =>
      within(dialog).queryAllByRole(role),
    );
    expect(controls).toHaveLength(2 + Object.keys(SETTINGS[type]).length);
  });

  it('AC3: offers the group and scoring settings of the KO-Turnier once the group stage is on', () => {
    renderAt();
    chooseTournamentType('KO-Turnier');
    fireEvent.click(screen.getByLabelText('Mit Gruppenphase'));

    const dialog = screen.getByRole('dialog');
    const added = {
      Gruppen: '2',
      Qualifikanten: '1',
      'Punkte Sieg': '3',
      'Punkte Unentschieden': '1',
      'Punkte Niederlage': '0',
    };
    Object.entries(added).forEach(([label, value]) => {
      expect((within(dialog).getByLabelText(label) as HTMLInputElement).value).toBe(value);
    });
    expect(within(dialog).queryByLabelText('Punkte Freilos')).toBeNull();

    // Name, participants, the two switches and the fields above.
    const controls = ['textbox', 'spinbutton', 'checkbox', 'switch', 'combobox', 'radio', 'slider'].flatMap((role) =>
      within(dialog).queryAllByRole(role),
    );
    expect(controls).toHaveLength(2 + 2 + Object.keys(added).length);
  });

  it('AC4: stores a KO-Turnier with group stage and its default settings', () => {
    renderAt();
    chooseTournamentType('KO-Turnier');
    fillForm(NAME, PLAYERS);
    fireEvent.click(screen.getByLabelText('Mit Gruppenphase'));
    submit();

    const expected = createKnockoutTournament({
      ...base,
      useGroupStage: true,
      groupCount: 2,
      qualifiersPerGroup: 1,
      thirdPlaceMatch: false,
      scoring: SCORING,
    });
    expect(storedRaw()).toEqual([JSON.parse(JSON.stringify(expected))]);
    expect(path()).toBe(`/tournament/${NAME}`);
  });

  it.each([
    [4, '2'],
    [17, '5'],
  ])('AC4: suggests the swiss rounds for %i participants and stores them', (count, rounds) => {
    renderAt();
    chooseTournamentType('Schweizer System');
    fillForm(
      NAME,
      Array.from({ length: count }, (_, index) => `Player ${index + 1}`),
    );

    expect((screen.getByLabelText('Runden') as HTMLInputElement).value).toBe(rounds);
    submit();

    expect(storedRaw()).toMatchObject([{ settings: { roundsCount: Number(rounds) } }]);
  });

  it('AC3: "Andere Turnierart" closes without storing anything and the next dialog is empty', async () => {
    renderAt();
    chooseTournamentType('Rundenturnier');
    fillForm(NAME, PLAYERS);
    fireEvent.click(screen.getByLabelText('Hin- und Rueckrunde'));
    fireEvent.change(screen.getByLabelText('Punkte Sieg'), { target: { value: '5' } });
    await closeDialog();

    expect(storedRaw()).toEqual([]);
    expect(path()).toBe('/');

    chooseTournamentType('Rundenturnier');
    expectFreshForm('Rundenturnier');
  });

  it('AC3: does not carry input or errors over to another type', async () => {
    renderAt();
    chooseTournamentType('Rundenturnier');
    fillForm('', PLAYERS);
    submit();
    expect(screen.getByRole('alert')).toBeTruthy();
    await closeDialog();

    chooseTournamentType('Kaiserturnier');
    expectFreshForm('Kaiserturnier');
  });

  it.each(TYPES)('AC4: stores a %s with the default settings and opens its page', (type) => {
    renderAt();
    chooseTournamentType(type);
    fillForm(`  ${NAME}  `, PLAYERS);
    submit();

    expect(storedRaw()).toEqual([JSON.parse(JSON.stringify(EXPECTED[type]()))]);
    expect(path()).toBe(`/tournament/${NAME}`);
  });

  it.each([
    ['an empty name', '   ', PLAYERS, 'Tournament name cannot be empty.'],
    ['duplicate participants', NAME, ['Ada', 'Ada'], 'Teilnehmernamen muessen eindeutig sein.'],
    ['too few participants', NAME, ['Ada', 'Bert', 'Cyd'], 'KO mit Trostrunde braucht mindestens 4 Teilnehmer.'],
  ])('AC4: shows the existing error for %s', (_, name, participants, message) => {
    renderAt();
    chooseTournamentType('KO mit Trostrunde');
    fillForm(name, participants);
    submit();

    expect(screen.getByRole('alert').textContent).toContain(message);
    expect(storedRaw()).toEqual([]);
    expect(path()).toBe('/');
  });

  it('AC4: rejects a name that already exists', () => {
    seed(NAME);
    const before = storedRaw();
    renderAt();
    chooseTournamentType('Gauntlet');
    fillForm(NAME, PLAYERS);
    submit();

    expect(screen.getByRole('alert').textContent).toContain('Tournament name already exists.');
    expect(storedRaw()).toEqual(before);
    expect(path()).toBe('/');
  });
});

describe('start page: existing tournaments', () => {
  it('AC5: shows name, type, number of participants and progress of each tournament', () => {
    const started = startRoundRobinTournament(
      createRoundRobinTournament({ name: 'Sommer', participants: ['Ada', 'Bert', 'Cyd'] }),
    );
    const [match] = started.rounds.flatMap((round) => round.matches).filter((m) => m.status === MatchStatus.OPEN);
    match.status = MatchStatus.COMPLETED;
    match.result = { scoreA: 1, scoreB: 0 };
    saveTournament(started);
    saveTournament(createKnockoutTournament({ name: 'Winter', participants: PLAYERS }));
    renderAt();

    expectRows(['Winter', 'Sommer']);
    const [winter, summer] = rows();
    expect(winter.textContent).toContain('KO-Turnier');
    expect(winter.textContent).toContain('8 Teilnehmer');
    expect(winter.textContent).toMatch(/(^|\D)0\s?%/);
    expect(summer.textContent).toContain('Rundenturnier');
    expect(summer.textContent).toContain('3 Teilnehmer');
    expect(summer.textContent).toMatch(/(^|\D)33\s?%/);
  });

  it('AC5: opens the page of a clicked tournament', () => {
    seed('Alpha Cup', 'Beta Cup');
    renderAt();
    fireEvent.click(rows()[1]);

    expect(path()).toBe('/tournament/Alpha Cup');
  });

  it('AC5: has no toggle for three tournaments', () => {
    seed('Alpha', 'Beta', 'Gamma');
    renderAt();

    expectRows(['Gamma', 'Beta', 'Alpha']);
    expect(within(existingRegion()).queryByRole('button', { name: /anzeigen/ })).toBeNull();
  });

  it.each([
    [['Alpha', 'Beta', 'Gamma', 'Delta'], '1 weiteres Turnier anzeigen'],
    [['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'], '2 weitere Turniere anzeigen'],
  ])('AC5: shows the three newest of %j and expands and collapses the rest', async (names, label) => {
    seed(...names);
    renderAt();
    const newestFirst = [...names].reverse();
    expectRows(newestFirst.slice(0, 3));

    const toggle = within(existingRegion()).getByRole('button', { name: label });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);

    expectRows(newestFirst);
    const collapse = within(existingRegion()).getByRole('button', { name: 'Weniger anzeigen' });
    expect(collapse.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(collapse);

    await waitFor(() => expectRows(newestFirst.slice(0, 3)));
    expect(within(existingRegion()).getByRole('button', { name: label }).getAttribute('aria-expanded')).toBe('false');
  });

  it('AC6: explains how to start when nothing is stored', () => {
    renderAt();

    expect(existingRegion().textContent).toContain(EMPTY_TEXT);
    expect(rows()).toHaveLength(0);
    expect(within(existingRegion()).queryByRole('button', { name: /anzeigen/ })).toBeNull();
  });
});

describe('start page and tournament overview', () => {
  const newTournamentControls = () => [
    ...screen.queryAllByRole('button', { name: 'Neues Turnier' }),
    ...screen.queryAllByRole('link', { name: 'Neues Turnier' }),
  ];

  const expectStartPage = () => {
    expect(path()).toBe('/');
    expect(newRegion()).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  };

  it('AC7: links to the tournament overview', () => {
    renderAt();
    const link = within(existingRegion()).getByRole('link', { name: 'Zur Turnierübersicht' });
    expect(link.getAttribute('href')).toBe('/tournaments');
    fireEvent.click(link);

    expect(path()).toBe('/tournaments');
    expect(screen.getByRole('heading', { name: 'Turnieruebersicht' })).toBeTruthy();
  });

  it.each([0, 1])('AC7: "Neues Turnier" number %i of the empty overview leads to the start page', (index) => {
    renderAt('/tournaments');
    expect(newTournamentControls()).toHaveLength(2);
    fireEvent.click(newTournamentControls()[index]);

    expectStartPage();
  });

  it('AC7: "Neues Turnier" of the filled overview leads to the start page', () => {
    seed('Alpha');
    renderAt('/tournaments');
    expect(newTournamentControls()).toHaveLength(1);
    fireEvent.click(newTournamentControls()[0]);

    expectStartPage();
  });

  it('AC7: keeps the figures, cards and delete function of the overview', async () => {
    seed('Alpha', 'Beta');
    renderAt('/tournaments');
    for (const figure of ['Aktiv', 'Offene Felder', 'Abgeschlossen']) {
      expect(screen.getByText(figure)).toBeTruthy();
    }
    expect(screen.getByText('Alpha')).toBeTruthy();
    expect(screen.getByText('Beta')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Loeschen' })[0]);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Loeschen' }));

    await waitFor(() => expect(screen.queryByText('Alpha')).toBeNull());
    expect(storedRaw().map((tournament: Tournament) => tournament.name)).toEqual(['Beta']);
  });
});
