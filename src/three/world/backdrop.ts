/** Paisagens em volta dos estádios: morros, prédios, palmeiras, casinhas e mata. */
import { Rng } from '../../core/rng';
import type { StadiumSetting } from '../../data/clubs';
import { MeshBuilder, tint } from '../voxel/MeshBuilder';

const HOUSE = ['#e9a14f', '#d96b4c', '#e8d27a', '#7fb7a6', '#5f93c4', '#d98aa4', '#efe5d0', '#b8683f'];

/** Morro em degraus de blocos. */
function hill(b: MeshBuilder, cx: number, cz: number, w: number, h: number, color: string, steps = 7, sharp = 1) {
  for (let i = 0; i < steps; i++) {
    const k = 1 - (i / steps) ** sharp;
    const y0 = (h / steps) * i;
    b.box(0, cx - (w / 2) * k, y0, cz - (w / 2.6) * k, cx + (w / 2) * k, y0 + h / steps, cz + (w / 2.6) * k, tint(color, i * 0.025 - 0.05), { shade: [0.9, 1] });
  }
}

function tree(b: MeshBuilder, rng: Rng, x: number, z: number, s: number, green = '#3c7f3a') {
  const h = rng.range(2.4, 4) * s;
  b.box(0, x - 0.3 * s, 0, z - 0.3 * s, x + 0.3 * s, h, z + 0.3 * s, '#6e4a2c');
  const r = rng.range(1.6, 2.4) * s;
  b.box(0, x - r, h * 0.8, z - r, x + r, h * 0.8 + r * 1.3, z + r, tint(green, rng.range(-0.12, 0.08)));
  b.box(0, x - r * 0.65, h * 0.8 + r * 1.3, z - r * 0.65, x + r * 0.65, h * 0.8 + r * 2, z + r * 0.65, tint(green, rng.range(0, 0.14)));
}

function palm(b: MeshBuilder, rng: Rng, x: number, z: number, s: number) {
  const h = rng.range(6, 10) * s;
  const lean = rng.range(-0.8, 0.8);
  b.box(0, x - 0.25, 0, z - 0.25, x + 0.25, h, z + 0.25, '#9a7a50', { lean: [lean, 0] });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    const dx = Math.cos(a) * 3 * s;
    const dz = Math.sin(a) * 3 * s;
    b.box(0, x + lean - Math.abs(dx) - 0.3, h, z - Math.abs(dz) - 0.3, x + lean + Math.abs(dx) + 0.3, h + 0.35, z + Math.abs(dz) + 0.3, tint('#3f8f45', i * 0.05));
  }
  b.box(0, x + lean - 0.7, h + 0.2, z - 0.7, x + lean + 0.7, h + 0.9, z + 0.7, '#57a552');
}

/** Casa com laje, porta, janela e caixa-d'água azul. */
export function house(b: MeshBuilder, rng: Rng, x: number, y: number, z: number, s = 1) {
  const w = rng.range(3.4, 5.4) * s;
  const d = rng.range(3.4, 4.6) * s;
  const floors = rng.chance(0.35) ? 2 : 1;
  const color = rng.pick(HOUSE);
  const h = 3 * s;
  for (let f = 0; f < floors; f++) {
    const c = f ? rng.pick(HOUSE) : color;
    const y0 = y + f * h;
    b.box(0, x - w / 2, y0, z - d / 2, x + w / 2, y0 + h, z + d / 2, c, { shade: [0.84, 1] });
    b.box(0, x - w / 2 - 0.15, y0 + h - 0.2, z - d / 2 - 0.15, x + w / 2 + 0.15, y0 + h, z + d / 2 + 0.15, '#c9c2b4');
    b.box(0, x - w * 0.32, y0 + h * 0.4, z + d / 2, x - w * 0.08, y0 + h * 0.75, z + d / 2 + 0.06, '#37536b');
    if (f === 0) b.box(0, x + w * 0.1, y0, z + d / 2, x + w * 0.32, y0 + h * 0.68, z + d / 2 + 0.06, '#5b3a24');
    else b.box(0, x + w * 0.1, y0 + h * 0.4, z + d / 2, x + w * 0.34, y0 + h * 0.75, z + d / 2 + 0.06, '#f2d98b');
  }
  if (rng.chance(0.5)) {
    const top = y + floors * h;
    b.box(0, x - w * 0.3, top, z - d * 0.2, x - w * 0.3 + 1.1 * s, top + 1 * s, z - d * 0.2 + 1.1 * s, '#2f78c4', { taper: [1.15, 1.15] });
  }
}

/** Morro coberto de casinhas, de frente para o campo. */
export function hillside(b: MeshBuilder, rng: Rng, cx: number, cz: number, width: number, levels: number) {
  for (let l = 0; l < levels; l++) {
    const y = l * 2.9;
    const z = cz - l * 5;
    const w = width - l * 5;
    b.box(0, cx - w / 2 - 4, y - 3, z - 9, cx + w / 2 + 4, y, z + 2.6, l % 2 ? '#6f8a4a' : '#7d9550', { shade: [0.75, 0.95] });
    for (let x = -w / 2; x < w / 2; x += rng.range(4.8, 7)) {
      if (rng.chance(0.88)) house(b, rng, cx + x, y, z, rng.range(0.92, 1.12));
      else tree(b, rng, cx + x, z, 0.8);
    }
  }
}

function skyline(b: MeshBuilder, rng: Rng, night: boolean, radius: number, count: number) {
  const tones = ['#b9c0c9', '#8f9bab', '#cfc7b8', '#76869a', '#a9a59b', '#5f7186'];
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, Math.PI * 2);
    const d = radius + rng.range(0, 90);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d * 1.1;
    const w = rng.range(9, 18);
    const h = rng.range(22, 72);
    const c = rng.pick(tones);
    b.box(0, x - w / 2, 0, z - w / 2, x + w / 2, h, z + w / 2, c, { shade: [0.8, 1] });
    if (rng.chance(0.4)) b.box(0, x - w * 0.2, h, z - w * 0.2, x + w * 0.2, h + rng.range(3, 9), z + w * 0.2, tint(c, -0.1));
    // Faixas de janelas em todas as faces
    for (let y = 5; y < h - 3; y += 5.5) {
      const lit = night && rng.chance(0.62);
      b.box(0, x - w / 2 - 0.12, y, z - w / 2 - 0.12, x + w / 2 + 0.12, y + 2, z + w / 2 + 0.12, lit ? '#f7d98a' : night ? '#22304a' : '#5b7893', { shade: [1, 1] });
    }
  }
}

function ringOf(rng: Rng, count: number, r0: number, r1: number, put: (x: number, z: number) => void) {
  for (let i = 0; i < count; i++) {
    const a = rng.range(0, Math.PI * 2);
    const d = rng.range(r0, r1);
    put(Math.cos(a) * d * 0.92, Math.sin(a) * d * 1.08);
  }
}

export function buildBackdrop(b: MeshBuilder, setting: StadiumSetting, night: boolean, seed: number): string {
  const rng = new Rng(seed);
  switch (setting) {
    case 'rio':
      hill(b, -120, -250, 190, 88, '#4d7f58', 9, 1.5);
      hill(b, 40, -300, 230, 62, '#527a5c', 7, 1.2);
      // Pedra alta e arredondada à beira da baía
      hill(b, 150, -215, 70, 104, '#6f7f72', 10, 2.8);
      hill(b, 215, -240, 90, 46, '#5a7d5c', 6, 1.6);
      hill(b, -240, 40, 170, 80, '#4d7f58', 8, 1.4);
      hill(b, 250, 60, 170, 66, '#547f5b', 8, 1.4);
      hillside(b, rng, -40, -140, 90, 5);
      skyline(b, rng, night, 165, 26);
      ringOf(rng, 40, 128, 160, (x, z) => palm(b, rng, x, z, 1.1));
      return '#7b9a6b';
    case 'metropole':
      skyline(b, rng, night, 135, 96);
      ringOf(rng, 40, 118, 135, (x, z) => tree(b, rng, x, z, 1.5));
      return '#8a9086';
    case 'litoral':
      b.box(0, -420, -0.1, -420, 420, 0.05, -190, '#2f8fb0', { shade: [1, 1] });
      b.box(0, -420, -0.1, -192, 420, 0.12, -168, '#ecd9a4', { shade: [1, 1] });
      skyline(b, rng, night, 170, 18);
      hillside(b, rng, 70, -132, 80, 4);
      ringOf(rng, 90, 112, 160, (x, z) => palm(b, rng, x, z, 1.2));
      hill(b, -260, 90, 180, 50, '#5a8a5c', 6, 1.4);
      return '#a7a878';
    case 'serra':
      hill(b, 0, -290, 420, 74, '#5a7f8f', 8, 1.3);
      hill(b, -180, -230, 200, 60, '#5b8a62', 7, 1.3);
      hill(b, 190, -220, 210, 66, '#4f7f5a', 7, 1.4);
      hill(b, 270, 80, 200, 70, '#5b8a62', 8, 1.4);
      hill(b, -280, 60, 200, 64, '#4f7f5a', 7, 1.3);
      hillside(b, rng, 20, -140, 110, 4);
      skyline(b, rng, night, 160, 22);
      ringOf(rng, 60, 115, 150, (x, z) => tree(b, rng, x, z, 1.4));
      return '#87a066';
    case 'pampa':
      b.box(0, -420, -0.1, -420, 420, 0.05, -205, '#3d7fa6', { shade: [1, 1] });
      skyline(b, rng, night, 150, 40);
      // Chaminé à beira do lago
      b.box(0, 96, 0, -176, 106, 74, -166, '#a65a3c', { taper: [0.72, 0.72] });
      b.box(0, 70, 0, -186, 130, 16, -156, '#c98a63');
      ringOf(rng, 60, 115, 145, (x, z) => tree(b, rng, x, z, 1.5, '#4a7d3c'));
      return '#8ea466';
    case 'amazonia':
      ringOf(rng, 260, 108, 220, (x, z) => tree(b, rng, x, z, rng.range(2, 3.4), '#2f6d38'));
      ringOf(rng, 40, 104, 125, (x, z) => palm(b, rng, x, z, 1.3));
      b.box(0, -420, -0.1, -420, 420, 0.05, -235, '#8a6f4a', { shade: [1, 1] });
      skyline(b, rng, night, 175, 14);
      return '#5f8a4c';
    default:
      ringOf(rng, 150, 92, 190, (x, z) => tree(b, rng, x, z, rng.range(1.2, 2)));
      ringOf(rng, 40, 96, 150, (x, z) => house(b, rng, x, 0, z, 1.3));
      hill(b, 120, -280, 300, 40, '#7a9a5a', 5, 1.2);
      hill(b, -170, -270, 260, 34, '#86a45f', 5, 1.2);
      // Caixa-d'água da cidade
      b.box(0, 58, 0, -108, 60, 22, -106, '#cfd4d8');
      b.box(0, 53, 22, -113, 65, 30, -101, '#e6e9ea', { taper: [1.1, 1.1] });
      return '#8fae5f';
  }
}

export { hill, palm, tree };
