/** Atlas 128x128 em pixel art de cada jogador: rosto, camisa, calção, meião e tatuagem. */
import { CanvasTexture, LinearFilter, NearestFilter, SRGBColorSpace } from 'three';
import { Rng } from '../../core/rng';
import {
  EYE_COLORS, HAIR_COLORS, SKIN_TONES, type Appearance, type BeardStyle, type BrowStyle, type EyeShape, type Gear,
} from '../../data/appearance';
import type { Kit } from '../../data/clubs';
import { tint, type Rect } from '../voxel/MeshBuilder';
import { HAIR_SHAPES } from './hair';

export const ATLAS = 128;
export const WHITE_TEXEL: [number, number] = [124, 124];

export const REGION = {
  headFront: [0, 0, 16, 16],
  headRight: [16, 0, 16, 16],
  headBack: [32, 0, 16, 16],
  headLeft: [48, 0, 16, 16],
  headTop: [64, 0, 16, 16],
  torsoFront: [0, 16, 20, 22],
  torsoBack: [20, 16, 20, 22],
  torsoRight: [40, 16, 12, 22],
  torsoLeft: [52, 16, 12, 22],
  torsoTop: [64, 16, 20, 12],
  shortsFront: [0, 40, 10, 10],
  shortsSide: [10, 40, 10, 10],
  shortsNumber: [20, 40, 10, 10],
  sock: [30, 40, 8, 14],
  tattoo: [38, 40, 8, 12],
} satisfies Record<string, Rect>;

type Ctx = CanvasRenderingContext2D;

const DIGITS: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
};

export interface TextureSpec {
  appearance: Appearance;
  kit: Kit;
  gear: Gear;
  number: number;
  crest?: readonly [string, string, string];
}

/** Cabelos fantasia não pintam a barba. */
export const beardColor = (hairIndex: number) =>
  ['azul', 'rosa', 'verde', 'platinado'].includes(HAIR_COLORS[hairIndex].id) ? '#3a261c' : HAIR_COLORS[hairIndex].hex;

export function paintCharacter(spec: TextureSpec): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ATLAS, ATLAS);

  paintHead(ctx, spec);
  paintShirt(ctx, spec);
  paintShorts(ctx, spec);
  paintTattoo(ctx, spec);

  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const px = (ctx: Ctx, color: string, x: number, y: number, w = 1, h = 1) => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
};

const wash = (ctx: Ctx, color: string, alpha: number, x: number, y: number, w = 1, h = 1) => {
  ctx.globalAlpha = alpha;
  px(ctx, color, x, y, w, h);
  ctx.globalAlpha = 1;
};

/* ------------------------------ Cabeça ------------------------------ */

function paintHead(ctx: Ctx, { appearance }: TextureSpec) {
  const skin = SKIN_TONES[appearance.skin];
  const hair = HAIR_COLORS[appearance.hairColor].hex;
  const rng = new Rng(appearance.skin * 31 + 7);

  for (const key of ['headFront', 'headRight', 'headBack', 'headLeft', 'headTop'] as const) {
    const [x, y, w, h] = REGION[key];
    px(ctx, skin, x, y, w, h);
    // Variação sutil de tom para a pele não ficar chapada
    for (let i = 0; i < 26; i++) wash(ctx, rng.chance(0.5) ? '#ffffff' : '#5a2a12', 0.05, x + rng.int(0, w - 1), y + rng.int(0, h - 1));
    if (key !== 'headTop') wash(ctx, '#3a1608', 0.1, x, y + 14, w, 2);
  }

  paintScalp(ctx, appearance, hair);
  paintEyes(ctx, appearance.eyes, EYE_COLORS[appearance.eyeColor].hex, skin);
  paintBrows(ctx, appearance.brows, beardColor(appearance.hairColor));
  paintMouth(ctx, skin);
  paintBeard(ctx, appearance.beard, beardColor(appearance.hairColor));
}

function paintScalp(ctx: Ctx, appearance: Appearance, hair: string) {
  const { scalp } = HAIR_SHAPES[appearance.hair];
  if (scalp === 'nada') return;
  const base = scalp === 'cheio' ? 1 : scalp === 'sombra' ? 0.5 : 0.92;
  const [fx, fy] = REGION.headFront;
  const [rx, ry] = REGION.headRight;
  const [bx, by] = REGION.headBack;
  const [lx, ly] = REGION.headLeft;
  const [tx, ty] = REGION.headTop;

  wash(ctx, hair, base, tx, ty, 16, 16);
  // Linha do cabelo na testa, com entradas
  wash(ctx, hair, base, fx + 1, fy, 14, 1);
  wash(ctx, hair, base, fx + 3, fy + 1, 10, 1);
  wash(ctx, hair, base, fx, fy, 1, 5);
  wash(ctx, hair, base, fx + 15, fy, 1, 5);

  const fade = (row: number, limit: number) => {
    if (scalp !== 'degrade') return row < limit ? base : 0;
    return row < 2 ? base : row < limit ? base * (1 - (row - 1) / limit) : 0;
  };
  // Laterais: a frente fica à direita na face direita e à esquerda na face esquerda
  for (let col = 0; col < 16; col++) {
    const fromFront = col;
    const limit = fromFront < 2 ? 7 : fromFront < 7 ? 6 : fromFront < 10 ? 9 : 11;
    for (let row = 0; row < limit; row++) {
      const a = fade(row, limit);
      if (a <= 0) continue;
      wash(ctx, hair, a, lx + fromFront, ly + row);
      wash(ctx, hair, a, rx + 15 - fromFront, ry + row);
    }
  }
  for (let row = 0; row < 11; row++) {
    const a = fade(row, 11);
    if (a > 0) wash(ctx, hair, a, bx, by + row, 16, 1);
  }
  if (appearance.hair === 'degrade') {
    // O risco na lateral
    const skin = SKIN_TONES[appearance.skin];
    for (let i = 0; i < 6; i++) {
      px(ctx, skin, lx + 2 + i, ly + 3 - (i > 3 ? 1 : 0));
      px(ctx, skin, rx + 13 - i, ry + 3 - (i > 3 ? 1 : 0));
    }
  }
}

/** Padrões 3x3 do olho esquerdo de quem vê: L cílio, W branco, I íris, S sombra, . pele. */
const EYE_PATTERNS: Record<EyeShape, string[]> = {
  padrao: ['LLL', 'WII', 'WII'],
  grande: ['LLL', 'WII', 'WII', 'WIW'],
  puxado: ['L..', '.LL', 'WII'],
  cansado: ['...', 'LLL', 'WII', 'SSS'],
  focado: ['LL.', 'WLL', 'WII'],
};

function paintEyes(ctx: Ctx, shape: EyeShape, iris: string, skin: string) {
  const [fx, fy] = REGION.headFront;
  const lash = tint(skin, -0.66);
  const shadow = tint(skin, -0.2);
  const rows = EYE_PATTERNS[shape];
  rows.forEach((row, r) => {
    for (let c = 0; c < 3; c++) {
      const cell = row[c];
      if (cell === '.') continue;
      const color = cell === 'L' ? lash : cell === 'W' ? '#fbfaf5' : cell === 'S' ? shadow : iris;
      px(ctx, color, fx + 3 + c, fy + 7 + r);
      px(ctx, color, fx + 12 - c, fy + 7 + r);
    }
  });
  // Brilho no olhar
  const irisRow = rows.findIndex((r) => r.includes('I'));
  wash(ctx, '#ffffff', 0.6, fx + 4, fy + 7 + irisRow);
  wash(ctx, '#ffffff', 0.6, fx + 10, fy + 7 + irisRow);
}

function paintBrows(ctx: Ctx, style: BrowStyle, color: string) {
  const [fx, fy] = REGION.headFront;
  const mirror = (x: number, y: number, a = 1) => {
    wash(ctx, color, a, fx + x, fy + y);
    wash(ctx, color, a, fx + 15 - x, fy + y);
  };
  for (let i = 0; i < 4; i++) {
    const x = 2 + i;
    if (style === 'fina') mirror(x, 5, 0.6);
    else if (style === 'reta') mirror(x, 5, 0.95);
    else if (style === 'grossa') {
      mirror(x, 5, 1);
      mirror(x, 4, i === 0 ? 0.4 : 0.9);
    } else if (style === 'arqueada') mirror(x, i === 1 || i === 2 ? 4 : 5, 0.95);
    else {
      wash(ctx, color, 0.95, fx + 15 - x, fy + 5);
      if (i !== 1) wash(ctx, color, 0.95, fx + x, fy + 5);
    }
  }
}

function paintMouth(ctx: Ctx, skin: string) {
  const [fx, fy] = REGION.headFront;
  px(ctx, tint(skin, -0.5), fx + 6, fy + 12, 4, 1);
  wash(ctx, tint(skin, -0.4), 0.7, fx + 5, fy + 11);
  wash(ctx, tint(skin, -0.4), 0.7, fx + 10, fy + 11);
  wash(ctx, '#a03a3a', 0.35, fx + 6, fy + 13, 4, 1);
}

function paintBeard(ctx: Ctx, style: BeardStyle, color: string) {
  if (style === 'nenhuma') return;
  const [fx, fy] = REGION.headFront;
  const [rx, ry] = REGION.headRight;
  const [lx, ly] = REGION.headLeft;
  const moustache = (a: number) => {
    wash(ctx, color, a, fx + 5, fy + 11, 6, 1);
    wash(ctx, color, a, fx + 4, fy + 12);
    wash(ctx, color, a, fx + 11, fy + 12);
  };
  const chin = (a: number) => {
    wash(ctx, color, a, fx + 6, fy + 14, 4, 2);
    wash(ctx, color, a * 0.6, fx + 7, fy + 13, 2, 1);
  };
  const jaw = (a: number, tall: number) => {
    wash(ctx, color, a, fx, fy + 14, 16, 2);
    wash(ctx, color, a, fx, fy + 16 - tall, 2, tall - 2);
    wash(ctx, color, a, fx + 14, fy + 16 - tall, 2, tall - 2);
    wash(ctx, color, a, fx + 2, fy + 12, 2, 2);
    wash(ctx, color, a, fx + 12, fy + 12, 2, 2);
    for (let c = 0; c < 7; c++) {
      const h = c < 5 ? tall : 3;
      wash(ctx, color, a, lx + c, ly + 16 - h, 1, h);
      wash(ctx, color, a, rx + 15 - c, ry + 16 - h, 1, h);
    }
  };
  switch (style) {
    case 'porfazer':
      jaw(0.24, 6);
      moustache(0.24);
      wash(ctx, color, 0.2, fx + 4, fy + 13, 8, 1);
      break;
    case 'bigode':
      moustache(0.95);
      break;
    case 'cavanhaque':
      chin(0.95);
      break;
    case 'ancora':
      moustache(0.9);
      chin(0.95);
      wash(ctx, color, 0.9, fx, fy + 15, 16, 1);
      break;
    case 'curta':
      jaw(0.78, 7);
      moustache(0.78);
      break;
    default:
      jaw(1, 8);
      moustache(1);
      wash(ctx, color, 1, fx + 4, fy + 13, 2, 1);
      wash(ctx, color, 1, fx + 10, fy + 13, 2, 1);
  }
}

/* ------------------------------ Uniforme ------------------------------ */

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/** Cor do pixel (x, y) da camisa; x corre na largura da face indicada. */
export function shirtPixel(kit: Kit, face: 'front' | 'back' | 'side', x: number, y: number, w: number): string {
  const { shirt, shirt2, pattern } = kit;
  switch (pattern) {
    case 'listras':
      return Math.floor((face === 'side' ? x + 4 : x) / 4) % 2 === 0 ? shirt : shirt2;
    case 'faixas':
      return Math.floor((y + 1) / 4) % 2 === 0 ? shirt : shirt2;
    case 'diagonal': {
      if (face === 'side') return shirt;
      const d = (face === 'front' ? x : w - 1 - x) - (y - 1) * 0.9;
      return d > -1 && d < 5 ? shirt2 : shirt;
    }
    case 'peito':
      return y >= 6 && y <= 10 ? (y === 6 || y === 10 ? tint(shirt2, 0.12) : shirt2) : shirt;
    case 'metades': {
      const left = face === 'side' ? true : x < w / 2;
      return (face === 'back' ? !left : left) ? shirt : shirt2;
    }
    case 'mangas':
      return face === 'side' && x > 3 && x < 8 ? shirt2 : shirt;
    default:
      return x % 4 === 1 && shirt !== shirt2 ? tint(shirt, luminance(shirt) > 0.7 ? -0.05 : 0.06) : shirt;
  }
}

function drawDigits(ctx: Ctx, text: string, x: number, y: number, scale: number, color: string, outline?: string) {
  const cells: [number, number][] = [];
  [...text].forEach((ch, i) => {
    DIGITS[ch].forEach((row, r) => {
      [...row].forEach((bit, c) => {
        if (bit === '1') cells.push([x + (i * 4 + c) * scale, y + r * scale]);
      });
    });
  });
  if (outline) for (const [cx, cy] of cells) px(ctx, outline, cx - 1, cy - 1, scale + 2, scale + 2);
  for (const [cx, cy] of cells) px(ctx, color, cx, cy, scale, scale);
}

function paintShirt(ctx: Ctx, { kit, number, crest, appearance }: TextureSpec) {
  const skin = SKIN_TONES[appearance.skin];
  const faces = [
    ['torsoFront', 'front'], ['torsoBack', 'back'], ['torsoRight', 'side'], ['torsoLeft', 'side'],
  ] as const;
  for (const [key, face] of faces) {
    const [rx, ry, w, h] = REGION[key];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) px(ctx, shirtPixel(kit, face, x, y, w), rx + x, ry + y);
    }
    // Dobras do tecido e barra
    wash(ctx, '#0b0f18', 0.1, rx, ry + h - 4, w, 4);
    wash(ctx, '#0b0f18', 0.12, rx, ry + h - 1, w, 1);
    if (face !== 'side') {
      wash(ctx, '#0b0f18', 0.1, rx, ry + 9, 2, 9);
      wash(ctx, '#0b0f18', 0.1, rx + w - 2, ry + 9, 2, 9);
      wash(ctx, '#0b0f18', 0.08, rx + 4, ry + 15, 3, 1);
      wash(ctx, '#0b0f18', 0.08, rx + 12, ry + 17, 4, 1);
      wash(ctx, '#ffffff', 0.08, rx + 3, ry + 3, 14, 1);
    }
  }
  const [tx, ty, tw, th] = REGION.torsoTop;
  px(ctx, kit.pattern === 'mangas' ? kit.shirt : kit.shirt, tx, ty, tw, th);

  const [fx, fy, fw] = REGION.torsoFront;
  const collar = kit.pattern === 'lisa' ? kit.number : kit.shirt2 === kit.shirt ? kit.number : kit.shirt2;
  // Gola em V
  px(ctx, collar, fx + 6, fy, 8, 1);
  px(ctx, collar, fx + 7, fy + 1, 6, 1);
  px(ctx, collar, fx + 8, fy + 2, 4, 1);
  px(ctx, skin, fx + 7, fy, 6, 1);
  px(ctx, skin, fx + 8, fy + 1, 4, 1);

  if (crest) {
    px(ctx, crest[1], fx + 13, fy + 4, 4, 4);
    px(ctx, crest[0], fx + 14, fy + 5, 2, 2);
    px(ctx, crest[2], fx + 14, fy + 8, 2, 1);
  }

  const text = String(number);
  const light = luminance(kit.number) > 0.5;
  const outline = kit.pattern === 'lisa' || kit.pattern === 'mangas' ? undefined : light ? tint(kit.shirt, -0.45) : '#f3f1ea';
  const smallW = text.length * 4 - 1;
  drawDigits(ctx, text, fx + Math.round((fw - smallW) / 2), fy + 12, 1, kit.number, outline);

  const [bx, by, bw] = REGION.torsoBack;
  px(ctx, collar, bx + 6, by, 8, 1);
  const bigW = (text.length * 4 - 1) * 2;
  drawDigits(ctx, text, bx + Math.round((bw - bigW) / 2), by + 5, 2, kit.number, outline);
}

function paintShorts(ctx: Ctx, { kit, number }: TextureSpec) {
  const trim = luminance(kit.shorts) > 0.6 ? tint(kit.shirt, 0) : tint(kit.shorts, 0.35);
  for (const key of ['shortsFront', 'shortsSide', 'shortsNumber'] as const) {
    const [x, y, w, h] = REGION[key];
    px(ctx, kit.shorts, x, y, w, h);
    wash(ctx, '#0b0f18', 0.1, x + 2, y + 3, 1, 5);
    wash(ctx, '#0b0f18', 0.08, x + 6, y + 5, 2, 1);
    wash(ctx, '#0b0f18', 0.14, x, y + h - 1, w, 1);
  }
  const [sx, sy, , sh] = REGION.shortsSide;
  px(ctx, trim, sx + 4, sy, 2, sh);
  const [nx, ny] = REGION.shortsNumber;
  const text = String(number);
  drawDigits(ctx, text, nx + (text.length === 1 ? 4 : 2), ny + 3, 1, luminance(kit.shorts) > 0.5 ? '#22242a' : '#f3f1ea');

  const [kx, ky, kw, kh] = REGION.sock;
  px(ctx, kit.socks, kx, ky, kw, kh);
  const band = luminance(kit.socks) > 0.55 ? (luminance(kit.shirt) > 0.7 ? kit.shorts : kit.shirt) : tint(kit.socks, 0.45);
  px(ctx, band, kx, ky, kw, 2);
  px(ctx, band, kx, ky + 3, kw, 1);
  wash(ctx, '#0b0f18', 0.12, kx, ky + 10, kw, 1);
  wash(ctx, '#0b0f18', 0.08, kx, ky + 12, kw, 2);
}

function paintTattoo(ctx: Ctx, { appearance }: TextureSpec) {
  const [x, y, w, h] = REGION.tattoo;
  const skin = SKIN_TONES[appearance.skin];
  px(ctx, skin, x, y, w, h);
  const art = ['.##.#.##', '#..#.#..', '#.###..#', '.#.#.##.', '##..#..#', '..###.#.', '.#..##..', '#.##..##', '.#.##.#.', '##....#.', '..##.#..', '.#..#.##'];
  art.forEach((row, r) => [...row].forEach((c, i) => c === '#' && wash(ctx, '#1c2a36', 0.62, x + i, y + r)));
}
