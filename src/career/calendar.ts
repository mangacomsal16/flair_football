/** Calendário do Brasileirão: turno e returno em 38 rodadas, com a pausa do meio do ano. */
import type { Rng } from '../core/rng';
import { CLUB_IDS } from '../data/clubs';
import type { CareerState, Fixture, LeagueState } from './types';

export const ROUNDS = 38;
/** Rodadas disputadas antes da pausa de junho. */
export const FIRST_LEG = 18;
const DAY = 86_400_000;

/** Primeira quarta-feira a partir da data informada. */
function wednesday(year: number, month: number, day: number): number {
  const t = Date.UTC(year, month, day);
  return t + ((3 - new Date(t).getUTCDay() + 7) % 7) * DAY;
}

/** Data da rodada (0 a 37), alternando meio e fim de semana. */
export function roundDate(season: number, round: number): string {
  const first = round < FIRST_LEG;
  const start = first ? wednesday(season, 0, 25) : wednesday(season, 6, 19);
  const i = first ? round : round - FIRST_LEG;
  const shift = round === ROUNDS - 1 ? 0 : [0, 3, 4][i % 3];
  return new Date(start + (i * 7 + shift) * DAY).toISOString().slice(0, 10);
}

/** Todos contra todos em dois turnos (método do círculo), alternando mando. */
export function createRounds(rng: Rng): Fixture[][] {
  const ids = rng.shuffle(CLUB_IDS);
  const n = ids.length;
  const ring = n - 1;
  const half: Fixture[][] = [];
  for (let r = 0; r < ring; r++) {
    const list: Fixture[] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = i === 0 ? ids[ring] : ids[(r + i) % ring];
      const b = i === 0 ? ids[r] : ids[(r + ring - i) % ring];
      const flip = i === 0 ? r % 2 === 1 : i % 2 === 1;
      list.push(flip ? { home: b, away: a } : { home: a, away: b });
    }
    half.push(rng.shuffle(list));
  }
  return [...half, ...half.map((list) => list.map((f) => ({ home: f.away, away: f.home })))];
}

export const fixtureOf = (league: LeagueState, round: number, clubId: string): Fixture | undefined =>
  league.rounds[round]?.find((f) => f.home === clubId || f.away === clubId);

/** Próximo jogo do jogador, ou undefined sem contrato ou com o campeonato encerrado. */
export function nextFixture(c: CareerState): Fixture | undefined {
  return c.contract ? fixtureOf(c.league, c.league.round, c.contract.clubId) : undefined;
}

export const opponentOf = (f: Fixture, clubId: string) => (f.home === clubId ? f.away : f.home);

export interface TransferWindow {
  open: boolean;
  label: string;
  /** Rodadas até abrir ou fechar. */
  rounds: number;
}

/** Janelas de transferência: início do campeonato, meio do ano e fim da temporada. */
export function transferWindow(round: number): TransferWindow {
  if (round <= 3) return { open: true, label: 'Janela de abertura', rounds: 4 - round };
  if (round < FIRST_LEG) return { open: false, label: 'Janela do meio do ano', rounds: FIRST_LEG - round };
  if (round <= FIRST_LEG + 4) return { open: true, label: 'Janela do meio do ano', rounds: FIRST_LEG + 5 - round };
  if (round < ROUNDS) return { open: false, label: 'Janela de fim de temporada', rounds: ROUNDS - round };
  return { open: true, label: 'Janela de fim de temporada', rounds: 1 };
}
