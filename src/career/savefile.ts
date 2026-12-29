/** Save em arquivo: leva a carreira para outro navegador, endereço ou computador. */
import {
  ACCESSORIES, BEARD_STYLES, BOOT_COLORS, BOOT_MODELS, BROW_STYLES, BUILD_TYPES, CELEBRATIONS, EYE_COLORS, EYE_SHAPES,
  FACE_SHAPES, HAIR_COLORS, HAIR_STYLES, SKIN_TONES, SLEEVE_STYLES,
} from '../data/appearance';
import { ATTR_KEYS, POSITIONS } from '../data/attributes';
import { CLUB_IDS, type ClubOverrides } from '../data/clubs';
import { ROUNDS } from './calendar';
import type { CareerState } from './types';

const KIND = 'football-legends';

export interface SaveFile {
  kind: typeof KIND;
  version: 1;
  career: CareerState;
  /** Nomes de clubes trocados nas opções. */
  clubNames: ClubOverrides;
}

export const packSave = (career: CareerState, clubNames: ClubOverrides): string =>
  JSON.stringify({ kind: KIND, version: 1, career, clubNames } satisfies SaveFile);

/** Lê o arquivo. Devolve null quando não é um save inteiro: melhor recusar do que travar o jogo depois. */
export function openSave(text: string): SaveFile | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(data) || data.kind !== KIND || data.version !== 1 || !isCareer(data.career)) return null;
  return { kind: KIND, version: 1, career: data.career as unknown as CareerState, clubNames: cleanNames(data.clubNames) };
}

/* ------------------------------ Conferência ------------------------------ */

type Loose = Record<string, unknown>;

const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isText = (v: unknown): v is string => typeof v === 'string';
const isClub = (v: unknown) => isText(v) && CLUB_IDS.includes(v);
const numbers = (o: Loose, keys: readonly string[]) => keys.every((k) => isNumber(o[k]));
const lists = (o: Loose, keys: readonly string[]) => keys.every((k) => Array.isArray(o[k]));
const objects = (o: Loose, keys: readonly string[]) => keys.every((k) => isObject(o[k]));
/** O valor é um dos ids do catálogo. */
const listed = (catalog: readonly { id: string }[], v: unknown) => catalog.some((item) => item.id === v);
/** O valor é uma posição válida da paleta. */
const slot = (palette: readonly unknown[], v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < palette.length;

function isHero(h: unknown): boolean {
  if (!isObject(h) || !isNumber(h.number) || !objects(h, ['identity', 'appearance', 'gear', 'trainingKit'])) return false;
  const [who, look, gear, kit] = [h.identity, h.appearance, h.gear, h.trainingKit] as Loose[];
  return (
    ['firstName', 'lastName', 'nickname', 'nationality', 'foot'].every((k) => isText(who[k])) && isNumber(who.age) && isText(who.position) && who.position in POSITIONS &&
    slot(SKIN_TONES, look.skin) && slot(HAIR_COLORS, look.hairColor) && slot(EYE_COLORS, look.eyeColor) && numbers(look, ['height', 'weight']) &&
    listed(FACE_SHAPES, look.face) && listed(HAIR_STYLES, look.hair) && listed(EYE_SHAPES, look.eyes) && listed(BROW_STYLES, look.brows) &&
    listed(BEARD_STYLES, look.beard) && listed(BUILD_TYPES, look.build) &&
    listed(SLEEVE_STYLES, gear.sleeves) && listed(BOOT_MODELS, gear.bootModel) && slot(BOOT_COLORS, gear.bootColor) && listed(CELEBRATIONS, gear.celebration) &&
    Array.isArray(gear.accessories) && gear.accessories.every((a) => listed(ACCESSORIES, a)) &&
    ['shirt', 'shirt2', 'pattern', 'sleeves', 'shorts', 'socks', 'number'].every((k) => isText(kit[k]))
  );
}

function isLeague(l: unknown): boolean {
  if (!isObject(l) || !numbers(l, ['season', 'round']) || !Array.isArray(l.rounds) || l.rounds.length !== ROUNDS) return false;
  return l.rounds.every(
    (r) => Array.isArray(r) && r.length === CLUB_IDS.length / 2 && r.every((f) => isObject(f) && isClub(f.home) && isClub(f.away) && (f.score === undefined || Array.isArray(f.score))),
  );
}

function isCareer(c: unknown): c is Loose {
  if (!isObject(c) || c.version !== 1 || !isHero(c.hero) || !isLeague(c.league)) return false;
  if (!objects(c, ['attrs', 'spent', 'clubs', 'season', 'totals', 'staff', 'interest', 'trial'])) return false;
  const clubs = c.clubs as Loose;
  return (
    numbers(c, ['seed', 'level', 'xp', 'points', 'energy', 'morale', 'reputation', 'fans', 'coachTrust', 'money', 'suspended', 'yellowRow', 'agentCalls', 'newsId', 'sessions', 'callUps']) &&
    lists(c, ['seasonGoals', 'objectives', 'form', 'log', 'offers', 'news', 'history', 'achievements', 'alerts']) &&
    numbers(c.attrs as Loose, ATTR_KEYS) &&
    lists(c.trial as Loose, ['drills']) &&
    CLUB_IDS.every((id) => isObject(clubs[id]) && isNumber(clubs[id].strength) && Array.isArray(clubs[id].squad) && clubs[id].squad.length >= 11) &&
    (c.contract === null || (isObject(c.contract) && isClub(c.contract.clubId) && numbers(c.contract, ['wage', 'until', 'goalBonus']))) &&
    (c.offers as unknown[]).every((o) => isObject(o) && isClub(o.clubId))
  );
}

/** Só clubes e campos conhecidos, dentro dos limites do editor. */
function cleanNames(raw: unknown): ClubOverrides {
  const out: ClubOverrides = {};
  if (!isObject(raw)) return out;
  for (const id of CLUB_IDS) {
    const from = raw[id];
    if (!isObject(from)) continue;
    const club: ClubOverrides[string] = {};
    if (isText(from.name) && from.name.trim()) club.name = from.name.slice(0, 18);
    if (isText(from.short) && from.short.trim()) club.short = from.short.slice(0, 4);
    if (isText(from.stadium) && from.stadium.trim()) club.stadium = from.stadium.slice(0, 28);
    if (Object.keys(club).length) out[id] = club;
  }
  return out;
}
