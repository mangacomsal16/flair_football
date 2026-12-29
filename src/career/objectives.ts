/** Metas do treinador para a partida e para a temporada. */
import { clamp } from '../core/math';
import type { Rng } from '../core/rng';
import type { Position } from '../data/attributes';
import { heroOverall, positionOf } from './table';
import type { CareerState, MatchObjective, MatchReport, ObjectiveId, SeasonGoal } from './types';

interface ObjectiveDef {
  text: string;
  xp: number;
  /** Peso por posição: CA, PON, MEI, VOL. */
  weight: [number, number, number, number];
  done(r: MatchReport): boolean;
}

const lead = (r: MatchReport) => r.score[0] - r.score[1];

export const OBJECTIVES: Record<ObjectiveId, ObjectiveDef> = {
  gol: { text: 'Marcar um gol', xp: 45, weight: [6, 4, 2, 0.5], done: (r) => r.tally.goals > 0 },
  assistencia: { text: 'Dar uma assistência', xp: 45, weight: [1.5, 4, 5, 2], done: (r) => r.tally.assists > 0 },
  passes80: { text: 'Acertar 80% dos passes', xp: 30, weight: [1, 2, 4, 5], done: (r) => r.tally.passes >= 2 && r.tally.passesOk / r.tally.passes >= 0.8 },
  nota7: { text: 'Conseguir nota 7,0 ou mais', xp: 35, weight: [3, 3, 3, 3], done: (r) => r.rating >= 7 },
  vitoria: { text: 'Ajudar o time a vencer', xp: 35, weight: [3, 3, 3, 3], done: (r) => lead(r) > 0 },
  participacao: { text: 'Participar de um gol', xp: 40, weight: [3, 3, 3, 1.5], done: (r) => r.tally.goals + r.tally.assists > 0 },
  finalizar2: { text: 'Acertar duas finalizações no alvo', xp: 40, weight: [4, 2, 1, 0], done: (r) => r.tally.onTarget >= 2 },
  desarme2: { text: 'Roubar a bola duas vezes', xp: 40, weight: [0, 0.5, 1, 5], done: (r) => r.tally.tackles + r.tally.interceptions >= 2 },
  driblar2: { text: 'Driblar dois marcadores', xp: 40, weight: [1, 4, 1.5, 0.3], done: (r) => r.tally.dribbles >= 2 },
  semCartao: { text: 'Terminar sem levar cartão', xp: 15, weight: [0.6, 0.6, 1, 2.5], done: (r) => r.tally.yellows === 0 && !r.red },
  naoPerder: { text: 'Não perder o jogo', xp: 25, weight: [1.5, 1.5, 1.5, 2.5], done: (r) => lead(r) >= 0 },
};

const COLUMN: Record<Position, 0 | 1 | 2 | 3> = { CA: 0, PON: 1, MEI: 2, VOL: 3 };
/** Metas que dizem quase a mesma coisa não aparecem juntas. */
const CLASH: Partial<Record<ObjectiveId, ObjectiveId[]>> = {
  gol: ['participacao'], assistencia: ['participacao'], participacao: ['gol', 'assistencia'], vitoria: ['naoPerder'], naoPerder: ['vitoria'],
};

/** Três metas: uma pessoal da posição, uma coletiva e uma livre. */
export function pickObjectives(c: CareerState, rng: Rng, rivalStrength: number): MatchObjective[] {
  const col = COLUMN[c.hero.identity.position];
  const harder = rivalStrength > (c.contract ? c.clubs[c.contract.clubId].strength : 70) + 6;
  const out: ObjectiveId[] = [];
  const pick = (pool: ObjectiveId[]) => {
    const free = pool.filter((id) => !out.includes(id) && !out.some((o) => CLASH[o]?.includes(id)));
    if (free.length) out.push(rng.weighted(free, (id) => OBJECTIVES[id].weight[col] * (harder && id === 'vitoria' ? 0.2 : 1)));
  };
  pick(['gol', 'assistencia', 'finalizar2', 'desarme2', 'driblar2', 'passes80', 'participacao']);
  pick(['vitoria', 'naoPerder']);
  pick(Object.keys(OBJECTIVES) as ObjectiveId[]);
  return out.map((id) => ({ id, text: OBJECTIVES[id].text, xp: OBJECTIVES[id].xp }));
}

/* ------------------------------ Temporada ------------------------------ */

export function seasonGoals(c: CareerState, rng: Rng, left: number): SeasonGoal[] {
  const clubId = c.contract!.clubId;
  const strength = c.clubs[clubId].strength;
  const rank = Object.values(c.clubs).filter((s) => s.strength > strength).length + 1;
  const share = left / 38;
  const pos = c.hero.identity.position;
  const quality = clamp((heroOverall(c) - 48) / 30, 0, 1);
  const goals = Math.max(2, Math.round(({ CA: 13, PON: 9, MEI: 7, VOL: 3 }[pos] + quality * { CA: 13, PON: 10, MEI: 8, VOL: 4 }[pos]) * share));
  const both = Math.max(3, Math.round(({ CA: 17, PON: 16, MEI: 15, VOL: 7 }[pos] + quality * 14) * share));
  const target = clamp(rank + rng.int(-1, 2), 1, 16);
  const reward = c.contract!.wage;
  return [
    pos === 'CA' || rng.chance(0.4)
      ? { id: 'gols', text: `Marcar ${goals} gols no campeonato`, target: goals, reward: Math.round(reward * 1.4) }
      : { id: 'participacoes', text: `Somar ${both} gols e assistências`, target: both, reward: Math.round(reward * 1.4) },
    { id: 'nota', text: 'Fechar com média 7,0 ou mais', target: 7, reward: Math.round(reward * 1.1) },
    { id: 'posicao', text: target === 1 ? 'Ser campeão' : target >= 15 ? 'Escapar do rebaixamento' : `Terminar entre os ${target} primeiros`, target: target >= 15 ? 16 : target, reward: Math.round(reward * 1.6) },
  ];
}

export interface GoalStatus {
  value: number;
  /** Progresso de 0 a 1. */
  k: number;
  done: boolean;
  text: string;
}

export function goalStatus(c: CareerState, g: SeasonGoal): GoalStatus {
  const s = c.season;
  if (g.id === 'posicao') {
    const pos = positionOf(c.league, c.contract!.clubId);
    const started = c.league.round > 0;
    return { value: pos, k: started ? clamp((21 - pos) / (21 - g.target), 0, 1) : 0, done: started && pos <= g.target, text: started ? `${pos}º agora` : 'Sem jogos' };
  }
  if (g.id === 'nota') {
    const v = s.games ? s.ratingSum / s.games : 0;
    return { value: v, k: clamp((v - 5) / (g.target - 5), 0, 1), done: s.games >= 5 && v >= g.target, text: s.games ? `Média ${v.toFixed(2).replace('.', ',')}` : 'Sem jogos' };
  }
  const value = g.id === 'gols' ? s.goals : g.id === 'jogos' ? s.games : s.goals + s.assists;
  return { value, k: clamp(value / g.target, 0, 1), done: value >= g.target, text: `${value} de ${g.target}` };
}
