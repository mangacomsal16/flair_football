export const ATTR_KEYS = [
  'velocidade',
  'aceleracao',
  'forca',
  'resistencia',
  'finalizacao',
  'cabeceio',
  'precisao',
  'posicionamento',
  'passeCurto',
  'passeLongo',
  'visao',
  'drible',
  'controle',
  'tecnica',
  'marcacao',
] as const;

export type AttrKey = (typeof ATTR_KEYS)[number];
export type Attributes = Record<AttrKey, number>;
export type AttrGroup = 'Físico' | 'Ataque' | 'Criação' | 'Bola no pé' | 'Defesa';

export interface AttrMeta {
  key: AttrKey;
  label: string;
  abbr: string;
  group: AttrGroup;
  /** O que o atributo muda dentro de campo (mostrado na tela de evolução). */
  effect: string;
}

export const ATTR_META: Record<AttrKey, AttrMeta> = {
  velocidade: { key: 'velocidade', label: 'Velocidade', abbr: 'VEL', group: 'Físico', effect: 'Corre mais rápido com e sem a bola.' },
  aceleracao: { key: 'aceleracao', label: 'Aceleração', abbr: 'ACE', group: 'Físico', effect: 'Arranca antes do marcador.' },
  forca: { key: 'forca', label: 'Força', abbr: 'FOR', group: 'Físico', effect: 'Chute mais potente e corpo firme na dividida.' },
  resistencia: { key: 'resistencia', label: 'Resistência', abbr: 'RES', group: 'Físico', effect: 'Cansa menos: a mira segue firme até o fim.' },
  finalizacao: { key: 'finalizacao', label: 'Finalização', abbr: 'FIN', group: 'Ataque', effect: 'Chutes mais certeiros e mais rápidos.' },
  cabeceio: { key: 'cabeceio', label: 'Cabeceio', abbr: 'CAB', group: 'Ataque', effect: 'Cabeçadas fortes e vitória nas bolas altas.' },
  precisao: { key: 'precisao', label: 'Precisão', abbr: 'PRE', group: 'Ataque', effect: 'Diminui o erro de todos os toques na bola.' },
  posicionamento: { key: 'posicionamento', label: 'Posicionamento', abbr: 'POS', group: 'Ataque', effect: 'Você recebe mais livre e mais perto do gol.' },
  passeCurto: { key: 'passeCurto', label: 'Passe curto', abbr: 'PAC', group: 'Criação', effect: 'Passes de até 20 metros mais exatos.' },
  passeLongo: { key: 'passeLongo', label: 'Passe longo', abbr: 'PAL', group: 'Criação', effect: 'Lançamentos e cruzamentos caem no alvo.' },
  visao: { key: 'visao', label: 'Visão de jogo', abbr: 'VIS', group: 'Criação', effect: 'Mais tempo para pensar e mais opções à vista.' },
  drible: { key: 'drible', label: 'Drible', abbr: 'DRI', group: 'Bola no pé', effect: 'Mais chance de passar pelo marcador.' },
  controle: { key: 'controle', label: 'Controle de bola', abbr: 'CON', group: 'Bola no pé', effect: 'Domínio limpo: a pressão demora a chegar.' },
  tecnica: { key: 'tecnica', label: 'Técnica', abbr: 'TEC', group: 'Bola no pé', effect: 'Curvas e cavadinhas saem como no desenho.' },
  marcacao: { key: 'marcacao', label: 'Marcação', abbr: 'MAR', group: 'Defesa', effect: 'Mais desarmes e interceptações, menos faltas.' },
};

export const ATTR_GROUPS: AttrGroup[] = ['Físico', 'Ataque', 'Criação', 'Bola no pé', 'Defesa'];

export type Position = 'CA' | 'PON' | 'MEI' | 'VOL';

export interface PositionMeta {
  key: Position;
  label: string;
  hint: string;
  weights: Partial<Attributes>;
  /** Bônus de nascença somado aos atributos iniciais. */
  bonus: Partial<Attributes>;
}

export const POSITIONS: Record<Position, PositionMeta> = {
  CA: {
    key: 'CA',
    label: 'Centroavante',
    hint: 'Vive na área. Mais finalizações, cabeçadas e pênaltis.',
    weights: { finalizacao: 5, posicionamento: 3, cabeceio: 2, precisao: 3, forca: 2, controle: 2, velocidade: 1.5, tecnica: 1.5, aceleracao: 1.5 },
    bonus: { finalizacao: 6, cabeceio: 5, forca: 4, posicionamento: 4 },
  },
  PON: {
    key: 'PON',
    label: 'Ponta',
    hint: 'Joga aberto. Mais contra-ataques, dribles e cruzamentos.',
    weights: { velocidade: 4, drible: 4, aceleracao: 3, passeLongo: 2, finalizacao: 2, controle: 2, tecnica: 2, precisao: 1.5 },
    bonus: { velocidade: 6, aceleracao: 5, drible: 5, passeLongo: 3 },
  },
  MEI: {
    key: 'MEI',
    label: 'Meia',
    hint: 'O cérebro do time. Mais enfiadas, tabelas e bolas paradas.',
    weights: { visao: 4, passeCurto: 4, tecnica: 3, passeLongo: 2.5, controle: 2.5, precisao: 2.5, drible: 1.5, finalizacao: 1.5 },
    bonus: { visao: 6, passeCurto: 6, tecnica: 4, controle: 3 },
  },
  VOL: {
    key: 'VOL',
    label: 'Volante',
    hint: 'Protege a defesa. Mais desarmes, lançamentos e saída de bola.',
    weights: { marcacao: 4.5, passeCurto: 3, resistencia: 2.5, forca: 2.5, posicionamento: 2.5, passeLongo: 2.5, visao: 2, controle: 1.5 },
    bonus: { marcacao: 9, forca: 4, resistencia: 5, passeLongo: 3 },
  },
};

/** Geral do jogador (0-100), ponderado pela posição. */
export function overall(attrs: Attributes, position: Position): number {
  const weights = POSITIONS[position].weights;
  let sum = 0;
  let total = 0;
  for (const key of ATTR_KEYS) {
    const w = weights[key] ?? 0.5;
    sum += attrs[key] * w;
    total += w;
  }
  return Math.round(sum / total);
}

export function makeAttributes(fill: number | ((key: AttrKey) => number)): Attributes {
  const out = {} as Attributes;
  for (const key of ATTR_KEYS) out[key] = typeof fill === 'number' ? fill : fill(key);
  return out;
}
