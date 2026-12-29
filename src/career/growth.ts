/** Atributos iniciais, experiência, níveis, treinos e equipe particular. */
import { clamp } from '../core/math';
import { ATTR_KEYS, makeAttributes, POSITIONS, type Attributes, type AttrKey } from '../data/attributes';
import { DRILLS, type DrillId } from '../match/drills';
import type { CareerState, HeroProfile, StaffId } from './types';

export const ATTR_CAP = 99;
export const POINTS_PER_LEVEL = 3;
export const SESSIONS_PER_ROUND = 2;

/* ------------------------------ Nascimento ------------------------------ */

/** Corpo, idade e posição definem de onde cada um parte. */
export function initialAttributes(p: HeroProfile): Attributes {
  const { appearance: a, identity: id } = p;
  const bonus = POSITIONS[id.position].bonus;
  const tall = (a.height - 180) / 10;
  const bmi = a.weight / (a.height / 100) ** 2;
  const heavy = clamp((bmi - 22.6) / 3, -1.2, 2);
  const body: Partial<Attributes> = {
    velocidade: -heavy * 2 + (a.build === 'esguio' ? 3 : a.build === 'forte' ? -2 : 0.5),
    aceleracao: -tall * 2 - heavy * 1.5 + (a.build === 'esguio' ? 2 : a.build === 'forte' ? -3 : 0.5),
    forca: heavy * 3 + tall * 1.5 + (a.build === 'esguio' ? -4 : a.build === 'forte' ? 6 : 0.5),
    cabeceio: tall * 4,
    drible: -tall * 2.2,
    resistencia: a.build === 'atletico' ? 2 : 0,
  };
  const base = 43.5 + (id.age - 16) * 0.8;
  return makeAttributes((k) => clamp(base + (bonus[k] ?? 0) + (body[k] ?? 0), 30, 62));
}

/** Notas da peneira viram pontos nos atributos que cada exercício mede. */
export function applyTrial(attrs: Attributes, drills: number[]): Attributes {
  const out = { ...attrs };
  const order: DrillId[] = ['precisao', 'passe', 'finalizacao', 'visao'];
  order.forEach((id, i) => {
    const g = ((drills[i] ?? 0) - 4) * 0.75;
    for (const key of DRILLS[id].attrs) out[key] = clamp(out[key] + Math.max(0, g), 30, 66);
  });
  const game = Math.max(0, (drills[4] ?? 0) - 5) * 0.4;
  for (const key of ATTR_KEYS) out[key] = clamp(out[key] + game, 30, 66);
  return out;
}

/** Quem é mais novo aprende mais rápido. */
export const ageFactor = (age: number) => clamp(1.15 - (age - 16) * 0.05, 0.45, 1.15);

/* ------------------------------ Experiência ------------------------------ */

export const xpForLevel = (level: number) => 140 + 14 * (level - 1);

/** Soma XP e devolve quantos níveis foram ganhos. */
export function addXp(c: CareerState, amount: number): number {
  c.xp += Math.max(0, Math.round(amount));
  let gained = 0;
  while (c.xp >= xpForLevel(c.level)) {
    c.xp -= xpForLevel(c.level);
    c.level++;
    c.points += POINTS_PER_LEVEL;
    gained++;
  }
  return gained;
}

export const upgradeCost = (value: number) => (value < 70 ? 1 : value < 85 ? 2 : 3);

export function canUpgrade(c: CareerState, key: AttrKey): boolean {
  return c.attrs[key] < ATTR_CAP && c.points >= upgradeCost(Math.floor(c.attrs[key]));
}

export function upgrade(c: CareerState, key: AttrKey): boolean {
  if (!canUpgrade(c, key)) return false;
  c.points -= upgradeCost(Math.floor(c.attrs[key]));
  c.attrs[key] = Math.min(ATTR_CAP, c.attrs[key] + 1);
  c.spent[key] = (c.spent[key] ?? 0) + 1;
  return true;
}

/* ------------------------------ Treinos ------------------------------ */

export type GymId = 'explosao' | 'folego';

export const GYM: Record<GymId, { title: string; hint: string; attrs: AttrKey[] }> = {
  explosao: { title: 'Explosão', hint: 'Tiros curtos e saltos.', attrs: ['velocidade', 'aceleracao'] },
  folego: { title: 'Fôlego e força', hint: 'Circuito com peso e corrida longa.', attrs: ['resistencia', 'forca'] },
};

export const ENERGY_COST = { jogado: 8, automatico: 9, academia: 11 } as const;
export const REST_GAIN = 20;
/** Nota usada quando o treino é resolvido sem jogar. */
export const AUTO_GRADE = 5.8;

export function trainingGain(value: number, grade: number, weight: number, boost: number): number {
  return 1.15 * (grade / 10) * weight * clamp(1 - (value - 40) / 70, 0.1, 1) * boost;
}

export interface TrainingResult {
  grade: number;
  gains: { key: AttrKey; from: number; to: number }[];
  xp: number;
}

function apply(c: CareerState, keys: AttrKey[], grade: number): TrainingResult['gains'] {
  const boost = ageFactor(c.hero.identity.age) * (1 + 0.12 * c.staff.preparador) * (0.85 + c.morale / 400);
  return keys.map((key, i) => {
    const from = c.attrs[key];
    c.attrs[key] = Math.min(ATTR_CAP, from + trainingGain(from, grade, i === 0 ? 1 : 0.62, boost));
    return { key, from, to: c.attrs[key] };
  });
}

/** Exercício com bola, jogado ou automático. */
export function trainDrill(c: CareerState, id: DrillId, grade: number, played: boolean): TrainingResult | null {
  if (c.sessions <= 0) return null;
  c.sessions--;
  c.energy = Math.max(5, c.energy - (played ? ENERGY_COST.jogado : ENERGY_COST.automatico));
  const gains = apply(c, DRILLS[id].attrs, grade);
  const xp = Math.round((played ? 14 : 8) + grade * (played ? 3 : 1.5));
  addXp(c, xp);
  if (played && grade >= 8) c.coachTrust = Math.min(100, c.coachTrust + 1);
  return { grade, gains, xp };
}

export function trainGym(c: CareerState, id: GymId): TrainingResult | null {
  if (c.sessions <= 0) return null;
  c.sessions--;
  c.energy = Math.max(5, c.energy - ENERGY_COST.academia);
  const gains = apply(c, GYM[id].attrs, 7);
  addXp(c, 12);
  return { grade: 7, gains, xp: 12 };
}

export function rest(c: CareerState): boolean {
  if (c.sessions <= 0) return false;
  c.sessions--;
  c.energy = Math.min(100, c.energy + REST_GAIN);
  c.morale = Math.min(100, c.morale + 2);
  return true;
}

/** Energia recuperada entre duas rodadas. */
export const recovery = (c: CareerState) => 50 + c.attrs.resistencia * 0.2 + c.staff.fisio * 5;

/* ------------------------------ Equipe particular ------------------------------ */

export const STAFF: Record<StaffId, { title: string; hint: string; effect: (level: number) => string }> = {
  preparador: { title: 'Preparador físico', hint: 'Treinos rendem mais.', effect: (n) => `+${n * 12}% de ganho nos treinos` },
  fisio: { title: 'Fisioterapeuta', hint: 'Você chega mais inteiro ao próximo jogo.', effect: (n) => `+${n * 5} de energia por rodada` },
  assessor: { title: 'Assessor de imprensa', hint: 'Boas atuações repercutem mais.', effect: (n) => `+${n * 15}% de reputação ganha` },
};

export const STAFF_MAX = 3;
const STAFF_PRICE = [45_000, 260_000, 1_400_000];
export const staffPrice = (level: number) => STAFF_PRICE[level] ?? Infinity;

export function hireStaff(c: CareerState, id: StaffId): boolean {
  const level = c.staff[id];
  if (level >= STAFF_MAX || c.money < staffPrice(level)) return false;
  c.money -= staffPrice(level);
  c.staff[id]++;
  return true;
}
