/** Elencos fictícios e escalações. */
import { clamp } from '../core/math';
import { Rng, hashSeed } from '../core/rng';
import { randomAppearance, randomGear } from '../data/appearance';
import type { Position } from '../data/attributes';
import { CLUBS, getClub, type Club, type Kit } from '../data/clubs';
import { coachName, makePlayerName } from '../data/names';
import type { AgentProfile, Role } from '../match/agent';
import type { ClubState, HeroProfile, SquadPlayer } from './types';

const SHAPE: Role[] = ['GOL', 'GOL', 'DEF', 'DEF', 'DEF', 'DEF', 'DEF', 'DEF', 'MEI', 'MEI', 'MEI', 'MEI', 'MEI', 'ATA', 'ATA', 'ATA', 'ATA', 'ATA'];
const NUMBERS = [1, 12, 2, 3, 4, 6, 13, 14, 5, 8, 15, 18, 20, 9, 7, 11, 17, 19];

export function createClubs(rng: Rng): Record<string, ClubState> {
  const used = new Set<string>();
  const out: Record<string, ClubState> = {};
  for (const club of CLUBS) {
    const squad = SHAPE.map((role, i): SquadPlayer => {
      // Titulares perto da força do clube; reservas alguns pontos abaixo
      const bench = [1, 6, 7, 11, 12, 16, 17].includes(i);
      return {
        id: `${club.id}-${i}`,
        name: makePlayerName(rng, used, role === 'GOL'),
        role,
        number: NUMBERS[i],
        age: rng.int(18, 35),
        ovr: Math.round(clamp(club.strength - (bench ? 6 : 0) + rng.gauss() * 2.6, 50, 95)),
        look: rng.int(1, 1e9),
        goals: 0,
        assists: 0,
      };
    });
    out[club.id] = { strength: club.strength, squad, coach: coachName(rng) };
  }
  return out;
}

interface Slot {
  role: Role;
  x: number;
  y: number;
}

/** 4-3-3 visto de trás do time, atacando para cima. */
export const FORMATION: Slot[] = [
  { role: 'GOL', x: 0, y: 0 },
  { role: 'DEF', x: -0.78, y: 0.25 },
  { role: 'DEF', x: -0.27, y: 0.16 },
  { role: 'DEF', x: 0.27, y: 0.16 },
  { role: 'DEF', x: 0.78, y: 0.25 },
  { role: 'MEI', x: 0, y: 0.4 },
  { role: 'MEI', x: -0.38, y: 0.55 },
  { role: 'MEI', x: 0.38, y: 0.57 },
  { role: 'ATA', x: -0.74, y: 0.84 },
  { role: 'ATA', x: 0, y: 0.95 },
  { role: 'ATA', x: 0.74, y: 0.84 },
];

const HERO_SLOT: Record<Position, number> = { CA: 9, PON: 10, MEI: 7, VOL: 5 };

/** Onze titulares: os melhores de cada setor. */
export function pickEleven(club: ClubState): SquadPlayer[] {
  const by = (role: Role) => club.squad.filter((p) => p.role === role).sort((a, b) => b.ovr - a.ovr);
  const pool: Record<Role, SquadPlayer[]> = { GOL: by('GOL'), DEF: by('DEF'), MEI: by('MEI'), ATA: by('ATA') };
  return FORMATION.map((s) => pool[s.role].shift()!);
}

const KEEPER_KITS: [string, string][] = [['#f0822d', '#22242a'], ['#7a2f8a', '#f3f1ea'], ['#12a594', '#f3f1ea'], ['#b9e02c', '#22242a']];

function keeperKit(clubId: string, avoid: string): Kit {
  const options = KEEPER_KITS.filter(([c]) => c !== avoid);
  const [main, detail] = options[hashSeed(clubId) % options.length];
  return { shirt: main, shirt2: detail, pattern: 'lisa', sleeves: main, shorts: main, socks: main, number: detail };
}

/** Escala um atleta do elenco em uma função, com a aparência sorteada pela semente dele. */
function athlete(p: SquadPlayer, slot: Slot, kit: Kit, crest?: Club['colors'], number = p.number): AgentProfile {
  const rng = new Rng(p.look);
  const appearance = randomAppearance(rng);
  return {
    id: p.id, name: p.name, number, ovr: p.ovr, role: slot.role, slot: { x: slot.x, y: slot.y },
    spec: { appearance, gear: randomGear(rng), kit, number, crest, keeper: slot.role === 'GOL' },
  };
}

export interface TeamSheetInput {
  clubId: string;
  state: ClubState;
  kit: Kit;
  /** Presente apenas no time do jogador. */
  hero?: { profile: HeroProfile; ovr: number };
}

/** Perfis prontos para entrar em campo, com o jogador no lugar do titular da posição. */
export function buildLineup({ clubId, state, kit, hero }: TeamSheetInput): AgentProfile[] {
  const club = getClub(clubId);
  const eleven = pickEleven(state);
  const heroSlot = hero ? HERO_SLOT[hero.profile.identity.position] : -1;
  return FORMATION.map((slot, i) => {
    if (hero && i === heroSlot) return heroAgent(hero.profile, hero.ovr, slot, kit, club.colors);
    const p = eleven[i];
    return athlete(p, slot, slot.role === 'GOL' ? keeperKit(clubId, kit.shirt) : kit, club.colors, freeNumber(p.number, hero?.profile.number, i));
  });
}

const freeNumber = (n: number, taken: number | undefined, i: number) => (n === taken ? 40 + i : n);

/** Reservas de linha, dos melhores para os piores, prontos para entrar. */
export function buildBench({ clubId, state, kit, hero }: TeamSheetInput, count = 4): AgentProfile[] {
  const eleven = new Set(pickEleven(state));
  return state.squad
    .filter((p) => !eleven.has(p) && p.role !== 'GOL')
    .sort((a, b) => b.ovr - a.ovr)
    .slice(0, count)
    .map((p, i) => athlete(p, FORMATION.find((s) => s.role === p.role)!, kit, getClub(clubId).colors, freeNumber(p.number, hero?.profile.number, 11 + i)));
}

/** Quem joga na posição do jogador enquanto ele está fora. */
export function coverFor(input: TeamSheetInput, position: Position): AgentProfile {
  return buildLineup({ ...input, hero: undefined })[HERO_SLOT[position]];
}

/** Time avulso de garotos: treinos e jogo-treino da peneira. */
export function pickupTeam(rng: Rng, kit: Kit, ovr: number, hero?: { profile: HeroProfile; ovr: number }): AgentProfile[] {
  const used = new Set<string>();
  const tag = rng.int(1, 1e6);
  const heroSlot = hero ? HERO_SLOT[hero.profile.identity.position] : -1;
  return FORMATION.map((slot, i) => {
    if (hero && i === heroSlot) return heroAgent(hero.profile, hero.ovr, slot, kit);
    const keeper = slot.role === 'GOL';
    const number = freeNumber(i + 1, hero?.profile.number, i);
    const p: SquadPlayer = {
      id: `avulso-${tag}-${i}`, name: makePlayerName(rng, used, keeper), role: slot.role, number, age: rng.int(16, 19),
      ovr: Math.round(ovr + rng.gauss() * 3), look: rng.int(1, 1e9), goals: 0, assists: 0,
    };
    return athlete(p, slot, keeper ? keeperKit(`avulso${tag}`, kit.shirt) : kit);
  });
}

function heroAgent(p: HeroProfile, ovr: number, slot: Slot, kit: Kit, crest?: Club['colors']): AgentProfile {
  return {
    id: 'hero', name: heroName(p), number: p.number, ovr, role: slot.role, slot: { x: slot.x, y: slot.y },
    spec: { appearance: p.appearance, gear: p.gear, kit, number: p.number, crest },
  };
}

/** Como o nome do jogador aparece no placar e na narração. */
export const heroName = (p: HeroProfile) => p.identity.nickname.trim() || p.identity.lastName.trim() || p.identity.firstName.trim();
export const heroFullName = (p: HeroProfile) => `${p.identity.firstName} ${p.identity.lastName}`.trim();

/** Uniformes sem choque de cores entre mandante e visitante. */
export function pickKits(homeId: string, awayId: string): [Kit, Kit] {
  const home = getClub(homeId).home;
  const club = getClub(awayId);
  const clash = colorDistance(home.shirt, club.home.shirt) < 105 || (home.pattern !== 'lisa' && colorDistance(home.shirt2, club.home.shirt) < 60);
  if (!clash) return [home, club.home];
  return [home, colorDistance(home.shirt, club.away.shirt) > colorDistance(home.shirt, club.home.shirt) ? club.away : club.home];
}

export function colorDistance(a: string, b: string): number {
  const p = (h: string) => {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [r1, g1, b1] = p(a);
  const [r2, g2, b2] = p(b);
  return Math.hypot((r1 - r2) * 0.8, (g1 - g2) * 1.1, (b1 - b2) * 0.7);
}
