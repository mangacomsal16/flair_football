/** Personagem animado pronto para entrar em cena: um único draw call por jogador. */
import { Group, MeshLambertMaterial, Skeleton, SkinnedMesh, type Bone } from 'three';
import { clamp, clamp01, lerp } from '../../core/math';
import type { CelebrationId } from '../../data/appearance';
import { BONE, buildCharacter, HIP_Y, type CharacterSpec } from './body';
import * as poses from './poses';
import { CH, CHANNELS } from './poses';

export type AnimName =
  | 'move' | 'ready' | 'proud' | 'kick' | 'header' | 'trap' | 'slide' | 'stumble' | 'fallen'
  | 'dive' | 'celebrate' | 'sad' | 'clap' | 'juggle';

export interface AnimState {
  name: AnimName;
  /** Segundos desde o início. */
  t: number;
  /** Duração das animações com começo e fim. */
  dur: number;
  /** Pé usado: 1 esquerdo, -1 direito. */
  side: 1 | -1;
  power: number;
  /** Mergulho do goleiro no referencial do personagem. */
  dir: number;
  height: number;
  celebration: CelebrationId;
}

export const makeAnim = (): AnimState => ({
  name: 'move', t: 0, dur: 1, side: -1, power: 0.5, dir: 0, height: 0, celebration: 'punho',
});

/** Quão rápido cada animação assume o corpo. */
const BLEND: Record<AnimName, number> = {
  move: 14, ready: 12, proud: 8, kick: 34, header: 26, trap: 22, slide: 20, stumble: 20, fallen: 16,
  dive: 30, celebrate: 18, sad: 7, clap: 10, juggle: 22,
};

/** Jogadores um pouco maiores que o real, como nos jogos arcade. */
export const ARCADE_SCALE = 1.14;

export class Character {
  readonly group = new Group();
  private readonly inner = new Group();
  private readonly mesh: SkinnedMesh;
  private readonly bones: Bone[];
  private readonly current = new Float32Array(CHANNELS);
  private readonly target = new Float32Array(CHANNELS);
  private phase = Math.random() * 6;
  private clock = Math.random() * 10;
  private snap = true;

  constructor(readonly spec: CharacterSpec, castShadow = true) {
    const parts = buildCharacter(spec);
    const material = new MeshLambertMaterial({ map: parts.texture, vertexColors: true });
    this.mesh = new SkinnedMesh(parts.geometry, material);
    this.bones = parts.bones;
    this.mesh.add(this.bones[0]);
    this.mesh.bind(new Skeleton(this.bones));
    this.mesh.castShadow = castShadow;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;
    // Gira ao redor do quadril em mergulhos e mortais.
    this.mesh.position.y = -HIP_Y;
    this.inner.position.y = HIP_Y;
    this.inner.add(this.mesh);
    this.inner.scale.setScalar(1);
    this.group.add(this.inner);
    this.group.scale.setScalar(parts.scale);
  }

  setScale(extra: number) {
    this.group.scale.setScalar((this.spec.appearance.height / 180) * (1.8 / 34.1) * extra);
  }

  /** speed em m/s; look é a rotação da cabeça relativa ao corpo. */
  update(dt: number, anim: AnimState, speed: number, look = 0) {
    this.clock += dt;
    const p = this.target;
    const u = clamp01(anim.t / Math.max(0.01, anim.dur));
    switch (anim.name) {
      case 'move': {
        const k = clamp01((speed - 1.2) / 6.6);
        if (speed < 0.35) poses.idle(p, this.clock);
        else {
          this.phase += ((2 * Math.PI * speed) / lerp(1.5, 3.1, k)) * dt;
          poses.run(p, this.phase, k);
        }
        break;
      }
      case 'ready': poses.ready(p, this.clock, 0.55); break;
      case 'proud': poses.proud(p, this.clock); break;
      case 'kick': poses.kick(p, u, anim.side, anim.power); break;
      case 'header': poses.header(p, u); break;
      case 'trap': poses.trap(p, u, anim.side); break;
      case 'slide': poses.slide(p, u); break;
      case 'stumble': poses.stumble(p, u); break;
      case 'fallen': poses.fallen(p, u); break;
      case 'dive': poses.dive(p, u, anim.dir, anim.height); break;
      case 'celebrate': poses.celebrate(p, anim.t, anim.celebration); break;
      case 'sad': poses.sad(p, this.clock, Math.round(anim.dir)); break;
      case 'clap': poses.clap(p, this.clock); break;
      case 'juggle': poses.juggle(p, anim.t); break;
    }
    p[CH.hdY] += clamp(look, -1.15, 1.15) * 0.75;

    const k = this.snap ? 1 : 1 - Math.exp(-BLEND[anim.name] * dt);
    this.snap = false;
    const c = this.current;
    // O giro completo do mortal não pode ser interpolado de volta.
    if (Math.abs(c[CH.rootRX] - p[CH.rootRX]) > 4) c[CH.rootRX] = p[CH.rootRX];
    for (let i = 0; i < CHANNELS; i++) c[i] += (p[i] - c[i]) * k;
    this.apply(c);
  }

  /** Continua do ponto em que outro modelo estava, para a troca de visual não dar salto. */
  adopt(other: Character) {
    this.current.set(other.current);
    this.phase = other.phase;
    this.clock = other.clock;
    this.snap = false;
    this.apply(this.current);
  }

  /** Copia a pose atual (usado pelo replay). */
  readPose(out: Float32Array, offset: number) {
    out.set(this.current, offset);
  }

  applyPose(source: Float32Array, offset: number) {
    for (let i = 0; i < CHANNELS; i++) this.current[i] = source[offset + i];
    this.apply(this.current);
  }

  private apply(c: Float32Array) {
    const b = this.bones;
    this.inner.position.y = HIP_Y + c[CH.rootY];
    this.inner.rotation.set(c[CH.rootRX], c[CH.rootRY], c[CH.rootRZ]);
    b[BONE.hips].rotation.set(c[CH.hipX], c[CH.hipY], c[CH.hipZ]);
    b[BONE.spine].rotation.set(c[CH.spX], c[CH.spY], c[CH.spZ]);
    b[BONE.head].rotation.set(c[CH.hdX], c[CH.hdY], c[CH.hdZ]);
    b[BONE.armL].rotation.set(c[CH.laX], c[CH.laY], c[CH.laZ]);
    b[BONE.elbowL].rotation.x = c[CH.leX];
    b[BONE.armR].rotation.set(c[CH.raX], c[CH.raY], c[CH.raZ]);
    b[BONE.elbowR].rotation.x = c[CH.reX];
    b[BONE.legL].rotation.set(c[CH.llX], 0, c[CH.llZ]);
    b[BONE.kneeL].rotation.x = c[CH.lkX];
    b[BONE.footL].rotation.x = c[CH.lfX];
    b[BONE.legR].rotation.set(c[CH.rlX], 0, c[CH.rlZ]);
    b[BONE.kneeR].rotation.x = c[CH.rkX];
    b[BONE.footR].rotation.x = c[CH.rfX];
  }

  dispose() {
    this.group.removeFromParent();
    this.mesh.geometry.dispose();
    const material = this.mesh.material as MeshLambertMaterial;
    material.map?.dispose();
    material.dispose();
    this.mesh.skeleton.dispose();
  }
}
