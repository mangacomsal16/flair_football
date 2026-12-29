/** Vestiário voxel nas cores do clube: cenário do editor, das propostas e da carreira. */
import {
  AmbientLight, Color, DirectionalLight, Fog, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, type Scene,
} from 'three';
import { crestGrid } from '../art/crest';
import { Rng, hashSeed } from '../core/rng';
import { DEFAULT_TRAINING_KIT } from '../data/appearance';
import { getClub, type Club, type Kit } from '../data/clubs';
import { useStage } from '../store/stage';
import { shirtPixel } from '../three/character/texture';
import { MeshBuilder, tint } from '../three/voxel/MeshBuilder';
import { HeroFigure } from './HeroFigure';
import type { QualityPreset } from './quality';

const WALL_Z = -2.6;
const LOCKER_W = 1.36;
const SPAN = 13;

export class LockerView {
  readonly root = new Group();
  readonly camera = new PerspectiveCamera(26, 1, 0.1, 60);
  private readonly hero: HeroFigure;
  private readonly sun: DirectionalLight;
  private room: Group | null = null;
  private clubId: string | null | undefined;
  private width = 1;
  private height = 1;
  private clock = 0;

  constructor(private readonly scene: Scene, q: QualityPreset) {
    const shadows = q.shadow > 0;
    this.hero = new HeroFigure(shadows);
    this.sun = new DirectionalLight('#fff0d2', 2.5);
    this.sun.position.set(2.6, 5.4, 4.6);
    this.sun.castShadow = shadows;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -3.2, right: 3.2, top: 3.4, bottom: -2.4, near: 0.5, far: 14 });
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.015;
    this.root.add(new HemisphereLight('#eef4ff', '#8a7a62', 1.35), new AmbientLight('#ffffff', 0.32), this.sun, this.sun.target, this.hero.root);
    this.build(useStage.getState().clubId);
    this.update(0);
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  update(dt: number) {
    const { clubId } = useStage.getState();
    if (clubId !== this.clubId) this.build(clubId);
    this.clock += dt;
    this.hero.update(dt);
    this.hero.aim(this.camera, this.width, this.height, { x: 0, z: 0 }, dt);
  }

  private build(clubId: string | null) {
    this.clubId = clubId;
    this.drop();
    const club = clubId ? getClub(clubId) : null;
    this.room = buildRoom(club);
    this.root.add(this.room);
    const wall = club ? wallTone(club) : '#3d6b52';
    this.scene.background = new Color(tint(wall, -0.45));
    this.scene.fog = new Fog(tint(wall, -0.45), 14, 30);
  }

  private drop() {
    this.room?.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      (o.material as MeshLambertMaterial).dispose();
    });
    this.room?.removeFromParent();
    this.room = null;
  }

  dispose() {
    this.drop();
    this.hero.dispose();
    this.sun.shadow.map?.dispose();
    this.sun.dispose();
    this.root.removeFromParent();
    this.scene.fog = null;
  }
}

/** Cor de parede: a do clube, sem ficar branca ou preta demais. */
function wallTone(club: Club): string {
  const pick = club.colors.find((hex) => {
    const n = parseInt(hex.slice(1), 16);
    const l = 0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255);
    return l > 34 && l < 205;
  });
  return pick ?? '#4a5a66';
}

function buildRoom(club: Club | null): Group {
  const g = new Group();
  const solid = new MeshBuilder();
  const glow = new MeshBuilder();
  const rng = new Rng(hashSeed(club?.id ?? 'peneira'));
  const wall = club ? wallTone(club) : '#3d6b52';
  const kit: Kit = club?.home ?? DEFAULT_TRAINING_KIT;
  const wood = club ? '#c79a63' : '#b98d5a';
  const woodDark = tint(wood, -0.32);

  // Piso de placas de borracha com a faixa do clube
  for (let x = -SPAN; x < SPAN; x++) {
    for (let z = -3; z < 6; z++) {
      const stripe = z === 0;
      const base = stripe ? wall : (x + z) % 2 ? '#cfcabb' : '#c2bcab';
      solid.box(0, x, -0.1, z, x + 1, 0, z + 1, tint(base, rng.range(-0.05, 0.03)), { shade: [1, 1] });
    }
  }
  // Parede: rodapé, pintura e faixa superior
  solid.box(0, -SPAN, 0, WALL_Z - 0.75, SPAN, 5.2, WALL_Z - 0.6, wall, { shade: [0.72, 1] });
  solid.box(0, -SPAN, 2.72, WALL_Z - 0.6, SPAN, 2.86, WALL_Z - 0.55, club?.colors[1] ?? '#f3f1ea', { shade: [1, 1] });
  solid.box(0, -SPAN, 4.9, WALL_Z - 0.6, SPAN, 5.2, WALL_Z + 3, tint(wall, -0.3));

  // Armários abertos com camisas penduradas
  const count = Math.floor((SPAN * 2) / LOCKER_W);
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * LOCKER_W;
    const z = WALL_Z;
    const hw = LOCKER_W / 2;
    solid.box(0, x - hw, 0, z - 0.6, x - hw + 0.07, 2.45, z + 0.02, wood, { shade: [0.8, 1] });
    solid.box(0, x + hw - 0.07, 0, z - 0.6, x + hw, 2.45, z + 0.02, wood, { shade: [0.8, 1] });
    solid.box(0, x - hw + 0.07, 0.06, z - 0.6, x + hw - 0.07, 2.4, z - 0.56, woodDark, { shade: [0.62, 0.95] });
    solid.box(0, x - hw, 2.45, z - 0.6, x + hw, 2.56, z + 0.06, tint(wood, 0.1));
    solid.box(0, x - hw, 1.98, z - 0.58, x + hw, 2.04, z, wood);
    solid.box(0, x - hw, 0, z - 0.6, x + hw, 0.12, z + 0.02, woodDark);
    // Plaquinha
    solid.box(0, x - 0.26, 2.14, z - 0.02, x + 0.26, 2.34, z + 0.03, '#f3f1ea', { shade: [1, 1] });
    solid.box(0, x - 0.2, 2.2, z + 0.03, x + rng.range(0.02, 0.2), 2.28, z + 0.036, '#2a2d33', { shade: [1, 1] });
    hangShirt(solid, kit, x, 1.86, z - 0.3);
    // Objetos na prateleira e no chão do armário
    if (rng.chance(0.7)) solid.box(0, x - 0.3, 2.04, z - 0.4, x - 0.05, 2.04 + rng.range(0.1, 0.2), z - 0.12, rng.pick(['#f3f1ea', wall, '#ffcf24']));
    if (rng.chance(0.8)) {
      const c = rng.pick(['#f3f1ea', '#ffcf24', '#e5482d', '#22242a', '#2fb6c4']);
      for (const s of [-0.16, 0.06]) {
        solid.box(0, x + s, 0.12, z - 0.42, x + s + 0.12, 0.2, z - 0.1, c);
        solid.box(0, x + s, 0.2, z - 0.42, x + s + 0.12, 0.27, z - 0.27, c);
      }
    }
  }

  // Banco corrido
  solid.box(0, -SPAN, 0.42, WALL_Z + 0.3, SPAN, 0.5, WALL_Z + 0.78, tint(wood, 0.14));
  for (let x = -SPAN + 1; x < SPAN; x += 2.04) solid.box(0, x, 0, WALL_Z + 0.42, x + 0.1, 0.42, WALL_Z + 0.68, '#5d6870');
  // Bolas, cones e garrafas espalhados
  for (const [x, z] of [[-3.7, -1.1], [-3.35, -0.75], [3.4, -1.15]]) ballBlock(solid, x, z);
  for (let i = 0; i < 4; i++) solid.box(0, 4.3 + i * 0.16, 0, -1.2, 4.42 + i * 0.16, 0.3, -1.08, i % 2 ? '#e5482d' : '#f3f1ea', { taper: [0.7, 0.7] });
  for (let i = 0; i < 4; i++) solid.box(0, 2.2 + i * 0.15, 0.5, WALL_Z + 0.5, 2.31 + i * 0.15, 0.76, WALL_Z + 0.61, '#dfeef2', { taper: [0.8, 0.8] });
  tacticsBoard(solid, -4.7, wall);

  // Escudo na parede, em blocos
  if (club) {
    const s = 0.074;
    const top = 4.86;
    crestGrid(club).forEach((row, y) => row.forEach((hex, x) => {
      if (hex) solid.box(0, (x - 12) * s, top - (y + 1) * s, WALL_Z - 0.6, (x - 11) * s, top - y * s, WALL_Z - 0.5, hex, { shade: [1, 1] });
    }));
  } else banner(solid, wall);

  // Luminárias
  for (let i = -2; i <= 2; i++) glow.box(0, i * 3.6 - 0.9, 4.72, -0.5, i * 3.6 + 0.9, 4.8, -0.1, '#fff8e2', { shade: [1, 1] });

  const mesh = new Mesh(solid.build(), new MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  g.add(mesh, new Mesh(glow.build(), new MeshBasicMaterial({ vertexColors: true, fog: false })));
  return g;
}

function hangShirt(b: MeshBuilder, kit: Kit, x: number, top: number, z: number) {
  const s = 0.062;
  b.box(0, x - 0.02, top, z - 0.02, x + 0.02, top + 0.12, z + 0.02, '#8d969c');
  for (let r = 0; r < 12; r++) {
    for (let c = 0; c < 10; c++) {
      if (r === 0 && c > 3 && c < 6) continue;
      const hex = shirtPixel(kit, 'back', c, r, 10);
      const x0 = x + (c - 5) * s;
      b.box(0, x0, top - (r + 1) * s, z - 0.05, x0 + s, top - r * s, z + 0.05, tint(hex, c === 0 || c === 9 ? -0.12 : 0), { shade: [0.95, 1] });
    }
  }
  for (const side of [-1, 1]) b.box(0, x + side * 0.31 + (side < 0 ? -0.13 : 0), top - 0.36, z - 0.045, x + side * 0.31 + (side < 0 ? 0 : 0.13), top, z + 0.045, kit.sleeves, { shade: [0.85, 1] });
}

function ballBlock(b: MeshBuilder, x: number, z: number) {
  b.box(0, x - 0.11, 0, z - 0.08, x + 0.11, 0.22, z + 0.08, '#f7f6f0');
  b.box(0, x - 0.08, 0, z - 0.11, x + 0.08, 0.22, z + 0.11, '#f7f6f0');
  b.box(0, x - 0.04, 0.07, z + 0.1, x + 0.04, 0.15, z + 0.116, '#23262e');
}

function tacticsBoard(b: MeshBuilder, x: number, tone: string) {
  const z = -1.35;
  b.box(0, x - 0.95, 0.75, z - 0.05, x + 0.95, 2.05, z, '#d9dde0', { shade: [1, 1] });
  b.box(0, x - 0.87, 0.83, z, x + 0.87, 1.97, z + 0.015, '#1f7a43', { shade: [1, 1] });
  b.box(0, x - 0.01, 0.83, z + 0.015, x + 0.01, 1.97, z + 0.02, '#f3f1ea', { shade: [1, 1] });
  for (const [px, py, c] of [[-0.6, 1.4, tone], [-0.3, 1.75, tone], [-0.3, 1.05, tone], [0.25, 1.4, '#ffcf24'], [0.55, 1.7, '#ffcf24'], [0.55, 1.1, '#ffcf24']] as const) {
    b.box(0, x + px - 0.05, py - 0.05, z + 0.015, x + px + 0.05, py + 0.05, z + 0.03, c, { shade: [1, 1] });
  }
  for (const s of [-0.8, 0.8]) b.box(0, x + s - 0.04, 0, z - 0.12, x + s + 0.04, 0.75, z - 0.04, '#8d969c');
}

/** Faixa pintada à mão da peneira. */
function banner(b: MeshBuilder, tone: string) {
  b.box(0, -2.3, 3.25, WALL_Z - 0.6, 2.3, 4.25, WALL_Z - 0.55, '#f3f1ea', { shade: [0.94, 1] });
  const art = ['###.###.#.#.###.###.#.###.###', '#.#.#...###.#...#.#.#.#.#.#.#', '###.##..###.##..##..#.###.###', '#...#...#.#.#...#.#.#.#.#.#.#', '#...###.#.#.###.#.#.#.#.#.#.#'];
  const s = 0.13;
  art.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '#') b.box(0, (x - row.length / 2) * s, 4.08 - (y + 1) * s, WALL_Z - 0.55, (x + 1 - row.length / 2) * s, 4.08 - y * s, WALL_Z - 0.53, tone, { shade: [1, 1] });
  }));
}
