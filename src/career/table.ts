/** Classificação e rankings, sempre calculados a partir dos resultados. */
import { overall } from '../data/attributes';
import type { CareerState, LeagueState } from './types';
import { heroName } from './squads';

export type Result = 'V' | 'E' | 'D';

export interface TableRow {
  clubId: string;
  pos: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  /** Últimos cinco resultados, do mais antigo para o mais novo. */
  form: Result[];
}

/** Critérios de desempate do Brasileirão: pontos, vitórias, saldo e gols marcados. */
export function computeTable(league: LeagueState, upTo = league.round): TableRow[] {
  const rows = new Map<string, TableRow>();
  for (const f of league.rounds[0]) {
    for (const id of [f.home, f.away]) rows.set(id, { clubId: id, pos: 0, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, points: 0, form: [] });
  }
  const add = (id: string, mine: number, theirs: number) => {
    const r = rows.get(id)!;
    r.played++;
    r.gf += mine;
    r.ga += theirs;
    r.gd = r.gf - r.ga;
    const result: Result = mine > theirs ? 'V' : mine < theirs ? 'D' : 'E';
    if (result === 'V') r.won++;
    else if (result === 'E') r.drawn++;
    else r.lost++;
    r.points = r.won * 3 + r.drawn;
    r.form = [...r.form, result].slice(-5);
  };
  for (let i = 0; i < Math.min(upTo, league.rounds.length); i++) {
    for (const f of league.rounds[i]) {
      if (!f.score) continue;
      add(f.home, f.score[0], f.score[1]);
      add(f.away, f.score[1], f.score[0]);
    }
  }
  const list = [...rows.values()].sort((a, b) => b.points - a.points || b.won - a.won || b.gd - a.gd || b.gf - a.gf || a.clubId.localeCompare(b.clubId));
  list.forEach((r, i) => (r.pos = i + 1));
  return list;
}

export const positionOf = (league: LeagueState, clubId: string, upTo?: number) =>
  computeTable(league, upTo).find((r) => r.clubId === clubId)?.pos ?? 20;

export type Zone = 'liberta' | 'pre' | 'sula' | 'meio' | 'queda';

export const ZONES: Record<Zone, { label: string; tone: string }> = {
  liberta: { label: 'Libertadores', tone: 'var(--anil)' },
  pre: { label: 'Pré-Libertadores', tone: '#3fa3e0' },
  sula: { label: 'Sul-Americana', tone: 'var(--canario)' },
  meio: { label: 'Meio de tabela', tone: 'transparent' },
  queda: { label: 'Rebaixamento', tone: 'var(--urucum)' },
};

export const zoneOf = (pos: number): Zone => (pos <= 4 ? 'liberta' : pos <= 6 ? 'pre' : pos <= 12 ? 'sula' : pos <= 16 ? 'meio' : 'queda');

export interface PlayerRow {
  id: string;
  name: string;
  clubId: string;
  goals: number;
  assists: number;
  hero: boolean;
}

/** Artilharia ou garçons do campeonato, com o jogador incluído. */
export function ranking(c: CareerState, key: 'goals' | 'assists'): PlayerRow[] {
  const other = key === 'goals' ? 'assists' : 'goals';
  const list: PlayerRow[] = [];
  for (const [clubId, state] of Object.entries(c.clubs)) {
    for (const p of state.squad) if (p.goals || p.assists) list.push({ id: p.id, name: p.name, clubId, goals: p.goals, assists: p.assists, hero: false });
  }
  if (c.contract) list.push({ id: 'hero', name: heroName(c.hero), clubId: c.contract.clubId, goals: c.season.goals, assists: c.season.assists, hero: true });
  return list.sort((a, b) => b[key] - a[key] || b[other] - a[other] || Number(b.hero) - Number(a.hero) || a.name.localeCompare(b.name));
}

export const heroOverall = (c: Pick<CareerState, 'attrs' | 'hero'>) => overall(c.attrs, c.hero.identity.position);
