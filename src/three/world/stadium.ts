/** Estádios montados por plano: cada estilo define arquibancadas, cobertura e refletores. */
import {
  CanvasTexture, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, NearestFilter, PlaneGeometry, SRGBColorSpace,
} from 'three';
import { Rng, hashSeed } from '../../core/rng';
import type { Club, StadiumStyle } from '../../data/clubs';
import { HALF_L, HALF_W } from '../../match/constants';
import { MeshBuilder, tint } from '../voxel/MeshBuilder';
import { buildBackdrop, hillside, palm, tree } from './backdrop';
import { Crowd, type Seat } from './crowd';
import { Goal } from './goal';
import type { Mood } from './moods';
import { createPitch } from './pitch';
import { createGround, Sky } from './sky';

interface Tier {
  rows: number;
  /** Profundidade e altura de cada degrau. */
  d: number;
  h: number;
  /** Altura da primeira fileira e recuo em relação ao anel anterior. */
  y: number;
  gap: number;
}

interface Plan {
  gapX: number;
  gapZ: number;
  tiers: Tier[];
  closed: boolean;
  roof: 'anel' | 'lateral';
  roofDepth: number;
  towers: boolean;
}

const PLANS: Record<StadiumStyle, Plan> = {
  colosso: {
    gapX: 8.5, gapZ: 9.5, closed: true, roof: 'anel', roofDepth: 17, towers: false,
    tiers: [{ rows: 13, d: 1, h: 0.42, y: 1.3, gap: 0 }, { rows: 17, d: 1, h: 0.62, y: 9, gap: 0.5 }],
  },
  arena: {
    gapX: 6, gapZ: 7.5, closed: true, roof: 'anel', roofDepth: 13, towers: false,
    tiers: [{ rows: 13, d: 1, h: 0.46, y: 1.1, gap: 0 }, { rows: 12, d: 1, h: 0.68, y: 9, gap: 0.5 }],
  },
  classico: {
    gapX: 10, gapZ: 11, closed: true, roof: 'lateral', roofDepth: 13, towers: true,
    tiers: [{ rows: 11, d: 1, h: 0.42, y: 1.5, gap: 0 }, { rows: 13, d: 1, h: 0.56, y: 7.8, gap: 1 }],
  },
  caldeirao: {
    gapX: 4.8, gapZ: 6, closed: true, roof: 'lateral', roofDepth: 11, towers: true,
    tiers: [{ rows: 19, d: 0.95, h: 0.6, y: 1, gap: 0 }],
  },
  acanhado: {
    gapX: 5, gapZ: 7, closed: false, roof: 'lateral', roofDepth: 9, towers: true,
    tiers: [{ rows: 11, d: 1, h: 0.46, y: 1, gap: 0 }],
  },
};

/** Marcas fictícias das placas de publicidade. */
const ADS: [string, string, string][] = [
  ['BANCO TUCANO', '#ffcf24', '#1b1c20'],
  ['GUARANÁ ONÇA', '#1f7a43', '#f3f1ea'],
  ['PADARIA DO ZÉ', '#a8481f', '#f8e7c0'],
  ['RÁDIO VOXEL 98.3', '#2456d6', '#f3f1ea'],
  ['PNEUS CAPIVARA', '#22242a', '#ffcf24'],
  ['AÇAÍ DO NORTE', '#5b2a86', '#f3f1ea'],
  ['CHUTEIRAS BOLT', '#e5482d', '#f3f1ea'],
  ['CAFÉ DA SERRA', '#3f2a1c', '#f2c98a'],
];

export interface StadiumHandle {
  group: Group;
  /** Gol que o time do jogador ataca (z negativo). */
  attack: Goal;
  defend: Goal;
  update(dt: number): void;
  cheer(side: 'home' | 'away', strength: number): void;
  setBoard(text: string, sub: string): void;
  dispose(): void;
}

export interface StadiumOptions {
  club: Club;
  visitor: Club;
  mood: Mood;
  /** Ocupação de 0 a 1. */
  fill: number;
  /** Fator de densidade da torcida conforme a qualidade gráfica. */
  density: number;
}

export function createStadium({ club, visitor, mood, fill, density }: StadiumOptions): StadiumHandle {
  const group = new Group();
  const rng = new Rng(hashSeed(club.stadium.name));
  const plan = PLANS[club.stadium.style];
  const solid = new MeshBuilder();
  const glow = new MeshBuilder();
  const seats: Seat[] = [];

  const groundColor = buildBackdrop(solid, club.stadium.setting, mood.lamps, hashSeed(club.id));
  group.add(createGround(groundColor));

  const top = buildStands(solid, glow, seats, plan, club, rng, fill, density);
  buildRoof(solid, glow, plan, top, club, mood);
  if (plan.towers) buildTowers(solid, glow, top, mood);
  if (!plan.closed) for (let i = 0; i < 16; i++) tree(solid, rng, rng.range(-70, 70), -HALF_L - rng.range(28, 44), 1.8);
  buildSidelines(solid, club, visitor);

  const { goals, common } = assembleCommon(group, solid, glow, mood, 'estadio');
  const crowd = new Crowd(seats, [club.colors[0], club.colors[1], club.colors[2]], [visitor.colors[0], visitor.colors[1], visitor.colors[2]], hashSeed(club.id) + 1);
  group.add(crowd.people, crowd.flags);
  const boards = createAdBoards();
  group.add(boards.group);
  const screen = createScreen(top.y + (plan.roof === 'anel' ? 1.5 : 5.5), -HALF_L - plan.gapZ - top.depth * 0.86, group);

  return {
    group,
    attack: goals.attack,
    defend: goals.defend,
    update(dt) {
      crowd.update(dt);
      common.update(dt);
      goals.attack.update(dt);
      goals.defend.update(dt);
    },
    cheer: (side, strength) => crowd.cheer(side, strength),
    setBoard: screen.set,
    dispose() {
      crowd.dispose();
      boards.dispose();
      screen.dispose();
      common.dispose();
    },
  };
}

interface TopInfo {
  y: number;
  depth: number;
}

function buildStands(
  b: MeshBuilder, glow: MeshBuilder, seats: Seat[], plan: Plan, club: Club, rng: Rng, fill: number, density: number,
): TopInfo {
  const [c1, c2] = club.colors;
  const concrete = '#c3c7c9';
  let dist = 0;
  let y = 0;
  plan.tiers.forEach((tier, t) => {
    dist += tier.gap;
    y = tier.y;
    // Mureta frontal com a faixa de LED do clube
    ring(b, plan, dist - 0.35, 0.35, t === 0 ? 0 : y - 1.9, y + 0.55, t === 0 ? tint(concrete, -0.08) : c1);
    if (t > 0) ring(glow, plan, dist - 0.42, 0.08, y - 1.2, y - 0.4, c2 === '#1b1c20' ? c1 : c2);
    for (let r = 0; r < tier.rows; r++) {
      ring(b, plan, dist, tier.d, y - tier.h - 0.3, y, concrete);
      placeRow(b, seats, plan, club, dist, y, tier.d, t, r, rng, fill, density);
      dist += tier.d;
      y += tier.h;
    }
  });
  // Parede externa
  ring(b, plan, dist, 0.8, 0, y + 1.6, tint(c1, -0.12));
  ring(b, plan, dist - 0.02, 0.84, y + 0.7, y + 1.7, c2);
  return { y: y + 1.6, depth: dist + 0.8 };
}

/** Quatro blocos formando um anel retangular (ou quatro setores soltos). */
function ring(b: MeshBuilder, plan: Plan, dist: number, depth: number, y0: number, y1: number, color: string) {
  const x = HALF_W + plan.gapX + dist;
  const z = HALF_L + plan.gapZ + dist;
  const lx = plan.closed ? x + depth : HALF_W - 6;
  const lz = plan.closed ? z : HALF_L - 4;
  const o = { shade: [0.8, 1] as [number, number] };
  b.box(0, x, y0, -lz, x + depth, y1, lz, color, o);
  b.box(0, -x - depth, y0, -lz, -x, y1, lz, color, o);
  b.box(0, -lx, y0, -z - depth, lx, y1, -z, color, o);
  b.box(0, -lx, y0, z, lx, y1, z + depth, color, o);
}

function placeRow(
  b: MeshBuilder, seats: Seat[], plan: Plan, club: Club, dist: number, y: number, depth: number, tier: number, row: number,
  rng: Rng, fill: number, density: number,
) {
  const [c1, c2] = club.colors;
  const x = HALF_W + plan.gapX + dist + depth * 0.55;
  const z = HALF_L + plan.gapZ + dist + depth * 0.55;
  const lx = plan.closed ? x : HALF_W - 6;
  const lz = plan.closed ? z : HALF_L - 4;
  const SECTION = 9;
  const spacing = 0.86 / density;
  const sides: { len: number; at: (s: number) => [number, number]; ry: number; along: 'x' | 'z' }[] = [
    { len: lz, at: (s) => [x, s], ry: -Math.PI / 2, along: 'z' },
    { len: lz, at: (s) => [-x, s], ry: Math.PI / 2, along: 'z' },
    { len: lx, at: (s) => [s, -z], ry: 0, along: 'x' },
    { len: lx, at: (s) => [s, z], ry: Math.PI, along: 'x' },
  ];
  sides.forEach((side, si) => {
    const n = Math.floor((side.len * 2) / SECTION);
    const start = -(n * SECTION) / 2;
    for (let k = 0; k < n; k++) {
      const a = start + k * SECTION + 0.55;
      const e = a + SECTION - 1.1;
      const alt = (k + (tier === 0 ? 0 : 1)) % 3 === 0 || (row > 3 && row < 6);
      const color = alt ? c2 : c1;
      const [x0, z0] = side.at(a);
      const [x1, z1] = side.at(e);
      if (side.along === 'z') b.box(0, x0 - 0.2, y, z0, x1 + 0.2, y + 0.34, z1, color, { shade: [0.75, 1] });
      else b.box(0, x0, y, z0 - 0.2, x1, y + 0.34, z1 + 0.2, color, { shade: [0.75, 1] });
      // Visitantes ocupam um bloco no canto oposto às câmeras
      const away = si === 1 && a > side.len * 0.38;
      for (let s = a + 0.3; s < e; s += spacing) {
        if (!rng.chance(fill * (away ? 0.9 : 1))) continue;
        const [px, pz] = side.at(s + rng.range(-0.1, 0.1));
        seats.push({ x: px, y: y + 0.12, z: pz, ry: side.ry, away });
      }
    }
  });
}

function buildRoof(b: MeshBuilder, glow: MeshBuilder, plan: Plan, top: TopInfo, club: Club, mood: Mood) {
  const y = top.y + 5;
  const outX = HALF_W + plan.gapX + top.depth + 1.5;
  const outZ = HALF_L + plan.gapZ + top.depth + 1.5;
  const d = plan.roofDepth;
  const c = '#e4e8ea';
  const under = '#aab2b8';
  const lamp = mood.lamps ? '#fffbe6' : '#d5dadd';
  const plate = (x0: number, z0: number, x1: number, z1: number) => {
    b.box(0, x0, y, z0, x1, y + 0.7, z1, c, { shade: [0.92, 1.02] });
    b.box(0, x0 + 0.3, y - 0.25, z0 + 0.3, x1 - 0.3, y, z1 - 0.3, under);
  };
  const pillar = (x: number, z: number) => b.box(0, x - 0.4, 0, z - 0.4, x + 0.4, y, z + 0.4, '#d3d8db');

  plate(-outX, -outZ, -outX + d, outZ);
  for (let z = -outZ + 4; z <= outZ - 3; z += 13) pillar(-outX + 0.8, z);
  b.box(0, -outX + d - 0.4, y - 0.9, -outZ, -outX + d + 0.1, y + 0.9, outZ, club.colors[0]);
  for (let z = -outZ + 6; z < outZ - 4; z += 5) glow.box(0, -outX + d - 0.2, y - 1.25, z, -outX + d + 0.25, y - 0.85, z + 2.6, lamp, { shade: [1, 1] });
  if (plan.roof !== 'anel') return;

  plate(outX - d, -outZ, outX, outZ);
  plate(-outX + d, -outZ, outX - d, -outZ + d);
  plate(-outX + d, outZ - d, outX - d, outZ);
  for (let z = -outZ + 4; z <= outZ - 3; z += 13) pillar(outX - 0.8, z);
  for (const s of [-1, 1]) {
    for (let x = -outX + 8; x < outX - 4; x += 13) pillar(x, s * (outZ - 0.8));
    const edge = s * (outZ - d);
    b.box(0, -outX + d, y - 0.9, edge - 0.25, outX - d, y + 0.9, edge + 0.25, club.colors[0]);
    for (let x = -outX + d + 3; x < outX - d - 3; x += 5) glow.box(0, x, y - 1.25, edge - 0.2, x + 2.6, y - 0.85, edge + 0.2, lamp, { shade: [1, 1] });
  }
  b.box(0, outX - d - 0.1, y - 0.9, -outZ, outX - d + 0.4, y + 0.9, outZ, club.colors[0]);
  for (let z = -outZ + 6; z < outZ - 4; z += 5) glow.box(0, outX - d - 0.25, y - 1.25, z, outX - d + 0.2, y - 0.85, z + 2.6, lamp, { shade: [1, 1] });
}

function buildTowers(b: MeshBuilder, glow: MeshBuilder, top: TopInfo, mood: Mood) {
  const h = top.y + 20;
  const lamp = mood.lamps ? '#fffbe6' : '#cfd6da';
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * (HALF_W + 26);
      const z = sz * (HALF_L + 22);
      b.box(0, x - 0.7, 0, z - 0.7, x + 0.7, h, z + 0.7, '#b9c0c4', { taper: [0.6, 0.6] });
      b.box(0, x - 4.4, h, z - 0.5, x + 4.4, h + 5, z + 0.5, '#8d969c');
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 3; j++) {
          const lx = x - 3.8 + i * 1.65;
          glow.box(0, lx, h + 0.4 + j * 1.55, z - 0.7, lx + 1.1, h + 1.5 + j * 1.55, z + 0.7, lamp, { shade: [1, 1] });
        }
      }
    }
  }
}

function buildSidelines(b: MeshBuilder, club: Club, visitor: Club) {
  // Bancos de reservas do lado oposto à câmera de TV
  for (const [s, c] of [[-1, club], [1, visitor]] as const) {
    const z = s * 11;
    const x = -HALF_W - 3.4;
    b.box(0, x - 1, 0, z - 5, x - 0.8, 2.3, z + 5, '#dfe5e8');
    b.box(0, x - 1, 2.2, z - 5, x + 0.9, 2.4, z + 5, c.colors[0]);
    for (let i = 0; i < 7; i++) b.box(0, x - 0.7, 0, z - 4.4 + i * 1.3, x, 0.7, z - 3.5 + i * 1.3, c.colors[1] === '#f3f1ea' ? c.colors[0] : c.colors[1]);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * HALF_W;
      const z = sz * HALF_L;
      b.box(0, x - 0.04, 0, z - 0.04, x + 0.04, 1.6, z + 0.04, '#f4f1e4');
      b.box(0, Math.min(x, x - sx * 0.5), 1.2, z - 0.02, Math.max(x, x - sx * 0.5), 1.6, z + 0.02, club.colors[0]);
    }
  }
}

/** Gramado, gols, céu e malhas fundidas: o que todo cenário tem. */
function assembleCommon(group: Group, solid: MeshBuilder, glow: MeshBuilder, mood: Mood, kind: 'estadio' | 'varzea') {
  const pitch = createPitch(kind);
  const attack = new Goal(-1, kind === 'varzea' ? '#e9e4d2' : '#f6f6f2');
  const defend = new Goal(1, kind === 'varzea' ? '#e9e4d2' : '#f6f6f2');
  const sky = new Sky(mood);
  const solidMesh = new Mesh(solid.build(), new MeshLambertMaterial({ vertexColors: true }));
  const glowMesh = new Mesh(glow.build(), new MeshBasicMaterial({ vertexColors: true }));
  solidMesh.matrixAutoUpdate = glowMesh.matrixAutoUpdate = false;
  group.add(pitch, attack.group, defend.group, sky.group, solidMesh, glowMesh);
  return {
    goals: { attack, defend },
    common: {
      update: (dt: number) => sky.update(dt),
      dispose() {
        sky.dispose();
        attack.dispose();
        defend.dispose();
        for (const m of [pitch, solidMesh, glowMesh]) {
          m.geometry.dispose();
          const mat = m.material as MeshLambertMaterial;
          mat.map?.dispose();
          mat.dispose();
        }
      },
    },
  };
}

function createAdBoards() {
  const group = new Group();
  const canvas = document.createElement('canvas');
  const PW = 256;
  const PH = 28;
  canvas.width = PW;
  canvas.height = PH * ADS.length;
  const ctx = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const draw = () => {
    ADS.forEach(([text, bg, fg], i) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, i * PH, PW, PH);
      ctx.fillStyle = tint(bg, -0.2);
      ctx.fillRect(0, i * PH + PH - 4, PW, 4);
      ctx.fillStyle = fg;
      ctx.font = '700 21px "Placar", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, PW / 2, i * PH + PH / 2 - 1);
    });
    texture.needsUpdate = true;
  };
  draw();
  document.fonts.load('700 21px "Placar"').then(draw).catch(() => undefined);

  const material = new MeshBasicMaterial({ map: texture });
  const W = 9.6;
  const H = 1.05;
  const panels: Mesh[] = [];
  const geos = ADS.map((_, i) => {
    const g = new PlaneGeometry(W, H);
    const uv = g.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / ADS.length);
    return g;
  });
  let n = 0;
  const put = (x: number, z: number, ry: number) => {
    const m = new Mesh(geos[n++ % ADS.length], material);
    m.position.set(x, H / 2 + 0.05, z);
    m.rotation.y = ry;
    m.updateMatrix();
    m.matrixAutoUpdate = false;
    panels.push(m);
    group.add(m);
  };
  for (let i = 0; i < 6; i++) put(-W * 2.5 + i * W, -HALF_L - 4.4, 0);
  for (let i = 0; i < 6; i++) put(W * 2.5 - i * W, HALF_L + 4.4, Math.PI);
  for (let i = 0; i < 10; i++) put(-HALF_W - 4.7, HALF_L - 6 - i * (W + 0.3), Math.PI / 2);
  for (let i = 0; i < 10; i++) put(HALF_W + 3.6, -HALF_L + 6 + i * (W + 0.3), -Math.PI / 2);
  return {
    group,
    dispose() {
      geos.forEach((g) => g.dispose());
      material.dispose();
      texture.dispose();
    },
  };
}


/** Telão atrás do gol de ataque. */
function createScreen(y: number, z: number, parent: Group) {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 56;
  const ctx = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.colorSpace = SRGBColorSpace;
  const frame = new MeshBuilder();
  frame.box(0, -10.6, -0.6, -0.5, 10.6, 7.6, -0.05, '#1d232b');
  frame.box(0, -7.4, -8, -0.4, -6.6, 0, -0.1, '#8d969c');
  frame.box(0, 6.6, -8, -0.4, 7.4, 0, -0.1, '#8d969c');
  const box = new Mesh(frame.build(), new MeshLambertMaterial({ vertexColors: true }));
  const screen = new Mesh(new PlaneGeometry(20, 7), new MeshBasicMaterial({ map: texture }));
  screen.position.y = 3.5;
  const group = new Group();
  group.add(box, screen);
  group.position.set(0, y, z);
  parent.add(group);
  let last = '';
  const set = (text: string, sub: string) => {
    if (`${text}|${sub}` === last) return;
    last = `${text}|${sub}`;
    ctx.fillStyle = '#0d1a14';
    ctx.fillRect(0, 0, 160, 56);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffcf24';
    ctx.font = '700 25px "Placar", monospace';
    ctx.fillText(text, 80, 22);
    ctx.fillStyle = '#bfe8cb';
    ctx.font = '700 14px "Placar", monospace';
    ctx.fillText(sub, 80, 44);
    texture.needsUpdate = true;
  };
  set('FOOTBALL LEGENDS', '');
  return {
    set,
    dispose() {
      box.geometry.dispose();
      (box.material as MeshLambertMaterial).dispose();
      screen.geometry.dispose();
      (screen.material as MeshBasicMaterial).dispose();
      texture.dispose();
    },
  };
}

/** Campo de várzea da peneira: alambrado, casinhas no morro, pipas e olheiros. */
export function createTrainingGround(mood: Mood, density: number): StadiumHandle {
  const group = new Group();
  const rng = new Rng(2026);
  const solid = new MeshBuilder();
  const glow = new MeshBuilder();
  group.add(createGround('#8aa05c'));

  hillside(solid, rng, -6, -HALF_L - 26, 116, 8);
  hillside(solid, rng, -92, -20, 40, 4);
  hillside(solid, rng, 96, -44, 44, 5);
  for (let i = 0; i < 46; i++) tree(solid, rng, rng.sign() * rng.range(52, 88), rng.range(-70, 84), rng.range(1, 1.7));
  for (let i = 0; i < 14; i++) palm(solid, rng, rng.range(-60, 60), HALF_L + rng.range(16, 40), 1);

  // Alambrado atrás do gol, com faixas pintadas à mão
  for (let x = -40; x <= 40; x += 5) solid.box(0, x - 0.08, 0, -HALF_L - 9, x + 0.08, 4.6, -HALF_L - 8.84, '#8b949b');
  for (const y of [0.4, 2.4, 4.5]) solid.box(0, -40, y, -HALF_L - 8.95, 40, y + 0.08, -HALF_L - 8.88, '#a3acb2');
  const banners: [number, string][] = [[-26, '#d96b4c'], [-9, '#2f78c4'], [10, '#ffcf24'], [27, '#1f9d4d']];
  for (const [x, c] of banners) solid.box(0, x - 5.5, 0.7, -HALF_L - 8.84, x + 5.5, 2.3, -HALF_L - 8.78, c);

  // Arquibancada simples e mesa dos olheiros
  const seats: Seat[] = [];
  for (let r = 0; r < 5; r++) {
    solid.box(0, -HALF_W - 7 - r, 0, -18, -HALF_W - 6 - r, 0.5 + r * 0.5, 18, r % 2 ? '#b9a07a' : '#a98f68', { shade: [0.75, 1] });
    for (let z = -17; z < 17; z += 0.95 / density) {
      if (rng.chance(0.62)) seats.push({ x: -HALF_W - 6.5 - r, y: 0.55 + r * 0.5, z, ry: Math.PI / 2, away: rng.chance(0.3) });
    }
  }
  for (let x = -34; x < 34; x += 1.4) {
    if (rng.chance(0.55 * density)) seats.push({ x, y: 0, z: -HALF_L - 7.6 + rng.range(-0.4, 0.4), ry: 0, away: rng.chance(0.5) });
  }
  solid.box(0, 36.6, 0.8, -31, 38, 0.95, -23, '#e9e4d2');
  solid.box(0, 36.8, 0, -30.6, 37.8, 0.8, -30.2, '#8a7350');
  solid.box(0, 36.8, 0, -23.8, 37.8, 0.8, -23.4, '#8a7350');
  solid.box(0, 36, 3.1, -32, 39.5, 3.25, -22, '#1f9d4d');
  for (const z of [-31.7, -22.3]) solid.box(0, 39, 0, z - 0.08, 39.2, 3.1, z + 0.08, '#d7dadd');
  for (let i = 0; i < 4; i++) seats.push({ x: 38.6, y: 0, z: -30 + i * 2, ry: -Math.PI / 2, away: false });

  // Refletores baixos e fios
  for (const sx of [-1, 1]) {
    for (const z of [-34, 6, 40]) {
      const x = sx * (HALF_W + 5.4);
      solid.box(0, x - 0.14, 0, z - 0.14, x + 0.14, 11, z + 0.14, '#7d6650');
      solid.box(0, x - 0.9, 10.4, z - 0.12, x + 0.9, 10.7, z + 0.12, '#7d6650');
      glow.box(0, x - sx * 0.5 - 0.5, 10.7, z - 0.4, x - sx * 0.5 + 0.5, 11.3, z + 0.4, mood.lamps ? '#fff6cf' : '#e4e6e2', { shade: [1, 1] });
    }
  }

  const { goals, common } = assembleCommon(group, solid, glow, mood, 'varzea');
  const crowd = new Crowd(seats, ['#e9a14f', '#5f93c4', '#d96b4c'], ['#7fb7a6', '#f3f1ea', '#5b2a86'], 9);
  group.add(crowd.people);

  // Pipas no céu
  const kites = new Group();
  const kiteColors = ['#e5482d', '#ffcf24', '#2456d6', '#1f9d4d'];
  const kiteMeshes = kiteColors.map((c, i) => {
    const k = new MeshBuilder();
    for (let r = -3; r <= 3; r++) {
      const w = 4 - Math.abs(r);
      k.box(0, -w * 0.3, r * 0.45, 0, w * 0.3, r * 0.45 + 0.46, 0.06, Math.abs(r) % 2 ? c : '#f3f1ea', { shade: [1, 1] });
    }
    for (let r = 0; r < 9; r++) k.box(0, -0.07 + (r % 2) * 0.12, -1.6 - r * 0.45, 0, 0.07 + (r % 2) * 0.12, -1.35 - r * 0.45, 0.04, c, { shade: [1, 1] });
    const m = new Mesh(k.build(), new MeshBasicMaterial({ vertexColors: true }));
    m.position.set(-46 + i * 30, 30 + (i % 2) * 8, -HALF_L - 34 - i * 6);
    m.scale.setScalar(1.5);
    kites.add(m);
    return m;
  });
  group.add(kites);
  let t = 0;

  return {
    group,
    attack: goals.attack,
    defend: goals.defend,
    update(dt) {
      t += dt;
      crowd.update(dt);
      common.update(dt);
      goals.attack.update(dt);
      goals.defend.update(dt);
      kiteMeshes.forEach((m, i) => {
        m.rotation.z = Math.sin(t * 1.1 + i * 2) * 0.35;
        m.position.y = 30 + (i % 2) * 8 + Math.sin(t * 0.7 + i) * 2.4;
        m.position.x = -46 + i * 30 + Math.sin(t * 0.5 + i * 1.7) * 3;
      });
    },
    cheer: (side, strength) => crowd.cheer(side, strength),
    setBoard: () => undefined,
    dispose() {
      crowd.dispose();
      common.dispose();
      kiteMeshes.forEach((m) => {
        m.geometry.dispose();
        (m.material as MeshBasicMaterial).dispose();
      });
    },
  };
}
