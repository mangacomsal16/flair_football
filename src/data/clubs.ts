/**
 * Os 20 clubes da Série A de 2026, em versão original do jogo.
 *
 * Nomes, escudos, uniformes e estádios são criações próprias, inspiradas em bairros,
 * paisagens e cores de cada cidade. O jogador pode renomeá-los em Opções > Editar clubes.
 */
export type KitPattern = 'lisa' | 'listras' | 'faixas' | 'diagonal' | 'peito' | 'metades' | 'mangas';

export interface Kit {
  shirt: string;
  shirt2: string;
  pattern: KitPattern;
  sleeves: string;
  shorts: string;
  socks: string;
  number: string;
}

export type CrestShape = 'escudo' | 'circulo' | 'losango' | 'flamula' | 'hexagono';
export type CrestField = 'liso' | 'listras' | 'faixa' | 'diagonal' | 'metades' | 'topo';
export type CrestSymbol =
  | 'pedra' | 'ave' | 'rocha' | 'colinas' | 'onda' | 'laranja' | 'farol' | 'cometa' | 'serra' | 'planeta'
  | 'cuia' | 'poente' | 'vento' | 'araucaria' | 'vela' | 'torre' | 'girassol' | 'coroa' | 'bussola' | 'remos';

export type StadiumStyle = 'colosso' | 'arena' | 'classico' | 'caldeirao' | 'acanhado';
export type StadiumSetting = 'rio' | 'metropole' | 'litoral' | 'serra' | 'pampa' | 'interior' | 'amazonia';

export interface Club {
  id: string;
  name: string;
  full: string;
  short: string;
  nickname: string;
  city: string;
  uf: string;
  /** Cor principal, secundária e de detalhe da identidade do clube. */
  colors: [string, string, string];
  crest: { shape: CrestShape; field: CrestField; symbol: CrestSymbol };
  home: Kit;
  away: Kit;
  stadium: { name: string; capacity: number; style: StadiumStyle; setting: StadiumSetting };
  /** Qualidade geral do elenco (0-100) no início da carreira. */
  strength: number;
  /** Peso do clube no cenário nacional (0-100). */
  reputation: number;
  rivals: string[];
}

const kit = (
  shirt: string,
  shirt2: string,
  pattern: KitPattern,
  sleeves: string,
  shorts: string,
  socks: string,
  number: string,
): Kit => ({ shirt, shirt2, pattern, sleeves, shorts, socks, number });

const WHITE = '#f3f1ea';
const BLACK = '#1b1c20';

export const CLUBS: Club[] = [
  {
    id: 'gavea', name: 'Gávea', full: 'Clube Gávea do Rio', short: 'GAV', nickname: 'Povo da Pedra', city: 'Rio de Janeiro', uf: 'RJ',
    colors: ['#c4172c', BLACK, WHITE],
    crest: { shape: 'escudo', field: 'faixa', symbol: 'pedra' },
    home: kit('#c4172c', BLACK, 'faixas', '#c4172c', WHITE, BLACK, WHITE),
    away: kit(WHITE, '#c4172c', 'peito', WHITE, '#c4172c', WHITE, BLACK),
    stadium: { name: 'Arena Guanabara', capacity: 78000, style: 'colosso', setting: 'rio' },
    strength: 90, reputation: 96, rivals: ['laranjeiras', 'colina', 'estrela'],
  },
  {
    id: 'perdizes', name: 'Perdizes', full: 'Sociedade Perdizes', short: 'PER', nickname: 'Bando Verde', city: 'São Paulo', uf: 'SP',
    colors: ['#0f6b3c', WHITE, '#d9c46a'],
    crest: { shape: 'circulo', field: 'liso', symbol: 'ave' },
    home: kit('#0f6b3c', '#0b5430', 'mangas', '#0b5430', WHITE, '#0f6b3c', WHITE),
    away: kit(WHITE, '#0f6b3c', 'peito', WHITE, '#0f6b3c', WHITE, '#0f6b3c'),
    stadium: { name: 'Arena Pompeia', capacity: 43000, style: 'arena', setting: 'metropole' },
    strength: 89, reputation: 95, rivals: ['itaquera', 'morumbi', 'praiana'],
  },
  {
    id: 'constelacao', name: 'Constelação', full: 'Constelação de Minas', short: 'CON', nickname: 'Órbita Azul', city: 'Belo Horizonte', uf: 'MG',
    colors: ['#1c46b0', WHITE, '#9cc4f5'],
    crest: { shape: 'circulo', field: 'liso', symbol: 'planeta' },
    home: kit('#1c46b0', '#17398f', 'lisa', '#1c46b0', WHITE, '#1c46b0', WHITE),
    away: kit(WHITE, '#1c46b0', 'mangas', '#1c46b0', '#1c46b0', WHITE, '#1c46b0'),
    stadium: { name: 'Estádio da Pampulha', capacity: 62000, style: 'colosso', setting: 'serra' },
    strength: 85, reputation: 87, rivals: ['gerais'],
  },
  {
    id: 'estrela', name: 'Estrela Carioca', full: 'Estrela Carioca FR', short: 'EST', nickname: 'Cometas', city: 'Rio de Janeiro', uf: 'RJ',
    colors: [BLACK, WHITE, '#b9bec7'],
    crest: { shape: 'escudo', field: 'liso', symbol: 'cometa' },
    home: kit(BLACK, WHITE, 'listras', BLACK, BLACK, '#8d929c', '#f2c230'),
    away: kit('#8d929c', BLACK, 'peito', '#8d929c', BLACK, '#8d929c', BLACK),
    stadium: { name: 'Arena do Engenho', capacity: 45000, style: 'arena', setting: 'rio' },
    strength: 82, reputation: 85, rivals: ['gavea', 'laranjeiras', 'colina'],
  },
  {
    id: 'laranjeiras', name: 'Laranjeiras', full: 'Laranjeiras FC', short: 'LAR', nickname: 'Pomar', city: 'Rio de Janeiro', uf: 'RJ',
    colors: ['#7d1538', '#1c6b45', WHITE],
    crest: { shape: 'escudo', field: 'listras', symbol: 'laranja' },
    home: kit('#7d1538', '#1c6b45', 'listras', '#7d1538', WHITE, WHITE, WHITE),
    away: kit(WHITE, '#7d1538', 'peito', WHITE, '#7d1538', WHITE, '#1c6b45'),
    stadium: { name: 'Arena Guanabara', capacity: 78000, style: 'colosso', setting: 'rio' },
    strength: 82, reputation: 84, rivals: ['gavea', 'colina', 'estrela'],
  },
  {
    id: 'baia', name: 'Baía', full: 'Esporte Clube Baía', short: 'BAI', nickname: 'Velas ao Vento', city: 'Salvador', uf: 'BA',
    colors: ['#1a5fc0', '#d02f35', WHITE],
    crest: { shape: 'flamula', field: 'metades', symbol: 'vela' },
    home: kit(WHITE, '#1a5fc0', 'mangas', '#1a5fc0', '#1a5fc0', '#d02f35', '#d02f35'),
    away: kit('#1a5fc0', '#d02f35', 'listras', '#1a5fc0', WHITE, '#1a5fc0', WHITE),
    stadium: { name: 'Arena do Dique', capacity: 48000, style: 'arena', setting: 'litoral' },
    strength: 82, reputation: 80, rivals: ['barra'],
  },
  {
    id: 'itaquera', name: 'Itaquera', full: 'Itaquera SC', short: 'ITA', nickname: 'Pedra Dura', city: 'São Paulo', uf: 'SP',
    colors: ['#24262c', WHITE, '#c8322f'],
    crest: { shape: 'hexagono', field: 'liso', symbol: 'rocha' },
    home: kit(WHITE, '#24262c', 'lisa', WHITE, '#24262c', WHITE, '#24262c'),
    away: kit('#24262c', '#3a3d46', 'faixas', '#24262c', WHITE, '#24262c', WHITE),
    stadium: { name: 'Arena Leste', capacity: 48000, style: 'arena', setting: 'metropole' },
    strength: 80, reputation: 93, rivals: ['perdizes', 'morumbi', 'praiana'],
  },
  {
    id: 'gerais', name: 'Gerais', full: 'Atlético das Gerais', short: 'GER', nickname: 'Voz da Serra', city: 'Belo Horizonte', uf: 'MG',
    colors: [BLACK, WHITE, '#d7a93a'],
    crest: { shape: 'escudo', field: 'topo', symbol: 'serra' },
    home: kit(WHITE, BLACK, 'listras', BLACK, BLACK, WHITE, '#d7a93a'),
    away: kit(WHITE, '#c9ccd2', 'peito', WHITE, WHITE, WHITE, BLACK),
    stadium: { name: 'Arena das Gerais', capacity: 46000, style: 'arena', setting: 'serra' },
    strength: 80, reputation: 86, rivals: ['constelacao'],
  },
  {
    id: 'morumbi', name: 'Morumbi', full: 'Morumbi FC', short: 'MOR', nickname: 'Três Colinas', city: 'São Paulo', uf: 'SP',
    colors: ['#d1242f', BLACK, WHITE],
    crest: { shape: 'flamula', field: 'topo', symbol: 'colinas' },
    home: kit(WHITE, '#d1242f', 'peito', WHITE, WHITE, WHITE, BLACK),
    away: kit('#d1242f', BLACK, 'listras', '#d1242f', BLACK, '#d1242f', WHITE),
    stadium: { name: 'Estádio Jardim Leonor', capacity: 66000, style: 'classico', setting: 'metropole' },
    strength: 79, reputation: 90, rivals: ['itaquera', 'perdizes', 'praiana'],
  },
  {
    id: 'guaiba', name: 'Guaíba', full: 'Sport Clube Guaíba', short: 'GUA', nickname: 'Poente Rubro', city: 'Porto Alegre', uf: 'RS',
    colors: ['#cf1f2c', WHITE, '#f0a13a'],
    crest: { shape: 'circulo', field: 'topo', symbol: 'poente' },
    home: kit('#cf1f2c', '#b01823', 'lisa', '#cf1f2c', WHITE, '#cf1f2c', WHITE),
    away: kit(WHITE, '#cf1f2c', 'mangas', '#cf1f2c', '#cf1f2c', WHITE, '#cf1f2c'),
    stadium: { name: 'Gigante do Guaíba', capacity: 50000, style: 'arena', setting: 'pampa' },
    strength: 78, reputation: 85, rivals: ['pampa'],
  },
  {
    id: 'pampa', name: 'Pampa', full: 'Grêmio do Pampa', short: 'PAM', nickname: 'Vento Minuano', city: 'Porto Alegre', uf: 'RS',
    colors: ['#3f9fd8', BLACK, WHITE],
    crest: { shape: 'circulo', field: 'faixa', symbol: 'cuia' },
    home: kit('#3f9fd8', BLACK, 'listras', '#3f9fd8', BLACK, WHITE, WHITE),
    away: kit(WHITE, '#3f9fd8', 'faixas', WHITE, '#3f9fd8', '#3f9fd8', BLACK),
    stadium: { name: 'Arena Humaitá', capacity: 55000, style: 'arena', setting: 'pampa' },
    strength: 78, reputation: 86, rivals: ['guaiba'],
  },
  {
    id: 'colina', name: 'Colina', full: 'Regatas da Colina', short: 'COL', nickname: 'Marujos', city: 'Rio de Janeiro', uf: 'RJ',
    colors: [BLACK, WHITE, '#c5303a'],
    crest: { shape: 'escudo', field: 'diagonal', symbol: 'torre' },
    home: kit(BLACK, WHITE, 'diagonal', BLACK, BLACK, BLACK, WHITE),
    away: kit(WHITE, BLACK, 'diagonal', WHITE, WHITE, WHITE, BLACK),
    stadium: { name: 'Estádio da Colina', capacity: 22000, style: 'caldeirao', setting: 'rio' },
    strength: 77, reputation: 84, rivals: ['gavea', 'laranjeiras', 'estrela'],
  },
  {
    id: 'praiana', name: 'Vila Praiana', full: 'Vila Praiana FC', short: 'PRA', nickname: 'Maré Alta', city: 'Santos', uf: 'SP',
    colors: ['#f3f1ea', '#22252b', '#58b8c9'],
    crest: { shape: 'escudo', field: 'diagonal', symbol: 'onda' },
    home: kit(WHITE, '#dfe3e6', 'lisa', WHITE, WHITE, WHITE, '#22252b'),
    away: kit('#22252b', WHITE, 'listras', '#22252b', '#22252b', '#22252b', '#58b8c9'),
    stadium: { name: 'Caldeirão da Vila', capacity: 16000, style: 'caldeirao', setting: 'litoral' },
    strength: 77, reputation: 85, rivals: ['itaquera', 'perdizes', 'morumbi'],
  },
  {
    id: 'braganca', name: 'Bragança', full: 'Bragança Paulista AC', short: 'BRA', nickname: 'Corte Real', city: 'Bragança Paulista', uf: 'SP',
    colors: ['#f3f1ea', '#c62839', '#1f2a4d'],
    crest: { shape: 'hexagono', field: 'faixa', symbol: 'coroa' },
    home: kit(WHITE, '#c62839', 'metades', '#c62839', WHITE, WHITE, '#1f2a4d'),
    away: kit('#1f2a4d', '#c62839', 'peito', '#1f2a4d', '#1f2a4d', '#1f2a4d', WHITE),
    stadium: { name: 'Estádio Serra Paulista', capacity: 15000, style: 'acanhado', setting: 'interior' },
    strength: 76, reputation: 70, rivals: ['girassol'],
  },
  {
    id: 'ventania', name: 'Ventania', full: 'Clube Ventania', short: 'VEN', nickname: 'Redemoinho', city: 'Curitiba', uf: 'PR',
    colors: ['#c8202f', '#17181c', WHITE],
    crest: { shape: 'losango', field: 'liso', symbol: 'vento' },
    home: kit('#c8202f', '#17181c', 'metades', '#17181c', '#17181c', '#17181c', WHITE),
    away: kit(WHITE, '#17181c', 'faixas', WHITE, WHITE, WHITE, '#c8202f'),
    stadium: { name: 'Arena da Ventania', capacity: 42000, style: 'arena', setting: 'metropole' },
    strength: 75, reputation: 76, rivals: ['gloria'],
  },
  {
    id: 'girassol', name: 'Girassol', full: 'Girassol FC', short: 'GIR', nickname: 'Sol do Interior', city: 'Mirassol', uf: 'SP',
    colors: ['#f4c21f', '#1f7a43', WHITE],
    crest: { shape: 'circulo', field: 'liso', symbol: 'girassol' },
    home: kit('#f4c21f', '#1f7a43', 'peito', '#f4c21f', '#1f7a43', '#f4c21f', '#1f7a43'),
    away: kit('#1f7a43', '#f4c21f', 'mangas', '#f4c21f', '#f4c21f', '#1f7a43', '#f4c21f'),
    stadium: { name: 'Campo do Girassol', capacity: 15000, style: 'acanhado', setting: 'interior' },
    strength: 75, reputation: 62, rivals: ['braganca'],
  },
  {
    id: 'gloria', name: 'Alto da Glória', full: 'Alto da Glória FBC', short: 'GLO', nickname: 'Pinheirais', city: 'Curitiba', uf: 'PR',
    colors: ['#157347', WHITE, '#8b5a2b'],
    crest: { shape: 'circulo', field: 'topo', symbol: 'araucaria' },
    home: kit(WHITE, '#157347', 'faixas', WHITE, '#157347', WHITE, BLACK),
    away: kit('#157347', '#105c38', 'listras', '#157347', WHITE, '#157347', WHITE),
    stadium: { name: 'Estádio da Glória', capacity: 40000, style: 'classico', setting: 'metropole' },
    strength: 71, reputation: 68, rivals: ['ventania'],
  },
  {
    id: 'barra', name: 'Barra', full: 'Clube da Barra', short: 'BAR', nickname: 'Guardiões do Farol', city: 'Salvador', uf: 'BA',
    colors: ['#d3202b', '#1a1a1d', '#f0c33c'],
    crest: { shape: 'escudo', field: 'topo', symbol: 'farol' },
    home: kit('#d3202b', '#1a1a1d', 'faixas', '#1a1a1d', '#1a1a1d', '#d3202b', '#f0c33c'),
    away: kit(WHITE, '#d3202b', 'diagonal', WHITE, WHITE, '#1a1a1d', '#1a1a1d'),
    stadium: { name: 'Caldeirão da Barra', capacity: 30000, style: 'caldeirao', setting: 'litoral' },
    strength: 70, reputation: 66, rivals: ['baia'],
  },
  {
    id: 'regatas', name: 'Regatas Belém', full: 'Regatas Belém do Pará', short: 'REG', nickname: 'Azulões do Norte', city: 'Belém', uf: 'PA',
    colors: ['#14295c', WHITE, '#d8b04a'],
    crest: { shape: 'flamula', field: 'liso', symbol: 'remos' },
    home: kit('#14295c', '#1d3a80', 'peito', '#14295c', '#14295c', '#14295c', WHITE),
    away: kit(WHITE, '#14295c', 'faixas', WHITE, WHITE, WHITE, '#14295c'),
    stadium: { name: 'Estádio das Mangueiras', capacity: 50000, style: 'classico', setting: 'amazonia' },
    strength: 68, reputation: 60, rivals: ['oeste'],
  },
  {
    id: 'oeste', name: 'Oeste Catarina', full: 'Associação Oeste Catarina', short: 'OES', nickname: 'Rumo Oeste', city: 'Chapecó', uf: 'SC',
    colors: ['#1d8a4b', WHITE, '#0f3d26'],
    crest: { shape: 'losango', field: 'liso', symbol: 'bussola' },
    home: kit('#1d8a4b', WHITE, 'mangas', WHITE, '#1d8a4b', '#1d8a4b', WHITE),
    away: kit(WHITE, '#1d8a4b', 'listras', WHITE, WHITE, WHITE, '#0f3d26'),
    stadium: { name: 'Arena do Oeste', capacity: 20000, style: 'acanhado', setting: 'interior' },
    strength: 66, reputation: 57, rivals: ['regatas'],
  },
];

const byId = new Map(CLUBS.map((c) => [c.id, c]));

/** Nomes escolhidos pelo jogador no editor de clubes (guardados nas configurações). */
export type ClubOverrides = Record<string, { name?: string; short?: string; stadium?: string }>;
let overrides: ClubOverrides = {};
const cache = new Map<string, Club>();

export function setClubOverrides(next: ClubOverrides) {
  overrides = next;
  cache.clear();
}

export function getClub(id: string): Club {
  const cached = cache.get(id);
  if (cached) return cached;
  const base = byId.get(id);
  if (!base) throw new Error(`Clube desconhecido: ${id}`);
  const o = overrides[id];
  const club: Club = o
    ? {
        ...base,
        name: o.name?.trim() || base.name,
        full: o.name?.trim() || base.full,
        short: (o.short?.trim() || base.short).toUpperCase(),
        stadium: { ...base.stadium, name: o.stadium?.trim() || base.stadium.name },
      }
    : base;
  cache.set(id, club);
  return club;
}

export const CLUB_IDS = CLUBS.map((c) => c.id);

/** Nível de exigência (1 a 5) para conseguir contrato. */
export function hiringLevel(reputation: number): 1 | 2 | 3 | 4 | 5 {
  if (reputation >= 90) return 5;
  if (reputation >= 84) return 4;
  if (reputation >= 74) return 3;
  if (reputation >= 64) return 2;
  return 1;
}

export const HIRING_LABEL: Record<number, string> = {
  1: 'Portas abertas',
  2: 'Acessível',
  3: 'Exigente',
  4: 'Difícil',
  5: 'Elite',
};

export const isDerby = (a: string, b: string) => byId.get(a)!.rivals.includes(b) || byId.get(b)!.rivals.includes(a);
