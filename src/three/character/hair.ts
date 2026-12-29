/**
 * Penteados em voxel. Cada estilo descreve volumes por funções simples:
 * altura no topo, quanto desce nas laterais, na nuca e na testa.
 * Para criar um penteado novo, adicione uma entrada em HAIR_SHAPES.
 */
import { Rng } from '../../core/rng';
import type { HairStyleId } from '../../data/appearance';
import { tint } from '../voxel/MeshBuilder';

/** Cabeça de referência: x ±4, y 0 a 8,2, z ±3,8 (frente em +z). */
export const HEAD_H = 8.2;
export const HEAD_HW = 4;
export const HEAD_HD = 3.8;

export type HairBox = (
  x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, tone?: number,
) => void;

/** Pintura no couro cabeludo, desenhada direto na textura da cabeça. */
export type ScalpPaint = 'nada' | 'sombra' | 'cheio' | 'degrade';

export interface HairShape {
  scalp: ScalpPaint;
  /** Volume no topo, em unidades, para cada coluna (x, z). */
  top?: (x: number, z: number, r: Rng) => number;
  /** Quanto o cabelo desce na lateral em cada fatia z. */
  side?: (z: number, r: Rng) => number;
  back?: (x: number, r: Rng) => number;
  fringe?: (x: number, r: Rng) => number;
  thick?: number;
  extra?: (box: HairBox, r: Rng) => void;
}

/** Mantém a orelha à mostra nos cortes curtos. */
const aroundEar = (z: number, front: number, behind: number) => (z > -1.4 ? front : behind);

export const HAIR_SHAPES: Record<HairStyleId, HairShape> = {
  careca: { scalp: 'nada' },
  raspado: { scalp: 'sombra' },
  militar: {
    scalp: 'cheio',
    top: () => 0.55,
    side: (z) => aroundEar(z, 2.8, 4.4),
    back: () => 5,
    thick: 0.28,
  },
  social: {
    scalp: 'cheio',
    top: (x, z, r) => (x < -1.6 && x > -2.6 ? 0.5 : x >= -1.6 ? 1.35 + z * 0.08 + r.range(0, 0.2) : 0.9),
    side: (z) => aroundEar(z, 3, 4.8),
    back: () => 5.4,
    fringe: (x) => (x > -1.6 ? 1 + (x + 1.6) * 0.16 : 0.5),
    thick: 0.45,
  },
  topete: {
    scalp: 'cheio',
    top: (x, z, r) => 0.7 + 2.3 * Math.max(0, (z + 4) / 8) ** 2 * (1 - Math.abs(x) * 0.07) + r.range(0, 0.25),
    side: (z) => aroundEar(z, 2.8, 4.4),
    back: () => 5,
    fringe: () => 0.35,
    thick: 0.3,
    extra: (box) => box(-3, 9, 3.8, 3, 10.7, 4.5, 1),
  },
  moicano: {
    scalp: 'sombra',
    top: (x, z, r) => (Math.abs(x) < 1.1 ? 2.3 - Math.abs(z) * 0.12 + r.range(0, 0.35) : 0),
    extra: (box) => {
      box(-1, 4.6, -4.5, 1, 9.4, -3.8, 1);
      box(-1, 7.6, 3.8, 1, 9.8, 4.4, 2);
    },
  },
  franja: {
    scalp: 'cheio',
    top: (x, z, r) => 1.1 + r.range(0, 0.3) - Math.abs(x) * 0.05 + z * 0.02,
    side: (z) => aroundEar(z, 3.8, 5.4),
    back: () => 6,
    fringe: (x, r) => 2.2 + (Math.round(x) % 2 === 0 ? 0.5 : 0) + r.range(-0.1, 0.1),
    thick: 0.6,
  },
  cacheado: {
    scalp: 'cheio',
    top: (_x, _z, r) => r.range(1.1, 2.5),
    side: (z, r) => aroundEar(z, 3.1, 4.9) + r.range(-0.4, 0.6),
    back: (_x, r) => 5.4 + r.range(-0.6, 0.6),
    fringe: (_x, r) => r.range(0.5, 1.7),
    thick: 0.95,
    extra: (box, r) => {
      for (let i = 0; i < 16; i++) {
        const a = r.range(0, Math.PI * 2);
        const x = Math.cos(a) * 3.9;
        const z = Math.sin(a) * 3.7;
        const y = r.range(8, 9.4);
        box(x - 0.75, y, z - 0.75, x + 0.75, y + 1.4, z + 0.75, r.int(0, 2));
      }
    },
  },
  blackpower: {
    scalp: 'cheio',
    extra: (box, r) => {
      // Elipsoide de cubos ao redor da cabeça, com o rosto livre.
      for (let i = -7; i < 7; i++) {
        for (let j = 2; j < 14; j++) {
          for (let k = -7; k < 6; k++) {
            const x = i + 0.5;
            const y = j + 0.5;
            const z = k + 0.5;
            const e = (x / 6.5) ** 2 + ((y - 7.2) / 5.7) ** 2 + ((z + 0.7) / 6) ** 2;
            if (e > 1) continue;
            const insideHead = Math.abs(x) < 3.6 && y < 7.8 && Math.abs(z) < 3.4;
            const face = z > 2 && y < 7.2;
            const ear = Math.abs(x) > 3.6 && y < 5 && z > -1.6;
            if (insideHead || face || ear) continue;
            // Só a casca externa precisa existir.
            const inner = (Math.abs(x) + 1) / 6.5;
            const deep = inner ** 2 + ((Math.abs(y - 7.2) + 1) / 5.7) ** 2 + ((Math.abs(z + 0.7) + 1) / 6) ** 2;
            if (deep < 0.82) continue;
            box(i, j, k, i + 1, j + 1, k + 1, r.int(0, 2));
          }
        }
      }
    },
  },
  dreads: {
    scalp: 'cheio',
    top: (x, _z, r) => 0.9 + (Math.round(x) % 2 === 0 ? 0.45 : 0) + r.range(0, 0.25),
    fringe: () => 0.4,
    thick: 0.5,
    extra: (box, r) => {
      for (let i = -4; i < 4; i++) {
        const len = r.range(7.2, 9.8);
        box(i + 0.08, 8.6 - len, -4.7, i + 0.92, 8.8, -3.8, r.int(0, 2));
      }
      for (const s of [-1, 1]) {
        for (let k = -4; k < 1; k++) {
          const len = r.range(5.4, 8.2) - Math.max(0, k + 1) * 1.2;
          const xa = s * 4;
          const xb = s * 4.85;
          box(Math.min(xa, xb), 8.6 - len, k + 0.08, Math.max(xa, xb), 8.7, k + 0.92, r.int(0, 2));
        }
      }
    },
  },
  nago: {
    scalp: 'sombra',
    extra: (box) => {
      for (let i = 0; i < 5; i++) {
        const x = -3.5 + i * 1.6;
        box(x, 8.2, -3.8, x + 0.8, 8.85, 3.7, i % 2 ? 1 : 2);
        box(x, 7.4, 3.8, x + 0.8, 8.85, 4.1, i % 2 ? 1 : 2);
        box(x, 1.4, -4.5, x + 0.8, 8.85, -3.8, i % 2 ? 1 : 2);
        box(x + 0.05, 0.7, -4.6, x + 0.75, 1.4, -3.9, 2);
      }
    },
  },
  coque: {
    scalp: 'degrade',
    top: (x, z) => 0.6 + (Math.round(z) % 2 === 0 ? 0.15 : 0) - Math.abs(x) * 0.03,
    fringe: () => 0.3,
    extra: (box) => {
      box(-1.4, 8.7, -3.4, 1.4, 11.3, -0.8, 1);
      box(-1, 8.4, -3.1, 1, 8.9, -1.1, 0);
    },
  },
  rabo: {
    scalp: 'cheio',
    top: () => 0.8,
    side: (z) => aroundEar(z, 3, 5),
    back: () => 5.2,
    fringe: () => 0.5,
    thick: 0.35,
    extra: (box) => {
      box(-1.1, 5.4, -5.4, 1.1, 7.6, -4, 2);
      box(-0.9, 0.2, -6.1, 0.9, 6.4, -4.7, 1);
      box(-0.6, -1.4, -5.9, 0.6, 0.2, -4.9, 0);
    },
  },
  longo: {
    scalp: 'cheio',
    top: (x) => (Math.abs(x) < 0.6 ? 0.8 : 1.2),
    side: (z, r) => (z > 1.6 ? 7.2 : 9.2) + r.range(0, 0.7),
    back: (_x, r) => 10.4 + r.range(0, 0.9),
    fringe: (x) => (Math.abs(x) > 2.4 ? 2.6 : 0.7),
    thick: 0.75,
  },
  degrade: {
    scalp: 'degrade',
    top: (_x, z, r) => 1.25 + z * 0.06 + r.range(0, 0.4),
    side: () => 1.1,
    back: () => 1.6,
    fringe: () => 0.55,
    thick: 0.2,
  },
  mullet: {
    scalp: 'cheio',
    top: (_x, z, r) => 1.1 + Math.max(0, z) * 0.12 + r.range(0, 0.3),
    side: (z) => (z > -1.4 ? 2.8 : 7.4),
    back: (_x, r) => 9 + r.range(0, 1),
    fringe: (_x, r) => 1.1 + r.range(0, 0.7),
    thick: 0.5,
  },
};

/** Gera as caixas de um penteado, com três tons da mesma cor. */
export function buildHair(
  style: HairStyleId,
  color: string,
  emit: (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: string) => void,
) {
  const shape = HAIR_SHAPES[style];
  const rng = new Rng(`cabelo-${style}`);
  const tones = [tint(color, -0.14), color, tint(color, 0.1)];
  const box: HairBox = (x0, y0, z0, x1, y1, z1, tone = 1) => emit(x0, y0, z0, x1, y1, z1, tones[tone]);
  const thick = shape.thick ?? 0.4;
  const zs = HEAD_HD / 4;
  const topAt = (x: number, z: number) => (shape.top ? Math.max(0, shape.top(x, z, new Rng(`${style}:${x}:${z}`))) : 0);

  if (shape.top) {
    for (let i = -4; i < 4; i++) {
      for (let k = -4; k < 4; k++) {
        const h = topAt(i + 0.5, k + 0.5);
        if (h > 0.05) box(i, HEAD_H, k * zs, i + 1, HEAD_H + h, (k + 1) * zs, (i + k + 8) % 3);
      }
    }
  }
  if (shape.side) {
    for (const s of [-1, 1]) {
      for (let k = -4; k < 4; k++) {
        const drop = shape.side(k + 0.5, rng);
        const cap = topAt(s * 3.5, k + 0.5) * 0.85;
        const xa = s * HEAD_HW;
        const xb = s * (HEAD_HW + thick);
        box(Math.min(xa, xb), HEAD_H - drop, k * zs, Math.max(xa, xb), HEAD_H + cap, (k + 1) * zs, (k + 6) % 3);
      }
    }
  }
  if (shape.back) {
    for (let i = -4; i < 4; i++) {
      const drop = shape.back(i + 0.5, rng);
      const cap = topAt(i + 0.5, -3.5) * 0.85;
      box(i, HEAD_H - drop, -HEAD_HD - thick, i + 1, HEAD_H + cap, -HEAD_HD, (i + 6) % 3);
    }
  }
  if (shape.fringe) {
    for (let i = -4; i < 4; i++) {
      const drop = shape.fringe(i + 0.5, rng);
      const cap = topAt(i + 0.5, 3.5) * 0.9;
      box(i, HEAD_H - drop, HEAD_HD, i + 1, HEAD_H + cap, HEAD_HD + Math.min(0.6, thick), (i + 5) % 3);
    }
  }
  shape.extra?.(box, rng);
}
