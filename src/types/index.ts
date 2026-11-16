export * from './strongman';
export * from './tournament';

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
  | DoubleEliminationTournament;
