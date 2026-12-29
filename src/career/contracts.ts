/** Contratos, propostas, negociação e interesse dos clubes. */
import { clamp } from '../core/math';
import type { Rng } from '../core/rng';
import { CLUBS, getClub, hiringLevel, type Club } from '../data/clubs';
import { ROUNDS, transferWindow } from './calendar';
import { heroOverall } from './table';
import type { CareerState, Offer, SquadRole } from './types';

export const ROLES: Record<SquadRole, { label: string; hint: string; trust: number; start: number; wage: number }> = {
  promessa: { label: 'Promessa', hint: 'Começa no banco e entra no segundo tempo até convencer o treinador.', trust: 54, start: 44, wage: 0.7 },
  rodizio: { label: 'Rodízio', hint: 'Joga desde o início enquanto estiver em boa fase.', trust: 47, start: 52, wage: 0.9 },
  titular: { label: 'Titular', hint: 'O time conta com você desde o primeiro minuto.', trust: 30, start: 52, wage: 1.15 },
  estrela: { label: 'Estrela', hint: 'Você é o nome do projeto e a torcida cobra por isso.', trust: 14, start: 60, wage: 1.6 },
};

/** O treinador escala quem tem confiança suficiente para o papel combinado. */
export const isStarter = (c: CareerState) => !!c.contract && c.coachTrust >= ROLES[c.contract.role].trust;

const nice = (v: number) => {
  const step = v > 200_000 ? 10_000 : v > 40_000 ? 1_000 : 500;
  return Math.max(1500, Math.round(v / step) * step);
};

/** Salário mensal compatível com o nível do atleta e o tamanho do clube. */
export const wageFor = (ovr: number, reputation: number, role: SquadRole) =>
  nice(6000 * Math.exp(0.1 * (ovr - 45)) * (0.6 + (reputation / 100) * 0.9) * ROLES[role].wage);

export function roleFor(ovr: number, strength: number): SquadRole {
  const d = ovr - strength;
  return d >= 3 ? 'estrela' : d >= -6 ? 'titular' : d >= -14 ? 'rodizio' : 'promessa';
}

/* ------------------------------ Peneira ------------------------------ */

/** Nota mínima na peneira para cada nível de exigência. */
export const MIN_GRADE: Record<number, number> = { 1: 0, 2: 5, 3: 6.5, 4: 8, 5: 9 };

const TRIAL_PRAISE = [
  'Gostamos da sua precisão nos alvos.',
  'Você enxerga o passe antes dos outros.',
  'Quem finaliza assim resolve jogo.',
  'Cabeça erguida o tempo todo: é disso que precisamos.',
  'No jogo-treino você chamou a responsabilidade.',
];

/** Propostas depois da peneira: sempre duas portas abertas, e clubes maiores para quem foi bem. */
export function trialOffers(rng: Rng, grade: number, drills: number[], ovr: number): Offer[] {
  const level = (c: Club) => hiringLevel(c.reputation);
  const open = CLUBS.filter((c) => grade >= MIN_GRADE[level(c)]);
  const top = Math.max(...open.map(level));
  const picks = rng.shuffle(open.filter((c) => level(c) <= 2)).slice(0, 2);
  const extra = grade >= 9 ? 3 : grade >= 7 ? 2 : grade >= 5.6 ? 1 : 0;
  for (let i = 0; i < extra; i++) {
    const pool = open.filter((c) => !picks.includes(c) && (i > 0 || level(c) === top));
    if (pool.length) picks.push(rng.weighted(pool, (c) => level(c) ** 2));
  }
  const best = drills.indexOf(Math.max(...drills));
  return picks
    .sort((a, b) => b.reputation - a.reputation)
    .map((club, i): Offer => {
      const score = grade - level(club) * 1.6;
      const role: SquadRole = score >= 5.4 ? 'titular' : score >= 2.4 ? 'rodizio' : 'promessa';
      const wage = nice(wageFor(ovr, club.reputation, role) * rng.range(0.9, 1.12));
      return {
        id: `peneira-${club.id}`, clubId: club.id, wage, years: rng.int(1, 3), role, goalBonus: nice(wage * rng.range(0.12, 0.2)),
        expires: ROUNDS, haggled: 0, kind: 'peneira', note: i === 0 || rng.chance(0.5) ? TRIAL_PRAISE[best] : rng.pick(TRIAL_PRAISE),
      };
    });
}

/* ------------------------------ Negociação ------------------------------ */

export interface HaggleResult {
  ok: boolean;
  /** O clube desistiu. */
  gone: boolean;
  text: string;
}

export const MAX_HAGGLE = 3;

export function haggleChance(c: CareerState, offer: Offer): number {
  const like = offer.kind === 'transferencia' ? (c.interest[offer.clubId] ?? 55) : offer.kind === 'renovacao' ? c.coachTrust : 55 + c.trial.final * 2;
  return clamp(0.6 + (like - 60) / 140 - offer.haggled * 0.2, 0.08, 0.9);
}

/** Pede mais salário ou bônus. Insistir demais pode espantar o clube. */
export function haggle(c: CareerState, rng: Rng, id: string, what: 'salario' | 'bonus'): HaggleResult {
  const offer = c.offers.find((o) => o.id === id);
  if (!offer || offer.haggled >= MAX_HAGGLE) return { ok: false, gone: false, text: 'O clube não aceita mais mudanças.' };
  const club = getClub(offer.clubId).name;
  const chance = haggleChance(c, offer);
  offer.haggled++;
  if (rng.chance(chance)) {
    if (what === 'salario') offer.wage = nice(offer.wage * rng.range(1.09, 1.2));
    else offer.goalBonus = nice(offer.goalBonus * rng.range(1.25, 1.5));
    return { ok: true, gone: false, text: what === 'salario' ? `${club} aceitou pagar mais.` : `${club} aumentou o bônus por gol.` };
  }
  // A última proposta na mesa nunca some: ninguém fica sem clube por azar
  const last = c.offers.length <= 1 || offer.kind === 'renovacao';
  if (!last && rng.chance(0.18 + offer.haggled * 0.14)) {
    c.offers = c.offers.filter((o) => o !== offer);
    return { ok: false, gone: true, text: `${club} se irritou e retirou a proposta.` };
  }
  return { ok: false, gone: false, text: `${club} não cedeu, mas mantém o que ofereceu.` };
}

/* ------------------------------ Mercado ------------------------------ */

const average = (list: number[], fallback: number) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : fallback);

/** Quanto um clube gostaria de ter o jogador hoje, de 0 a 100. */
export function targetInterest(c: CareerState, club: Club): number {
  const gap = heroOverall(c) - c.clubs[club.id].strength;
  return clamp(48 + (gap + 9) * 2.6 + (c.reputation - club.reputation * 0.62) * 0.9 + (average(c.form, 6.4) - 6.6) * 13, 0, 100);
}

export function updateInterest(c: CareerState, rng: Rng) {
  for (const club of CLUBS) {
    if (club.id === c.contract?.clubId) {
      c.interest[club.id] = 0;
      continue;
    }
    const now = c.interest[club.id] ?? 8;
    c.interest[club.id] = clamp(now + (targetInterest(c, club) - now) * 0.22 + rng.range(-1.5, 1.5), 0, 100);
  }
}

const ORDER: SquadRole[] = ['promessa', 'rodizio', 'titular', 'estrela'];

const NOTES: Record<SquadRole, string[]> = {
  promessa: ['Você chega para crescer aqui dentro.', 'Vemos em você um projeto de longo prazo.'],
  rodizio: ['O elenco é forte, mas há espaço para quem render.', 'Queremos alguém que mude o jogo quando precisar.'],
  titular: ['A camisa é sua. Precisamos de alguém pronto.', 'O treinador pediu a sua contratação.'],
  estrela: ['Vamos montar o time ao seu redor.', 'A torcida já canta o seu nome.'],
};

export function makeOffer(c: CareerState, rng: Rng, clubId: string, kind: 'transferencia' | 'renovacao'): Offer {
  const club = getClub(clubId);
  const ovr = heroOverall(c);
  let role = roleFor(ovr, c.clubs[clubId].strength);
  // Renovar nunca rebaixa o status já conquistado
  if (kind === 'renovacao' && c.contract && ORDER.indexOf(c.contract.role) > ORDER.indexOf(role)) role = c.contract.role;
  let wage = wageFor(ovr, club.reputation, role) * rng.range(0.98, 1.22);
  if (kind === 'renovacao' && c.contract) wage = Math.max(wage, c.contract.wage * rng.range(1.05, 1.25));
  wage = nice(wage);
  const season = c.league.round;
  return {
    id: `${kind}-${clubId}-${c.league.season}-${season}`, clubId, wage, years: rng.int(2, 4), role, goalBonus: nice(wage * rng.range(0.1, 0.18)),
    expires: Math.min(ROUNDS, season + 3), haggled: 0, kind, note: rng.pick(NOTES[role]),
  };
}

const MAX_OFFERS = 3;

/** Com a janela aberta, clubes interessados mandam propostas. */
export function windowOffers(c: CareerState, rng: Rng): Offer[] {
  const { league } = c;
  c.offers = c.offers.filter((o) => o.expires >= league.round);
  if (!transferWindow(league.round).open || league.round === 0) return [];
  const fresh: Offer[] = [];
  const known = new Set(c.offers.map((o) => o.clubId));
  const keen = Object.entries(c.interest)
    .filter(([id, v]) => v >= 57 && id !== c.contract?.clubId && !known.has(id))
    .sort((a, b) => b[1] - a[1]);
  for (const [id, v] of keen) {
    if (c.offers.length + fresh.length >= MAX_OFFERS) break;
    if (rng.chance((v - 46) / 90)) fresh.push(makeOffer(c, rng, id, 'transferencia'));
  }
  c.offers.push(...fresh);
  return fresh;
}

export interface AgentResult {
  text: string;
  tone: 'boa' | 'neutra' | 'ruim';
}

/** O empresário apresenta o jogador a um clube. */
export function agentCall(c: CareerState, rng: Rng, clubId: string): AgentResult {
  if (c.agentCalls <= 0) return { text: 'Seu empresário só volta a ligar depois do próximo jogo.', tone: 'neutra' };
  c.agentCalls--;
  const club = getClub(clubId);
  const before = c.interest[clubId] ?? 0;
  const ceiling = targetInterest(c, club) + 18;
  const gain = Math.max(0, Math.min(ceiling - before, rng.range(7, 16)));
  c.interest[clubId] = clamp(before + gain, 0, 100);
  if (gain < 2) return { text: `${club.name} agradeceu, mas acha cedo para conversar. Cresça mais um pouco.`, tone: 'ruim' };
  const already = c.offers.some((o) => o.clubId === clubId);
  if (!already && transferWindow(c.league.round).open && c.interest[clubId] >= 60 && c.offers.length < MAX_OFFERS && rng.chance(0.6)) {
    c.offers.push(makeOffer(c, rng, clubId, 'transferencia'));
    return { text: `${club.name} gostou da conversa e mandou uma proposta!`, tone: 'boa' };
  }
  return { text: `${club.name} vai acompanhar seus próximos jogos.`, tone: 'boa' };
}

/** Pede aumento ou extensão ao clube atual. */
export function askRenewal(c: CareerState, rng: Rng): AgentResult {
  const contract = c.contract!;
  if (c.agentCalls <= 0) return { text: 'Seu empresário só volta a ligar depois do próximo jogo.', tone: 'neutra' };
  if (c.offers.some((o) => o.kind === 'renovacao')) return { text: 'Já existe uma proposta de renovação na mesa.', tone: 'neutra' };
  c.agentCalls--;
  const fair = wageFor(heroOverall(c), getClub(contract.clubId).reputation, roleFor(heroOverall(c), c.clubs[contract.clubId].strength));
  const worth = fair > contract.wage * 1.12 || contract.until <= c.league.season;
  if (c.coachTrust < 50) return { text: 'A diretoria quer ver mais em campo antes de conversar.', tone: 'ruim' };
  if (!worth) return { text: 'A diretoria acha que o contrato atual já é justo. Evolua e volte a pedir.', tone: 'neutra' };
  c.offers.push(makeOffer(c, rng, contract.clubId, 'renovacao'));
  return { text: 'A diretoria topou conversar: há uma proposta de renovação na mesa.', tone: 'boa' };
}
