export * from './christmas';
export * from './strongman';
export * from './tournament';

import type { ChristmasTournament } from './christmas';
import type { StrongmanTournament } from './strongman';
import type {
  DoubleEliminationTournament,
  KnockoutTournament,
  RoundRobinTournament,
  SwissTournament,
} from './tournament';

export type Tournament =
  | StrongmanTournament
  | RoundRobinTournament
  | KnockoutTournament
  | SwissTournament
  | DoubleEliminationTournament
  | ChristmasTournament;
