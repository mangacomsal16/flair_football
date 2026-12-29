/**
 * Catálogo de aparência. Cada lista é a fonte única das opções do editor:
 * para adicionar um item, basta incluir uma entrada aqui (e, no caso de cabelo ou
 * acessório com volume, a função correspondente em three/character).
 */
import type { Rng } from '../core/rng';
import type { Kit } from './clubs';

export const SKIN_TONES = [
  '#f6d7bd', '#efc4a0', '#e2ad84', '#d0966a', '#b97c50', '#a0673f', '#875231', '#6d3f26', '#54301e', '#3f2418',
] as const;

export const HAIR_COLORS = [
  { id: 'preto', label: 'Preto', hex: '#1d1a1c' },
  { id: 'castanho-escuro', label: 'Castanho escuro', hex: '#3a261c' },
  { id: 'castanho', label: 'Castanho', hex: '#5d3b24' },
  { id: 'castanho-claro', label: 'Castanho claro', hex: '#8a5c34' },
  { id: 'ruivo', label: 'Ruivo', hex: '#a8481f' },
  { id: 'loiro-escuro', label: 'Loiro escuro', hex: '#b88a3f' },
  { id: 'loiro', label: 'Loiro', hex: '#e0bd62' },
  { id: 'platinado', label: 'Platinado', hex: '#ece3c8' },
  { id: 'grisalho', label: 'Grisalho', hex: '#8b8c90' },
  { id: 'azul', label: 'Azul', hex: '#2f6fd0' },
  { id: 'rosa', label: 'Rosa', hex: '#de5c9a' },
  { id: 'verde', label: 'Verde', hex: '#2f9e5b' },
] as const;

export const EYE_COLORS = [
  { id: 'castanho', label: 'Castanhos', hex: '#4a2c17' },
  { id: 'preto', label: 'Pretos', hex: '#17130f' },
  { id: 'mel', label: 'Mel', hex: '#9a6420' },
  { id: 'verde', label: 'Verdes', hex: '#3f7d4d' },
  { id: 'azul', label: 'Azuis', hex: '#3778bd' },
  { id: 'cinza', label: 'Cinza', hex: '#6d7f8c' },
] as const;

export type FaceShape = 'quadrado' | 'oval' | 'fino' | 'largo';
export const FACE_SHAPES: { id: FaceShape; label: string }[] = [
  { id: 'quadrado', label: 'Quadrado' },
  { id: 'oval', label: 'Oval' },
  { id: 'fino', label: 'Fino' },
  { id: 'largo', label: 'Largo' },
];

export type HairStyleId =
  | 'careca' | 'raspado' | 'militar' | 'social' | 'topete' | 'moicano' | 'franja' | 'cacheado'
  | 'blackpower' | 'dreads' | 'nago' | 'coque' | 'rabo' | 'longo' | 'degrade' | 'mullet';
export const HAIR_STYLES: { id: HairStyleId; label: string }[] = [
  { id: 'degrade', label: 'Degradê com risco' },
  { id: 'militar', label: 'Baixinho' },
  { id: 'raspado', label: 'Raspado' },
  { id: 'careca', label: 'Careca' },
  { id: 'social', label: 'Social' },
  { id: 'topete', label: 'Topete' },
  { id: 'franja', label: 'Franja' },
  { id: 'cacheado', label: 'Cacheado' },
  { id: 'blackpower', label: 'Black power' },
  { id: 'dreads', label: 'Dreads' },
  { id: 'nago', label: 'Trança nagô' },
  { id: 'moicano', label: 'Moicano' },
  { id: 'coque', label: 'Coque samurai' },
  { id: 'rabo', label: 'Rabo de cavalo' },
  { id: 'longo', label: 'Longo' },
  { id: 'mullet', label: 'Mullet' },
];

export type EyeShape = 'padrao' | 'grande' | 'puxado' | 'cansado' | 'focado';
export const EYE_SHAPES: { id: EyeShape; label: string }[] = [
  { id: 'padrao', label: 'Padrão' },
  { id: 'grande', label: 'Grandes' },
  { id: 'puxado', label: 'Puxados' },
  { id: 'cansado', label: 'Caídos' },
  { id: 'focado', label: 'Focados' },
];

export type BrowStyle = 'fina' | 'reta' | 'grossa' | 'arqueada' | 'risquinho';
export const BROW_STYLES: { id: BrowStyle; label: string }[] = [
  { id: 'reta', label: 'Reta' },
  { id: 'fina', label: 'Fina' },
  { id: 'grossa', label: 'Grossa' },
  { id: 'arqueada', label: 'Arqueada' },
  { id: 'risquinho', label: 'Com risquinho' },
];

export type BeardStyle = 'nenhuma' | 'porfazer' | 'bigode' | 'cavanhaque' | 'ancora' | 'curta' | 'cheia' | 'lenhador';
export const BEARD_STYLES: { id: BeardStyle; label: string }[] = [
  { id: 'nenhuma', label: 'Sem barba' },
  { id: 'porfazer', label: 'Por fazer' },
  { id: 'bigode', label: 'Bigode' },
  { id: 'cavanhaque', label: 'Cavanhaque' },
  { id: 'ancora', label: 'Âncora' },
  { id: 'curta', label: 'Curta' },
  { id: 'cheia', label: 'Cheia' },
  { id: 'lenhador', label: 'Lenhador' },
];

export type BuildType = 'esguio' | 'atletico' | 'forte';
export const BUILD_TYPES: { id: BuildType; label: string; hint: string }[] = [
  { id: 'esguio', label: 'Esguio', hint: 'Mais velocidade, menos força.' },
  { id: 'atletico', label: 'Atlético', hint: 'Equilibrado, sem ponto fraco.' },
  { id: 'forte', label: 'Forte', hint: 'Mais força, menos aceleração.' },
];

export type SleeveStyle = 'curta' | 'longa' | 'cavada';
export const SLEEVE_STYLES: { id: SleeveStyle; label: string }[] = [
  { id: 'curta', label: 'Curta' },
  { id: 'longa', label: 'Longa' },
  { id: 'cavada', label: 'Cavada' },
];

export type BootModel = 'baixa' | 'canoalto' | 'classica';
export const BOOT_MODELS: { id: BootModel; label: string }[] = [
  { id: 'baixa', label: 'Baixa' },
  { id: 'canoalto', label: 'Cano alto' },
  { id: 'classica', label: 'Clássica' },
];

export const BOOT_COLORS = [
  { id: 'canario', label: 'Canário', main: '#ffcf24', accent: '#1b1c20' },
  { id: 'carvao', label: 'Carvão', main: '#22242a', accent: '#f3f1ea' },
  { id: 'gelo', label: 'Gelo', main: '#f3f1ea', accent: '#2456d6' },
  { id: 'brasa', label: 'Brasa', main: '#e5482d', accent: '#ffcf24' },
  { id: 'limao', label: 'Limão', main: '#b9e02c', accent: '#1b1c20' },
  { id: 'anil', label: 'Anil', main: '#2456d6', accent: '#9fe3f5' },
  { id: 'chiclete', label: 'Chiclete', main: '#ef5fa7', accent: '#f3f1ea' },
  { id: 'ouro', label: 'Ouro velho', main: '#b98a2f', accent: '#2a1d0e' },
] as const;

export type AccessoryId =
  | 'faixa' | 'munhequeira' | 'luvas' | 'bracadeira' | 'oculos' | 'mascara' | 'bandagem' | 'brinco' | 'tatuagem' | 'meiabaixa';
export const ACCESSORIES: { id: AccessoryId; label: string }[] = [
  { id: 'faixa', label: 'Faixa de cabeça' },
  { id: 'munhequeira', label: 'Munhequeiras' },
  { id: 'luvas', label: 'Luvas de frio' },
  { id: 'bracadeira', label: 'Braçadeira' },
  { id: 'oculos', label: 'Óculos esportivos' },
  { id: 'mascara', label: 'Máscara protetora' },
  { id: 'bandagem', label: 'Bandagem no joelho' },
  { id: 'brinco', label: 'Brinco' },
  { id: 'tatuagem', label: 'Tatuagem no braço' },
  { id: 'meiabaixa', label: 'Meião arriado' },
];

export type CelebrationId = 'punho' | 'aviao' | 'joelhos' | 'danca' | 'mortal' | 'estatua';
export const CELEBRATIONS: { id: CelebrationId; label: string }[] = [
  { id: 'punho', label: 'Soco no ar' },
  { id: 'aviao', label: 'Aviãozinho' },
  { id: 'joelhos', label: 'De joelhos' },
  { id: 'danca', label: 'Dancinha' },
  { id: 'mortal', label: 'Mortal' },
  { id: 'estatua', label: 'Braços cruzados' },
];

export interface Appearance {
  skin: number;
  face: FaceShape;
  hair: HairStyleId;
  hairColor: number;
  eyes: EyeShape;
  eyeColor: number;
  brows: BrowStyle;
  beard: BeardStyle;
  /** Altura em centímetros. */
  height: number;
  /** Peso em quilos. */
  weight: number;
  build: BuildType;
}

/** O que o jogador escolhe e leva para qualquer clube. */
export interface Gear {
  sleeves: SleeveStyle;
  bootModel: BootModel;
  bootColor: number;
  accessories: AccessoryId[];
  celebration: CelebrationId;
}

export const HEIGHT_RANGE: [number, number] = [162, 200];
export const WEIGHT_RANGE: [number, number] = [55, 100];

/** Paleta das peças de treino livres (camisa, shorts e meias da peneira). */
export const CLOTH_COLORS = [
  '#f3f1ea', '#ffcf24', '#f0822d', '#e5482d', '#a3182f', '#7a2f8a', '#2456d6', '#3fa3e0', '#12a594', '#1f9d4d', '#14563a', '#6b7280', '#1b1c20',
] as const;

export const DEFAULT_APPEARANCE: Appearance = {
  skin: 5,
  face: 'oval',
  hair: 'degrade',
  hairColor: 0,
  eyes: 'padrao',
  eyeColor: 0,
  brows: 'reta',
  beard: 'nenhuma',
  height: 178,
  weight: 72,
  build: 'atletico',
};

export const DEFAULT_GEAR: Gear = {
  sleeves: 'curta',
  bootModel: 'baixa',
  bootColor: 0,
  accessories: [],
  celebration: 'punho',
};

export const DEFAULT_TRAINING_KIT: Kit = {
  shirt: '#ffcf24',
  shirt2: '#1f9d4d',
  pattern: 'mangas',
  sleeves: '#1f9d4d',
  shorts: '#2456d6',
  socks: '#f3f1ea',
  number: '#14563a',
};

const COMMON_HAIR: HairStyleId[] = [
  'degrade', 'degrade', 'militar', 'militar', 'raspado', 'social', 'topete', 'cacheado', 'cacheado', 'franja',
  'careca', 'blackpower', 'dreads', 'nago', 'moicano', 'coque', 'longo', 'mullet',
];

/** Aparência aleatória plausível para elencos e para o botão "sortear". */
export function randomAppearance(rng: Rng, wild = false): Appearance {
  const height = Math.round(rng.range(168, 194));
  const naturalHair = rng.weighted([0, 0, 1, 1, 2, 3, 4, 5, 6, 7], (i) => (i === 0 ? 5 : i < 3 ? 3 : 1));
  return {
    skin: rng.int(0, SKIN_TONES.length - 1),
    face: rng.pick(FACE_SHAPES).id,
    hair: rng.pick(COMMON_HAIR),
    hairColor: wild ? rng.int(0, HAIR_COLORS.length - 1) : naturalHair,
    eyes: rng.pick(EYE_SHAPES).id,
    eyeColor: rng.chance(0.75) ? rng.int(0, 1) : rng.int(2, EYE_COLORS.length - 1),
    brows: rng.pick(BROW_STYLES).id,
    beard: rng.chance(0.45) ? 'nenhuma' : rng.pick(BEARD_STYLES).id,
    height,
    weight: Math.round((height / 100) ** 2 * rng.range(20.8, 25.6)),
    build: rng.pick(BUILD_TYPES).id,
  };
}

export function randomGear(rng: Rng): Gear {
  return {
    sleeves: rng.chance(0.72) ? 'curta' : 'longa',
    bootModel: rng.pick(BOOT_MODELS).id,
    bootColor: rng.int(0, BOOT_COLORS.length - 1),
    accessories: rng.chance(0.25) ? [rng.pick(ACCESSORIES.filter((a) => a.id !== 'bracadeira' && a.id !== 'mascara')).id] : [],
    celebration: rng.pick(CELEBRATIONS).id,
  };
}
