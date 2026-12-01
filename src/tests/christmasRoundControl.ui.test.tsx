// UI acceptance tests for specs/2026-11-30-weihnachtsturnier-rundensteuerung.
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Tournament from 'components/tournaments/Tournament';
import {
  closeChristmasRound,
  isChristmasRoundClosed,
  startChristmasKnockout,
  updateChristmasResult,
  updateChristmasSetResults,
} from 'logic/christmasTournament';
import { getTournament, saveTournament } from 'logic/persistence';
import { ChristmasDuel, ChristmasRound, ChristmasTournament, TournamentStatus } from 'types';
import {
  closeLatestKnockout,
  closePreliminary,
  completePreliminary,
  enterDuel,
  installMemoryLocalStorage,
  roundPlayers,
  seededRandom,
  startWithPotSizes,
  TEAM1_SWEEP,
} from './christmas/helpers';

vi.mock('react-confetti', () => ({ default: () => null }));

const RESET = 'Zurück zur Topf-Einteilung';
const REDRAW = 'Runde neu auslosen';
const CLOSE = 'Runde abschliessen';
const REOPEN = /wieder öffnen|öffnen/i;

const renderTournamentPage = (name: string) =>
  render(
    <MemoryRouter initialEntries={[`/tournament/${encodeURIComponent(name)}`]}>
      <Routes>
        <Route path="/tournament/:name" element={<Tournament />} />
      </Routes>
    </MemoryRouter>,
  );

/** Each round is shown as a region named by its title, e.g. "Vorrunde 1" or "Halbfinale". */
const roundRegion = (name: string) => screen.getByRole('region', { name });

const isDisabled = (element: HTMLElement): boolean =>
  (element as HTMLButtonElement).disabled || element.getAttribute('aria-disabled') === 'true';

const scoreInputs = (container: HTMLElement): HTMLInputElement[] =>
  [
    ...within(container).queryAllByRole('spinbutton'),
    ...within(container).queryAllByRole('textbox'),
  ] as HTMLInputElement[];

const stored = (name: string) => getTournament(name) as ChristmasTournament;

const prelim = (tournament: ChristmasTournament, roundNumber: number): ChristmasRound =>
  tournament.preliminaryRounds.find((round) => round.roundNumber === roundNumber) as ChristmasRound;

const completeRound = (tournament: ChristmasTournament, round: ChristmasRound): ChristmasTournament =>
  round.duels.reduce((updated, duel) => enterDuel(updated, duel, TEAM1_SWEEP), tournament);

const named = (tournament: ChristmasTournament, name: string): ChristmasTournament => ({ ...tournament, name });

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

describe('Weihnachtsturnier round control UI', () => {
  describe('Zurück zur Topf-Einteilung', () => {
    it('AC1: without entered results the reset happens directly, without a confirmation dialog', () => {
      const tournament = named(startWithPotSizes(5, 5, 1, { knockoutSize: 2, thirdPlaceMatch: true }), 'UI reset');
      saveTournament(tournament);
      renderTournamentPage('UI reset');

      fireEvent.click(screen.getByRole('button', { name: RESET }));

      expect(screen.queryByRole('dialog')).toBeNull();
      const reset = stored('UI reset');
      expect(reset.status).toBe(TournamentStatus.DRAFT);
      expect(reset.pots).toEqual(tournament.pots);
      expect(reset.settings.knockoutSize).toBe(2);
      expect(reset.settings.thirdPlaceMatch).toBe(true);
      expect(reset.preliminaryRounds).toEqual([]);
      expect(screen.getByRole('region', { name: 'Topf A' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Vorrunde starten' })).toBeTruthy();
    });

    it('AC1/AC3: with entered results a confirmed reset returns to DRAFT and drops rounds, results and lots', () => {
      const started = named(startWithPotSizes(5, 5, 2), 'UI reset confirm');
      const tournament = enterDuel(started, prelim(started, 1).duels[0], TEAM1_SWEEP);
      saveTournament(tournament);
      renderTournamentPage('UI reset confirm');

      fireEvent.click(screen.getByRole('button', { name: RESET }));
      const dialog = screen.getByRole('dialog');
      const confirm = within(dialog)
        .getAllByRole('button')
        .find((button) => !/abbrechen/i.test(button.textContent ?? ''));
      expect(confirm).toBeDefined();
      fireEvent.click(confirm as HTMLElement);

      const reset = stored('UI reset confirm');
      expect(reset.status).toBe(TournamentStatus.DRAFT);
      expect(reset.pots).toEqual(tournament.pots);
      expect(reset.preliminaryRounds).toEqual([]);
      expect(reset.knockoutRounds).toEqual([]);
      expect(Object.keys(reset.lots ?? {})).toHaveLength(0);
    });

    it('AC3: with entered results a confirmation dialog says the results are lost; cancelling changes nothing', () => {
      const started = named(startWithPotSizes(4, 4, 3), 'UI reset cancel');
      const tournament = enterDuel(started, prelim(started, 2).duels[0], TEAM1_SWEEP);
      saveTournament(tournament);
      const before = stored('UI reset cancel');
      renderTournamentPage('UI reset cancel');

      fireEvent.click(screen.getByRole('button', { name: RESET }));

      // Nothing is reset before the confirmation.
      expect(stored('UI reset cancel')).toEqual(before);
      const dialog = screen.getByRole('dialog');
      expect(dialog.textContent ?? '').toMatch(/Ergebnis/i);
      expect(dialog.textContent ?? '').toMatch(/verloren/i);

      fireEvent.click(within(dialog).getByRole('button', { name: /abbrechen/i }));

      expect(stored('UI reset cancel')).toEqual(before);
      expect(stored('UI reset cancel').status).toBe(TournamentStatus.RUNNING);
      expect(roundRegion('Vorrunde 1')).toBeTruthy();
    });

    it('AC2: is not offered once Vorrunde 1 is closed', () => {
      const started = named(startWithPotSizes(4, 4, 4), 'UI reset closed');
      saveTournament(closeChristmasRound(completeRound(started, prelim(started, 1)), 'preliminary', 1));
      renderTournamentPage('UI reset closed');

      expect(roundRegion('Vorrunde 1')).toBeTruthy();
      expect(screen.queryByRole('button', { name: RESET })).toBeNull();
    });

    it('AC2: is not offered in the knockout phase', () => {
      const done = closePreliminary(completePreliminary(startWithPotSizes(5, 5, 5, { knockoutSize: 4 })));
      saveTournament(named(startChristmasKnockout(done, seededRandom(5)), 'UI reset ko'));
      renderTournamentPage('UI reset ko');

      expect(screen.queryByRole('button', { name: RESET })).toBeNull();
    });
  });

  describe('Runde neu auslosen', () => {
    it('AC5: redrawing Vorrunde 2 keeps Vorrunde 1 and 3 unchanged', () => {
      const tournament = named(startWithPotSizes(8, 8, 6), 'UI redraw');
      saveTournament(tournament);
      const before = stored('UI redraw');
      renderTournamentPage('UI redraw');

      fireEvent.click(within(roundRegion('Vorrunde 2')).getByRole('button', { name: REDRAW }));

      const after = stored('UI redraw');
      expect(prelim(after, 1)).toEqual(prelim(before, 1));
      expect(prelim(after, 3)).toEqual(prelim(before, 3));
      expect([...roundPlayers(prelim(after, 2))].sort()).toEqual([...before.participants].sort());
    });

    it('AC6: shows a message and leaves the round unchanged when no valid draw exists', () => {
      // Stored rounds 1 and 3 already use every A-A pairing as direct opponents.
      const base = startWithPotSizes(4, 4, 1);
      const duel = (id: string, a1: string, b1: string, a2: string, b2: string): ChristmasDuel => ({
        id,
        team1: { playerA: a1, playerB: b1 },
        team2: { playerA: a2, playerB: b2 },
        results: {},
      });
      const blocked: ChristmasTournament = {
        ...base,
        name: 'UI redraw blocked',
        preliminaryRounds: [
          {
            ...prelim(base, 1),
            duels: [duel('x-1-1', 'A01', 'B01', 'A02', 'B02'), duel('x-1-2', 'A03', 'B03', 'A04', 'B04')],
          },
          prelim(base, 2),
          {
            ...prelim(base, 3),
            duels: [
              duel('x-3-1', 'A01', 'B02', 'A03', 'B04'),
              duel('x-3-2', 'A02', 'B01', 'A04', 'B03'),
              duel('x-3-3', 'A01', 'B03', 'A04', 'B01'),
              duel('x-3-4', 'A02', 'B04', 'A03', 'B02'),
            ],
          },
        ],
      };
      saveTournament(blocked);
      const before = stored('UI redraw blocked');
      renderTournamentPage('UI redraw blocked');

      fireEvent.click(within(roundRegion('Vorrunde 2')).getByRole('button', { name: REDRAW }));

      expect(alertTexts().trim().length).toBeGreaterThan(0);
      expect(stored('UI redraw blocked')).toEqual(before);
    });

    it('AC7: redrawing the current knockout round keeps its players and clears nothing else', () => {
      const done = closePreliminary(completePreliminary(startWithPotSizes(5, 5, 7, { knockoutSize: 4 })));
      const knockout = named(startChristmasKnockout(done, seededRandom(7)), 'UI redraw ko');
      saveTournament(knockout);
      renderTournamentPage('UI redraw ko');

      fireEvent.click(within(roundRegion('Halbfinale')).getByRole('button', { name: REDRAW }));

      const after = stored('UI redraw ko');
      expect(after.knockoutRounds).toHaveLength(1);
      expect(roundPlayers(after.knockoutRounds[0]).sort()).toEqual(roundPlayers(knockout.knockoutRounds[0]).sort());
      expect(after.preliminaryRounds).toEqual(knockout.preliminaryRounds);
    });

    it('AC8: is disabled with a hint when a result is entered in the round; other rounds stay redrawable', () => {
      const started = named(startWithPotSizes(4, 4, 8), 'UI redraw blocked by result');
      saveTournament(updateChristmasResult(started, prelim(started, 1).duels[0].id, 'A', 3, 1));
      renderTournamentPage('UI redraw blocked by result');

      const roundOne = roundRegion('Vorrunde 1');
      expect(isDisabled(within(roundOne).getByRole('button', { name: REDRAW }))).toBe(true);
      expect(roundOne.textContent ?? '').toMatch(/eingetragen/i);

      const roundTwo = roundRegion('Vorrunde 2');
      expect(isDisabled(within(roundTwo).getByRole('button', { name: REDRAW }))).toBe(false);
    });

    it('AC9: is not offered for a closed round', () => {
      const started = named(startWithPotSizes(4, 4, 9), 'UI redraw closed');
      saveTournament(closeChristmasRound(completeRound(started, prelim(started, 1)), 'preliminary', 1));
      renderTournamentPage('UI redraw closed');

      expect(within(roundRegion('Vorrunde 1')).queryByRole('button', { name: REDRAW })).toBeNull();
      expect(within(roundRegion('Vorrunde 2')).getByRole('button', { name: REDRAW })).toBeTruthy();
    });
  });

  describe('Runde abschliessen', () => {
    it('AC11: "Runde abschliessen" is disabled while a duel is incomplete', () => {
      const started = named(startWithPotSizes(4, 4, 10), 'UI close incomplete');
      saveTournament(enterDuel(started, prelim(started, 1).duels[0], TEAM1_SWEEP));
      renderTournamentPage('UI close incomplete');

      expect(isDisabled(within(roundRegion('Vorrunde 1')).getByRole('button', { name: CLOSE }))).toBe(true);
    });

    it('AC11: closing a complete round marks it closed and locks its results', () => {
      const started = named(startWithPotSizes(4, 4, 11), 'UI close');
      saveTournament(completeRound(started, prelim(started, 1)));
      renderTournamentPage('UI close');

      const closeButton = within(roundRegion('Vorrunde 1')).getByRole('button', { name: CLOSE });
      expect(isDisabled(closeButton)).toBe(false);
      fireEvent.click(closeButton);

      expect(isChristmasRoundClosed(stored('UI close'), 'preliminary', 1)).toBe(true);
      const lockedInputs = scoreInputs(roundRegion('Vorrunde 1'));
      expect(lockedInputs.length).toBeGreaterThan(0);
      expect(lockedInputs.every((input) => input.disabled)).toBe(true);
      const openInputs = scoreInputs(roundRegion('Vorrunde 2'));
      expect(openInputs.some((input) => !input.disabled)).toBe(true);
    });

    it('AC12: Vorrunde 2 cannot be closed while Vorrunde 1 is open, but its results stay editable', () => {
      const started = named(startWithPotSizes(4, 4, 12), 'UI close order');
      saveTournament(completeRound(started, prelim(started, 2)));
      renderTournamentPage('UI close order');

      const roundTwo = roundRegion('Vorrunde 2');
      expect(isDisabled(within(roundTwo).getByRole('button', { name: CLOSE }))).toBe(true);
      expect(scoreInputs(roundTwo).some((input) => !input.disabled)).toBe(true);
    });

    it('AC13: a closed round can be reopened and its results are editable again', () => {
      const started = named(startWithPotSizes(4, 4, 13), 'UI reopen');
      saveTournament(closeChristmasRound(completeRound(started, prelim(started, 1)), 'preliminary', 1));
      renderTournamentPage('UI reopen');

      fireEvent.click(within(roundRegion('Vorrunde 1')).getByRole('button', { name: REOPEN }));

      expect(isChristmasRoundClosed(stored('UI reopen'), 'preliminary', 1)).toBe(false);
      const inputs = scoreInputs(roundRegion('Vorrunde 1'));
      expect(inputs.length).toBeGreaterThan(0);
      expect(inputs.every((input) => !input.disabled)).toBe(true);
    });

    it('AC13: a round cannot be reopened once the following round is closed', () => {
      const done = completePreliminary(startWithPotSizes(4, 4, 14));
      const twoClosed = closeChristmasRound(closeChristmasRound(done, 'preliminary', 1), 'preliminary', 2);
      saveTournament(named(twoClosed, 'UI reopen blocked'));
      renderTournamentPage('UI reopen blocked');

      const reopenOne = within(roundRegion('Vorrunde 1')).queryByRole('button', { name: REOPEN });
      expect(reopenOne === null || isDisabled(reopenOne)).toBe(true);
      const reopenTwo = within(roundRegion('Vorrunde 2')).getByRole('button', { name: REOPEN });
      expect(isDisabled(reopenTwo)).toBe(false);
    });

    it('AC14: "KO-Phase starten" is disabled while not all 3 Vorrunden are closed, even if all are complete', () => {
      const done = completePreliminary(startWithPotSizes(5, 5, 15, { knockoutSize: 4 }));
      const twoClosed = closeChristmasRound(closeChristmasRound(done, 'preliminary', 1), 'preliminary', 2);
      saveTournament(named(twoClosed, 'UI ko start'));
      renderTournamentPage('UI ko start');
      expect(isDisabled(screen.getByRole('button', { name: 'KO-Phase starten' }))).toBe(true);
      cleanup();

      saveTournament(named(closeChristmasRound(twoClosed, 'preliminary', 3), 'UI ko start'));
      renderTournamentPage('UI ko start');
      expect(isDisabled(screen.getByRole('button', { name: 'KO-Phase starten' }))).toBe(false);
    });

    it('AC14: "Nächste KO-Runde auslosen" is disabled while the current knockout round is not closed', () => {
      const done = closePreliminary(completePreliminary(startWithPotSizes(5, 5, 16, { knockoutSize: 4 })));
      const knockout = startChristmasKnockout(done, seededRandom(16));
      const complete = knockout.knockoutRounds[0].duels.reduce(
        (updated, duel) => enterDuel(updated, duel, TEAM1_SWEEP),
        named(knockout, 'UI ko next'),
      );
      saveTournament(complete);
      renderTournamentPage('UI ko next');
      expect(isDisabled(screen.getByRole('button', { name: 'Nächste KO-Runde auslosen' }))).toBe(true);
      cleanup();

      saveTournament(closeLatestKnockout(complete));
      renderTournamentPage('UI ko next');
      expect(isDisabled(screen.getByRole('button', { name: 'Nächste KO-Runde auslosen' }))).toBe(false);
    });
  });

  describe('Satzergebnisse', () => {
    /**
     * Enters set points for the 'Einzel A' match of the first duel in the given round region.
     * Pinned accessible names (per match kind label 'Einzel A' | 'Einzel B' | 'Team-Match'):
     * - optional toggle button 'Satzergebnisse Einzel A eingeben' (clicked if present),
     * - inputs 'Satzpunkte Einzel A Satz {n} Seite 1' (team1 side) and '... Seite 2' (team2 side), n = 1..5,
     *   where inputs for later sets may appear only after earlier ones are filled,
     * - save button 'Satzergebnisse Einzel A speichern'.
     * Labels repeat per duel; the first duel in the region is used.
     */
    const enterSetsOnPage = (region: HTMLElement, setScores: Array<[number, number]>) => {
      const toggle = within(region).queryAllByRole('button', { name: 'Satzergebnisse Einzel A eingeben' })[0];
      if (toggle) {
        fireEvent.click(toggle);
      }
      setScores.forEach(([left, right], index) => {
        const label = `Satzpunkte Einzel A Satz ${index + 1}`;
        fireEvent.change(within(region).getAllByLabelText(`${label} Seite 1`)[0], { target: { value: String(left) } });
        fireEvent.change(within(region).getAllByLabelText(`${label} Seite 2`)[0], { target: { value: String(right) } });
      });
      fireEvent.click(within(region).getAllByRole('button', { name: 'Satzergebnisse Einzel A speichern' })[0]);
    };

    it('AC16: set points entered on the page derive and store 3:1 and are shown at the match', () => {
      const started = named(startWithPotSizes(4, 4, 18), 'UI sets entry');
      saveTournament(started);
      renderTournamentPage('UI sets entry');

      enterSetsOnPage(roundRegion('Vorrunde 1'), [
        [11, 7],
        [9, 11],
        [11, 5],
        [11, 8],
      ]);

      const withSets = prelim(stored('UI sets entry'), 1).duels.filter((duel) => duel.results.A !== undefined);
      expect(withSets).toHaveLength(1);
      expect(withSets[0].results.A).toMatchObject({
        scoreA: 3,
        scoreB: 1,
        sets: [
          { scoreA: 11, scoreB: 7 },
          { scoreA: 9, scoreB: 11 },
          { scoreA: 11, scoreB: 5 },
          { scoreA: 11, scoreB: 8 },
        ],
      });
      const text = (roundRegion('Vorrunde 1').textContent ?? '').replace(/\s+/g, '');
      for (const set of ['11:7', '9:11', '11:5', '11:8']) {
        expect(text).toContain(set);
      }
    });

    it('AC17: invalid set points entered on the page are rejected with an error message and nothing is stored', () => {
      const started = named(startWithPotSizes(4, 4, 19), 'UI sets invalid');
      saveTournament(started);
      const before = stored('UI sets invalid');
      renderTournamentPage('UI sets invalid');

      enterSetsOnPage(roundRegion('Vorrunde 1'), [
        [11, 7],
        [10, 10],
        [11, 5],
        [11, 8],
      ]);

      // The message is either the page error alert or an inline message in the round naming the problem.
      const inlineMessage = /unentschieden|ungültig/i.test(roundRegion('Vorrunde 1').textContent ?? '');
      expect(alertTexts().trim().length > 0 || inlineMessage).toBe(true);
      expect(stored('UI sets invalid')).toEqual(before);
    });

    it('AC16: shows the set points of a match', () => {
      const started = named(startWithPotSizes(4, 4, 17), 'UI sets');
      const duel = prelim(started, 1).duels[0];
      saveTournament(
        updateChristmasSetResults(started, duel.id, 'A', [
          { scoreA: 11, scoreB: 7 },
          { scoreA: 9, scoreB: 11 },
          { scoreA: 11, scoreB: 5 },
          { scoreA: 11, scoreB: 8 },
        ]),
      );
      renderTournamentPage('UI sets');

      const text = (roundRegion('Vorrunde 1').textContent ?? '').replace(/\s+/g, '');
      for (const set of ['11:7', '9:11', '11:5', '11:8']) {
        expect(text).toContain(set);
      }
    });
  });
});
