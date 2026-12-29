/** Prepara partidas, treinos e o jogo-treino da peneira a partir do estado da carreira. */
import { clamp } from '../core/math';
import { hashSeed, Rng } from '../core/rng';
import { overall, type Attributes } from '../data/attributes';
import { getClub, isDerby, type Kit } from '../data/clubs';
import type { MatchConfig, MatchTeam } from '../match/director';
import type { DrillConfig, DrillId } from '../match/drills';
import type { Difficulty } from '../match/ratings';
import type { Venue } from '../match/session';
import type { MoodId } from '../three/world/moods';
import { nextFixture, opponentOf, roundDate } from './calendar';
import { isStarter } from './contracts';
import { buildBench, buildLineup, colorDistance, coverFor, pickKits, pickupTeam, type TeamSheetInput } from './squads';
import { heroOverall, positionOf } from './table';
import type { CareerState, Fixture, HeroProfile } from './types';

/** Meio de semana é jogo à noite; no fim de semana o horário varia. */
export function kickoffOf(season: number, round: number, f: Fixture): { mood: MoodId; hour: string } {
  const weekend = [0, 6].includes(new Date(roundDate(season, round)).getUTCDay());
  const r = hashSeed(`${f.home}${round}`) % 3;
  if (!weekend) return { mood: 'noite', hour: r ? '21h30' : '19h' };
  return r === 0 ? { mood: 'manha', hour: '11h' } : r === 1 ? { mood: 'tarde', hour: '16h' } : { mood: 'noite', hour: '18h30' };
}

/** Estádio mais cheio em clássicos e para times bem colocados. */
function crowdFill(c: CareerState, f: Fixture): number {
  const pos = c.league.round > 2 ? positionOf(c.league, f.home) : 10;
  const base = 0.38 + (getClub(f.home).reputation - 55) / 95 + (getClub(f.away).reputation - 70) / 180 + (10 - pos) * 0.018;
  return clamp(base + (isDerby(f.home, f.away) ? 0.3 : 0), 0.3, 1);
}

export interface Matchday {
  config: MatchConfig;
  venue: Venue;
}

export function matchday(c: CareerState): Matchday {
  const { season, round } = c.league;
  const f = nextFixture(c)!;
  const clubId = c.contract!.clubId;
  const heroHome = f.home === clubId;
  const rivalId = opponentOf(f, clubId);
  const [homeKit, awayKit] = pickKits(f.home, f.away);
  const position = c.hero.identity.position;
  const sheet = (id: string, kit: Kit, mine: boolean): TeamSheetInput => ({
    clubId: id, state: c.clubs[id], kit, hero: mine ? { profile: c.hero, ovr: heroOverall(c) } : undefined,
  });
  const team = (input: TeamSheetInput): MatchTeam => {
    const club = getClub(input.clubId);
    return { clubId: club.id, short: club.short, name: club.name, strength: input.state.strength, kit: input.kit, lineup: buildLineup(input), bench: buildBench(input) };
  };
  const mine = sheet(clubId, heroHome ? homeKit : awayKit, true);
  return {
    config: {
      seed: hashSeed(`${c.seed}/${season}/${round}/partida`), season, round, heroHome,
      mine: team(mine), rival: team(sheet(rivalId, heroHome ? awayKit : homeKit, false)),
      hero: {
        attrs: c.attrs, foot: c.hero.identity.foot, position, morale: c.morale, energy: c.energy,
        starter: isStarter(c), cover: coverFor(mine, position),
      },
      difficulty: c.difficulty, derby: isDerby(f.home, f.away),
    },
    venue: { kind: 'estadio', club: getClub(f.home), visitor: getClub(f.away), mood: kickoffOf(season, round, f).mood, fill: crowdFill(c, f) },
  };
}

/* ------------------------------ Treinos ------------------------------ */

const plain = (hex: string, dark: string): Kit => ({ shirt: hex, shirt2: hex, pattern: 'lisa', sleeves: hex, shorts: dark, socks: hex, number: dark });
const BIBS: Kit[] = [plain('#f0822d', '#22242a'), plain('#3fa3e0', '#173b99'), plain('#f3f1ea', '#22242a'), plain('#7a2f8a', '#f3f1ea')];

/** Colete de treino que não se confunde com a camisa do jogador. */
const bibFor = (kit: Kit) => [...BIBS].sort((a, b) => colorDistance(b.shirt, kit.shirt) - colorDistance(a.shirt, kit.shirt))[0];

export interface TrainingSetup {
  id: DrillId;
  seed: number;
  hero: HeroProfile;
  attrs: Attributes;
  morale: number;
  difficulty: Difficulty;
}

/** Exercício da peneira, com a roupa de treino e garotos da mesma idade. */
export function trialDrill(o: TrainingSetup): DrillConfig {
  const rng = new Rng(o.seed);
  const ovr = overall(o.attrs, o.hero.identity.position);
  const mine = pickupTeam(rng, o.hero.trainingKit, 50, { profile: o.hero, ovr });
  const theirs = pickupTeam(rng, bibFor(o.hero.trainingKit), 50);
  return assemble(o, mine, theirs, true);
}

/** Exercício durante a carreira, com os companheiros do clube. */
export function clubDrill(c: CareerState, id: DrillId, seed: number): DrillConfig {
  const { home } = getClub(c.contract!.clubId);
  const input: TeamSheetInput = { clubId: c.contract!.clubId, state: c.clubs[c.contract!.clubId], kit: home, hero: { profile: c.hero, ovr: heroOverall(c) } };
  const mine = buildLineup(input);
  const theirs = buildLineup({ ...input, kit: bibFor(home), hero: undefined }).map((p, i) => ({ ...p, id: `colete-${i}` }));
  return assemble({ id, seed, hero: c.hero, attrs: c.attrs, morale: c.morale, difficulty: c.difficulty }, mine, theirs, false);
}

function assemble(o: TrainingSetup, mine: DrillConfig['mates'], theirs: DrillConfig['mates'], rookie: boolean): DrillConfig {
  return {
    id: o.id, seed: o.seed, hero: mine.find((p) => p.id === 'hero')!,
    mates: mine.filter((p) => p.id !== 'hero' && p.role !== 'GOL').slice(-4), guard: mine[0],
    rivals: theirs.filter((p) => p.role !== 'GOL').slice(0, 5), keeper: theirs[0],
    attrs: o.attrs, foot: o.hero.identity.foot, morale: o.morale, difficulty: o.difficulty, rookie,
  };
}

/** Quinto exercício: um jogo-treino de 30 minutos entre garotos. */
export function trialMatch(o: Omit<TrainingSetup, 'id'>): Matchday {
  const rng = new Rng(o.seed);
  const { position, foot } = o.hero.identity;
  const kit = o.hero.trainingKit;
  const bib = bibFor(kit);
  const team = (name: string, short: string, k: Kit, mine: boolean): MatchTeam => ({
    clubId: '', name, short, strength: 60, kit: k, bench: [],
    lineup: pickupTeam(rng, k, 52, mine ? { profile: o.hero, ovr: overall(o.attrs, position) } : undefined),
  });
  return {
    config: {
      seed: o.seed, season: 0, round: 0, heroHome: true, mine: team('Seu time', 'VOCÊ', kit, true), rival: team('Coletes', 'COL', bib, false),
      hero: { attrs: o.attrs, foot, position, morale: o.morale, energy: 100, starter: true },
      difficulty: o.difficulty, derby: false, trial: true,
    },
    venue: { kind: 'treino', mood: 'tarde' },
  };
}
