/** Corpo voxel articulado: medidas a partir do biotipo, peças por osso e acessórios. */
import { Bone, type BufferGeometry, type Texture } from 'three';
import {
  BOOT_COLORS, HAIR_COLORS, SKIN_TONES, type AccessoryId, type Appearance, type Gear,
} from '../../data/appearance';
import type { Kit } from '../../data/clubs';
import { MeshBuilder, tint, type Rect } from '../voxel/MeshBuilder';
import { buildHair, HEAD_H, HEAD_HD, HEAD_HW } from './hair';
import { ATLAS, beardColor, paintCharacter, REGION, WHITE_TEXEL } from './texture';

export const BONE = {
  hips: 0, spine: 1, head: 2,
  armL: 3, elbowL: 4, armR: 5, elbowR: 6,
  legL: 7, kneeL: 8, footL: 9,
  legR: 10, kneeR: 11, footR: 12,
} as const;
export const BONE_COUNT = 13;

/** Um modelo de 180 cm mede 34,1 unidades da sola ao topo da cabeça. */
export const UNIT = 1.8 / 34.1;
export const HIP_Y = 14.2;

export interface CharacterSpec {
  appearance: Appearance;
  kit: Kit;
  gear: Gear;
  number: number;
  crest?: readonly [string, string, string];
  /** Goleiro usa luvas grandes e manga longa. */
  keeper?: boolean;
}

export interface CharacterParts {
  geometry: BufferGeometry;
  texture: Texture;
  bones: Bone[];
  /** Metros por unidade, já com a altura do jogador. */
  scale: number;
}

interface Measures {
  torsoW: number;
  torsoD: number;
  waistW: number;
  arm: number;
  leg: number;
  shoulderX: number;
  legX: number;
  faceW: number;
  faceH: number;
  jaw: number;
}

function measure(a: Appearance): Measures {
  const bmi = a.weight / (a.height / 100) ** 2;
  const mass = Math.max(-0.7, Math.min(1.2, (bmi - 22.6) / 6));
  const k = a.build === 'esguio' ? -0.5 : a.build === 'forte' ? 0.6 : 0;
  const torsoW = 8.5 * (1 + 0.1 * k + 0.09 * mass);
  const arm = 2.35 * (1 + 0.2 * k + 0.13 * mass);
  const face = {
    quadrado: [1, 1, 0.97],
    oval: [0.97, 1.01, 0.82],
    fino: [0.89, 1.05, 0.8],
    largo: [1.09, 0.97, 0.95],
  }[a.face];
  return {
    torsoW,
    torsoD: 4.7 * (1 + 0.07 * k + 0.2 * Math.max(-0.4, mass)),
    waistW: torsoW * (0.84 + 0.12 * mass - 0.03 * k),
    arm,
    leg: 3.15 * (1 + 0.12 * k + 0.14 * mass),
    shoulderX: torsoW / 2 + arm * 0.44,
    legX: torsoW * 0.235,
    faceW: face[0],
    faceH: face[1],
    jaw: face[2],
  };
}

export function buildCharacter(spec: CharacterSpec): CharacterParts {
  const { appearance, gear } = spec;
  const m = measure(appearance);
  const mesh = new MeshBuilder(ATLAS, WHITE_TEXEL);
  const has = (id: AccessoryId) => gear.accessories.includes(id);

  buildTorso(mesh, spec, m);
  buildHead(mesh, spec, m, has);
  for (const side of [1, -1] as const) {
    buildArm(mesh, spec, m, side, has);
    buildLeg(mesh, spec, m, side, has);
  }

  return {
    geometry: mesh.build(true),
    texture: paintCharacter(spec),
    bones: buildBones(m),
    scale: UNIT * (appearance.height / 180),
  };
}

function buildBones(m: Measures): Bone[] {
  const bones = Array.from({ length: BONE_COUNT }, () => new Bone());
  const place = (i: number, parent: number, x: number, y: number, z: number) => {
    bones[i].position.set(x, y, z);
    if (parent >= 0) bones[parent].add(bones[i]);
  };
  place(BONE.hips, -1, 0, HIP_Y, 0);
  place(BONE.spine, BONE.hips, 0, 1.2, 0);
  place(BONE.head, BONE.spine, 0, 10.3, 0);
  place(BONE.armL, BONE.spine, m.shoulderX, 8.6, 0);
  place(BONE.elbowL, BONE.armL, 0, -5, 0);
  place(BONE.armR, BONE.spine, -m.shoulderX, 8.6, 0);
  place(BONE.elbowR, BONE.armR, 0, -5, 0);
  place(BONE.legL, BONE.hips, m.legX, -0.2, 0);
  place(BONE.kneeL, BONE.legL, 0, -6, 0);
  place(BONE.footL, BONE.kneeL, 0, -6.1, 0);
  place(BONE.legR, BONE.hips, -m.legX, -0.2, 0);
  place(BONE.kneeR, BONE.legR, 0, -6, 0);
  place(BONE.footR, BONE.kneeR, 0, -6.1, 0);
  return bones;
}

/** Fatia vertical de uma região do atlas, em linhas de pixel. */
const rows = (r: Rect, from: number, to: number): Rect => [r[0], r[1] + from, r[2], to - from];

function buildTorso(mesh: MeshBuilder, { kit, appearance }: CharacterSpec, m: Measures) {
  const skin = SKIN_TONES[appearance.skin];
  const { torsoW: w, torsoD: d, waistW: ww } = m;
  const top = 25.2;
  const mid = 19.6;
  const low = 14.9;

  // Quadril e barra da camisa
  mesh.box(BONE.hips, -w * 0.45, 13.1, -d * 0.47, w * 0.45, 15.4, d * 0.47, kit.shorts);
  mesh.box(BONE.spine, -ww * 0.51, 14.35, -d * 0.52, ww * 0.51, low, d * 0.52, kit.shirt, { shade: [0.74, 0.82] });

  // Abdômen abrindo até o peito
  mesh.box(BONE.spine, -ww / 2, low, -d * 0.48, ww / 2, mid, d * 0.48, kit.shirt, {
    taper: [w / ww, 1.04],
    shade: [0.8, 0.97],
    tex: {
      front: rows(REGION.torsoFront, 12, 22),
      back: rows(REGION.torsoBack, 12, 22),
      right: rows(REGION.torsoRight, 12, 22),
      left: rows(REGION.torsoLeft, 12, 22),
    },
  });
  mesh.box(BONE.spine, -w / 2, mid, -d / 2, w / 2, top, d / 2, kit.shirt, {
    taper: [0.95, 0.88],
    shade: [0.97, 1.04],
    tex: {
      front: rows(REGION.torsoFront, 0, 12),
      back: rows(REGION.torsoBack, 0, 12),
      right: rows(REGION.torsoRight, 0, 12),
      left: rows(REGION.torsoLeft, 0, 12),
      top: REGION.torsoTop,
    },
  });
  // Trapézio e pescoço
  mesh.box(BONE.spine, -2.5, top, -1.7, 2.5, top + 0.45, 1.5, kit.pattern === 'lisa' ? kit.number : kit.shirt2);
  mesh.box(BONE.spine, -1.6, top - 0.4, -1.5, 1.6, top + 1.4, 1.5, skin, { shade: [0.7, 0.78] });
}

function buildHead(mesh: MeshBuilder, spec: CharacterSpec, m: Measures, has: (id: AccessoryId) => boolean) {
  const { appearance: a } = spec;
  const skin = SKIN_TONES[a.skin];
  const Y = 25.9;
  const W = HEAD_HW * m.faceW;
  const D = HEAD_HD;
  const H = HEAD_H * m.faceH;
  const jawTop = H * 0.25;
  const B = BONE.head;

  mesh.box(B, -W, Y + jawTop, -D, W, Y + H, D, skin, {
    shade: [0.95, 1.04],
    tex: {
      front: rows(REGION.headFront, 0, 12),
      right: rows(REGION.headRight, 0, 12),
      back: rows(REGION.headBack, 0, 12),
      left: rows(REGION.headLeft, 0, 12),
      top: REGION.headTop,
    },
  });
  mesh.box(B, -W * m.jaw, Y, -D * 0.92, W * m.jaw, Y + jawTop, D * 0.97, skin, {
    taper: [1 / m.jaw, 1.05],
    shade: [0.84, 0.95],
    tex: {
      front: rows(REGION.headFront, 12, 16),
      right: rows(REGION.headRight, 12, 16),
      back: rows(REGION.headBack, 12, 16),
      left: rows(REGION.headLeft, 12, 16),
    },
  });
  // Nariz e orelhas
  mesh.box(B, -0.72, Y + 2.95, D, 0.72, Y + 4.7, D + 0.85, tint(skin, 0.05), { taper: [0.72, 0.5], lean: [0, -0.2], shade: [0.78, 1] });
  for (const s of [-1, 1]) {
    const xa = s * W;
    const xb = s * (W + 0.6);
    mesh.box(B, Math.min(xa, xb), Y + 2.9, -0.8, Math.max(xa, xb), Y + 5.1, 0.9, tint(skin, -0.07));
  }

  buildHair(a.hair, HAIR_COLORS[a.hairColor].hex, (x0, y0, z0, x1, y1, z1, hex) =>
    mesh.box(B, x0 * m.faceW, Y + y0 * m.faceH, z0, x1 * m.faceW, Y + y1 * m.faceH, z1, hex, { shade: [0.84, 1.03] }));

  if (a.beard === 'cheia' || a.beard === 'lenhador') {
    const c = beardColor(a.hairColor);
    const drop = a.beard === 'lenhador' ? 1.9 : 0.35;
    const jw = W * m.jaw;
    mesh.box(B, -jw * 0.94, Y - drop, D * 0.94, jw * 0.94, Y + 1.05, D + 0.55, c);
    mesh.box(B, -jw * 0.72, Y - drop, D * 0.2, jw * 0.72, Y + 0.1, D + 0.3, tint(c, -0.1));
    mesh.box(B, -1.7, Y + 2.05, D, 1.7, Y + 2.6, D + 0.5, c);
    for (const s of [-1, 1]) {
      const xa = s * W * 0.98;
      const xb = s * (W + 0.35);
      mesh.box(B, Math.min(xa, xb), Y - drop * 0.4, 0.9, Math.max(xa, xb), Y + 3.4, D + 0.3, tint(c, 0.05));
    }
  }

  const ring = (y0: number, y1: number, out: number, color: string) => {
    mesh.box(B, -W - out, Y + y0, D, W + out, Y + y1, D + out, color);
    mesh.box(B, -W - out, Y + y0, -D - out, W + out, Y + y1, -D, color);
    mesh.box(B, -W - out, Y + y0, -D, -W, Y + y1, D, color);
    mesh.box(B, W, Y + y0, -D, W + out, Y + y1, D, color);
  };
  if (has('faixa')) ring(5.95, 6.95, 0.72, '#f3f1ea');
  if (has('oculos')) {
    ring(4.05, 4.6, 0.35, '#1b1c20');
    for (const s of [-1, 1]) {
      const x = s * W * 0.5;
      mesh.box(B, x - 1.5, Y + 3.2, D, x + 1.5, Y + 5, D + 0.6, '#1b1c20');
      mesh.box(B, x - 1.15, Y + 3.5, D + 0.6, x + 1.15, Y + 4.7, D + 0.68, '#f0822d', { shade: [0.8, 1.25] });
    }
  }
  if (has('mascara')) {
    const c = '#2a2d35';
    mesh.box(B, -W * 0.98, Y + 4.85, D, W * 0.98, Y + 6.1, D + 0.45, c);
    mesh.box(B, -W * 0.98, Y + 2.3, D, -W * 0.72, Y + 4.85, D + 0.45, c);
    mesh.box(B, W * 0.72, Y + 2.3, D, W * 0.98, Y + 4.85, D + 0.45, c);
    mesh.box(B, -0.95, Y + 2.5, D, 0.95, Y + 4.85, D + 1.05, c);
    mesh.box(B, -W * 0.72, Y + 2.3, D, W * 0.72, Y + 3.1, D + 0.45, c);
    ring(5.1, 5.7, 0.3, '#17181c');
  }
  if (has('brinco')) mesh.box(B, W + 0.05, Y + 2.35, -0.3, W + 0.75, Y + 3, 0.4, '#ffcf24', { shade: [1.1, 1.3] });
}

function buildArm(mesh: MeshBuilder, spec: CharacterSpec, m: Measures, side: 1 | -1, has: (id: AccessoryId) => boolean) {
  const { appearance, kit, gear, keeper } = spec;
  const skin = SKIN_TONES[appearance.skin];
  const upper = side === 1 ? BONE.armL : BONE.armR;
  const lower = side === 1 ? BONE.elbowL : BONE.elbowR;
  const cx = side * m.shoulderX;
  const r = m.arm / 2;
  const sleeves = keeper ? 'longa' : gear.sleeves;
  const tattooed = has('tatuagem') && side === 1;
  const ink = REGION.tattoo;
  const skinTex = (from: number, to: number) =>
    tattooed ? { front: rows(ink, from, to), back: rows(ink, from, to), left: rows(ink, from, to), right: rows(ink, from, to) } : undefined;

  // Braço, antebraço e mão
  mesh.box(upper, cx - r, 18.7, -r * 1.05, cx + r, 24.5, r * 1.05, skin, { tex: skinTex(0, 7), shade: [0.88, 1] });
  mesh.box(lower, cx - r * 0.86, 15.2, -r * 0.92, cx + r * 0.86, 19.3, r * 0.92, skin, {
    taper: [1.12, 1.12],
    tex: skinTex(6, 12),
    shade: [0.94, 0.98],
  });
  const glove = keeper ? '#f08a2c' : has('luvas') ? '#22242a' : skin;
  const g = keeper ? 1.35 : has('luvas') ? 1.08 : 1;
  mesh.box(lower, cx - 1.02 * g, 13.4 - (g - 1) * 2, -1.15 * g, cx + 1.02 * g, 15.3, 1.15 * g, glove);
  mesh.box(lower, cx - side * 0.3 - 0.45, 14, 1.05 * g, cx - side * 0.3 + 0.45, 15.1, 1.7 * g, glove);
  if (keeper) mesh.box(lower, cx - 1.3, 15.2, -1.45, cx + 1.3, 15.9, 1.45, '#f3f1ea');

  // Mangas
  const sr = r + 0.32;
  const color = kit.sleeves;
  const trim = kit.shirt2 !== kit.sleeves ? kit.shirt2 : kit.number;
  if (sleeves === 'cavada') {
    mesh.box(upper, cx - sr, 23.4, -sr * 1.05, cx + sr, 24.85, sr * 1.05, kit.shirt, { shade: [0.9, 1.04] });
  } else {
    mesh.box(upper, cx - sr, 20.9, -sr * 1.08, cx + sr, 24.85, sr * 1.08, color, { shade: [0.88, 1.04] });
    if (sleeves === 'curta') {
      mesh.box(upper, cx - sr - 0.06, 20.45, -sr * 1.08 - 0.06, cx + sr + 0.06, 20.98, sr * 1.08 + 0.06, trim);
    } else {
      mesh.box(upper, cx - sr + 0.05, 18.6, -sr * 1.03, cx + sr - 0.05, 21, sr * 1.03, color, { shade: [0.86, 0.9] });
      mesh.box(lower, cx - sr + 0.12, 15.9, -sr * 0.98, cx + sr - 0.12, 19.4, sr * 0.98, color, { shade: [0.9, 0.96] });
      mesh.box(lower, cx - sr + 0.05, 15.5, -sr, cx + sr - 0.05, 16, sr, trim);
    }
  }
  if (has('bracadeira') && side === 1) {
    mesh.box(upper, cx - sr - 0.14, 21.6, -sr * 1.08 - 0.14, cx + sr + 0.14, 23.1, sr * 1.08 + 0.14, '#ffcf24');
    mesh.box(upper, cx + sr + 0.1, 22, -0.5, cx + sr + 0.2, 22.7, 0.5, '#1b1c20');
  }
  if (has('munhequeira')) {
    mesh.box(lower, cx - r * 1.02, 15.5, -r * 1.08, cx + r * 1.02, 16.7, r * 1.08, '#e5482d');
  }
}

function buildLeg(mesh: MeshBuilder, spec: CharacterSpec, m: Measures, side: 1 | -1, has: (id: AccessoryId) => boolean) {
  const { appearance, kit, gear } = spec;
  const skin = SKIN_TONES[appearance.skin];
  const thigh = side === 1 ? BONE.legL : BONE.legR;
  const shin = side === 1 ? BONE.kneeL : BONE.kneeR;
  const foot = side === 1 ? BONE.footL : BONE.footR;
  const cx = side * m.legX;
  const r = m.leg / 2;

  mesh.box(thigh, cx - r * 0.94, 7.5, -r * 1.02, cx + r * 0.94, 11, r * 1.02, skin, { shade: [0.96, 0.8] });
  // Calção: a face externa leva a listra e a coxa esquerda, o número
  const sr = r + 0.42;
  const outer = side === 1 ? 'left' : 'right';
  mesh.box(thigh, cx - sr, 9.5, -sr * 1.06, cx + sr, 14.6, sr * 1.06, kit.shorts, {
    taper: [0.96, 0.96],
    shade: [0.94, 1],
    tex: {
      front: side === 1 ? REGION.shortsNumber : REGION.shortsFront,
      back: REGION.shortsFront,
      [outer]: REGION.shortsSide,
    },
  });

  // Canela, meião e joelho
  const cr = r * 0.84;
  const sockTop = has('meiabaixa') ? 4.6 : 7.1;
  mesh.box(shin, cx - cr * 0.95, 1.9, -cr, cx + cr * 0.95, 8.3, cr, skin, { shade: [0.86, 0.96] });
  const kr = cr + 0.16;
  const sock = { front: REGION.sock, back: REGION.sock, left: REGION.sock, right: REGION.sock };
  mesh.box(shin, cx - kr, 1.6, -kr * 1.05, cx + kr, sockTop, kr * 1.05, kit.socks, { taper: [1.08, 1.08], tex: sock, shade: [0.86, 1.02] });
  mesh.box(shin, cx - kr * 0.62, 2.6, kr, cx + kr * 0.62, sockTop - 1.2, kr + 0.35, kit.socks, { shade: [0.9, 1.02] });
  if (has('bandagem') && side === -1) mesh.box(shin, cx - cr - 0.15, 7.2, -cr - 0.18, cx + cr + 0.15, 8.6, cr + 0.18, '#e8dcc8');

  buildBoot(mesh, foot, cx, side, gear);
}

function buildBoot(mesh: MeshBuilder, bone: number, cx: number, side: 1 | -1, gear: Gear) {
  const { main, accent } = BOOT_COLORS[gear.bootColor];
  const classic = gear.bootModel === 'classica';
  const w = 1.5;
  mesh.box(bone, cx - w, 0.35, -1.75, cx + w, 1.85, 3.3, main, { taper: [0.94, 0.9], shade: [0.86, 1.02] });
  mesh.box(bone, cx - w * 0.92, 0.35, 3.2, cx + w * 0.92, 1.35, 4.1, classic ? tint(main, 0.1) : accent);
  mesh.box(bone, cx - w * 1.02, 0, -1.8, cx + w * 1.02, 0.42, 4, classic ? '#e9e3d2' : accent, { shade: [0.75, 0.95] });
  // Faixas laterais e cadarço
  const sx = side * w;
  mesh.box(bone, Math.min(sx, sx + side * 0.12) + cx, 0.6, 0.3, Math.max(sx, sx + side * 0.12) + cx, 1.5, 0.85, accent);
  mesh.box(bone, Math.min(sx, sx + side * 0.12) + cx, 0.6, 1.4, Math.max(sx, sx + side * 0.12) + cx, 1.35, 1.95, accent);
  mesh.box(bone, cx - 0.55, 1.75, 0.7, cx + 0.55, 2.05, 2.5, classic ? '#f3f1ea' : accent);
  if (gear.bootModel === 'canoalto') mesh.box(bone, cx - w * 1.02, 1.5, -1.6, cx + w * 1.02, 3.3, 1.65, main, { shade: [0.95, 1.05] });
}
