export * from './christmas';
export * from './strongman';
export * from './tournament';

import type { ChristmasTournament } from './christmas';
import type { StrongmanTournament } from './strongman';
import type {
  AmericanoTournament,
  ConsolationTournament,
  DoubleEliminationTournament,
  FreeForAllTournament,
  GauntletTournament,
  KaiserTournament,
  KnockoutTournament,
  LadderTournament,
  RoundRobinTournament,
  SwissTournament,
} from './tournament';

export type Tournament =
  | StrongmanTournament
  | RoundRobinTournament
  | KnockoutTournament
  | SwissTournament
  | DoubleEliminationTournament
  | ConsolationTournament
  | AmericanoTournament
  | KaiserTournament
  | LadderTournament
  | GauntletTournament
  | FreeForAllTournament
  | ChristmasTournament;
